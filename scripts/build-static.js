import {mkdirSync,cpSync,readdirSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
for(const file of readdirSync('public',{recursive:true})){
  if(!/\.(css|js|webp|woff2|svg|jpg|png|txt)$/.test(file)||file==='portal-admin.js')continue;
  cpSync('public/'+file,'dist/'+file);
}
