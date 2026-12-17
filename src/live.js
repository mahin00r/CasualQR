// All staff credentials stay in the sign-in request and the HttpOnly session cookie.
async function call(action, payload = {}) {
  let response;
  try {
    response = await fetch('/api/'+action,{
      method:'POST', credentials:'same-origin', cache:'no-store',
      headers:{'Content-Type':'application/json','X-CasualQR':'1','X-CasualQR-Version':BUILD_VERSION},
      body:JSON.stringify(payload)
    });
  } catch {
    throw Error('No connection. Check your signal and retry. Use the same phone for a repeated check-in.');
  }
  const result=await response.json().catch(()=>null);
  if(!response.ok || !result){
    const error=Error(result?.error || 'Service unavailable. Please retry.');
    error.status=response.status;
    throw error;
  }
  return result;
}

async function startCasualQR(){
  if(token!==null) return openForm();
  try { await sync(); }
  catch(e) {
    login();
    if(e.status!==401) throw e;
  }
}
// A deployed site also answers on http. Move to https before any form appears, so a
// name, phone or password is never typed into an unencrypted page.
if(location.protocol==='http:'&&!localSite){
  location.replace('https://'+location.host+location.pathname+location.search);
}else{
  job(startCasualQR);
  // Staff dashboard only. The attendee form never polls.
  if(token===null){
    setInterval(liveRefresh,LIVE_MS);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)liveRefresh()});
  }
}
window.addEventListener('pageshow',e=>{
  if(e.persisted && token===null) location.reload();
});
