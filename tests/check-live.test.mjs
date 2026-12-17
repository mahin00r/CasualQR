import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkLive} from '../tools/check-live.mjs';

// No network access. All responses are test doubles or local build assets.
const origin='https://casualqr.cq-offline-test.workers.dev';
const config={name:'casualqr',version:JSON.parse(readFileSync('package.json','utf8')).version};
function mock(overrides={}){
  const calls=[];
  const send=async(url,opts)=>{
    calls.push({url,opts});
    const path=new URL(url).pathname;
    const assets={'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript']};
    if(Object.hasOwn(overrides,path))return overrides[path]();
    if(path==='/api/read')return Response.json({error:'Sign in required.'},{status:401});
    const [file,type]=assets[path];
    return new Response(readFileSync('public/'+file),{headers:{'Content-Type':type+'; charset=utf-8'}});
  };
  return {send,calls};
}

test('Owner check verifies local public assets and a credential-free staff API request',async()=>{
  const {send,calls}=mock();
  assert.equal(await checkLive(origin+'/',send,config),config.version);
  assert.deepEqual(calls.map(c=>c.url),['/','/style.css','/app.js','/api/read'].map(path=>origin+path));
  for(const {opts} of calls){
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'manual');
    assert(!new Headers(opts.headers).has('cookie'));
    assert(!new Headers(opts.headers).has('authorization'));
  }
  const {opts}=calls[3];
  assert.equal(opts.method,'POST');
  assert.equal(opts.body,'{}');
  assert.deepEqual(opts.headers,{'Origin':origin,'Content-Type':'application/json','X-CasualQR':'1','X-CasualQR-Version':config.version});
});

test('Owner check rejects other domains, previews, credentials and check-in links before any request',async()=>{
  const {send,calls}=mock();
  for(const input of [
    '',undefined,'http://casualqr.example.workers.dev','https://casualqr.your-account.workers.dev',
    'https://example.trycloudflare.com','https://casualqr.example.workers.dev.evil.invalid',
    'https://preview-casualqr.example.workers.dev','https://other.example.workers.dev',
    'https://user:pw@casualqr.example.workers.dev',origin+':443',origin+'/?event=private',origin+'#private',
    origin+'/api/report',origin+'/../'
  ]){
    await assert.rejects(checkLive(input,send,config),/permanent Worker/);
  }
  assert.equal(calls.length,0);
});

test('Owner check stops at a redirect or unexpected page, CSS or build',async()=>{
  for(const [path,res,expected,count] of [
    ['/',()=>Response.redirect('https://example.invalid/'),/redirect/,1],
    ['/',()=>new Response('<title>Unexpected</title>',{headers:{'content-type':'text/html'}}),/page does not match/,1],
    ['/style.css',()=>new Response('missing',{headers:{'content-type':'text/css'}}),/stylesheet/,2],
    ['/app.js',()=>new Response('const BUILD_VERSION="old";',{headers:{'content-type':'application/javascript'}}),/package.json/,3]
  ]){
    const {send,calls}=mock({[path]:res});
    await assert.rejects(checkLive(origin,send,config),expected);
    assert.equal(calls.length,count);
  }
});

test('Owner check fails closed without logging API bodies, private values or network errors',async()=>{
  for(const [res,expected] of [
    [()=>Response.json({rows:['PRIVATE']}),/accepted a signed-out/],
    [()=>Response.json({error:'PRIVATE'},{status:409}),/rejected the app version/],
    [()=>Response.json({error:'PRIVATE',rows:[]},{status:401}),/expected error/],
    [()=>new Response('PRIVATE',{status:401}),/Unexpected response/],
    [()=>{throw Error('PRIVATE')},/Could not reach/]
  ]){
    const {send}=mock({'/api/read':res});
    await assert.rejects(checkLive(origin,send,config),e=>expected.test(e.message)&&!e.message.includes('PRIVATE'));
  }
});
