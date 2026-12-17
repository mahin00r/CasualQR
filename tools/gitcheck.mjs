// Read the Git index only. No push, commit, staging or edits.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const git=(...args)=>execFileSync('git',args,{stdio:['ignore','pipe','ignore'],maxBuffer:8_000_000});
const fixtures=new Map([
 ['sample-registration.xlsx','7bfe35aa299e5ba587e360a0d5cc5c1da56d4f4084943643e2199f2232c1eafe'],
 ['sample-luma.csv','74c571cdf683a3c6acfca830335a6edefcf053dfd10fb2ed1506dc8bafef9a9a']
]);
function verify(){
  if(git('rev-parse','--show-prefix').toString().trim())throw Error('Use the project root.');
  const entries=git('ls-files','--stage','-z').toString().split('\0').filter(Boolean);
  const tracked=new Set(),errors=[];
  const secrets=/-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----|(?:github_pat_|gh[pousr]_)[a-zA-Z0-9_]{25,}|[a-f0-9]{64}(?::[a-f0-9]{64}){3}|(?:\?event=|Bearer\s+)[a-f0-9]{48}\b|(?:CLOUDFLARE_API_TOKEN|CASUALQR_TOKEN)\s*[:=]\s*["']?[a-zA-Z0-9_-]{22,}/i;
  const privatePath=/(?:^|\/)(?:\.dev\.vars[^/]*|\.env[^/]*|\.secrets[^/]*|\.npmrc|\.local|\.wrangler|node_modules|public|private|backups|exports|credentials|scratch|screenshots|wrangler\.(?:jsonc?|toml)|.*\.(?:xlsx?|xlsm|csv|tsv|jsonl|ods|log|pdf|svg|png|jpe?g|webp|har|bak|dump|zip|gz|tar|pem|key|pfx|sqlite[^/]*|db|sql))($|\/)/i;
  for(const entry of entries){
    const tab=entry.indexOf('\t');
    const [mode,hash,stage]=entry.slice(0,tab).split(' ');
    const path=entry.slice(tab+1);tracked.add(path);
    if(!['100644','100755'].includes(mode)||stage!=='0'){errors.push('Check links, submodules or conflicts in the index.');continue}
    if(!fixtures.has(path)&&privatePath.test(path)&&!/^migrations\/[0-9]{4}_[a-z0-9_]+\.sql$/i.test(path)){
      errors.push('A private or generated path is tracked. Review git ls-files.');continue
    }
    const bytes=git('cat-file','blob',hash);
    if(fixtures.has(path)){
      if(createHash('sha256').update(bytes).digest('hex')!==fixtures.get(path))
        errors.push('A sample was replaced. Restore the original fictional sample before committing.');
    }else if(bytes.includes(0)||secrets.test(bytes.toString()))
      errors.push('Review binary content or a possible credential in the staged files. Values are hidden.');
  }
  for(const file of [...fixtures.keys(),'package.json','src/worker.js','src/version.js','tools/build.mjs','tools/smoke.mjs',
      'wrangler.example.jsonc','migrations/0001_initial.sql','migrations/0002_attendee_email.sql','migrations/0003_order_adjustments.sql','migrations/0004_mark_and_removed.sql','tools/event.mjs','.gitignore','README.md','START-HERE.md','CasualQR-Cursor-Deploy.md','tools/share.mjs','tools/mobile.mjs','tools/launch-card.mjs','tools/serve.mjs','tools/check-live.mjs','tools/qr-lib.mjs','src/qr-svg.js']){
    if(!tracked.has(file))errors.push('Missing project file in the Git index: '+file);
  }
  if(tracked.has('package.json')){
    const pkg=JSON.parse(git('show',':package.json'));
    if(pkg.devDependencies?.wrangler&&!tracked.has('package-lock.json'))errors.push('Stage package-lock.json with the pinned Wrangler dependency.');
    if(tracked.has('src/version.js')&&!git('show',':src/version.js').toString().includes('const VERSION='+JSON.stringify(pkg.version)+';'))
      errors.push('The staged package and server versions differ. Build, review and stage both.');
  }
  if(errors.length){for(const message of new Set(errors))console.error(message);process.exitCode=1;return}
  console.log('Git index check passed for '+tracked.size+' files, including the original two fictional samples.');
  console.log('Review git diff --cached and any earlier commits before pushing. This check cannot detect every secret or attendee record.');
}
try {verify()}catch{
  console.error('Could not check the Git index. Run at the project root with Git installed and project files staged. Check for unresolved merges or oversized files.');
  process.exitCode=1;
}
