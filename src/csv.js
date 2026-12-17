function csvMatrix(source){
  let rows=[],line=[],field='',quoted=false;
  source=source.replace(/^\ufeff/,'');
  for(let i=0;i<=source.length;i++){
    let ch=source[i]??'\n';
    if(ch==='"'){
      if(quoted&&source[i+1]==='"'){field+='"';i++}
      else quoted=!quoted
    }else if(!quoted&&(ch===','||ch==='\r'||ch==='\n')){
      line.push(field.trim());field='';
      if(line.length>256)throw Error('Use at most 256 columns.');
      if(ch!==','){
        if(ch==='\r'&&source[i+1]==='\n')i++;
        rows.push(line);line=[];
        if(rows.length>5001)throw Error('Use at most 5,000 rows.');
      }
    }else field+=ch
  }
  while(rows.length&&!rows.at(-1).some(Boolean))rows.pop();
  if(quoted||rows.length<2)throw Error('Use a comma-separated file with a header and at least one data row.');
  return rows
}
function parseCSV(source){
  const rows=csvMatrix(source).filter(r=>r.some(Boolean));
  const header=rows.shift().map(x=>x.toLowerCase().replace(/[^a-z0-9]/g,''));
  const find=(...keys)=>keys.map(k=>header.indexOf(k)).find(x=>x>=0);
  let n=find('name','fullname','guestname','attendeename'),first=find('firstname'),last=find('lastname'),
    phone=find('phonenumber','phone','mobile','mobilenumber','guestphone','guestphonenumber','whatsappnumber'),
    stat=find('approvalstatus','registrationstatus','gueststatus','status');
  if(n==null&&first==null)throw Error('No Name column found. Rename your full name column to Name.');
  let list=rows.filter(r=>stat==null||/^(approved|going)$/i.test(r[stat]||'')).map(r=>({
    name:n!=null?r[n]:[r[first],r[last]].filter(Boolean).join(' '),phone:r[phone]||''
  }));
  if(!list.length)throw Error('No approved rows found. Check the approval status column.');
  return {list,skipped:rows.length-list.length,hasStatus:stat!=null,phones:list.filter(x=>x.phone).length}
}
function csvText(lines){
  return '\ufeff'+lines.map(row=>row.map(c=>'"'+String(c).replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')
}
