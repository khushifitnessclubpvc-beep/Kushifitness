import {randomUUID} from 'node:crypto';
import {member,transaction,financials,localDate,date,addMonths,plans,text,email,requireValue} from './domain.js';
export class Gym {
  constructor(provider,store,env=process.env) {this.p=provider;this.store=store;this.env=env;this.lock=Promise.resolve();}
  serial(fn) {const task=this.lock.then(()=>this.store.exclusive ? this.store.exclusive(fn) : fn());this.lock=task.catch(()=>{});return task;}
  notify(key,to,subject,body) {return this.store.enqueue(key,'mail',{to,subject,body});}
  admin(key,subject,body) {return this.notify(key,email(this.env.ADMIN_EMAIL),subject,body);}
  async register(input) {return this.serial(async()=>{
    const {rows}=await this.p.rows('MEMBERS');
    const roll=Math.max(999,...rows.map(r=>Number(r.RollNumber || r['Roll Number']) || 0))+1;
    const record=member(input,roll);
    requireValue(!rows.some(r=>String(r.Email).toLowerCase()===record.Email.toLowerCase()), 'Member already exists; record a renewal instead');
    email(this.env.ADMIN_EMAIL);
    await this.p.append('MEMBERS',record);
    const body=`Welcome to Khushi Fitness, ${record.Name}!\nYour roll number is ${roll}. Your ${input.plan} plan costs PKR ${record.Fee}. Next payment date: ${record.NextPaymentDate}. Payment status: Pending.`;
    await this.notify(`welcome:${roll}`,record.Email,'Welcome to Khushi Fitness',body);
    await this.admin(`member-admin:${roll}`,'Member registration',`${body}\nPhone: ${record.Phone}`);
    return {member:record,notifications:'queued'};
  });}
  async renew(roll,input) {return this.serial(async()=>{
    const {rows}=await this.p.rows('MEMBERS'), row=rows.find(r=>String(r.RollNumber)===String(roll));
    requireValue(row,'Member not found'); const selected=plans[input.plan]; requireValue(selected,'Invalid plan');
    const paidOn=date(input.paidOn), due=addMonths(paidOn,selected.months);
    await this.p.update('MEMBERS',row._row,{Plan:input.plan,Fee:selected.amount,NextPaymentDate:due,PaymentStatus:'Paid'});
    return {rollNumber:roll,nextPaymentDate:due,note:'Membership updated. Enter the receipt once in Income; this endpoint does not create a financial transaction.'};
  });}
  async addTransaction(input) {return this.serial(async()=>{
    const record=transaction(input); await this.p.append(input.type==='Income'?'INCOME':'EXPENSES',record);
    await this.store.set('reports',null); return {saved:true};
  });}
  async book(input) {
    const record={ID:randomUUID(),Name:text(input.name,'name',100),Phone:text(input.phone,'phone',30),Email:email(input.email),Date:date(input.date),Time:text(input.time,'time',100),Goal:String(input.goal||'').slice(0,2000)};
    email(this.env.ADMIN_EMAIL); requireValue(this.env.ADMIN_WHATSAPP,'Configure ADMIN_WHATSAPP');
    await this.p.append('CLASSES',record);
    const body=`${record.Name} is booked for ${record.Date} at ${record.Time}. Booking: ${record.ID}`;
    await this.notify(`class:${record.ID}`,record.Email,'Class booking confirmation',body);
    await this.admin(`class-admin:${record.ID}`,'Class booking',body);
    await this.store.enqueue(`class-wa:${record.ID}`,'whatsapp',{to:this.env.ADMIN_WHATSAPP,body});
    return {booking:record,notifications:'queued'};
  }
  async makePlans(input) {
    requireValue(this.env.ENABLE_AI==='true','AI plans are locked');
    const name=text(input.name,'name',100), to=email(input.email);
    requireValue(Number(input.weight)>0 && Number(input.weight)<500,'Invalid weight');
    requireValue(Number(input.height)>0 && Number(input.height)<300,'Invalid height');
    requireValue(Number.isInteger(Number(input.days)) && Number(input.days)>=1 && Number(input.days)<=7,'Training days must be 1–7');
    text(input.goal,'goal'); text(input.diet,'diet'); text(input.experience,'experience');
    email(this.env.ADMIN_EMAIL);
    const {email:ignoredEmail,phone:ignoredPhone,name:ignoredName,...profile}=input;
    const [diet,workout]=await Promise.all([
      this.p.ai('Create a practical one-day Pakistani diet plan respecting dietary preferences and allergies. Include portions and meal alternatives. Do not claim medical credentials. Avoid extreme diets. If medical issues are mentioned, limit the plan to general guidance and request qualified review.',profile),
      this.p.ai('Create a weekly gym workout plan matching training days, experience and time. Include warm-up, sets, reps, rest, cooldown and progression. Respect injuries; request qualified review where needed.',profile)
    ]);
    const id=randomUUID(); await this.p.append('PLANS',{ID:id,Name:name,Email:to,Date:localDate(),Diet:diet,Workout:workout});
    await this.notify(`plan:${id}`,to,'Your diet and workout plans',`Hello ${name},\n\n${diet}\n\n${workout}`);
    await this.admin(`plan-admin:${id}`,'Plans prepared',`Diet and workout plans saved for ${name}. Member email is queued; check delivery status in /api/jobs.`);
    return {id,diet,workout,notifications:'queued'};
  }
  async dashboard(force=false) {
    const saved=this.env.ENABLE_AI==='true'?await this.store.get('reports'):null;
    if(!force && saved && Date.now()-saved.timestamp<5*3600000) return saved;
    if(this.reportTask) return this.reportTask;
    this.reportTask=this.buildReports().finally(()=>{this.reportTask=null;}); return this.reportTask;
  }
  async buildReports() {
    const [income,expense,attendance]=await Promise.all(['INCOME','EXPENSES','ATTENDANCE'].map(k=>this.p.rows(k)));
    const cutoff=Date.now()-5*86400000;
    const recent=rows=>rows.filter(r=>{const d=Date.parse(r.DATE || r.Date || '');return d>=cutoff && d<=Date.now();});
    const inc=recent(income.rows),exp=recent(expense.rows),kpi=financials(inc,exp);
    if(this.env.ENABLE_AI!=='true'){
      const locked='AI reports are locked.';
      return {agent_1_report:locked,agent_2_report:locked,agent_3_report:locked,agent_4_report:locked,kpi,period:'Last 5 days',timestamp:Date.now(),generated_at:new Date().toISOString()};
    }
    const sanitized=attendance.rows.slice(-500).map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>!/name|phone|email|roll|_row/i.test(k))));
    const [peak,finance]=await Promise.all([
      this.p.ai('Analyze attendance data. Include a line "Peak Time: ...". Explain counts, busiest periods, missing data and operational observations. Do not assume column meanings if ambiguous.',sanitized),
      this.p.ai('Summarize gym financial results for the last five days using the exact provided totals. Identify the top expense and one practical recommendation. Never invent revenue or expenses.',{kpi,expenses:exp.map(r=>({amount:r.AMOUT??r.Amount,category:r.TYPE??r.Category}))})
    ]);
    const action=await this.p.ai('Produce 3–5 Owner Tasks and 3–5 Caretaker Tasks, using Markdown bullets beginning "- ". Keep tasks measurable and grounded in these reports.',{finance,peak});
    const forecast=await this.p.ai('Estimate attendance outlook for 7, 30 and 90 days only when supported by the attendance history. Otherwise explain insufficient evidence. Label estimates and uncertainty; include capacity risks and recommendations.',{attendance:sanitized,peak,finance,action});
    const result={agent_1_report:peak,agent_2_report:finance,agent_3_report:action,agent_4_report:forecast,kpi,period:'Last 5 days',timestamp:Date.now(),generated_at:new Date().toISOString()};
    await this.store.set('reports',result);return result;
  }
  async reminders() {return this.serial(async()=>{
    const today=localDate(), stamp=Date.parse(today), {rows}=await this.p.rows('MEMBERS'); let count=0;
    email(this.env.ADMIN_EMAIL);
    const due=[];
    for(const r of rows) {
      const target=Date.parse(r.NextPaymentDate), days=Math.round((target-stamp)/86400000);
      // Paid refers to the previous receipt: the next scheduled due date still needs renewal.
      if(!Number.isFinite(days) || days>1 || /inactive|cancelled/i.test(r.PaymentStatus)) continue;
      try {email(r.Email);} catch {continue;}
      const key=`reminder:${r.RollNumber || r.Email}:${r.NextPaymentDate}:${today}`;
      await this.notify(key,r.Email,'Membership payment reminder',`Hello ${r.Name}, your Khushi Fitness membership payment is due on ${r.NextPaymentDate}. If you have renewed, please contact reception to update your record.`);
      due.push(`${r.Name}: ${r.NextPaymentDate}`);count++;
    }
    if(due.length) await this.admin(`reminder-admin:${today}`,'Membership dues',due.join('\n'));
    await this.store.set('reminderDate',today);return {queued:count,date:today};
  });}
  async attendance(input) {return this.serial(async()=>{
    const name=text(input.name,'name',100),roll=text(String(input.rollNumber || ''),'roll number',30);
    const {rows:members}=await this.p.rows('MEMBERS');
    const registered=members.find(m=>String(m.RollNumber)===roll && String(m.Name).trim().toLowerCase()===name.toLowerCase());
    requireValue(registered,'Name and roll number do not match a registered member');
    requireValue(!/inactive|cancelled/i.test(registered.PaymentStatus),'Membership is inactive');
    const {headers,rows}=await this.p.rows('ATTENDANCE');
    requireValue(headers[0]==='Name','Attendance matrix must start with a Name column');
    const sameName=members.filter(m=>String(m.Name).trim().toLowerCase()===name.toLowerCase());
    requireValue(sameName.length===1,'Duplicate member names need a roll-number-based attendance sheet before marking');
    const today=localDate(),[year,month,day]=today.split('-'),label=`${day}/${month}/${year}`;
    const old=rows.find(r=>String(r.Name).trim().toLowerCase()===name.toLowerCase());
    if(old?.[label]) return {status:'success',officialName:registered.Name,time:old[label],alreadyMarked:true};
    let index=headers.indexOf(label);
    const column=n=>{let s='';for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
    if(index<0){index=headers.length;await this.p.cells('ATTENDANCE',`${column(index)}1`,[[label]]);}
    const row=old?old._row:Math.max(1,...rows.map(r=>r._row))+1;
    if(!old) await this.p.cells('ATTENDANCE',`A${row}`,[[registered.Name]]);
    const time=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date());
    await this.p.cells('ATTENDANCE',`${column(index)}${row}`,[[time]]);
    await this.store.set('reports',null);
    return {status:'success',officialName:registered.Name,time,date:today,alreadyMarked:false};
  });}
}
