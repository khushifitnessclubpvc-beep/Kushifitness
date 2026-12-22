import {app} from '../src/server.js';
import {randomBytes} from 'node:crypto';

// Stateless Vercel entry. Staff records live in Supabase. Local SQLite jobs
// and the Sheets worker remain on the persistent Node server.
export function handler(env){
  const configured=env.ADMIN_PASSWORD?.length>=16;
  const settings={
    ADMIN_USER:env.ADMIN_USER,
    ADMIN_PASSWORD:configured?env.ADMIN_PASSWORD:randomBytes(32).toString('hex'),
    SUPABASE_URL:env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY:configured?env.SUPABASE_SECRET_KEY:undefined,
    ENABLE_AI:'false',ENABLE_PUBLIC_SIGNUP:'false',PORTAL_ONLY:'true'
  };
  const [serve]=app({},settings).listeners('request');
  return (req,res)=>{
    const path=new URL(req.url,'https://localhost').pathname;
    if(path==='/')req.url='/home';
    if(path==='/signup'){res.writeHead(302,{Location:'/members'});return res.end()}
    if(path==='/api/member-config'&&(!settings.SUPABASE_URL||!settings.SUPABASE_PUBLISHABLE_KEY)){
      res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});
      return res.end(JSON.stringify({error:'Member sign-in is not configured.'}));
    }
    return serve(req,res);
  };
}
export default handler(process.env);
