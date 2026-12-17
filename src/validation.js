// Shared preview rules. The server independently validates every import.
class InputFailure extends Error {}
function need_(ok,msg){if(!ok)throw new InputFailure(msg)}
function clean_(s,n){
  need_(typeof s==='string','Text expected.');
  s=s.normalize("NFKC").trim().replace(/\s+/g," ");
  need_(s && s.length<=n && !/^[=+@'\-]|[\x00-\x1f\u202a-\u202e]/.test(s),'Check the text length and remove leading symbols.');
  return s
}
function phone_(x){
  let s=String(x||'').replace(/[০-৯]/g,c=>c.charCodeAt(0)-2534).replace(/[\s().-]/g,'');
  s=s.replace(/^(?:\+?88|0088)(?=01)/,'');
  if(/^1[3-9]\d{8}$/.test(s))s='0'+s;
  need_(/^01[3-9]\d{8}$/.test(s),'Enter a Bangladesh mobile number, starting with 01 or +8801.');
  return s
}
// Optional on the public form. Blank stays blank. Plain ASCII addresses only,
// so a saved value can never start with a spreadsheet formula character.
function email_(x){
  if(x==null)return '';
  need_(typeof x==='string','Check the email address or leave it blank.');
  const s=x.normalize("NFKC").trim();
  if(!s)return '';
  need_(s.length<=120&&/^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/.test(s)&&!s.includes('..'),
    'Check the email address or leave it blank.');
  return s
}
// An optional short link made elsewhere, such as tinyurl.com/name. Only a plain https
// address with one short path part is kept, so it is safe to show, print and copy.
const SHORT_URL=/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[A-Za-z0-9_-]{1,40}$/;
function shortUrl_(x){
  if(x==null)return '';
  need_(typeof x==='string','Check the custom short link or leave it blank.');
  let s=x.normalize("NFKC").trim();
  if(!s)return '';
  s=s.replace(/^http:\/\//i,'https://');
  if(!/^https:\/\//i.test(s))s='https://'+s;
  const parts=/^https:\/\/([^/]+)(\/.*)?$/i.exec(s);
  s=parts?'https://'+parts[1].toLowerCase()+(parts[2]||''):s;
  need_(s.length<=80&&SHORT_URL.test(s),'Use a short link such as tinyurl.com/name, with no spaces or extra parts, or leave it blank.');
  return s
}

export {InputFailure,need_,clean_,phone_,email_,shortUrl_,SHORT_URL};
