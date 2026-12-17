export async function readPortal(env,number,send,request=fetch){
  const url=env.SUPABASE_URL?.trim(),key=env.SUPABASE_SECRET_KEY?.trim();
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)||!key?.startsWith('sb_secret_'))
    return send(503,{error:'Staff access needs a Supabase server key.'});
  const endpoint=new URL('/rest/v1/club_members',url);
  endpoint.searchParams.set('select','member_number,full_name,email,created_at,updated_at'+(number?',portal_state':''));
  endpoint.searchParams.set('order','member_number.asc');
  if(number)endpoint.searchParams.set('member_number','eq.'+number);
  endpoint.searchParams.set('limit',number?'1':'250');
  const members=[];
  try{
    while(true){
      endpoint.searchParams.set('offset',members.length);
      const response=await request(endpoint.href,{headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error();
      const rows=await response.json();
      if(!Array.isArray(rows))throw Error();
      if(number)return rows.length?send(200,rows[0]):send(404,{error:'Member not found.'});
      if(!rows.length)return send(200,members);
      members.push(...rows);
    }
  }catch{return send(502,{error:'Could not read member records. Check Supabase access.'});}
}
