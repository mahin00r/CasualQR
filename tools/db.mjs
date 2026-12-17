// Local adapter used only by the tests and localhost. Production uses Cloudflare D1.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync,readdirSync } from 'node:fs';
export function localDatabase(path=':memory:'){
  const db=new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)');
  for(const file of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort()){
    if(db.prepare('SELECT name FROM local_migrations WHERE name=?').get(file))continue;
    db.exec('BEGIN');
    try{
      db.exec(readFileSync('migrations/'+file,'utf8'));
      db.prepare('INSERT INTO local_migrations(name) VALUES(?)').run(file);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  function prepare(sql){
    const stmt=db.prepare(sql);
    let args=[];
    return {
      bind(...a){args=a;return this},
      first(){return stmt.get(...args)??null},
      run(){const meta=stmt.run(...args);return {success:true,meta,results:[]}},
      exec(){return stmt.columns().length?{results:stmt.all(...args),meta:{changes:0},success:true}:this.run()}
    }
  }
  return {prepare,batch(queries){
    db.exec('BEGIN');
    try{const results=queries.map(q=>q.exec());db.exec('COMMIT');return results}
    catch(e){db.exec('ROLLBACK');throw e}
  },close(){db.close()}}
}
