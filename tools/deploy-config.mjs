import {existsSync,readFileSync} from 'node:fs';

export function isDatabaseId(id){
  return typeof id==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
    && id!=='00000000-0000-0000-0000-000000000000';
}
export function checkDeployConfig(cfg){
  const bindings=cfg.d1_databases;
  const db=bindings?.[0];
  if(!Array.isArray(bindings)||bindings.length!==1||db?.binding!=='DB'||!db.database_name||
     !isDatabaseId(db.database_id)||db.migrations_dir!=='migrations')
    throw Error('Check the single D1 binding DB, its UUID, database name and migrations folder.');
  if(!cfg.name||cfg.main!=='src/worker.js'||!['./public','public'].includes(cfg.assets?.directory)||
    cfg.assets?.binding!=='ASSETS'||!cfg.assets.run_worker_first?.includes('/api/*')||
    cfg.vars?.STAFF!==undefined)throw Error('Review wrangler.jsonc against the template. Keep STAFF in Worker secrets.');
  return db;
}
export function checkCredentials(){
  const path='.secrets.production.json';
  if(!existsSync(path))throw Error('For a first deployment, create production credentials privately. For normal updates run npm run check.');
  let secrets={};
  try {secrets=JSON.parse(readFileSync(path,'utf8'))}catch{throw Error('Check the generated secret file format.')}
  const staff=secrets?.STAFF;
  if(typeof staff!=='string'||Object.keys(secrets).length!==1||!/^([a-f0-9]{64}:){3}[a-f0-9]{64}$/.test(staff)||
    new Set(staff.split(':')).size!==4)throw Error('Expected four distinct verifiers for STAFF.');
  if(existsSync('.dev.vars')&&readFileSync('.dev.vars','utf8').includes(staff))throw Error('Use separate production passwords.');
}
