// Run only when the owner requests a temporary publicly reachable practice event.
// No .dev.vars, production secret, D1 binding or saved local database is loaded.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {createAppServer} from './serve.mjs';
import {quickOrigin,practiceEvent} from './mobile.mjs';
import {operatorPage} from './launch-card.mjs';

const loopback='127.0.0.1';
const event=practiceEvent();
let origin=null,child,card,timer,stopped=false;
const app=createAppServer(event.env,()=>origin,{temporary:true});
async function listen(server){
  server.listen(0,loopback);
  await once(server,'listening');
  return 'http://'+loopback+':'+server.address().port;
}
function stop(message='',code=0){
  if(stopped)return;
  stopped=true;
  if(message)console.error(message);
  process.exitCode=code;
  clearTimeout(timer);
  if(child&&child.exitCode===null&&child.signalCode===null&&!child.killed){
    child.kill();
    const closeTimer=setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL')},3000);
    closeTimer.unref();
  }
  for(const server of [card,app]){
    if(server){server.close();server.closeAllConnections()}
  }
  origin=null;
  event.env.DB.close();
  if(!code)console.log('Phone rehearsal stopped. Practice data discarded.');
}
process.once('SIGINT',()=>stop());
process.once('SIGTERM',()=>stop());

async function link(line){
  if(origin||stopped)return;
  const value=quickOrigin(line);
  if(!value)return;
  origin=value;
  clearTimeout(timer);
  card=operatorPage(origin,event.qr);
  const page=await listen(card);
  if(stopped)return;
  console.log('\nOpen this LOCAL page on this computer to scan both QR codes:\n'+page+'/');
  console.log('\nATTENDEE LINK  (share this one with testers)\n'+origin+'/?event='+event.qr);
  console.log('\nSTAFF SIGN-IN  (temporary logins below)\n'+origin+'/');
  console.log('Keep this terminal private. Do not share a screenshot.');
  event.ids.forEach((id,i)=>console.log(id+'    '+event.passwords[i]));
  console.log('\nThe tunnel can take a moment to connect. Try the first attendee on your phone.');
  console.log('Nadia Islam / 01700000048   |   Use fictional data only.');
  console.log('Press Ctrl+C to end the public rehearsal. Closing it removes all temporary records.');
}

try{
  const address=await listen(app);
  console.log('Opening a temporary public practice link. No real records or permanent credentials are loaded.');
  const env={};
  for(const [key,value] of Object.entries(process.env)){
    if(/^(?:PATH|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|TEMP|TMP|TMPDIR|SYSTEMROOT|WINDIR|PROGRAMDATA|LOCALAPPDATA|APPDATA|LANG|PATHEXT|COMSPEC|SSL_CERT_FILE|SSL_CERT_DIR)$/i.test(key))env[key]=value;
  }
  child=spawn('cloudflared',['tunnel','--url',address],{env,stdio:['ignore','pipe','pipe'],windowsHide:true,shell:false});
  child.once('error',err=>stop(err.code==='ENOENT'?
    'Install cloudflared from https://developers.cloudflare.com/tunnel/downloads/ and reopen your terminal. Check cloudflared --version.':
    'Could not run cloudflared. Verify its installation and permissions.',1));
  child.once('close',()=>stop('Cloudflare Tunnel stopped. Check connectivity and cloudflared --version, then restart npm run share.',1));
  for(const stream of [child.stdout,child.stderr]){
    const reader=createInterface({input:stream,crlfDelay:Infinity});
    reader.on('line',line=>link(line).catch(()=>stop('Could not open the local QR page. Restart the phone rehearsal.',1)));
  }
  timer=setTimeout(()=>stop('No Quick Tunnel URL received. Check your internet connection or use the permanent Worker setup in the guide.',1),90000);
}catch{
  stop('Could not start the rehearsal server. Check the installation and run npm run verify.',1);
}
