import {welcome} from './welcome.js';
import {readPortal} from './portal-admin.js';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Providers} from './providers.js';
import {Store} from './store.js';
import {Gym} from './service.js';
import {localDate} from './domain.js';

function same(a,b) {const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length && timingSafeEqual(x,y);}
export function app(gym,env=process.env) {
  if(!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length<16) throw new Error('Set ADMIN_PASSWORD to at least 16 characters');
  return createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    const send=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
    try {
      const requested=new URL(req.url,'http://localhost').pathname;
      const path=requested==='/admin'?'/':requested;
      if(req.method==='GET') {
        if(path==='/api/member-config'){
          const url=env.SUPABASE_URL?.trim(),key=env.SUPABASE_PUBLISHABLE_KEY?.trim();
          if(!url&&!key)return send(200,{mode:'demo'});
          if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url||'')||!/^sb_publishable_[\w-]+$/.test(key||'')){
            return send(503,{error:'Member sign-in configuration is incomplete.'});
          }
          return send(200,{mode:'supabase',url,key});
        }
        const assets={
          '/home':['khushi-home.html','text/html; charset=utf-8'],
          '/members':['members.html','text/html; charset=utf-8'],
          '/members.js':['members.js','text/javascript; charset=utf-8'],
          '/member-cloud.js':['member-cloud.js','text/javascript; charset=utf-8'],
          '/supabase-client.js':['supabase-client.js','text/javascript; charset=utf-8'],
          '/members.css':['members.css','text/css; charset=utf-8'],
          '/about':['about.html','text/html; charset=utf-8'],
          '/contact':['contact.html','text/html; charset=utf-8'],
          '/noraz.jpg':['noraz.jpg','image/jpeg'],
          '/home.css':['home.css','text/css; charset=utf-8'],
          '/systems.css':['systems.css','text/css; charset=utf-8'],
          '/dashboard-base.css':['dashboard-base.css','text/css; charset=utf-8'],
          '/icons.js':['icons.js','text/javascript; charset=utf-8'],
          '/home.js':['home.js','text/javascript; charset=utf-8'],
          '/anton.woff2':['anton.woff2','font/woff2'],
          '/dm-sans.woff2':['dm-sans.woff2','font/woff2'],
          '/khushi-logo.svg':['khushi-logo.svg','image/svg+xml'],
          '/khushi-hero.png':['khushi-hero.png','image/png']
        };
        const photo=/^\/(barbell|gym|cardio|strength|hiit|mobility)\.jpg$/.test(path);
        const heroCard=/^\/(?:hero-icons\/photo-[1-5]|club-[0-8]|session-[0-3]|studio-(?:[0-9]|1[0-9]|2[01])|sprint|run|lift|ropes)\.webp$/.test(path);
        const asset=assets[path] || (photo && [path.slice(1),'image/jpeg']) || (heroCard && [path.slice(1),'image/webp']);
        if(asset && Array.isArray(asset)) {
          const data=await readFile(new URL(`../public/${asset[0]}`,import.meta.url));
          res.writeHead(200,{'Content-Type':asset[1]});
          return res.end(data);
        }
      }
      if(path==='/health' && req.method==='GET') return send(200,{status:'ok'});
      if(path==='/api/signup' && req.method==='POST' && env.ENABLE_PUBLIC_SIGNUP!=='true') {
        return send(503,{error:'Online signup is currently unavailable. Please contact reception at khushifitnessclub.pvc@gmail.com.'});
      }
      if(path==='/api/member-welcome' && req.method==='POST'){
        return await welcome(gym,env,req.headers.authorization,send);
      }
      const expected='Basic '+Buffer.from(`${env.ADMIN_USER||'admin'}:${env.ADMIN_PASSWORD}`).toString('base64');
      const publicPage = req.method==='GET' && path==='/signup'; const publicSignup = req.method==='POST' && path==='/api/signup' && env.ENABLE_PUBLIC_SIGNUP==='true'; if(!publicPage && !publicSignup && !same(req.headers.authorization||'',expected)) {res.setHeader('WWW-Authenticate','Basic realm="Khushi Fitness", charset="UTF-8"'); return send(401,{error:'Sign in required'});}
      if(env.PORTAL_ONLY==='true' && path.startsWith('/api/') && !/^\/api\/portal-members(?:\/\d{1,16})?$/.test(path)){
        if(path==='/api/plans')return send(403,{error:'AI plans are locked'});
        return send(503,{error:'Google Sheets operations are offline. The Supabase member directory is available.'});
      }
      if(!['GET','POST'].includes(req.method)) return send(405,{error:'Method not allowed'});
      if(req.method==='POST') {
        if(req.headers.origin && req.headers.origin!==env.APP_ORIGIN) return send(403,{error:'Origin not allowed'});
        if(!req.headers['content-type']?.startsWith('application/json')) return send(415,{error:'Use application/json'});
      }
      let body={};
      if(req.method==='POST') {
        let size=0;const chunks=[];
        for await(const chunk of req) {size+=chunk.length;if(size>32768) return send(413,{error:'Request too large'}); chunks.push(chunk);}
        try {body=JSON.parse(Buffer.concat(chunks).toString());}catch{return send(400,{error:'Invalid JSON'});}
        if(!body || Array.isArray(body) || typeof body!=='object') return send(400,{error:'Expected JSON object'});
      }
      if(req.method==='GET') {
        if(path==='/' || path==='/manage' || path==='/attendance' || path==='/signup') {
          const file=path==='/'?'dashboard.html':path==='/signup'?'signup.html':path==='/attendance'?'attendance.html':'manage.html';
          let html=await readFile(new URL(`../public/${file}`,import.meta.url),'utf8');
          if(env.PORTAL_ONLY==='true' && !publicPage){
            html=html.replace('<div class="sys-heading">','<p role="status">Member directory available with Supabase. Google Sheets operations and automated reports are offline.</p><div class="sys-heading">')
              .replace('CONNECTION ERROR','SHEETS OFFLINE');
          }
          if(publicPage && env.ENABLE_PUBLIC_SIGNUP!=='true') {
            html=html.replace('data-signup="open"', 'data-signup="preview"');
          }
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);
        }
        const portal=path.match(/^\/api\/portal-members(?:\/(\d{1,16}))?$/);
        if(portal)return await readPortal(env,portal[1],send);
        if(path==='/portal-admin.js'){
          res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
          return res.end(await readFile(new URL('../public/portal-admin.js',import.meta.url)));
        }
        if(path==='/api/dashboard-data') return send(200,await gym.dashboard());
        if(path==='/api/members') return send(200,(await gym.p.rows('MEMBERS')).rows);
        if(path==='/api/jobs') return send(200,gym.store.jobs());
      } else {
        if(path==='/api/add-transaction') return send(201,await gym.addTransaction(body));
        if(path==='/api/members') return send(201,await gym.register(body)); if(path==='/api/attendance') return send(200,await gym.attendance(body)); if(publicSignup) { if(body.consent!==true) return send(400,{error:'Contact consent is required'}); const result=await gym.register(body); return send(201,{saved:true,rollNumber:result.member.RollNumber,nextPaymentDate:result.member.NextPaymentDate}); }
        const renew=path.match(/^\/api\/members\/(\d+)\/renew$/);
        if(renew) return send(200,await gym.renew(renew[1],body));
        if(path==='/api/classes') return send(201,await gym.book(body));
        if(path==='/api/plans' && env.ENABLE_AI!=='true') return send(403,{error:'AI plans are locked'});
        if(path==='/api/plans') return send(201,await gym.makePlans(body));
        if(path==='/api/reports/refresh') return send(200,await gym.dashboard(true));
        if(path==='/api/reminders/run') return send(200,await gym.reminders());
      }
      send(404,{error:'Not found'});
    } catch(error) {send(error.status||500,{error:error.status?error.message:'Operation failed. Check server configuration and sheet headers before retrying.'}); console.error(new Date().toISOString(),error.message);}
  });
}
export function start() {
  const env=process.env,p=new Providers(env),store=new Store(),gym=new Gym(p,store,env);
  const server=app(gym,env);server.requestTimeout=120000;
  server.listen(Number(env.PORT||3000),env.HOST||'127.0.0.1',()=>console.log(`Khushi Fitness listening on port ${env.PORT||3000}`));
  let ticking=false;
  const tick=async()=>{
    if(ticking) return;ticking=true;
    try {
      if(env.ENABLE_SCHEDULER==='true') {
        const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
        if(hour>=10 && store.get('reminderDate')!==localDate()) await gym.reminders();
        await gym.dashboard();
      }
    }catch(error){console.error('Background task:',error.message);}finally{
      try {await store.drain(p);}catch(error){console.error('Notification worker:',error.message);}
      ticking=false;
    }
  };
  const timer=setInterval(tick,30000);tick();
  const stop=()=>{clearInterval(timer);server.close(()=>process.exit(0));};
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
  return server;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) start();
