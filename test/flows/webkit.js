// Runs the app in WebKit, the browser engine iPhones use, with real presses and typing.
// Needs Linux with: apt install webkit2gtk-driver xvfb
import {serve} from '../dev-server.js';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const shots = new URL('./shots/', import.meta.url);
export async function wk({fill=true,mobile=true,port=4600+Math.floor(Math.random()*300),disp=':'+(90+Math.floor(Math.random()*100))}={}){
 const s=await serve(0,fill);
 const X=spawn('Xvfb',[disp,'-screen','0','500x900x24'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,700));
 const D=spawn('WebKitWebDriver',['--port='+port],{env:{...process.env,DISPLAY:disp,GDK_BACKEND:'x11',WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS:'1',WEBKIT_DISABLE_COMPOSITING_MODE:'1',LIBGL_ALWAYS_SOFTWARE:'1',no_proxy:'*',http_proxy:'',https_proxy:'',HTTP_PROXY:'',HTTPS_PROXY:''},stdio:'ignore'});await new Promise(r=>setTimeout(r,700));
 const c=async(m,p,b)=>{const r=await fetch(`http://127.0.0.1:${port}${p}`,{method:m,body:b?JSON.stringify(b):undefined});const j=await r.json();if(j.value?.error)throw Error(j.value.error+': '+j.value.message);return j.value};
 const ses=await c('POST','/session',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary:'/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser',args:['--automation']}}}});
 const S='/session/'+ses.sessionId,w=ms=>new Promise(r=>setTimeout(r,ms));
 await c('POST',S+'/window/rect',{width:390,height:844}).catch(()=>{});
 const js=(f,...a)=>c('POST',S+'/execute/sync',{script:`return (${f}).apply(null,arguments)`,args:a});
 const h={s,w,js,c,S,
  open:u=>c('POST',S+'/url',{url:u}),
  // Scrolls a list to the button first, as a person would: the driver won't press one that's cut off at the edge.
  el:async t=>js(t=>{const sc=document.querySelector('#layer .sheet')??document;const e=[...sc.querySelectorAll('button,a')].find(e=>(e.getAttribute('aria-label')||e.textContent).trim().startsWith(t));if(!e)throw Error('no '+t);e.scrollIntoView({block:'nearest'});return e},t),
  tap:async t=>{const e=await h.el(t);await c('POST',S+`/element/${Object.values(e)[0]}/click`,{});await w(150)},
  type:async(id,v)=>{const e=await js(i=>{const e=document.getElementById(i);e.scrollIntoView({block:'nearest'});return e},id);await c('POST',S+`/element/${Object.values(e)[0]}/value`,{text:v})},
  go:async x=>{await js(x=>{location.hash='#/'+x},x);await w(200)},
  text:()=>js(()=>(document.querySelector('#layer .sheet')??document.querySelector('#app')).innerText.replace(/\n+/g,' | ')),
  shot:async n=>{fs.mkdirSync(shots,{recursive:true});fs.writeFileSync(new URL(n+'.png',shots),Buffer.from(await c('GET',S+'/screenshot'),'base64'))},
  row:t=>s.sheet.post().data[t],
  connect:async()=>{await h.open(s.url);await w(600);await js(()=>{window.E=[];addEventListener('error',e=>E.push(e.message+' '+e.filename+':'+e.lineno));addEventListener('unhandledrejection',e=>E.push('R '+e.reason))});await h.type('f-address',s.url+'exec');await h.type('f-key',s.sheet.key);await h.tap('Connect');await w(900)},
  end:async()=>{await c('DELETE',S).catch(()=>{});D.kill();X.kill();s.server.closeAllConnections();s.server.close()}};
 return h}
