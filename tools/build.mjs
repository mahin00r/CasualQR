import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {checkPublic} from './assets.mjs';
import {Script} from 'node:vm';
import {crc32,deflateSync} from 'node:zlib';
const pkg=JSON.parse(read('package.json','utf8'));
mkdirSync('public',{recursive:true});
checkPublic(false);
write('public/.assetsignore','/*\n!/index.html\n!/app.js\n!/style.css\n!/license.txt\n!/_headers\n!/favicon.svg\n!/icon-192.png\n');

// Site logo for the browser tab and the phone home screen: the lime tile with the QR mark,
// drawn here so the project needs no image files or packages.
const LIME=[195,245,117],INK=[32,35,34];
// The mark on a 24-unit grid: three corner squares, one small square and three short strokes.
const SQUARES=[[3,3,10,10],[14,3,21,10],[3,14,10,21],[14,14,17,17]];
const STROKES=[[21,14,21,17],[14,21,17,21],[20,21,21,21],[20,20,20,21]];
const mark='M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v3M14 21h3M21 21h-1v-1';
const logoSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#c3f575"/>'+
  '<path transform="translate(12 12)" fill="none" stroke="#202322" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="'+mark+'"/></svg>';
function logoPng(size){
  const unit=size/48,half=1.1,raw=Buffer.alloc((size*3+1)*size);
  // Inside any stroke of the mark? Coordinates are in the 24-unit grid, offset by 12.
  const near=(x,y,x1,y1,x2,y2)=>x>=Math.min(x1,x2)-half&&x<=Math.max(x1,x2)+half&&y>=Math.min(y1,y2)-half&&y<=Math.max(y1,y2)+half;
  const ink=(x,y)=>STROKES.some(s=>near(x,y,...s))||SQUARES.some(([x1,y1,x2,y2])=>
    near(x,y,x1,y1,x2,y1)||near(x,y,x1,y2,x2,y2)||near(x,y,x1,y1,x1,y2)||near(x,y,x2,y1,x2,y2));
  for(let py=0;py<size;py++){
    const line=py*(size*3+1);
    for(let px=0;px<size;px++){
      const [r,g,b]=ink((px+.5)/unit-12,(py+.5)/unit-12)?INK:LIME;
      raw[line+1+px*3]=r;raw[line+2+px*3]=g;raw[line+3+px*3]=b;
    }
  }
  const chunk=(type,body)=>{
    const head=Buffer.alloc(4),tail=Buffer.alloc(4),data=Buffer.concat([Buffer.from(type,'latin1'),body]);
    head.writeUInt32BE(body.length);tail.writeUInt32BE(crc32(data));
    return Buffer.concat([head,data,tail]);
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
write('public/favicon.svg',logoSvg);
write('public/icon-192.png',logoPng(192));
const src=f=>read('src/'+f,'utf8');
import {qr} from './qr-lib.mjs';
const js=['"use strict";','const BUILD_VERSION='+JSON.stringify(pkg.version)+';',qr,src('validation.js').replace(/^export .*$/m,''),...['qr-svg','client','csv','xlsx-reader','roster','excel','actions','live'].map(n=>src(n+'.js'))].join('\n;\n');
new Script(js);
write('src/version.js','export const VERSION='+JSON.stringify(pkg.version)+';\n');
write('public/index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>CasualQR | Event check-in</title><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png"><meta name="theme-color" content="#c3f575"><link rel="stylesheet" href="/style.css"><script defer src="/app.js"></script></head><body><div id="app"></div><dialog id="modal"></dialog><div id="toast" role="status" hidden></div><noscript>Enable JavaScript for event check-in.</noscript></body></html>');
write('public/app.js',js);
write('public/style.css',src('style.css'));
write('public/license.txt',read('THIRD-PARTY.txt'));
write('public/_headers',`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Strict-Transport-Security: max-age=31536000
  Cache-Control: no-store
  Content-Security-Policy: default-src 'self'; script-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
`);
console.log('Built CasualQR '+pkg.version+' in public/.');
