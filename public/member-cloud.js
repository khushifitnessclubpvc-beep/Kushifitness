import {createClient} from './supabase-client.js';

export async function connect(config){
  const client=createClient(config.url,config.key);
  const {data:{session},error}=await client.auth.getSession();
  if(error)throw error;
  const login=async email=>{
    const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+'/members'}});
    if(error)throw error;
  };
  const logout=()=>client.auth.signOut({scope:'local'});
  client.auth.onAuthStateChange((event,next)=>{
    if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&next?.user.id!==session?.user.id))location.replace('/members');
  });
  if(!session)return {login,logout};
  const {data:{user},error:invalid}=await client.auth.getUser();
  if(invalid||!user?.email)throw Error('Invalid session');
  const table=()=>client.from('club_members');
  const get=()=>table().select().eq('user_id',user.id).maybeSingle();
  let result=await get();
  if(!result.error&&!result.data){
    result=await table().insert({full_name:''}).select().single();
    if(result.error?.code==='23505')result=await get();
  }
  if(result.error||!result.data)throw Error('Profile unavailable');
  const row=result.data;
  let queue=Promise.resolve(),version=row.version;
  function write(profile){
    const {fullName,email,memberNumber,...state}=structuredClone(profile);
    queue=queue.then(async()=>{
      const {data,error}=await table().update({full_name:fullName,portal_state:state})
        .eq('user_id',user.id).eq('version',version).select('version').single();
      if(error||!data)throw Error('Save failed');
      version=data.version;
    });
    return queue;
  }
  return {login,logout,user,state:{...row.portal_state,fullName:row.full_name,email:user.email,memberNumber:'KF-'+row.member_number},write};
}
