(()=>{
  const get=id=>document.getElementById('dir-'+id);
  const modal=get('profile'),profile=modal.querySelector('article');
  const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const array=value=>Array.isArray(value)?value:[];
  function add(parent,tag,text){
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  }
  function group(title){
    const block=add(profile,'details','');
    add(block,'summary',title);
    return block;
  }
  async function read(path=''){
    const res=await previewRequest('/api/portal-members'+path);
    const result=await res.json();
    if(!res.ok)throw Error(result.error||'Member data unavailable.');
    return result;
  }
  let selected,rows=[];
  function display(row){
    profile.replaceChildren();
    add(profile,'h2',row.full_name||'New member');
    add(profile,'p','KF-'+row.member_number+' · '+row.email);
    add(profile,'p','Joined '+row.created_at.slice(0,10)+' · Updated '+row.updated_at.slice(0,10));
    const state=row.portal_state||{},visits=[...new Set(array(state.visits))].sort().reverse();
    const date=new Date(),clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Karachi'});
    const today=clock.format(date),previous=()=>date.setUTCDate(date.getUTCDate()-1);
    const dates=new Set(visits);
    if(!dates.has(today))previous();
    let streak=0;
    while(dates.has(clock.format(date))){streak++;previous()}
    const calories=items=>array(items).reduce((sum,f)=>sum+(Number(f?.kcal)||0),0);
    add(profile,'h3',visits.length+(visits.length===1?' visit · ':' visits · ')+streak+' day streak · '+calories(state.foods?.[today])+' kcal today');
    add(profile,'h3',state.settings?'Training & diet preferences':'Onboarding incomplete');
    const labels={days:'Training days',minutes:'Session minutes',gear:'Equipment',style:'Cuisine',avoid:'Foods to avoid',mealCount:'Meals per day',time:'Preferred time'};
    for(const [key,value] of Object.entries(state.settings||{})){
      const label=labels[key]||key[0]?.toUpperCase()+key.slice(1);
      add(profile,'p',label+' · '+(key==='days'?array(value).map(i=>days[i]).join(', '):value||'—'));
    }
    const week=group('Weekly workout & meal plan');
    if(!array(state.week).length)add(week,'p','No schedule yet.');
    array(state.week).forEach((day,i)=>{
      add(week,'h3',days[i]+' · '+(day?.focus||'Rest')+(day?.custom?' · Custom':''));
      if(day?.time)add(week,'p',day.time+' · '+day.minutes+' min');
      for(const exercise of array(day?.items))add(week,'p',array(exercise)[0]+' · '+exercise?.[1]+' × '+exercise?.[2]);
      for(const meal of array(day?.meals))add(week,'p',array(meal).join(' · '));
    });
    add(group('Attendance history'),'p',visits.join('  ·  ')||'No visits recorded.');
    const log=group('Daily calories & completed activities');
    const datesLogged=[...new Set([...Object.keys(state.foods||{}),...Object.keys(state.plans||{})])].sort().reverse();
    if(!datesLogged.length)add(log,'p','No activity recorded.');
    for(const d of datesLogged){
      const foods=state.foods?.[d];
      add(log,'h3',d+' · '+calories(foods)+' kcal');
      for(const item of array(foods))add(log,'p',item?.food+' · '+item?.kcal+' kcal');
      for(const [key,done] of Object.entries(state.plans?.[d]||{})){
        if(!done)continue;
        try{
          const [type,,item]=JSON.parse(key);
          add(log,'p','✓ '+type+' · '+array(item).join(' · '));
        }catch{ /* Ignore obsolete activity formats. */ }
      }
    }
  }
  async function openMember(id){
    selected=id;
    profile.textContent='Loading member…';
    modal.showModal();
    modal.scrollTop=0;
    try{const row=await read('/'+id);if(selected===id)display(row)}
    catch{if(selected===id)profile.textContent='Could not display this member. Refresh and try again.'}
  }
  modal.onclose=()=>{selected=null;profile.replaceChildren()};
  function filter(){
    const query=get('query').value.trim().toLowerCase();
    const matches=rows.filter(r=>('KF-'+r.member_number+' '+r.full_name+' '+r.email).toLowerCase().includes(query));
    get('status').textContent=matches.length+' of '+rows.length+' registered members';
    get('list').replaceChildren();
    for(const r of matches){
      const button=add(get('list'),'button','');
      for(const value of ['KF-'+r.member_number,r.full_name||'New member',r.email,'↗'])add(button,'span',value);
      button.onclick=()=>openMember(r.member_number);
    }
  }
  async function refresh(){
    get('refresh').disabled=get('query').disabled=true;
    get('status').textContent='Loading members…';
    try{rows=await read();filter()}
    catch(error){rows=[];get('list').replaceChildren();get('status').textContent=error.message}
    finally{get('refresh').disabled=get('query').disabled=false}
  }
  get('refresh').onclick=refresh;
  get('query').oninput=filter;
  refresh();
})();
