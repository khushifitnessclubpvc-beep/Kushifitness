import {createClient} from './supabase-client.js';

export const strongPassword=value=>value.length>=8&&/[A-Z]/.test(value)&&/[a-z]/.test(value)&&/[0-9]/.test(value)&&/[^a-zA-Z0-9\s]/.test(value);
export function deadline(session){
  const encoded=session.access_token.split('.')[1].replaceAll('-','+').replaceAll('_','/');
  const claims=JSON.parse(atob(encoded));
  const first=Math.min(...(claims.amr||[]).map(a=>a.timestamp*1000),Date.parse(session.user.last_sign_in_at)||Infinity);
  return Number.isFinite(first)?first+30*86400000:0;
}

function bind(client,mode,message){
  const el=id=>document.getElementById(id);
  const form=el('signin'),email=el('nickname'),pass=el('pass'),repeat=el('repeatPass');
  const submit=form.querySelector('button'),note=el('loginMessage');
  const redirect=location.origin+'/members';
  function change(next,msg=''){
    mode=next;
    const create=mode==='signup',reset=mode==='reset',forgot=mode==='forgot';
    email.disabled=email.hidden=form.querySelector('label').hidden=reset;
    pass.disabled=el('credentials').hidden=forgot;
    pass.autocomplete=create||reset?'new-password':'current-password';
    el('passLabel').textContent=reset?'New password':'Password';
    repeat.disabled=el('confirmWrap').hidden=!(create||reset);
    pass.value=repeat.value='';
    el('accountActions').hidden=false;
    el('switchMode').textContent=mode==='login'?'Create account':'Back to sign in';
    el('forgot').hidden=mode!=='login';
    el('resend').hidden=!create;
    submit.textContent={login:'Sign in ↗',signup:'Create account ↗',forgot:'Send reset link ↗',reset:'Save new password ↗'}[mode];
    note.textContent=msg;
  }
  el('switchMode').onclick=async()=>{
    if(mode==='reset')await client.auth.signOut({scope:'local'});
    change(mode==='login'?'signup':'login');
  };
  el('forgot').onclick=()=>change('forgot','Enter your email to set a new password.');
  el('resend').onclick=()=>{if(email.reportValidity())run('resend')};
  form.onsubmit=e=>{e.preventDefault();run(mode)};
  async function run(action){
    if(submit.disabled)return;
    const address=email.value.trim(),password=pass.value;
    if(action==='signup'||action==='reset'){
      if(!strongPassword(password)){note.textContent=el('rules').textContent;pass.focus();return}
      if(password!==repeat.value){note.textContent='Passwords do not match.';repeat.focus();return}
    }
    const controls=[submit,...el('accountActions').querySelectorAll('button')];
    controls.forEach(b=>b.disabled=true);
    note.textContent='Please wait…';
    try{
      const auth=client.auth;
      if(action==='login'){
        const {error}=await auth.signInWithPassword({email:address,password});
        if(error)throw error;
        location.replace('/members');return;
      }
      if(action==='reset'){
        const {error}=await auth.updateUser({password});
        if(error)throw error;
        await auth.signOut({scope:'local'});
        change('login','Password updated. Sign in with your new password.');return;
      }
      if(action==='forgot'){
        const {error}=await auth.resetPasswordForEmail(address,{redirectTo:redirect});
        if(error)throw error;
        change('login','If an account exists, check your inbox for a password reset link.');return;
      }
      const options={emailRedirectTo:redirect};
      const {data,error}=action==='resend'?await auth.resend({type:'signup',email:address,options}):await auth.signUp({email:address,password,options});
      if(error)throw error;
      if(data?.session)await auth.signOut({scope:'local'});
      change('login','Check your inbox to verify your email, then sign in here. Already registered? Use your password or reset it.');
    }catch(error){
      note.textContent=error.status===429?'Too many attempts. Please wait before trying again.':
        error.code==='email_not_confirmed'?'Verify your email first. Choose Create account to resend the link.':
        action==='login'?'Check your email and password, or use Forgot password.':
        action==='reset'?'Could not update your password. Request a fresh reset link.':
        'Could not send the email. Please contact the club or try again later.';
    }finally{controls.forEach(b=>b.disabled=false)}
  }
  change(mode,message);
}

export async function connect(config){
  const callback=new URLSearchParams(location.hash.slice(1));
  const client=createClient(config.url,config.key);
  const {data:{session},error}=await client.auth.getSession();
  const logout=()=>client.auth.signOut({scope:'local'});
  const screen=(mode='login',message='')=>({bind:()=>bind(client,mode,message),logout});
  if(error||!session)return screen('login',error||callback.has('error')?'The link expired. Request a new one.':'');
  if(callback.get('type')==='recovery')return screen('reset','Choose a new password.');
  const expires=deadline(session);
  async function expired(){
    await logout();
    return screen('login','Your 30 days are up. Please sign in again.');
  }
  if(Date.now()>=expires)return expired();
  const {data:{user},error:invalid}=await client.auth.getUser();
  if(invalid||!user?.email_confirmed_at){await logout();return screen('login','Please verify your email and sign in.')}
  const table=()=>client.from('club_members');
  const get=()=>table().select().eq('user_id',user.id).maybeSingle();
  let result=await get();
  if(!result.error&&!result.data){
    result=await table().insert({full_name:''}).select().single();
    if(result.error?.code==='23505')result=await get();
  }
  if(result.error||!result.data)throw Error('Profile unavailable');
  const row=result.data;
  const welcome=fetch('/api/member-welcome',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},redirect:'error',signal:AbortSignal.timeout(10000)}).catch(()=>null);
  if(callback.get('type')==='signup'){
    const response=await welcome;
    await logout();
    return screen('login','Email verified. Your roll number is KF-'+row.member_number+'. '+(response?.ok?'':'Welcome email unavailable. ')+'Sign in with your password.');
  }
  client.auth.onAuthStateChange((event,next)=>{
    if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&next?.user.id!==user.id))location.replace('/members');
  });
  const check=()=>{if(Date.now()>=expires){document.getElementById('portal').hidden=true;location.replace('/members')}};
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  function schedule(){
    const left=expires-Date.now();
    if(left<=0)return check();
    setTimeout(schedule,Math.min(left,86400000));
  }
  schedule();
  let queue=Promise.resolve(),version=row.version;
  function write(profile){
    const {fullName,email,memberNumber,...state}=structuredClone(profile);
    queue=queue.then(async()=>{
      if(Date.now()>=expires)throw Error('Session expired');
      const {data,error}=await table().update({full_name:fullName,portal_state:state})
        .eq('user_id',user.id).eq('version',version).select('version').single();
      if(error||!data)throw Error('Save failed');
      version=data.version;
    });
    return queue;
  }
  return {logout,user,state:{...row.portal_state,fullName:row.full_name,email:user.email,memberNumber:'KF-'+row.member_number},write};
}
