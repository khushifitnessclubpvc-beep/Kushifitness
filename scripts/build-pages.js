import {mkdirSync,readFileSync,writeFileSync,cpSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
const out=process.argv[2];
if(!out)throw Error('Supply an empty preview directory');
mkdirSync(out,{recursive:true});
if(readdirSync(out).length)throw Error('Use an empty folder');
const routes={'khushi-home':'index',dashboard:'admin',members:'members',manage:'manage',attendance:'attendance',about:'about',contact:'contact'};
const put=(file,content)=>writeFileSync(join(out,file),content);
const sample={agent_1_report:'Peak Time: 18:00',agent_2_report:'Illustrative data only. No club finances are connected.',agent_3_report:'Review check-ins and class bookings.',agent_4_report:'AI reports are locked.',kpi:{margin:0}};
const people=['Sample Ayesha','Sample Ali'].map((full_name,i)=>({full_name,email:'demo'+i+'@example.org',member_number:10001+i,created_at:'2026-12-01',updated_at:'2026-12-18',portal_state:{settings:{goal:'Strength',days:[0,2,4],minutes:45},week:[{focus:'Upper body',items:[['Bench press',3,10]],meals:[['Lunch','Chicken pulao']]}],visits:['2026-12-17'],foods:{'2026-12-17':[{food:'Egg',kcal:75}]}}}));
put('sample.js',`async function previewRequest(url,options={}){
 if(options.method&&options.method!=='GET')return Response.json({error:'Read-only demo. No changes were saved.'},{status:403});
 const members=${JSON.stringify(people)};
 if(url==='/api/dashboard-data')return Response.json(${JSON.stringify(sample)});
 if(url==='/api/portal-members')return Response.json(members);
 if(url.startsWith('/api/portal-members/'))return Response.json(members.find(p=>url.endsWith('/'+p.member_number)));
 return Response.json([]);
}`);
for(const [source,name] of Object.entries(routes)){
 let s=readFileSync('public/'+source+'.html','utf8')
 .replace(/href="\/(home|admin|manage|attendance|signup|members|about|contact)(?=["?#])/g,(_,route)=>'href="'+({home:'index',signup:'members'}[route]||route)+'.html')
 .replaceAll('href="/api/members"','href="admin.html"').replaceAll('<a href="/api/jobs" target="_blank">Notification status ↗</a>','<span>Notifications disabled in demo</span>')
 .replace(/(src|href)="\/(?!\/)/g,'$1="');
 if(['admin','manage','attendance'].includes(name)){
 s=s.replace('</head>','<script src="sample.js"></script></head>').replaceAll('fetch(','previewRequest(')
 .replace(/<body([^>]*)>/,'<body$1><aside style="background:#ff591c;color:#111;text-align:center;padding:12px;font:600 15px system-ui">Read-only demo · Sample records only · Do not enter personal data</aside>')
 .replaceAll('"CONNECTED"','"DEMO"').replace(/<form\b/g,'<form onsubmit="return false"');
 }
 if(name==='members')s=s.replace('Demo profile name','Demo nickname · Use sample details only');
 put(name+'.html',s);
}
for(const file of readdirSync('public')){
 if(/\.(webp|jpg|png|woff2|svg|txt)$/.test(file)||['icons.js','hero-icons'].includes(file))cpSync('public/'+file,join(out,file),{recursive:true});
 if(/\.css$/.test(file))put(file,readFileSync('public/'+file,'utf8').replace(/url\((['"]?)\//g,'url($1').replaceAll('src="/','src="'));
}
put('home.js',readFileSync('public/home.js','utf8').replace("img.src = '/' + file","img.src = file"));
put('portal-admin.js',readFileSync('public/portal-admin.js','utf8').replaceAll('fetch(','previewRequest('));
put('members.js',readFileSync('public/members.js','utf8').replace("location.replace('/members')","location.replace('members.html')").replace(/const config=await .*member-config.*;/,"const config={mode:'demo'};").replace(/}else if\(config.mode==='supabase'\)[\s\S]*?}else throw Error\('Invalid configuration'\);/,'}').replaceAll('localStorage','sessionStorage'));
put('.nojekyll','');
