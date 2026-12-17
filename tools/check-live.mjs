// Owner-run, signed-out check for a deployment you already own. The four requests
// never include credentials. Never follow redirects, execute JS or print remote data.
import {existsSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const usage = 'Use your own permanent Worker root, e.g. npm run check:live -- https://casualqr.YOUR-SUBDOMAIN.workers.dev';
function requireCheck(condition,message){
  if(!condition) throw Error(message);
}
function readConfig(){
  try {
    const filename=existsSync('wrangler.jsonc')?'wrangler.jsonc':'wrangler.example.jsonc';
    const {name}=JSON.parse(readFileSync(filename,'utf8'));
    const {version}=JSON.parse(readFileSync('package.json','utf8'));
    requireCheck(typeof name==='string' && typeof version==='string','Invalid configuration.');
    return {name,version};
  } catch {
    throw Error('Run from the CasualQR folder and check package.json and the Worker configuration.');
  }
}

function workerOrigin(input,name){
  const match=typeof input==='string' && /^https:\/\/([a-z0-9-]{1,63})\.([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.workers\.dev\/?$/i.exec(input);
  requireCheck(match && match[1].toLowerCase()===name && !/^your-(account|subdomain)$/i.test(match[2]),usage);
  return new URL(input).origin;
}

async function getText(response,maxBytes,label){
  const chunks=[];
  let size=0;
  try{
    for await (const bytes of response.body){
      size+=bytes.length;
      if(size>maxBytes) throw Error();
      chunks.push(bytes);
    }
    return Buffer.concat(chunks).toString('utf8');
  } catch {
    throw Error('Could not read a complete, expected-size '+label+' response. Check the deployment.');
  }
}

// Inject fetch for offline tests. The CLI supplies the host runtime's fetch.
export async function checkLive(input,fetchImpl,{name,version}=readConfig()){
  const origin=workerOrigin(input,name);
  async function request(path,expectedStatus,mime,opts={}){
    let res;
    try{
      res=await fetchImpl(origin+path,{
        method:'GET',credentials:'omit',redirect:'manual',cache:'no-store',
        signal:AbortSignal.timeout(12000),...opts
      });
    }catch{
      throw Error('Could not reach '+path+'. Check the Worker URL, deployment and internet connection.');
    }
    const type=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(res.status!==expectedStatus || !mime.includes(type)){
      await res.body?.cancel().catch(()=>{});
      if(res.status>=300 && res.status<400) throw Error(path+' returned a redirect. Use the permanent Worker URL directly.');
      if(path==='/api/read' && res.status===409) throw Error('The Worker API rejected the app version. Rebuild and deploy the matching release.');
      if(path==='/api/read' && res.ok) throw Error('The staff API accepted a signed-out request. Stop and review access before using real records.');
      throw Error('Unexpected response at '+path+' (HTTP '+res.status+'). Check the deployment and content type.');
    }
    return res;
  }
  const page=await getText(await request('/',200,['text/html']),128*1024,'page');
  requireCheck(/<title>[^<]*CasualQR/i.test(page) && /<link\b[^>]*\bhref=["']\/style\.css["']/i.test(page) &&
    /<script\b[^>]*\bsrc=["']\/app\.js["']/i.test(page),'The page does not match CasualQR. Verify the Worker and its assets.');
  const css=await getText(await request('/style.css',200,['text/css']),512*1024,'stylesheet');
  requireCheck(css.includes('@media') && css.includes('.brand'),'The expected CasualQR stylesheet is missing or incomplete.');
  const script=await getText(await request('/app.js',200,['text/javascript','application/javascript']),2*1024*1024,'browser script');
  requireCheck(script.includes('const BUILD_VERSION='+JSON.stringify(version)+';'),
    'The public browser build does not match package.json. Rebuild and deploy the matching release.');

  const denied=await request('/api/read',401,['application/json'],{
    method:'POST',body:'{}',
    headers:{'Origin':origin,'Content-Type':'application/json','X-CasualQR':'1','X-CasualQR-Version':version}
  });
  const rejection=await getText(denied,2048,'signed-out API');
  let payload;
  try{payload=JSON.parse(rejection)}catch{}
  requireCheck(payload && typeof payload.error==='string' && payload.error.length>0 && Object.keys(payload).length===1,
    'The signed-out API did not return the expected error. Check its response handling.');
  return version;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    requireCheck(process.argv.length===3,usage);
    const version=await checkLive(process.argv[2],globalThis.fetch);
    console.log('CasualQR '+version+' passed the public page, CSS, browser version and signed-out staff API checks (HTTP 401).');
    console.log('Still test all four logins, QR scanning, D1 writes, duplicate check-ins, orders, Excel and any Sheets connection with fictional records on real phones.');
  }catch(error){
    console.error(error.message);
    process.exitCode=1;
  }
}
