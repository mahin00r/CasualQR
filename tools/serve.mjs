// The only local HTTP adapter. Callers provide a fixed trusted origin or
// the one HTTPS URL issued for the lifetime of a practice tunnel.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.js';

const assets={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],
  '/style.css':['style.css','text/css'],'/license.txt':['license.txt','text/plain'],
  '/favicon.svg':['favicon.svg','image/svg+xml'],'/icon-192.png':['icon-192.png','image/png']};
export function createAppServer(env,getOrigin,{temporary=false}={}){
  const headers={};
  for(const line of readFileSync('public/_headers','utf8').split(/\r?\n/)){
    const colon=line.indexOf(':');
    if(colon>0&&line.startsWith(' '))headers[line.slice(0,colon).trim()]=line.slice(colon+1).trim();
  }
  const server=createServer(async(req,res)=>{
    function fail(code){
      res.writeHead(code,{'Cache-Control':'no-store','Content-Type':'application/json'});
      res.end(JSON.stringify({error:code===503?'Practice link is starting. Try again in a moment.':'Request unavailable.'}));
    }
    try{
      const origin=getOrigin();
      if(!origin)return fail(503);
      const expected=new URL(origin);
      // cloudflared normally forwards the external Host. Some versions
      // replace it with the dialed loopback address. Neither chooses origin.
      const local='127.0.0.1:'+server.address().port;
      if(req.headers.host!==expected.host&&!(temporary&&req.headers.host===local))return fail(400);
      if(!/^\/(?![\\/])/.test(req.url)||req.url.includes('\\'))return fail(400);
      const url=new URL(req.url,origin);
      if(url.origin!==origin||url.username||url.password)return fail(400);
      if(Object.hasOwn(assets,url.pathname)){
        if(!['GET','HEAD'].includes(req.method))return fail(405);
        const [name,type]=assets[url.pathname];
        const asset=readFileSync('public/'+name);
        res.writeHead(200,{...headers,'Content-Type':type==='image/png'?type:type+'; charset=utf-8'});
        return res.end(req.method==='HEAD'?undefined:asset);
      }
      // The Worker also answers the short event address under /j/.
      if(!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/j/'))return fail(404);
      if(temporary&&url.pathname==='/api/report')return fail(403);
      const chunks=[];let length=0;
      for await(const part of req){
        length+=part.length;
        if(length>160000)return fail(413);
        chunks.push(part);
      }
      const apiHeaders=new Headers();
      for(const name of ['origin','content-type','cookie','x-casualqr','x-casualqr-version','authorization']){
        const value=req.headers[name];
        if(typeof value==='string')apiHeaders.set(name,value);
      }
      if(temporary&&req.headers['cf-connecting-ip'])apiHeaders.set('cf-connecting-ip',req.headers['cf-connecting-ip']);
      const request=new Request(url,{method:req.method,headers:apiHeaders,body:length?Buffer.concat(chunks):undefined});
      const response=await worker.fetch(request,env);
      const bytes=Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(bytes);
    }catch{if(!res.headersSent)fail(500);else res.destroy()}
  });
  return server;
}
