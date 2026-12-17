import {randomBytes,createHash} from 'node:crypto';
// Ten random characters that are easy to type on a phone. The 31 symbols leave out
// look-alikes (0 o, 1 l i). Rejection sampling keeps every symbol equally likely.
const SYMBOLS='abcdefghjkmnpqrstuvwxyz23456789';
function password(){
 let text='';
 while(text.length<10){
  const byte=randomBytes(1)[0];
  if(byte<248)text+=SYMBOLS[byte%31];
 }
 return text;
}
export function generate(){
 const ids=['1001','1002','2001','2002'];
 const passwords=ids.map(password);
 const STAFF=passwords.map((pw,i)=>createHash('sha256').update('CasualQR:'+ids[i]+':'+pw).digest('hex')).join(':');
 return {ids,passwords,STAFF};
}
