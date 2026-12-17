import {existsSync,readFileSync as read} from 'node:fs';
import {checkDeployConfig,checkCredentials} from './deploy-config.mjs';
import {checkPublic} from './assets.mjs';

const json=path=>JSON.parse(read(path,'utf8'));
if(!existsSync('wrangler.jsonc'))throw Error('Configure the DB binding first. See START-HERE.md.');
const cfg=json('wrangler.jsonc'),db=checkDeployConfig(cfg);
checkPublic();
const pkg=json('package.json'),version=JSON.stringify(pkg.version);
if(!read('public/app.js','utf8').includes('const BUILD_VERSION='+version+';')||
   !read('src/version.js','utf8').includes('const VERSION='+version+';'))throw Error('Rebuild with npm run verify.');
const pin=pkg.devDependencies?.wrangler;
if(!pin||!/^\d+\.\d+\.\d+$/.test(pin)||!existsSync('package-lock.json')||
   json('package-lock.json').packages?.['node_modules/wrangler']?.version!==pin||
   !existsSync('node_modules/wrangler/package.json')||json('node_modules/wrangler/package.json').version!==pin)
   throw Error('Install and pin Wrangler as described in START-HERE.md. Check the lockfile and installed copy.');
const first=process.argv.includes('--first');
if(first)checkCredentials();
console.log('Local checks passed for '+cfg.name+' / '+db.database_name+' / '+pkg.version+' / Wrangler '+pin+'.');
console.log(first?'First deployment file checked locally.':'Routine update. Keep the existing STAFF secret.');
console.log('Confirm the Cloudflare account, D1 ID, remote migrations and secrets yourself. This command made no network requests.');
