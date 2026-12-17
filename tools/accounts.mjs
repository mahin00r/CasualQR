// Run only from a private terminal. Credentials are shown once. No web upload here.
import { generate } from './credentials.mjs';
import { existsSync,writeFileSync } from 'node:fs';
const env=process.argv[2];
if(!['local','production'].includes(env))throw Error('Choose local or production.');
const file=env==='local'?'.dev.vars':'.secrets.production.json';
if(existsSync(file)&&!process.argv.includes('--rotate'))throw Error('Already configured. Use --rotate only to intentionally replace all four passwords.');
const {ids,passwords,STAFF}=generate();
writeFileSync(file,env==='local'?'STAFF='+STAFF+'\n':JSON.stringify({STAFF})+'\n',{mode:0o600,flag:process.argv.includes('--rotate')?'w':'wx'});
console.log('CasualQR '+env+' only. Save privately now in your password manager. Never paste this output into chat.');
ids.forEach((id,i)=>console.log(id+'    '+passwords[i]));
console.log('Only one-way verifiers saved. '+(env==='production'?'New credentials take effect on your next deployment with --secrets-file.':'Restart the local app.'));
