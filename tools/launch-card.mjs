// Local operator page, kept outside the tunnel. It never contains passwords.
import {createServer} from 'node:http';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {qr} from './qr-lib.mjs';
import {quickOrigin} from './mobile.mjs';

export function launchCard(origin,token){
  if(quickOrigin(origin)!==origin||!origin||!/^[0-9a-f]{48}$/.test(token))throw Error('Check the practice URL.');
  const encode=runInNewContext(qr+'\n'+readFileSync('src/qr-svg.js','utf8')+'\nqrsvg',{},{timeout:3000});
  const staff=origin+'/',attendee=staff+'?event='+token;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>CasualQR | Phone rehearsal</title>
  <style>
   *{box-sizing:border-box}body{margin:0;background:#f2f6f3;color:#183b34;font:16px/1.5 system-ui,sans-serif}
   main{max-width:950px;margin:auto;padding:32px 20px}header{display:flex;justify-content:space-between;align-items:center;gap:12px}
   header b{font-weight:750;font-size:23px;letter-spacing:-.04em}small{font-weight:650;padding:5px 12px;border-radius:20px;background:#e1ece7}
   h1,h2{line-height:1.14;letter-spacing:-.035em}h1{font-size:clamp(28px,5vw,42px);margin:30px 0 10px}h2{margin:0 0 9px;font-size:25px}
   p{margin:0 0 18px;color:#47665e}section{display:grid;grid-template-columns:1fr 1fr;gap:16px}article{border:1px solid #d6e1db;background:white;padding:23px;border-radius:18px}
   article:first-child{background:#183b34;color:white;border-color:#183b34}article:first-child p{color:#d7e4de}
   a{overflow-wrap:anywhere;color:#175448;display:block}article:first-child a{color:#daf69a}
   svg{width:min(100%,274px);height:auto;display:block;margin:14px auto;border-radius:10px;background:white}
   footer{margin-top:20px;padding:18px;background:#e3eed9;border-radius:12px}
   @media(max-width:660px){section{grid-template-columns:minmax(0,1fr)}main{padding:20px 13px}}
  </style></head><body><main><header><b>CasualQR</b><small>Temporary practice</small></header>
  <h1>Check in from your phone</h1><p>Scan either code using the phone camera. You can switch off Wi-Fi and use mobile data.</p>
  <section>
   <article><h2>Attendee check-in</h2><p>Share only this link with your testers. Use the sample names and phones.</p>
   <a href="${attendee}">${encode(attendee)}${attendee}</a></article>
   <article><h2>Staff sign-in</h2><p>Use your temporary ID and password from the private terminal. Keep them private.</p>
   <a href="${staff}">${encode(staff)}${staff}</a></article>
  </section>
  <footer><b>Practice only.</b> The initial event has five sample registrations. Refresh Attendance after submitting. Keep this computer awake. Ctrl+C ends the session. If you start another event, use its new Show QR link.</footer>
  </main></body></html>`;
}
export function operatorPage(origin,token){
  const html=launchCard(origin,token);
  const site=createServer((req,res)=>{
    if(req.headers.host!=='127.0.0.1:'+site.address().port||req.method!=='GET'||req.url!=='/'){
      res.writeHead(404);return res.end();
    }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
    res.end(html);
  });
  return site;
}
