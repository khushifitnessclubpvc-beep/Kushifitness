const menu = document.querySelector('.hamburger');
const nav = document.querySelector('nav');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('open', open);
  document.querySelector('main').inert = open;
  document.querySelector('footer').inert = open;
  menu.textContent = open ? 'Khushi Fitness   ×' : 'Khushi Fitness';
}
matchMedia('(max-width:800px)').addEventListener('change',()=>toggleMenu(false));
menu.addEventListener('click', () => toggleMenu(!nav.classList.contains('open')));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});

if(document.querySelector('.stage')) {
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const stage = document.querySelector('.stage');
const hero = stage.querySelector('.hero');
const headline = document.querySelector('.headline');
let frame;
function updatePhoto() {
  frame = null;
  if (motion.matches) {
    stage.removeAttribute('style');
    return;
  }
  const top = stage.getBoundingClientRect().top;
  const start = headline.offsetTop + headline.offsetHeight;
  const offset = Math.min(1, Math.max(0, top / start));
  const scale = offset * offset * (3 - 2 * offset);
  stage.style.setProperty('--shrink', Math.max(0, top - 12) + 'px');
  stage.style.setProperty('--inset', 'calc(var(--gutter) * ' + scale + ')');
  stage.style.setProperty('--curve', 'calc(var(--radius) * ' + scale + ')');
}
function schedulePhoto() {
  if (!frame) frame = requestAnimationFrame(updatePhoto);
}
updatePhoto();
window.addEventListener('scroll', schedulePhoto, {passive:true});
window.addEventListener('resize', schedulePhoto);
motion.addEventListener('change', schedulePhoto);
document.fonts.ready.then(schedulePhoto);

const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    if (!motion.matches) entry.target.animate(
      [{transform:'translateY(36px)',opacity:.35},{transform:'none',opacity:1}],
      {duration:650,easing:'cubic-bezier(.18,.75,.2,1)'}
    );
    observer.unobserve(entry.target);
  }
});
document.querySelectorAll('.reveal').forEach(section => observer.observe(section));

const cardio = [
  ['studio-5','Cardio floor'],['studio-0','Treadmill console'],['studio-1','Spin bikes'],
  ['studio-2','Cross trainer'],['studio-3','Pedals'],['studio-4','Running decks'],
  ['studio-9','Treadmills'],['club-4','Cycling area']
];
const strength = [
  ['studio-7','Dumbbell curls'],['club-8','Free weights'],['club-5','Cable stations'],
  ['club-7','Lifting area'],['session-1','Goblet squats'],['club-1','Incline bench'],
  ['club-0','Machine training'],['club-2','Strength floor']
];
const hiit = [
  ['studio-6','Mountain climbers'],['session-2','High knees'],['studio-8','Open training space'],
  ['session-3','Jumping jacks'],['club-6','Step platform'],['club-3','Sprint intervals']
];
const club = [hiit[2],cardio[6],strength[1],...cardio.slice(0,6),cardio[7],
  strength[2],strength[3],strength[5],strength[6],strength[7],hiit[4],hiit[5]];
const galleries = {
  cardio, strength, hiit, club, training:[...cardio,...strength,...hiit],
  floor:[cardio[6],...cardio.filter((_,i)=>i!==6)],
  weights:[strength[1],strength[3],strength[5],strength[2],strength[7],strength[6]],
  space:[hiit[2],hiit[4],hiit[0],hiit[1],hiit[3],hiit[5]]
};
const names = {training:'All training photos',club:'Inside the club',cardio:'Cardio training',strength:'Strength training',hiit:'HIIT workouts',space:'Open training space',floor:'Cardio floor',weights:'Free weights'};
const viewer = document.querySelector('#viewer');
const photos = document.querySelector('#photos');
const peek = document.querySelector('#peek');
const zoom = document.querySelector('#zoom');
let timer, current;
function hidePreview(){
  clearTimeout(timer);
  peek.hidden = true;
}
function showPhoto(index){
  hidePreview();
  const tiles = photos.children;
  current = (index + tiles.length) % tiles.length;
  const source = tiles[current].querySelector('img');
  zoom.querySelector('img').replaceWith(source.cloneNode());
  zoom.querySelector('span').textContent = source.alt + ' · ' + (current+1) + ' / ' + tiles.length;
  if(!zoom.open) zoom.showModal();
}
zoom.querySelector('.close').onclick = () => zoom.close();
zoom.querySelector('.photo-bar button').onclick = () => showPhoto(current-1);
zoom.querySelector('.photo-bar button:last-child').onclick = () => showPhoto(current+1);
zoom.onkeydown = e => {
  if(e.key==='ArrowLeft') showPhoto(current-1);
  if(e.key==='ArrowRight') showPhoto(current+1);
};
zoom.onclick = e => {if(e.target===zoom || e.target.tagName==='IMG') zoom.close()};
viewer.addEventListener('scroll',hidePreview);
viewer.addEventListener('close',hidePreview);
viewer.addEventListener('keydown',e=>{
  if(e.key==='Escape' && !peek.hidden){e.preventDefault();hidePreview()}
});
viewer.querySelector('.close').onclick = () => viewer.close();
document.querySelectorAll('[data-gallery]').forEach(button => {
  button.onclick = () => {
    const group = button.dataset.gallery;
    document.querySelector('#activities').hidden = group !== 'space';
    document.querySelector('#grid-title').textContent = names[group];
    photos.replaceChildren(...galleries[group].map(([file,label],i) => {
      const figure = document.createElement('figure');
      const img = new Image();
      img.src = '/' + file + '.webp';
      img.alt = label;
      img.className = file;

      const caption = document.createElement('figcaption');
      caption.textContent = label;
      const open = document.createElement('button');
      open.setAttribute('aria-label','View full photo of '+label);
      open.onclick = () => showPhoto(i);
      open.onpointerenter = e => {
        if(e.pointerType!=='mouse' || !matchMedia('(hover:hover)').matches) return;
        hidePreview();
        timer = setTimeout(()=>{
          if(!viewer.open || zoom.open || !open.matches(':hover')) return;
          peek.querySelector('img').replaceWith(img.cloneNode());
          peek.hidden = false;
        },550);
      };
      open.onpointerleave = hidePreview;
      figure.append(img,caption,open);
      if(!motion.matches) figure.animate([{opacity:0,transform:'translateY(20px)'},{opacity:1,transform:'none'}],{duration:350,delay:i*35,fill:'backwards'});
      return figure;
    }));
    viewer.showModal();
    viewer.scrollTop = 0;
  };
});
const arrivals = new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(!isIntersecting) continue;
    if(!motion.matches) target.animate([
      {translate:target.dataset.from+' 24px',opacity:0},
      {translate:'0 0',opacity:1}
    ],{duration:720,easing:'cubic-bezier(.18,.75,.25,1)'});
    arrivals.unobserve(target);
  }
});
document.querySelectorAll('.training-card,.club-grid button').forEach((el,i)=>{
  el.dataset.from = i%2?'14%':'-14%';
  arrivals.observe(el);
});
}

const entrances = new IntersectionObserver(entries=>{
  for(const entry of entries){
    if(!entry.isIntersecting) continue;
    entry.target.classList.add('in-view');
    entrances.unobserve(entry.target);
  }
});
document.querySelectorAll('.motion-block').forEach(el=>entrances.observe(el));
const inquiry=document.querySelector('#inquiry');
if(inquiry){
  const steps=[...inquiry.querySelectorAll('.choice-step, label')];
  const [back,send]=inquiry.querySelectorAll('.wizard-actions button');
  const date=inquiry.querySelector('input[type=date]');
  date.min=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Karachi'}).format(new Date());
  const answers=[new URLSearchParams(location.search).get('session'),''];
  let step=0;
  function showStep(n){
    step=n;
    steps.forEach((el,i)=>el.hidden=i!==n);
    date.disabled=n!==2;
    back.hidden=n===0;
    send.hidden=n!==2;
    inquiry.querySelector('.progress-label').textContent='Step '+(n+1)+' of 3';
    inquiry.querySelector('progress').value=n+1;
    const active=steps[n].querySelector('[aria-pressed=true],input') || steps[n].querySelector('button');
    active.focus({preventScroll:true});
  }
  steps.slice(0,2).forEach((group,i)=>{
    const options=group.querySelectorAll('button');
    options.forEach(button=>{
      button.setAttribute('aria-pressed',String(button.textContent===answers[i]));
      button.onclick=()=>{
        answers[i]=button.textContent;
        options.forEach(option=>option.setAttribute('aria-pressed',String(option===button)));
        showStep(i+1);
      };
    });
  });
  back.onclick=()=>showStep(step-1);
  inquiry.onsubmit=e=>{if(step!==2)e.preventDefault()};
  inquiry.addEventListener('formdata',event=>{
    event.formData.set('text',['Hi Khushi Fitness! I would like to plan my first visit.','Session: '+answers[0],'Gender: '+answers[1],'Preferred date: '+date.value].join('\n'));
  });
}
if(document.querySelector('#plans')){
const plans = document.querySelector('#plans');
document.querySelector('#member').onclick = () => plans.showModal();
plans.querySelector('button').onclick = () => plans.close();
plans.onclick = e => {if(e.target===plans) plans.close()};
}

const readStory=document.querySelector('#read-story');
if(readStory){
  const card=document.querySelector('.founder-card');
  const back=document.querySelector('#founder-story');
  function turnCard(show){
    card.classList.toggle('flipped',show);
    readStory.setAttribute('aria-expanded',String(show));
    readStory.textContent=show?'Show portrait':'Read his story';
    card.querySelector('.portrait').inert=show;
    back.inert=!show;
    if(show){
      back.tabIndex=-1;
      back.focus({preventScroll:true});
      card.scrollIntoView({block:'nearest'});
    }else readStory.focus({preventScroll:true});
  }
  readStory.onclick=()=>turnCard(!card.classList.contains('flipped'));
  document.querySelector('#return-portrait').onclick=()=>turnCard(false);
  card.onkeydown=e=>{if(e.key==='Escape') turnCard(false)};
}
const trainCard=document.querySelector('.train-card');
if(trainCard){
  function riseCard(){
    const distance=trainCard.offsetTop-scrollY;
    const progress=Math.max(0,Math.min(1,(innerHeight-distance)/Math.min(420,innerHeight*.65)));
    trainCard.style.setProperty('--remaining',1-progress);
  }
  riseCard();
  addEventListener('scroll',riseCard,{passive:true});
  addEventListener('resize',riseCard);
}



// Standalone pictures toggle on touch or keyboard. Gallery buttons keep their own preview.
const standalonePhotos = document.querySelectorAll('.hero, .portrait, .visit > img');
function lightPhoto(target){
  for(const photo of standalonePhotos){
    const frame=photo.matches('img')?photo.parentElement:photo;
    const lit=photo===target&&!frame.classList.contains('photo-lit');
    frame.classList.toggle('photo-lit',lit);
    photo.setAttribute('aria-pressed',String(lit));
  }
}
for(const photo of standalonePhotos){
  photo.tabIndex=0;
  photo.setAttribute('role','button');
  photo.setAttribute('aria-pressed','false');
  photo.setAttribute('aria-label','Toggle color for '+(photo.alt||photo.querySelector('img').alt));
  photo.addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();lightPhoto(photo)}
  });
}
document.addEventListener('click',event=>lightPhoto(event.target.closest('.hero,.portrait,.visit > img')));
document.addEventListener('keydown',event=>{if(event.key==='Escape')lightPhoto(null)});
