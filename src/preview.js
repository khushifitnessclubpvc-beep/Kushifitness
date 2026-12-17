import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../public/signup.html',import.meta.url));
createServer((req,res)=>{
  if(req.method==='GET' && ['/', '/signup', '/signup/'].includes(req.url.split('?')[0])) {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(html);
  }
  res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');
}).listen(3100,'127.0.0.1',()=>console.log('Member signup preview: http://127.0.0.1:3100/signup'));
