import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {handler} from '../api/index.js';
test('Vercel serves public pages, protects staff routes and keeps AI locked',async t=>{
 const env={ADMIN_PASSWORD:'sample-test-password',ENABLE_AI:'true',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
 const server=createServer(handler(env));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 const auth={Authorization:'Basic '+Buffer.from('admin:'+env.ADMIN_PASSWORD).toString('base64')};
 for(const path of ['/','/home','/about','/contact','/members','/home.js','/member-cloud.js'])assert.equal((await fetch(base+path)).status,200,path);
 assert.equal((await (await fetch(base+'/api/member-config')).json()).mode,'supabase');
 for(const path of ['/admin','/dashboard.html','/manage','/attendance','/portal-admin.js','/api/portal-members','/api/portal-members/10001','/.env'])assert.equal((await fetch(base+path)).status,401,path);
 assert.match(await (await fetch(base+'/admin',{headers:auth})).text(),/Member directory/);
 assert.equal((await fetch(base+'/api/plans',{method:'POST',headers:auth})).status,403);
});
