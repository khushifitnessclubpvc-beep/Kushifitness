export async function welcome(gym,env,authorization,send,request=fetch){
  if(!/^Bearer [\w.-]{20,8192}$/.test(authorization||''))return send(401,{error:'Sign in first.'});
  const base=env.SUPABASE_URL?.replace(/\/$/,'');
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)||!env.SUPABASE_PUBLISHABLE_KEY||!gym.store)
    return send(503,{error:'Welcome service offline.'});
  const read=path=>request(base+path,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:authorization},redirect:'error',signal:AbortSignal.timeout(8000)});
  const account=await read('/auth/v1/user');
  if(!account.ok)return send(401,{error:'Invalid session.'});
  const user=await account.json();
  if(!user.email_confirmed_at||!user.id||!user.email||/[\r\n<>;,]/.test(user.email))return send(403,{error:'Verify your email first.'});
  const result=await read('/rest/v1/club_members?select=member_number&user_id=eq.'+encodeURIComponent(user.id));
  if(!result.ok)return send(403,{error:'Profile unavailable.'});
  const [row]=await result.json();
  if(!Number.isSafeInteger(row?.member_number))return send(409,{error:'Finish registration first.'});
  if(!env.GMAIL_REFRESH_TOKEN||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return send(503,{error:'Club email is not configured.'});
  const number='KF-'+row.member_number;
  gym.store.enqueue('portal-welcome:'+user.id,'mail',{
    to:user.email,subject:'Welcome to Khushi Fitness Club · '+number,
    body:['Welcome to Khushi Fitness Club!','','Your roll number is '+number+'. Keep it handy when you visit the club.','','Sign in with your email and the password you chose to build your training schedule and track your progress. We will never ask for your password by email.','','See you on the third floor of Ozone Heights, Parkview City.','Khushi Fitness Club'].join('\n')
  });
  return send(202,{queued:true});
}
