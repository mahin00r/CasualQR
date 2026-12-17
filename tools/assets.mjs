import {lstatSync,readdirSync} from 'node:fs';

// No deletions here. Only the known outputs from tools/build.mjs may be public.
const allowed=new Set(['app.js','index.html','style.css','license.txt','_headers','.assetsignore','favicon.svg','icon-192.png']);
export function checkPublic(ready=true,dir='public'){
  if(!lstatSync(dir).isDirectory())throw Error('Use an ordinary public directory.');
  const files=readdirSync(dir,{withFileTypes:true});
  if(files.some(entry=>!entry.isFile()||!allowed.has(entry.name)))
    throw Error('Unexpected file or folder in public/. Move it outside the project and rebuild before deploying.');
  if(ready&&files.length!==allowed.size)throw Error('Incomplete website. Run npm run verify.');
}
