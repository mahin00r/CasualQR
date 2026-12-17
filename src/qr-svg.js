function qrsvg(url){
  let code=new QRCode(0,0);code.addData(url);code.make();
  let n=code.getModuleCount(),d='';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))d+='M'+(x+4)+' '+(y+4)+'h1v1h-1z';
  // The squares carry their own colour. The page style sets fill:none on every svg for its
  // line icons, which made a code without this attribute invisible inside the dashboard.
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(n+8)+' '+(n+8)+'" width="900" height="900" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="#000" stroke="none" d="'+d+'"/></svg>'
}
