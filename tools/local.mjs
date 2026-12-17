import {createAppServer} from './serve.mjs';
import {mkdirSync,existsSync,readFileSync} from 'node:fs';
import {localDatabase} from './db.mjs';
import {generate} from './credentials.mjs';

const demo=process.argv.includes('--demo');
if(!demo&&!existsSync('.dev.vars'))throw Error('Run npm run accounts -- local first, or try npm run demo.');
const practice=demo?generate():null;
const STAFF=demo?practice.STAFF:readFileSync('.dev.vars','utf8').trim().replace(/^STAFF=/,'');
if(!demo)mkdirSync('.local',{recursive:true});
const DB=localDatabase(demo?':memory:':'.local/test.sqlite');
const port=Number(process.env.PORT||(demo?8788:8787));
const origin='http://127.0.0.1:'+port;
const server=createAppServer({DB,STAFF},()=>origin);
server.listen(port,'127.0.0.1',()=>{
  console.log('CasualQR rehearsal at '+origin+'  |  This computer only. Press Ctrl+C to stop.');
  if(practice){
    console.log('Demo only. Records and temporary logins expire when this process stops. Use sample data only.');
    practice.ids.forEach((id,i)=>console.log(id+'    '+practice.passwords[i]));
  }
});
