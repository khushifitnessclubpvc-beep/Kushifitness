import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {addMonths,date,member,financials,transaction,localDate} from '../src/domain.js';
import {Store} from '../src/store.js';
import {Gym} from '../src/service.js';
import {app} from '../src/server.js';

const input={name:'Test Member',email:'member@example.com',phone:'+923001234567',joiningDate:'2026-01-31',plan:'quarterly',preferredTime:'evening'};
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'khushi-test-')),store=new Store(join(dir,'test.sqlite'));
  t.after(()=>{store.db.close();rmSync(dir,{recursive:true,force:true});});
  const tables={MEMBERS:[],INCOME:[],EXPENSES:[],ATTENDANCE:[],CLASSES:[],PLANS:[]};
  const provider={async rows(kind){return {headers:[],rows:tables[kind]};},async append(kind,row){tables[kind].push({...row,_row:tables[kind].length+2});},async update(kind,num,row){Object.assign(tables[kind].find(r=>r._row===num),row);},async ai(){return 'Peak Time: 18:00\n- Review equipment';},async mail(){},async whatsapp(){}};
  const env={ENABLE_AI:"true",ADMIN_EMAIL:'admin@example.com',ADMIN_WHATSAPP:'+923001111111',ADMIN_PASSWORD:'test-password-123456789',APP_ORIGIN:'http://localhost:3000'};
  return {store,tables,provider,env,gym:new Gym(provider,store,env)};
}
test('calendar month arithmetic clamps month ends and handles leap years',()=>{
  assert.equal(addMonths('2026-01-31',1),'2026-02-28');assert.equal(addMonths('2028-01-31',1),'2028-02-29');assert.equal(addMonths('2026-01-31',3),'2026-04-30');
  assert.throws(()=>date('2026-02-30'));
  assert.equal(localDate(new Date('2026-11-18T20:00:00Z')),'2026-11-19');
});
test('membership uses selected joining date and full plan duration',()=>{
  const record=member(input,1000);assert.equal(record.NextPaymentDate,'2026-04-30');assert.equal(record.Fee,24000);assert.equal(record.SartDate,'2026-01-31');
});
test('financial validation rejects negative and nonfinite amounts',()=>{
  for(const amount of [-1,0,'garbage',Infinity]) assert.throws(()=>transaction({type:'Income',Amount:amount,Category:'Membership'}));
  assert.throws(()=>transaction({type:'Other',Amount:1,Category:'Membership'}));
  assert.deepEqual(financials([{AMOUT:'1,000'}],[{Amount:'250'}]),{income:1000,expenses:250,profit:750,margin:75});
  assert.equal(financials([],[]).margin,0);
});
test('concurrent registrations allocate unique roll numbers; duplicate email rejected',async t=>{
  const {gym,tables,store}=fixture(t);
  const results=await Promise.all([gym.register(input),gym.register({...input,email:'second@example.com'})]);
  assert.deepEqual(results.map(r=>r.member.RollNumber),[1000,1001]);assert.equal(tables.MEMBERS.length,2);assert.equal(store.jobs().length,4);
  await assert.rejects(gym.register(input),/already exists/);
});
test('failed sheet write does not enqueue success notifications',async t=>{
  const {gym,provider,store}=fixture(t);provider.append=async()=>{throw new Error('Sheet unavailable');};
  await assert.rejects(gym.register(input),/Sheet unavailable/);assert.equal(store.jobs().length,0);
});
test('reminders deduplicate per date and include renewal due after previous Paid receipt',async t=>{
  const {gym,tables,store}=fixture(t);tables.MEMBERS.push({...member(input,1000),PaymentStatus:'Paid',NextPaymentDate:localDate(),_row:2});
  await gym.reminders();await gym.reminders();assert.equal(store.jobs().length,2);
});
test('notification failure is visible and does not silently retry a possibly delivered message',async t=>{
  const {store,provider}=fixture(t);store.enqueue('one','mail',{to:'a@example.com'});store.enqueue('one','mail',{});
  provider.mail=async()=>{throw new Error('Timeout');};await store.drain(provider);await store.drain(provider);
  assert.equal(store.jobs()[0].status,'failed');assert.equal(store.jobs()[0].attempts,1);
});
test('diet/workout plans go to requesting member and remain in Sheets',async t=>{
  const {gym,tables,store}=fixture(t);
  await gym.makePlans({...input,weight:75,height:175,days:3,diet:'Vegetarian',goal:'General fitness',experience:'Beginner'});
  assert.equal(tables.PLANS[0].Email,input.email);
  const payload=JSON.parse(store.db.prepare("SELECT payload FROM jobs WHERE key LIKE 'plan:%'").get().payload);assert.equal(payload.to,input.email);
});
test('dashboard contract matches existing frontend and caches repeated reads',async t=>{
  const {gym,provider}=fixture(t);let calls=0;provider.ai=async()=>{calls++;return 'Report';};
  const result=await gym.dashboard();await gym.dashboard();assert.equal(calls,4);assert.equal(result.agent_4_report,'Report');assert.equal(result.kpi.margin,0);
});
test('HTTP protects records, rejects cross-origin writes, and serves dashboard',async t=>{
  const {gym,env}=fixture(t),server=app(gym,env);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}`,auth='Basic '+Buffer.from(`admin:${env.ADMIN_PASSWORD}`).toString('base64');
  assert.equal((await fetch(base+'/health')).status,200);
  assert.equal((await fetch(base+'/api/members')).status,401);
  const page=await fetch(base,{headers:{Authorization:auth}});assert.equal(page.status,200);const html=await page.text();assert.ok(html.includes('/api/dashboard-data'));assert.ok(!html.includes('app.n8n.cloud'));
  const blocked=await fetch(base+'/api/add-transaction',{method:'POST',headers:{Authorization:auth,Origin:'https://evil.example','Content-Type':'application/json'},body:'{}'});assert.equal(blocked.status,403);
  const saved=await fetch(base+'/api/add-transaction',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({type:'Income',Amount:100,Category:'Membership'})});assert.equal(saved.status,201);
});

test('public website and signup respect the registration setting',async t=>{
  const {gym,env,tables}=fixture(t);
  const server=app(gym,env);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  for(const path of ['/home','/home.js','/home.css','/anton.woff2','/dm-sans.woff2','/sprint.webp','/club-8.webp']){
    assert.equal((await fetch(base+path)).status,200,path);
  }
  const signup=()=>fetch(base+'/api/signup',{method:'POST',headers:{'Content-Type':'application/json',Origin:env.APP_ORIGIN},body:JSON.stringify({...input,consent:true})});
  assert.match(await (await fetch(base+'/signup')).text(),/data-signup="preview"/);
  assert.equal((await signup()).status,503);
  assert.equal(tables.MEMBERS.length,0);
  env.ENABLE_PUBLIC_SIGNUP='true';
  assert.match(await (await fetch(base+'/signup?plan=quarterly')).text(),/data-signup="open"/);
  const response=await signup();
  assert.equal(response.status,201);
  assert.equal((await response.json()).nextPaymentDate,'2026-04-30');
  assert.equal(tables.MEMBERS.length,1);
});

test('AI stays locked by default while dashboard totals remain available',async t=>{
  const {gym,env,provider}=fixture(t);
  delete env.ENABLE_AI;
  provider.ai=async()=>assert.fail('AI provider called');
  await assert.rejects(gym.makePlans({}),/locked/);
  const report=await gym.dashboard(true);
  assert.ok(report.kpi);
  assert.match(report.agent_1_report,/locked/);
});
