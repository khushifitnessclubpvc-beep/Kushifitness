import {test} from 'node:test';
import assert from 'node:assert/strict';
import {strongPassword,deadline} from '../public/member-cloud.js';
import {welcome} from '../src/welcome.js';
import {Store} from '../src/store.js';

test('signup requires eight characters and all four groups',()=>{
  for(const pw of ['Abcd1!x','abcdefgh1!','ABCDEFGH1!','Abcdefgh!','Abcdefg1','Abcdef1 '])assert.equal(strongPassword(pw),false);
  assert.ok(strongPassword('Abcdef1!'));
});
test('a token refresh does not extend the 30-day sign-in period',()=>{
  const start=1700000000;
  const session={access_token:'x.'+Buffer.from(JSON.stringify({iat:start+3600,amr:[{timestamp:start}]})).toString('base64url')+'.x',user:{last_sign_in_at:new Date((start+3600)*1000).toISOString()}};
  assert.equal(deadline(session),start*1000+30*86400000);
});
test('welcome mail requires verified identity and uses the assigned number only once',async t=>{
  const store=new Store(':memory:');
  t.after(()=>store.db.close());
  const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'public',GMAIL_REFRESH_TOKEN:'mock',GOOGLE_CLIENT_ID:'mock',GOOGLE_CLIENT_SECRET:'mock'};
  const user={email:'member@example.org',id:'abc'};
  const request=async(url,options)=>{
    assert.equal(options.headers.apikey,'public');
    if(url.endsWith('/user'))return Response.json(user);
    assert.match(url,/user_id=eq.abc$/);
    return Response.json([{member_number:10001}]);
  };
  const call=(token='Bearer '+'x'.repeat(25))=>welcome({store},env,token,status=>status,request);
  assert.equal(await call(''),401);
  assert.equal(await call(),403);
  user.email_confirmed_at='2026-01-01';
  assert.equal(await call(),202);
  assert.equal(await call(),202);
  assert.equal(store.jobs().length,1);
  const data=JSON.parse(store.db.prepare('select payload from jobs').get().payload);
  assert.equal(data.to,user.email);
  assert.match(data.body,/KF-10001/);
  assert.ok(!JSON.stringify(data).includes('Bearer'));
});
