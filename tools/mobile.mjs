// Disposable practice data only. This module never opens a saved user database.
import {randomBytes,randomUUID} from 'node:crypto';
import {generate} from './credentials.mjs';
import {localDatabase} from './db.mjs';
import {initial_,change_} from '../src/logic.js';

export function quickOrigin(line){
  const text=String(line).replace(/\x1b\[[0-9;]*m/g,'');
  // Require the complete bare Quick Tunnel URL from the child process.
  const hit=/(?:^|[\s|])https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.trycloudflare\.com\/?(?=$|[\s|])/i.exec(text);
  if(!hit||/^(?:api|www)$/i.test(hit[1]))return null;
  return 'https://'+hit[1].toLowerCase()+'.trycloudflare.com';
}

export function practiceEvent(){
  const DB=localDatabase(),credentials=generate(),qr=randomBytes(24).toString('hex');
  const people=[
    [4,'CQ-001','Nadia Islam','01700000048','Approved','River'],
    [5,'CQ-002','Nusrat Jahan','01700000003','Going','Orbit'],
    [6,'CQ-003','Rafi Ahmed','01700000004','Approved','River'],
    [7,'CQ-004','Rafi Ahmed','01700000005','Going','Orbit'],
    [8,'CQ-005','Tania Noor','01700000011','Approved','Lantern']
  ];
  const s=initial_(),rows=[];
  const date=new Date(Date.now()+6*3600000).toISOString().slice(0,10);
  change_(s,rows,0,'event',{name:'CasualQR phone rehearsal',venue:'Practice only',date,rev:s.rev});
  const list=people.map(([,id,name,phone])=>({name,phone}));
  const source={sheet:'Registration',columns:['Registration ID','Full name','Mobile number','Approval status','Team'],rows:people};
  change_(s,rows,0,'import',{list,source,rev:s.rev});
  change_(s,rows,0,'toggle',{rev:s.rev});
  const eventId=randomUUID();
  DB.batch([
    DB.prepare('INSERT INTO events(id,active,config,qr,created_at) VALUES(?,1,?,?,?)')
      .bind(eventId,JSON.stringify(s),qr,Math.floor(Date.now()/1000)),
    ...rows.map(r=>DB.prepare("INSERT INTO attendees(event_id,person_id,name,registered_phone,kind) VALUES(?,?,?,?,'Participant')")
      .bind(eventId,Number(r[0]),r[1],r[2]))
  ]);
  return {env:{DB,STAFF:credentials.STAFF},qr,ids:credentials.ids,passwords:credentials.passwords};
}
