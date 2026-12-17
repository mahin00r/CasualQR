import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {isDatabaseId} from './deploy-config.mjs';

const id=process.argv[2]?.trim();
if(!isDatabaseId(id))throw Error('Run npm run configure -- YOUR_D1_UUID using the ID printed by Wrangler.');
if(existsSync('wrangler.jsonc'))throw Error('Local wrangler.jsonc already exists. Check its DB binding. This command never overwrites it.');
const cfg=JSON.parse(readFileSync('wrangler.example.jsonc','utf8'));
cfg.d1_databases[0].database_id=id;
writeFileSync('wrangler.jsonc',JSON.stringify(cfg,null,2)+'\n',{flag:'wx'});
console.log('Created local wrangler.jsonc. Confirm the Worker name, database name and account before deployment.');
