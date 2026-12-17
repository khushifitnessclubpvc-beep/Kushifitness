const el=id=>document.getElementById(id);
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Karachi'});
const today=()=>clock.format(new Date());
const iso=date=>date.toISOString().slice(0,10);
const dayDate=day=>new Date(day+'T12:00:00Z');
const offset=(day,n)=>iso(new Date(+dayDate(day)+n*86400000));
const label=(day,options)=>dayDate(day).toLocaleDateString('en-GB',{...options,timeZone:'UTC'});
const sessionKey='khushi.demo.active';
const profileKey=name=>'khushi.demo.profile.'+name.toLowerCase();
let name,data,day,month,cloud,pending,saveError=false;
function save(){
  if(!cloud){localStorage.setItem(profileKey(name),JSON.stringify(data));return}
  el('sync').textContent='Saving…';
  const write=pending=cloud.write(data);
  write.then(()=>{
    if(pending===write){pending=null;el('sync').textContent='Saved'}
  },()=>{
    saveError=true;
    el('sync').textContent='Changes not saved. Check your connection or another open session, then reload.';
  });
}
function load(){
  if(cloud)return;
  data=JSON.parse(localStorage.getItem(profileKey(name)))||{visits:[],foods:{},plans:{}};
}
function start(){
  load();
  day=today();selected=undefined;
  month=day.slice(0,7)+'-01';
  el('nickname').value='';
  el('login').hidden=true;
  el('out').hidden=el('portal').hidden=false;
  if(!data.memberNumber){
    data.memberNumber='DEMO-'+crypto.randomUUID().split('-')[0].toUpperCase();
    save();
  }
  identity();
  el('date').textContent=label(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  el('logdate').max=el('logdate').value=day;
  el('status').textContent=el('dayinfo').textContent='';
  render();
}
function identity(){
  el('person').textContent=(data.fullName||name)+'.';
  el('memberId').textContent='Member · '+data.memberNumber;
}
el('signin').onsubmit=async e=>{
  e.preventDefault();
  if(cloud){
    const submit=el('signin').querySelector('button');
    submit.disabled=true;
    try{
      await cloud.login(el('nickname').value.trim());
      el('loginMessage').textContent='Check your email for a sign-in link. Open it on this device.';
    }catch{el('loginMessage').textContent='Could not send a link. Check the email and try again later.'}
    finally{submit.disabled=false}
    return;
  }
  name=el('nickname').value.trim();
  if(!name)return;
  localStorage.setItem(sessionKey,name);
  start();
};
el('out').onclick=async()=>{
  if(cloud){
    if(pending)await pending.catch(()=>{});
    if(saveError&&!confirm('You have unsaved changes. Sign out and discard them?'))return;
    const {error}=await cloud.logout();
    if(error)el('sync').textContent='Sign-out failed. Please try again.';
    return;
  }
  localStorage.removeItem(sessionKey);
  location.replace('/members');
};
function totals(date){
  return (data.foods[date]||[]).reduce((sum,item)=>sum+item.kcal,0);
}
function render(){
  const dates=new Set(data.visits);
  const checked=dates.has(day);
  let streak=0;
  for(let d=checked?day:offset(day,-1);dates.has(d);d=offset(d,-1))streak++;
  el('streak').textContent=streak+(streak===1?' day':' days');
  el('visits').textContent=data.visits.filter(d=>d.startsWith(day.slice(0,7))).length;
  el('total').textContent=totals(day)+' kcal';
  el('checkin').disabled=checked;
  el('checkin').textContent=checked?'Checked in ✓':'Check in today ↗';
  calendar();
  renderFood();
  renderPlans();
}
el('checkin').onclick=()=>{
  if(today()!==day)start();
  if(!data.visits.includes(day)){
    data.visits.push(day);
    save();
  }
  month=day.slice(0,7)+'-01';
  el('dayinfo').textContent='';
  el('status').textContent=cloud?'Check-in added to your personal calendar.':'Today’s check-in saved on this device.';
  render();
};
function calendar(){
  const grid=el('calendar');
  grid.replaceChildren();
  el('month').textContent=label(month,{month:'long',year:'numeric'});
  el('next').disabled=month.slice(0,7)===day.slice(0,7);
  for(const text of ['Mo','Tu','We','Th','Fr','Sa','Su']){
    const cell=document.createElement('small');
    cell.textContent=text;
    grid.append(cell);
  }
  for(let i=0;i<31;i++){
    const d=offset(month,i);
    if(d.slice(0,7)!==month.slice(0,7))break;
    const cell=document.createElement('button');
    if(i===0)cell.style.gridColumnStart=(dayDate(month).getUTCDay()+6)%7+1;
    const visited=data.visits.includes(d);
    cell.textContent=i+1;
    cell.disabled=d>day;
    cell.classList.toggle('visited',visited);
    if(d===day)cell.setAttribute('aria-current','date');
    const description=label(d,{day:'numeric',month:'short'})+' · '+(visited?'Checked in':'No check-in');
    cell.setAttribute('aria-label',description);
    cell.onclick=()=>{
      el('dayinfo').textContent=description+' · '+totals(d)+' kcal logged';
      el('logdate').value=d;
      renderFood();
    };
    grid.append(cell);
  }
}
function changeMonth(step){
  const d=dayDate(month);
  d.setUTCMonth(d.getUTCMonth()+step);
  month=iso(d);
  el('dayinfo').textContent='';
  calendar();
}
el('prev').onclick=()=>changeMonth(-1);
el('next').onclick=()=>changeMonth(1);
el('logdate').onchange=()=>{
  if(!el('logdate').checkValidity())el('logdate').value=day;
  renderFood();
};
el('meal').onsubmit=e=>{
  e.preventDefault();
  if(!el('logdate').reportValidity())return;
  const date=el('logdate').value;
  (data.foods[date]??=[]).push({food:el('food').value.trim(),kcal:Number(el('energy').value)});
  save();
  e.target.reset();
  el('dayinfo').textContent='';
  renderFood();
};
function renderFood(){
  const date=el('logdate').value;
  el('subtotal').textContent=totals(date)+' kcal';
  el('total').textContent=totals(day)+' kcal';
  const list=el('items');
  list.replaceChildren();
  const foods=data.foods[date]||[];
  if(!foods.length)list.textContent='No food logged for this day.';
  foods.forEach(({food,kcal},i)=>{
    const item=document.createElement('li'),remove=document.createElement('button');
    item.textContent=food+' · '+kcal+' kcal';
    remove.textContent='Remove';
    remove.setAttribute('aria-label','Remove '+food);
    remove.onclick=()=>{
      foods.splice(i,1);
      save();
      el('dayinfo').textContent='';
      renderFood();
    };
    item.append(remove);
    list.append(item);
  });
}
const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const splits={
 'Full body':['Full body'],
 'Bro split':['Chest','Back','Shoulders','Arms','Legs'],
 'Five-day muscle split':['Chest & triceps','Back & biceps','Legs & core','Shoulders & arms','Full body'],
 'Push / pull / legs':['Push','Pull','Legs'],
 'Upper / lower':['Upper','Lower'],
 Custom:['Custom']
};
const muscles={
 'Full body':'Legs Chest Back Core Shoulders Arms','Chest & triceps':'Chest Triceps',
 'Back & biceps':'Back Biceps','Legs & core':'Legs Core','Shoulders & arms':'Shoulders Arms',
 Push:'Chest Shoulders Triceps',Pull:'Back Biceps',Upper:'Chest Back Shoulders Arms',Lower:'Legs Core',
 Arms:'Biceps Triceps',Custom:'',Rest:''
};
const moves={
 Chest:['Chest press|Incline press|Cable fly','Floor press|Dumbbell fly|Squeeze press','Wall push-ups|Incline push-ups|Knee push-ups'],
 Back:['Lat pulldown|Seated row|Cable pullover','One-arm row|Reverse fly|Bent-over row','Bird dogs|Prone W raises|Reverse snow angels'],
 Shoulders:['Shoulder press|Lateral raises|Face pulls','Seated press|Lateral raises|Rear delt fly','Arm circles|Wall slides|Shoulder taps'],
 Legs:['Leg press|Hamstring curls|Calf raises|Goblet squat','Goblet squat|Reverse lunge|Calf raises|Dumbbell deadlift','Chair squats|Glute bridges|Calf raises|Reverse lunges'],
 Biceps:['Cable curls|Hammer curls|Preacher curls','Hammer curls|Alternating curls|Concentration curls','Self-resisted curls|Towel curls'],
 Triceps:['Cable pushdown|Triceps extension|Close-grip press','Overhead extension|Kickbacks|Close-grip floor press','Close-grip wall push-ups|Kneeling triceps extensions'],
 Core:['Dead bugs|Bird dogs|Heel taps','Dead bugs|Bird dogs|Heel taps','Dead bugs|Bird dogs|Heel taps']
};
function exercises(focus,p){
  if(!Object.hasOwn(muscles,focus)&&!Object.hasOwn(moves,focus))return [];
  const groups=(muscles[focus]??focus).split(' ').flatMap(key=>(muscles[key]||key).split(' ')).filter(Boolean);
  const gear=['Full gym','Dumbbells only','Bodyweight only'].indexOf(p.gear);
  const pool=groups.map(key=>moves[key][gear].split('|'));
  const count=Math.max(1,Math.min(7,Math.floor(p.minutes/9)));
  const sets=p.level==='Beginner'?2:p.level==='Intermediate'?3:4;
  const reps={'Build muscle':10,'Build strength':6,'General fitness':8,'Improve stamina':12}[p.goal];
  const items=[];
  for(let i=0;i<4;i++)for(const list of pool)if(list[i]&&items.length<count)items.push([list[i],sets,reps]);
  return items;
}
// Tags are used alongside dish names to match common exclusions.
const dishes=[
 ['Aloo paratha & chutney','Besan chilla','Chana chaat','Masala omelette|egg','Dahi & fruit|milk dairy yogurt','Oats & banana','Avocado toast|wheat','Eggs on toast|egg wheat','Fruit & yogurt|milk dairy'],
 ['Chana pulao','Moong dal & rice','Aloo palak with roti|wheat','Chicken karahi & roti|chicken meat wheat','Fish tikka & rice|fish meat','Beef keema & roti|beef meat wheat','Lentil salad','Chickpea wrap|wheat','Chicken rice bowl|chicken meat','Grilled fish & potatoes|fish meat'],
 ['Masoor dal & roti|wheat','Rajma chawal','Bhindi & rice','Chicken pulao|chicken meat','Fish curry & rice|fish meat','Paneer tikka & roti|milk dairy wheat','Beef kebab & rice|beef meat','Bean stew','Vegetable pasta|wheat','Roast chicken & vegetables|chicken meat','Tofu stir-fry|soy'],
 ['Fruit chaat','Roasted chana','Dates','Lassi|milk dairy yogurt','Fresh fruit','Hummus & carrots','Yogurt|milk dairy','Apple & almonds|nuts']
];
const localCounts=[5,6,7,4];
function meals(p,index){
  const exclusions=p.avoid.toLowerCase().split(',').map(s=>s.trim().replace(/s$/,'')).filter(Boolean);
  const blocked={'Omnivore':[], 'Chicken & fish':['beef'],Vegetarian:['meat','egg'],Vegan:['meat','egg','dairy']}[p.preference];
  return ['Breakfast','Lunch','Dinner','Snack','Second snack'].slice(0,+p.mealCount).map((title,i)=>{
    const k=Math.min(i,3);
    const list=dishes[k].filter((s,n)=>{
      if(p.style==='Pakistani'&&n>=localCounts[k]||p.style==='International'&&n<localCounts[k])return false;
      return ![...blocked,...exclusions].some(token=>s.toLowerCase().includes(token));
    });
    return [title,list.length?list[(index+i)%list.length].split('|')[0]:'Choose your own dish'];
  });
}
const keys=['goal','level','gear','split','time','minutes','style','preference','mealCount','avoid'];
const steps=[...document.querySelectorAll('#questions .step')];
let stage=0,trainingDays,selected,editing;
const trainingAt=i=>trainingDays.includes(i);
function option(text,value=text){return new Option(text,value)}
function choices(){
  const split=el('split').value;
  el('hint').textContent=(split==='Five-day muscle split'?'Choose exactly five days. ': 'Pick your gym days. ')+
    (split==='Custom'?'Build your own routine on the next screen.':splits[split].join(' · '));
  el('days').replaceChildren();
  weekdays.forEach((d,i)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=d.slice(0,3);b.setAttribute('aria-pressed',trainingAt(i));
    b.onclick=()=>{
      trainingDays=trainingAt(i)?trainingDays.filter(n=>n!==i):[...trainingDays,i].sort((a,b)=>a-b);
      choices();
    };
    el('days').append(b);
  });
}
function prefs(){
  return {...Object.fromEntries(keys.map(k=>[k,el(k).value])),days:trainingDays};
}
function sameProgram(p){
  return data.settings&&['split','goal','gear','level'].every(k=>p[k]===data.settings[k]);
}
function review(){
  const p=prefs(),cycle=splits[p.split];
  el('review').replaceChildren();
  weekdays.forEach((d,i)=>{
    const row=document.createElement('label'),s=document.createElement('select');
    const focus=trainingAt(i)?cycle[trainingDays.indexOf(i)%cycle.length]:'Rest';
    const value=sameProgram(p)&&trainingAt(i)===data.settings.days.includes(i)?data.week[i].focus:focus;
    for(const f of new Set(['Rest',...Object.keys(muscles),...Object.keys(moves),value]))s.add(option(f));
    s.value=value;
    row.append(d,s);el('review').append(row);
  });
  el('replaceNote').textContent=data.settings?'Changing the split, goal, experience or equipment rebuilds workouts. Changing food preferences replaces the weekly menu.':'You can edit times, sets, reps and meals for any day after saving.';
}
function showStage(n){
  stage=n;
  steps.forEach((step,i)=>{
    step.hidden=i!==n;
    step.querySelectorAll('select,input').forEach(input=>input.disabled=i!==n);
  });
  el('problem').textContent='';
  el('steps').value=n+1;
  el('stepCount').textContent='Step '+(n+1)+' of 4';
  el('stepTitle').textContent=['Your goals','Your training week','Food preferences','Review your week'][n];
  el('back').textContent=n?'Back':data.settings?'Cancel':'Sign out';
  el('continue').textContent=n===3?'Save my plan':'Continue →';
  el('setup').scrollTop=0;
}
function onboarding(){
  el('fullName').value=data.fullName||(!cloud?name:'');
  el('email').value=data.email||'';
  el('email').readOnly=!!cloud;
  el('identityHint').textContent=data.memberNumber+(cloud?' · Verified sign-in email':' · Demo only. Use a sample name and email.');
  const current=data.settings||{time:'18:00',minutes:45,days:[0,2,4],mealCount:'4'};
  keys.forEach(k=>{if(current[k]!=null)el(k).value=current[k]});
  trainingDays=[...current.days];
  choices();showStage(0);el('setup').showModal();
}
el('preferences').onclick=onboarding;
el('split').onchange=()=>{
  if(['Bro split','Five-day muscle split'].includes(el('split').value)&&trainingDays.length!==5)trainingDays=[0,1,2,3,4];
  choices();
};
el('setup').oncancel=e=>{if(!data.settings)e.preventDefault()};
el('back').onclick=()=>{
  if(stage)showStage(stage-1);
  else if(data.settings)el('setup').close();
  else el('out').click();
};
el('questions').onsubmit=e=>{
  e.preventDefault();
  const p=prefs();
  if(stage===1&&(!trainingDays.length||p.split==='Five-day muscle split'&&trainingDays.length!==5)){
    el('problem').textContent='Select '+(p.split==='Five-day muscle split'?'five days.':'at least one day.');return;
  }
  if(stage===2)review();
  if(stage<3){showStage(stage+1);return}
  const focuses=Array.from(el('review').querySelectorAll('select'),s=>s.value);
  p.days=focuses.flatMap((f,i)=>f==='Rest'?[]:[i]);
  if(!p.days.length||p.split==='Five-day muscle split'&&p.days.length!==5){
    el('problem').textContent='Check the number of training days for this split.';return;
  }
  const keepFood=data.settings&&['style','preference','mealCount','avoid'].every(k=>p[k]===data.settings[k]);
  data.week=focuses.map((focus,i)=>{
    const old=data.week?.[i];
    const keep=old&&old.focus===focus&&sameProgram(p);
    const workout={
      focus,
      time:keep&&p.time===data.settings.time?old.time:p.time,
      minutes:keep&&p.minutes===data.settings.minutes?old.minutes:p.minutes,
      items:keep&&(p.minutes===data.settings.minutes||old.custom)?old.items:exercises(focus,p),
      custom:Boolean(keep&&old.custom)
    };
    return {...workout,meals:keepFood?old.meals:meals(p,i)};
  });
  data.fullName=el('fullName').value.trim();
  data.email=el('email').value.trim();
  identity();
  data.settings=p;
  save();el('setup').close();renderPlans();
  el('plans').scrollIntoView();
};
function renderPlans(){
  if(!data.week){
    if(!el('setup').open)onboarding();
    return;
  }
  const current=(dayDate(day).getUTCDay()+6)%7;
  selected??=current;
  const date=offset(day,selected-current);
  const plan=data.week[selected];
  const p=data.settings;
  el('summary').textContent=[p.goal,p.split,p.gear,p.days.length+' days per week'].join(' · ');
  el('week').replaceChildren();
  data.week.forEach((session,i)=>{
    const b=document.createElement('button'),title=document.createElement('strong');
    b.textContent=weekdays[i].slice(0,3)+' '+offset(day,i-current).slice(-2);
    title.textContent=session.focus;
    b.append(title);
    b.setAttribute('aria-pressed',i===selected);
    if(i===current)b.setAttribute('aria-current','date');
    b.onclick=()=>{selected=i;renderPlans()};
    el('week').append(b);
  });
  el('focus').textContent=plan.focus==='Rest'?'Rest day':plan.focus;
  el('slot').textContent=weekdays[selected]+(plan.focus==='Rest'?' · No session scheduled':' · '+plan.time+' · '+plan.minutes+' min');
  el('menuType').textContent=weekdays[selected]+' · '+p.style+' · '+p.preference;
  const checks=data.plans[date]??={};
  for(const [type,items] of [['workout',plan.items],['diet',plan.meals]]){
    const target=el(type);
    target.replaceChildren();
    if(!items.length && plan.focus!=='Rest')target.textContent='Choose Edit workout to add exercises.';
    items.forEach((item,i)=>{
      const row=document.createElement('label'),box=document.createElement('input');
      const key=JSON.stringify([type,i,item]);
      box.type='checkbox';box.checked=!!checks[key];box.disabled=date>day;
      box.onchange=()=>{checks[key]=box.checked;save()};
      row.append(box,type==='diet'?item.join(' · '):item[0]+' · '+item[1]+' sets × '+item[2]+' reps');
      target.append(row);
    });
    if(date>day)target.append('Check off items on the scheduled day.');
  }
}
function addRow(values){
  const row=document.createElement('div');
  row.className='item-row';
  const fields=editing==='items'?['Exercise','Sets','Reps']:['Meal','Dish'];
  fields.forEach((title,i)=>{
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=title;input.required=true;input.maxLength=100;
    if(editing==='items'&&i>0){input.type='number';input.min=1;input.max=999}
    else input.pattern='.*\\S.*';
    input.value=values[i]??'';
    label.append(input);row.append(label);
  });
  const remove=document.createElement('button');
  remove.type='button';remove.textContent='Remove';
  remove.onclick=()=>row.remove();
  row.append(remove);el('rows').append(row);
}
function toggleRest(){
  const rest=editing==='items'&&el('rest').checked;
  el('rows').hidden=el('addRow').hidden=rest;
  el('schedule').querySelectorAll('input:not([type=checkbox])').forEach(input=>{
    input.disabled=rest||editing==='meals';input.required=!input.disabled;
  });
  el('rows').querySelectorAll('input').forEach(input=>input.disabled=rest);
}
function edit(type){
  editing=type;
  const plan=data.week[selected];
  el('editDay').textContent='Every '+weekdays[selected];
  el('editTitle').textContent=type==='items'?'Edit workout':'Edit meals';
  el('schedule').hidden=type==='meals';
  el('rest').checked=plan.focus==='Rest';
  el('routine').value=plan.focus==='Rest'?'Custom':plan.focus;
  el('arrival').value=plan.time;
  el('duration').value=plan.minutes;
  el('rows').replaceChildren();
  plan[type].forEach(addRow);
  el('addRow').textContent=type==='items'?'+ Add exercise':'+ Add meal';
  toggleRest();
  el('editor').showModal();
}
el('editMeals').onclick=()=>edit('meals');
el('editWorkout').onclick=()=>edit('items');
el('cancel').onclick=()=>el('editor').close();
el('rest').onchange=toggleRest;
el('addRow').onclick=()=>{
  addRow(editing==='items'?['',3,10]:['','']);
  el('rows').lastChild.querySelector('input').focus();
};
el('editForm').onsubmit=e=>{
  e.preventDefault();
  const plan=data.week[selected];
  const rows=Array.from(el('rows').children,row=>Array.from(row.querySelectorAll('input'),input=>input.value.trim()));
  if(editing==='items'){
    const rest=el('rest').checked;
    if(!rest&&!rows.length){el('addRow').click();return}
    plan.focus=rest?'Rest':el('routine').value.trim()||'Custom';
    plan.time=el('arrival').value;
    plan.minutes=el('duration').value;
    plan.items=rest?[]:rows;
    plan.custom=true;
    data.settings.days=data.week.flatMap((s,i)=>s.focus==='Rest'?[]:[i]);
    data.settings.split='Custom';
  }else{
    if(!rows.length){el('addRow').click();return}
    plan.meals=rows;
  }
  save();el('editor').close();renderPlans();
};
window.addEventListener('storage',e=>{
  if(cloud)return;
  if(e.key===sessionKey||!e.key)location.reload();
  else if(name&&e.key===profileKey(name)){load();render()}
});
function refreshDay(){if(name&&day!==today())start()}
window.addEventListener('focus',refreshDay);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
setInterval(refreshDay,30000);
el('guideButton').onclick=()=>el('guide').showModal();
el('closeGuide').onclick=()=>el('guide').close();
async function boot(){
  try{
    const config=await (await fetch('/api/member-config')).json();
    if(config.mode==='demo'){
      name=localStorage.getItem(sessionKey);
      el('loginNote').hidden=false;
    }else if(config.mode==='supabase'){
      cloud=await (await import('/member-cloud.js')).connect(config);
      el('nickname').type='email';
      el('nickname').autocomplete='email';
      el('nickname').placeholder='Your email address';
      el('nickname').maxLength=254;
      el('signin').querySelector('label').textContent='Email address';
      el('signin').querySelector('button').textContent='Email me a sign-in link';
      document.querySelector('.note').textContent='Personal check-ins are separate from the staff attendance register.';
      if(cloud.user){name=cloud.user.id;data=cloud.state}
    }else throw Error('Invalid configuration');
    el('signin').hidden=false;
    if(name)start();
  }catch{el('loginMessage').textContent='Member sign-in is unavailable. Please reload or contact the club.'}
}
window.addEventListener('beforeunload',e=>{if(pending){e.preventDefault();e.returnValue=true}});
boot();
