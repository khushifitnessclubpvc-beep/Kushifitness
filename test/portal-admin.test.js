import test from 'node:test';
import assert from 'node:assert/strict';
import {app} from '../src/server.js';
import {readPortal} from '../src/portal-admin.js';
const env={ADMIN_PASSWORD:'test-only-password',SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_demo'};
test('portal summaries and profile require staff credentials',async t=>{
  const server=app({},env);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  for(const suffix of ['','/10001'])assert.equal((await fetch(base+'/api/portal-members'+suffix)).status,401);
  assert.equal((await (await fetch(base+'/api/member-config')).text()).includes(env.SUPABASE_SECRET_KEY),false);
});
test('lists paginated summaries and scopes details by member number',async()=>{
  const send=(status,data)=>[status,data];
  const mock=async(url,options)=>{
    const p=new URL(url).searchParams;
    assert.equal(options.headers.apikey,env.SUPABASE_SECRET_KEY);
    assert.equal(options.redirect,'error');
    if(p.has('member_number')){
      assert.equal(p.get('member_number'),'eq.10001');
      assert.match(p.get('select'),/portal_state/);
      return Response.json([{member_number:10001,portal_state:{}}]);
    }
    assert.doesNotMatch(p.get('select'),/portal_state/);
    const offset=Number(p.get('offset'));
    return Response.json(offset<2?[{member_number:10001+offset}]:[]);
  };
  assert.deepEqual(await readPortal(env,null,send,mock),[200,[{member_number:10001},{member_number:10002}]]);
  assert.equal((await readPortal(env,'10001',send,mock))[1].member_number,10001);
  assert.equal((await readPortal({},null,send,mock))[0],503);
  assert.equal((await readPortal(env,null,send,async()=>{throw Error(env.SUPABASE_SECRET_KEY)}))[0],502);
});
