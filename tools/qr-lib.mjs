import {readFileSync as read,readdirSync} from 'node:fs';
const src=f=>read('src/'+f,'utf8');
export const qr='const QRCode=(()=>{const mods={};'+readdirSync('src/QRCode').filter(f=>f.endsWith('.js')).sort().map(f=>'mods["./'+f.slice(0,-3)+'"]=function(require,module){\n'+src('QRCode/'+f)+'\n};').join('\n')+'function req(name){const mod={exports:{}};mods[name](req,mod);return mod.exports}return req("./index")})();';
