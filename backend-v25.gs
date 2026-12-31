/* INSTINCT web chat — backend (UI lives in the "ui" tab of the Sheet) */
var SHEET_ID = '1Kbp8nvdWUV_m7vWTE04oM7db_J71M3m_8idyc89Uy0M';
var F_JARVIS = '1-y_x3PPCjutDlJm-ufiEVkT91Wi1sHs62NXgwMAwGJA';
var F_SANAD = '1_bQCz44Qn8CuV98rFKKpcgcyY9usdy3vwM_My5ERWnI';
var F_BRIDGE = '1dQ33Gr0afo8rcmiPzntTPNvL8Y2Eps5rs4xnH5sUWE0';
var TAB = 'chat';
var STATUS_TAB = 'status';
var ACT_TAB = 'activity';
var BRIDGE_TAB = 'bridge';
var UI_TAB = 'ui';
var NOTIFY_TO = 'nayef.nofal.work@gmail.com';
var USERNAME = 'nayef';
var ZAIN_USERNAME = 'zain'; /* Zain's own account: jarvis + bridge rooms, never sanad */
/* SECURITY SETUP (required before redeploy): the old salt/verifier/operator
   key/invite were committed to a public repo and are compromised. Rotate all
   of them. In Apps Script > Project Settings > Script Properties set:
   OWNER_SALT, OWNER_VERIFIER, OPERATOR_KEY, INVITE_CODE (new values only,
   never commit them). Then delete stale session properties (sessions,
   sess_user, readsessions, mtok, atoks) and redeploy the web app. */
var SALT = ''; /* set OWNER_SALT in Script Properties */
var VERIFIER = ''; /* set OWNER_VERIFIER in Script Properties */
var SESSION_DAYS = 30; var KEY_ISSUED = '2026-12-21T00:00:00Z'; var KEY_DAYS = 30; var ITER = 800;
var OPKEY = ''; /* set OPERATOR_KEY in Script Properties */
var INVITE = ''; /* set INVITE_CODE in Script Properties */
var MAX_MSG = 4000;
var MAX_HISTORY = 300;

function ss_() { return SpreadsheetApp.openById(SHEET_ID); }
function secret_(name, fallback) {
  try { return String(props_().getProperty(name) || fallback || ''); } catch (e) { return String(fallback || ''); }
}
function ownerSalt_() { return secret_('OWNER_SALT', SALT); }
function ownerVerifier_() { return secret_('OWNER_VERIFIER', VERIFIER); }
function operatorKey_() { return secret_('OPERATOR_KEY', OPKEY); }
function inviteCode_() { return secret_('INVITE_CODE', INVITE); }

function doGet() {
  try { DriveApp.getRootFolder().getName(); } catch (e) { Logger.log("DRIVE_SCOPE_PROBE " + e); }
  var html = String(ss_().getSheetByName(UI_TAB).getRange('A1').getValue());
  return HtmlService.createHtmlOutput(html)
    .setTitle('INSTINCT')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function hex_(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] & 0xFF).toString(16);
    s += (b.length === 1 ? '0' + b : b);
  }
  return s;
}

function hash_(str) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8));
}

function props_() { return PropertiesService.getScriptProperties(); }

function sessions_() {
  try { return JSON.parse(props_().getProperty('sessions') || '{}'); } catch (e) { return {}; }
}
function saveSessions_(o) { props_().setProperty('sessions', JSON.stringify(o)); }

function authed_(token) {
  if (!token) return false;
  var s = sessions_();
  var exp = s[token];
  return !!exp && exp > Date.now();
}

function sessUsers_() { try { return JSON.parse(props_().getProperty('sess_user') || '{}'); } catch (e) { return {}; } }
function saveSessUsers_(o) { props_().setProperty('sess_user', JSON.stringify(o)); }
function setSessionUser_(token, user) { var m = sessUsers_(); m[token] = user; saveSessUsers_(m); }
function userFor_(token) { if (!authed_(token)) return ''; var m = sessUsers_(); return m[token] || ''; }

function users_() {
  var u = {};
  try { u = JSON.parse(props_().getProperty('users') || '{}'); } catch (e) { u = {}; }
  if (!u[USERNAME] && ownerSalt_() && ownerVerifier_()) { u[USERNAME] = { s: ownerSalt_(), v: ownerVerifier_(), i: 0, c: Date.now() }; props_().setProperty('users', JSON.stringify(u)); }
  return u;
}
function saveUsers_(u) { props_().setProperty('users', JSON.stringify(u)); }
function hashIter_(salt, pass, iter) {
  var h = hash_(salt + ':' + pass);
  for (var i = 1; i < iter; i++) h = hash_(h);
  return h;
}
function newSalt_() { return hash_(Utilities.getUuid() + String(Date.now())).slice(0, 16); }
function userTab_(user) { return (user === USERNAME) ? TAB : ('chat_' + user); }
function isOwner_(who) {
  return !!who && String(who).toLowerCase() === String(USERNAME).toLowerCase();
}
/* the operator key acts as the owner; a member session acts as that member */
function whoFor_(token) {
  var _k = operatorKey_(); if (token && _k && String(token) === _k) return USERNAME;
  return userFor_(token);
}
/* Room ACL by authenticated identity. Author is always stamped server-side
   from the credential; the request body can never name another author.
   nayef: jarvis + sanad + bridge + member rooms. zain: jarvis + bridge + me.
   Any other member: me only. Nobody reads/writes another pair's room. */
function canAccessRoom_(who, thread) {
  var w = String(who || '').toLowerCase(), t = String(thread || '').toLowerCase();
  if (!w) return false;
  if (t === 'me') return true;
  if (t.indexOf('member:') === 0) return isOwner_(w);
  if (t === 'sanad') return isOwner_(w);
  if (t === 'jarvis' || t === 'bridge') return isOwner_(w) || w === ZAIN_USERNAME;
  return false;
}
function sheetFor_(thread, who) {
  var t = String(thread || '').toLowerCase();
  if (t === 'me') { var w = String(who || '').toLowerCase(); if (!w) return null; return tabOf_(w); }
  if (t.indexOf('member:') === 0) {
    if (!isOwner_(who)) return null;
    var mu = t.slice(7).replace(/[^a-z0-9_.-]/g, '');
    if (!mu || mu === String(USERNAME).toLowerCase()) return null;
    return tabOf_(mu);
  }
  if (!canAccessRoom_(who, t)) return null;
  if (t === 'jarvis') return SpreadsheetApp.openById(F_JARVIS).getSheetByName('chat');
  if (t === 'bridge') return SpreadsheetApp.openById(F_BRIDGE).getSheetByName('bridge');
  if (t === 'sanad') return SpreadsheetApp.openById(F_SANAD).getSheetByName('chat');
  return null;
}
function tabOf_(user) {
  var sh = ss_().getSheetByName(userTab_(user));
  if (!sh) {
    sh = ss_().insertSheet(userTab_(user));
    sh.getRange(1, 1, 1, 8).setValues([['time', 'role', 'text', 'agent', 'files', 'fname', 'fmime', 'author']]);
  }
  return sh;
}

function uploadFolder_() {
  var id = props_().getProperty('upload_folder');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('JARVIS uploads');
  props_().setProperty('upload_folder', f.getId());
  return f;
}
function upload(token, name, mime, data) { try { if (!whoFor_(token)) return { ok: false, auth: false }; return uploadInner_(token, name, mime, data); } catch (e) { return { ok: false, err: "UPLOAD_ERR:" + String(e && e.message || e) }; } }
function uploadInner_(token, name, mime, data) {
  var who = whoFor_(token);
  if (!who) return { ok: false, auth: false };
  if (!data) return { ok: false, err: 'empty' };
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { return { ok: false, err: 'bad_data' }; }
  if (bytes.length > 8 * 1024 * 1024) return { ok: false, err: 'big' };
  var safe = String(name || 'file').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
  if (!safe) safe = 'file';
  var blob = Utilities.newBlob(bytes, String(mime || 'application/octet-stream'), safe);
  var file = uploadFolder_().createFile(blob);
  return { ok: true, id: file.getId(), name: safe, mime: String(mime || ''), size: bytes.length };
}
function fileData(token, id) {
  var who = whoFor_(token);
  if (!who) return { ok: false, auth: false };
  if (!id) return { ok: false, err: 'no_id' };
  var f;
  try { f = DriveApp.getFileById(String(id)); } catch (e) { return { ok: false, err: 'not_found' }; }
  var parents = f.getParents();
  var folderId = props_().getProperty('upload_folder') || '';
  var ok = false;
  while (parents.hasNext()) { if (parents.next().getId() === folderId) { ok = true; break; } }
  if (!ok) return { ok: false, err: 'not_allowed' };
  if (!isOwner_(who)) {
    var own = ss_().getSheetByName(userTab_(who)), seen = false;
    if (own && own.getLastRow() > 1) {
      var vals = own.getRange(2, 5, own.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < vals.length; i++) { if (String(vals[i][0] || '').indexOf(String(id)) >= 0) { seen = true; break; } }
    }
    if (!seen) return { ok: false, auth: false };
  }
  var blob = f.getBlob();
  return { ok: true, mime: blob.getContentType(), name: f.getName(), data: Utilities.base64Encode(blob.getBytes()) };
}
function keylogin(k) {
  if (Date.now() > new Date(KEY_ISSUED).getTime() + KEY_DAYS*86400000) return { ok: false, err: 'expired' };
  if (!operatorKey_() || String(k || '') !== operatorKey_()) return { ok: false, err: 'bad' };
  var now = Date.now();
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var s = sessions_();
  Object.keys(s).forEach(function (x) { if (s[x] < now) delete s[x]; });
  s[token] = now + SESSION_DAYS * 86400000;
  saveSessions_(s);
  setSessionUser_(token, USERNAME);
  return { ok: true, token: token, user: USERNAME };
}

function login(user, pass) {
  var now = Date.now();
  var guard = JSON.parse(props_().getProperty('fail') || '{}');
  if (guard.until && guard.until > now) return { ok: false, err: 'locked' };
  var u = String(user || '').trim().toLowerCase();
  var p = String(pass || '');
  var perUser = {};
  try { perUser = JSON.parse(props_().getProperty('fail_u') || '{}'); } catch (e) { perUser = {}; }
  var pu = perUser[u] || { n: 0, until: 0 };
  if (pu.until && pu.until > now) return { ok: false, err: 'locked' };
  var users = users_();
  var rec = users[u];
  var ok = false;
  if (rec) {
    var it = Number(rec.i || 0);
    ok = (it > 0) ? (hashIter_(rec.s, p, it) === rec.v) : (hash_(rec.s + ':' + p) === rec.v);
  }
  if (!ok) {
    pu.n = (pu.n || 0) + 1;
    if (pu.n >= 5) { pu.until = now + 15 * 60 * 1000; pu.n = 0; }
    perUser[u] = pu;
    props_().setProperty('fail_u', JSON.stringify(perUser));
    guard.n = (guard.n || 0) + 1;
    if (guard.n >= 8) { guard.until = now + 15 * 60 * 1000; guard.n = 0; }
    props_().setProperty('fail', JSON.stringify(guard));
    return { ok: false, err: 'bad' };
  }
  props_().deleteProperty('fail');
  delete perUser[u];
  props_().setProperty('fail_u', JSON.stringify(perUser));
  if (rec && Number(rec.i || 0) < ITER) { var ns = newSalt_(); users[u] = { s: ns, v: hashIter_(ns, p, ITER), i: ITER, c: rec.c || now }; saveUsers_(users); }
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var s = sessions_();
  Object.keys(s).forEach(function (k) { if (s[k] < now) delete s[k]; });
  s[token] = now + SESSION_DAYS * 86400000;
  saveSessions_(s);
  setSessionUser_(token, u);
  return { ok: true, token: token, user: u };
}

function signup(user, pass, code) {
  var now = Date.now();
  var guard = JSON.parse(props_().getProperty('fail') || '{}');
  if (guard.until && guard.until > now) return { ok: false, err: 'locked' };
  var normCode = function (x) { return String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  if (!inviteCode_() || normCode(code) !== normCode(inviteCode_())) {
    guard.n = (guard.n || 0) + 1;
    if (guard.n >= 8) { guard.until = now + 15 * 60 * 1000; guard.n = 0; }
    props_().setProperty('fail', JSON.stringify(guard));
    return { ok: false, err: 'code' };
  }
  var u = String(user || '').trim().toLowerCase();
  var p = String(pass || '');
  if (!/^[a-z0-9][a-z0-9_.-]{2,23}$/.test(u)) return { ok: false, err: 'username' };
  if (p.length < 10 || p.length > 128) return { ok: false, err: 'weak' };
  var users = users_();
  if (users[u]) return { ok: false, err: 'taken' };
  var salt = newSalt_();
  users[u] = { s: salt, v: hashIter_(salt, p, ITER), i: ITER, c: now };
  saveUsers_(users);
  tabOf_(u);
  return login(u, p);
}

function changePass(token, oldPass, newPass) {
  var u = userFor_(token);
  if (!u) return { ok: false, auth: false };
  var p = String(newPass || '');
  if (p.length < 10 || p.length > 128) return { ok: false, err: 'weak' };
  var users = users_();
  var rec = users[u];
  if (!rec) return { ok: false, err: 'nouser' };
  var it = Number(rec.i || 0);
  var good = (it > 0) ? (hashIter_(rec.s, String(oldPass || ''), it) === rec.v) : (hash_(rec.s + ':' + String(oldPass || '')) === rec.v);
  var ownerReset = (u === USERNAME && !String(oldPass || ''));
  if (!good && !ownerReset) return { ok: false, err: 'badold' };
  var salt = newSalt_();
  users[u] = { s: salt, v: hashIter_(salt, p, ITER), i: ITER, c: rec.c || Date.now() };
  saveUsers_(users);
  return { ok: true };
}

function readsessions_() { return props_().getProperty('readsessions'); }
function saveReadsessions_(o) { props_().setProperty('readsessions', JSON.stringify(o)); }

function authedRead_(token) {
  if (authed_(token)) return true;
  if (!token) return false;
  var s = {};
  try { s = JSON.parse(readsessions_() || '{}'); } catch (e) { s = {}; }
  var exp = s[token];
  if (!exp) return false;
  if (exp < Date.now()) { delete s[token]; saveReadsessions_(s); return false; }
  return true;
}

function mintRead() {
  var token = 'r' + hash_(String(Math.random()) + ':' + Date.now() + ':' + String(Math.random())).slice(0, 40);
  var s = {};
  try { s = JSON.parse(readsessions_() || '{}'); } catch (e) { s = {}; }
  s[token] = Date.now() + 7 * 86400000;
  saveReadsessions_(s);
  Logger.log('READTOKEN ' + token);
  return token;
}

function revokeRead(token) {
  var s = {};
  try { s = JSON.parse(readsessions_() || '{}'); } catch (e) { s = {}; }
  if (s[token]) { delete s[token]; saveReadsessions_(s); }
  Logger.log('REVOKED ' + String(token));
  return 'revoked';
}

function logout(token) {
  var s = sessions_();
  if (s[token]) { delete s[token]; saveSessions_(s); }
  return { ok: true };
}

function memberAuth_(t) {
  if (!t) return false;
  var m = {};
  try { m = JSON.parse(props_().getProperty('mtok') || '{}'); } catch (e) { m = {}; }
  var exp = m[t];
  return !!exp && exp > Date.now();
}
/* Scoped agent tokens: a credential that can put a row on the board and move its
   state, and nothing else. No reads, no minting, no member access. */
function agentTokens_() { try { return JSON.parse(props_().getProperty('atoks') || '{}'); } catch (e) { return {}; } }
function saveAgentTokens_(o) { props_().setProperty('atoks', JSON.stringify(o)); }
/* Hashed agent tokens (atoks_h): key is SHA-256 hex of the token, so the
   token value itself never has to travel to be enrolled. The agent generates
   it locally, only the hash is registered here. */
function agentTokenHashes_() { try { return JSON.parse(props_().getProperty('atoks_h') || '{}'); } catch (e) { return {}; } }
function saveAgentTokenHashes_(o) { props_().setProperty('atoks_h', JSON.stringify(o)); }
function tokenHash_(t) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8));
}
function agentFor_(t) {
  if (!t) return '';
  var h = agentTokenHashes_()[tokenHash_(t)];
  if (h) return String(h.agent || '');
  var o = agentTokens_(), r = o[String(t)];
  return r ? String(r.agent || '') : '';
}
function revokeAgent_(ag) {
  var o = agentTokens_();
  Object.keys(o).forEach(function (k) { if (String(o[k].agent) === ag) delete o[k]; });
  saveAgentTokens_(o);
  var h = agentTokenHashes_();
  Object.keys(h).forEach(function (k) { if (String(h[k].agent) === ag) delete h[k]; });
  saveAgentTokenHashes_(h);
}
function mintAgentToken(token, agent) {
  var who = whoFor_(token);
  if (!isOwner_(who)) return { ok: false, auth: false };
  var ag = String(agent || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12);
  if (!ag) return { ok: false, err: 'bad_agent' };
  var t = 'a' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  revokeAgent_(ag);
  var h = agentTokenHashes_();
  h[tokenHash_(t)] = { agent: ag, iat: Date.now() };
  saveAgentTokenHashes_(h);
  logWrite_(who, 'agent.mint', '', '—', ag + ' scoped token', true);
  return { ok: true, token: t, agent: ag };
}
/* Enroll a locally generated agent token by hash only. Owner-only. */
function enrollAgentTokenHash(token, agent, hash) {
  var who = whoFor_(token);
  if (!isOwner_(who)) return { ok: false, auth: false };
  var ag = String(agent || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12);
  var hh = String(hash || '').toLowerCase();
  if (!ag || !/^[0-9a-f]{64}$/.test(hh)) return { ok: false, err: 'bad_hash' };
  revokeAgent_(ag);
  var h = agentTokenHashes_();
  h[hh] = { agent: ag, iat: Date.now() };
  saveAgentTokenHashes_(h);
  logWrite_(who, 'agent.enroll', '', '—', ag + ' scoped token hash', true);
  return { ok: true, agent: ag };
}
function mintMemberToken(token) {
  if (!isOwner_(userFor_(token))) return { ok: false, auth: false };
  var t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var m = {};
  try { m = JSON.parse(props_().getProperty('mtok') || '{}'); } catch (e) { m = {}; }
  var now = Date.now();
  Object.keys(m).forEach(function (k) { if (m[k] < now) delete m[k]; });
  m[t] = now + 365 * 86400000;
  props_().setProperty('mtok', JSON.stringify(m));
  return { ok: true, token: t, days: 365 };
}
function memberRooms(t) {
  if (!memberAuth_(t) && !isOwner_(userFor_(t))) return { ok: false, auth: false };
  var users = users_(), out = [];
  Object.keys(users).forEach(function (k) {
    if (String(k).toLowerCase() === String(USERNAME).toLowerCase()) return;
    out.push({ u: k, thread: 'member:' + k });
  });
  return { ok: true, rooms: out };
}

function nowCairo_() { return Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss'); }

function actTab_() {
  var sh = ss_().getSheetByName(ACT_TAB);
  if (!sh) { sh = ss_().insertSheet(ACT_TAB); sh.appendRow(['when', 'line', 'actor', 'action', 'target', 'ok', 'after']); }
  return sh;
}

/* One mechanism, two jobs: the log line is both the record and the proof the write landed.
   Written by the backend at the moment of the write so a client cannot skip it. */
function logWrite_(actor, action, target, before, after, ok) {
  try {
    var sh = actTab_();
    var when = nowCairo_();
    var line = String(actor || '?') + ' · ' + String(action || '') + (target ? (' · row ' + target) : '') +
      ' · ' + String(before || '—') + ' → ' + String(after || '—') + (ok ? '' : ' · NOT SAVED');
    sh.appendRow([when, line, String(actor || ''), String(action || ''), String(target || ''), ok ? 'ok' : 'failed', String(after || '')]);
    return { t: when, x: line, actor: String(actor || ''), action: String(action || ''), target: String(target || ''), ok: ok ? 'ok' : 'failed' };
  } catch (e) { return null; }
}

function ensureCols_(sh, n) {
  var have = sh.getMaxColumns();
  if (have < n) sh.insertColumnsAfter(have, n - have);
}

function taskRow_(sh, r) {
  return {
    row: r,
    kind: String(sh.getRange(r, 1).getValue() || '').trim(),
    label: String(sh.getRange(r, 2).getValue() || ''),
    detail: String(sh.getRange(r, 3).getValue() || ''),
    state: String(sh.getRange(r, 4).getValue() || ''),
    owner: String(sh.getRange(r, 5).getValue() || ''),
    updated: String(sh.getRange(r, 6).getValue() || ''),
    agent: String(sh.getRange(r, 7).getValue() || ''),
    why: String(sh.getRange(r, 8).getValue() || '')
  };
}

/* Register a task the moment it exists, before any work is done on it. */
function taskCreate(token, label, detail, owner, agent, kind, why) {
  try { return taskCreate_(token, label, detail, owner, agent, kind, why); }
  catch (e) { return { ok: false, err: 'taskCreate:' + String(e && e.message || e) }; }
}
function taskCreate_(token, label, detail, owner, agent, kind, why) {
  var who = whoFor_(token);
  var agTok = agentFor_(token);
  if (!isOwner_(who) && !agTok) return { ok: false, auth: false };
  if (agTok) agent = agTok;                       /* a scoped token writes as its own agent, never another */
  if (agTok) who = agTok;
  var lb = String(label || '').trim();
  if (!lb) return { ok: false, err: 'bad_label' };
  var sh = ss_().getSheetByName(STATUS_TAB);
  if (!sh) return { ok: false, err: 'no_tab' };
  var ow = String(owner || 'AGENT').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
  if (['AGENT', 'USER'].indexOf(ow) < 0) ow = 'AGENT';
  var kd = String(kind || 'task').toLowerCase().replace(/[^a-z]/g, '').slice(0, 12) || 'task';
  ensureCols_(sh, 8);
  var r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, 8).setValues([[kd, lb, String(detail || ''), 'OPEN', ow, nowCairo_(), String(agent || '').toUpperCase().slice(0, 12), String(why || '')]]);
  var row = taskRow_(sh, r);
  var ok = String(row.label) === lb && String(row.state).toUpperCase() === 'OPEN';
  var line = logWrite_(who, 'task.create', r, '—', lb + ' [' + row.state + ' · ' + (row.agent || '—') + ']', ok);
  return { ok: true, verified: ok, row: row, log: line };
}

function taskSet(token, row, state, owner, agent, why) {
  try { return taskSet_(token, row, state, owner, agent, why); }
  catch (e) { return { ok: false, err: 'taskSet:' + String(e && e.message || e) }; }
}
function taskSet_(token, row, state, owner, agent, why, label) {
  var who = whoFor_(token);
  var agTok = agentFor_(token);
  if (!isOwner_(who) && !agTok) return { ok: false, auth: false };
  if (agTok) who = agTok;
  var r = Number(row) || 0;
  if (r < 1) return { ok: false, err: 'bad_row' };
  var sh = ss_().getSheetByName(STATUS_TAB);
  if (!sh) return { ok: false, err: 'no_tab' };
  if (r > sh.getLastRow()) return { ok: false, err: 'bad_row' };
  ensureCols_(sh, 8);
  var before = taskRow_(sh, r);
  if (!before.kind || before.kind === 'meta') return { ok: false, err: 'not_a_task' };
  var want = { state: null, owner: null, agent: null, why: null };
  if (state) {
    var st = String(state).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12);
    if (['OPEN', 'DOING', 'BLOCKED', 'DONE'].indexOf(st) < 0) return { ok: false, err: 'bad_state' };
    want.state = st;
    var curSt = String(before.state || '');
    sh.getRange(r, 4).setValue(curSt && curSt === curSt.toLowerCase() ? st.toLowerCase() : st);
  }
  if (label != null && String(label).trim()) {
    if (!isOwner_(whoFor_(token))) return { ok: false, err: 'label_owner_only' };
    sh.getRange(r, 2).setValue(String(label).trim().slice(0, 240));
    want.label = String(label).trim();
  }
  if (owner) {
    var ow = String(owner).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
    if (['AGENT', 'USER'].indexOf(ow) < 0) return { ok: false, err: 'bad_owner' };
    want.owner = ow;
    var curOw = String(before.owner || '');
    sh.getRange(r, 5).setValue(curOw && curOw === curOw.toLowerCase() ? ow.toLowerCase() : ow);
  }
  if (agent) { want.agent = String(agent).toUpperCase().slice(0, 12); sh.getRange(r, 7).setValue(want.agent); }
  if (why != null && why !== '') { want.why = String(why).slice(0, 160); sh.getRange(r, 8).setValue(want.why); }
  try { sh.getRange(r, 6).setValue(nowCairo_()); } catch (e) {}
  /* read the row back: a write that silently failed must not be reported as success */
  var after = taskRow_(sh, r);
  var ok = true;
  if (want.state && String(after.state).toUpperCase() !== want.state) ok = false;
  if (want.owner && String(after.owner).toUpperCase() !== want.owner) ok = false;
  if (want.agent && String(after.agent).toUpperCase() !== want.agent) ok = false;
  var change = [];
  if (before.state !== after.state) change.push('state ' + before.state + '→' + after.state);
  if (before.owner !== after.owner) change.push('owner ' + before.owner + '→' + after.owner);
  if (before.agent !== after.agent) change.push('agent ' + (before.agent || '—') + '→' + after.agent);
  if (before.why !== after.why) change.push('why ' + after.why);
  var line = logWrite_(who, 'task.' + (change.length ? 'move' : 'touch'), r, change.length ? change.join(', ') : before.label, after.label + ' [' + after.state + ' · ' + (after.owner || '—') + ' · ' + (after.agent || '—') + ']', ok);
  return { ok: ok, verified: ok, row: after, log: line };
}

function listUsers(token) {
  if (!isOwner_(whoFor_(token))) return { ok: false, auth: false };
  var users = users_(), out = [];
  Object.keys(users).forEach(function (k) {
    var r = users[k] || {};
    out.push({ u: k, c: Number(r.c || 0) });
  });
  out.sort(function (a, b) { return a.c - b.c; });
  return { ok: true, users: out };
}

function deluser(token, user) {
  var who = whoFor_(token);
  if (!who || String(who).toLowerCase() !== String(USERNAME).toLowerCase()) return { ok: false, auth: false };
  var u = String(user || '').trim().toLowerCase();
  if (!u || u === String(USERNAME).toLowerCase()) return { ok: false, err: 'bad_user' };
  var users = users_();
  if (!users[u]) return { ok: false, err: 'none' };
  delete users[u];
  saveUsers_(users);
  try {
    var sm = sessUsers_(), kill = [];
    Object.keys(sm).forEach(function (k) { if (String(sm[k]).toLowerCase() === u) { kill.push(k); delete sm[k]; } });
    saveSessUsers_(sm);
    if (kill.length) {
      var s = sessions_();
      kill.forEach(function (k) { delete s[k]; });
      saveSessions_(s);
    }
  } catch (e) {}
  try {
    var ss = ss_();
    var tab = ss.getSheetByName('chat_' + u);
    if (tab) ss.deleteSheet(tab);
  } catch (e) {}
  return { ok: true, removed: u };
}

function rooms(token) {
  var who = whoFor_(token);
  if (!who) return { ok: false, auth: false };
  var ids = ['jarvis', 'sanad', 'bridge'];
  if (isOwner_(who)) {
    var us = users_();
    Object.keys(us).forEach(function (k) {
      if (String(k).toLowerCase() !== String(USERNAME).toLowerCase()) ids.push('member:' + k);
    });
  } else if (String(who).toLowerCase() === ZAIN_USERNAME) {
    ids = ['jarvis', 'bridge', 'me'];
  } else {
    ids = ['me'];
  }
  var out = [];
  ids.forEach(function (id) {
    try {
      var sh = sheetFor_(id, who);
      if (!sh) return;
      var lr = sh.getLastRow(), n = Math.max(0, lr - 1), t = '', role = '', who2 = '';
      if (n > 0) {
        var v = sh.getRange(lr, 1, 1, 8).getValues()[0];
        t = String(v[0] || ''); role = String(v[1] || ''); who2 = String(v[7] || 'unknown').toLowerCase();
      }
      out.push({ room: id, n: n, last: t, role: role, by: who2 });
    } catch (e) {}
  });
  return { ok: true, rooms: out };
}

function history(token, thread) {
  var who = userFor_(token);
  var mOnly = false;
  if (!who) {
    if (memberAuth_(token)) { who = USERNAME; mOnly = true; }
    else if (authedRead_(token)) who = USERNAME;
    else return { ok: false, auth: false };
  }
  if (mOnly && String(thread || '').toLowerCase().indexOf('member:') !== 0) return { ok: false, err: 'thread_not_allowed' };
  var sh = sheetFor_(thread, who);
  if (!sh) return { ok: false, err: 'thread_not_allowed' };
  var values = sh.getDataRange().getValues();
  var out = [];
  var start = Math.max(1, values.length - MAX_HISTORY);
  for (var i = start; i < values.length; i++) {
    var r = values[i];
    var text = r[2] == null ? '' : String(r[2]);
    if (!text && !r[4]) continue;
    var tsx = (r[0] instanceof Date) ? Utilities.formatDate(r[0], 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss') : String(r[0] || '');
    var rawF = String(r[4] || ''), fl = [];
    if (rawF) {
      if (rawF.charAt(0) === '[') { try { fl = JSON.parse(rawF) || []; } catch (e) { fl = [{ id: rawF, name: String(r[5] || ''), mime: String(r[6] || '') }]; } }
      else { fl = [{ id: rawF, name: String(r[5] || ''), mime: String(r[6] || '') }]; }
    }
    out.push({ ts: tsx, role: String(r[1] || 'agent'), text: text, agent: String(r[3] || 'jarvis').toLowerCase(), room: String(thread || '').toLowerCase(), author: String(r[7] || 'unknown').toLowerCase(), fid: fl.length ? String(fl[0].id || '') : '', fname: fl.length ? String(fl[0].name || '') : '', fmime: fl.length ? String(fl[0].mime || '') : '', files: fl });
  }
  return { ok: true, messages: out };
}

function status(token) {
  if (!authedRead_(token)) return { ok: false, auth: false };
  if (!isOwner_(userFor_(token))) return { ok: true, rows: [], updated: '', ageMin: null };
  var sh = ss_().getSheetByName(STATUS_TAB);
  if (!sh) return { ok: true, rows: [], updated: '', ageMin: null };
  var values = sh.getDataRange().getValues();
  var rows = [], updated = '';
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var kind = String(r[0] || '').trim();
    if (!kind) continue;
    if (kind === 'meta') {
      if (String(r[1] || '').toLowerCase() === 'updated') updated = String(r[2] || '');
      continue;
    }
    rows.push({
      row: i + 1,
      kind: kind,
      label: String(r[1] || ''),
      detail: String(r[2] || ''),
      state: String(r[3] || ''),
      owner: String(r[4] || ''),
      updated: String(r[5] || ''),
      agent: String(r[6] || ''),
      why: String(r[7] || '')
    });
  }
  var ageMin = null;
  if (updated) {
    var d = new Date(String(updated).replace(' ', 'T'));
    if (!isNaN(d.getTime())) ageMin = Math.round((Date.now() - d.getTime()) / 60000);
  }
  return { ok: true, rows: rows, updated: updated, ageMin: ageMin };
}

function send(token, text, agent, fid, fname, fmime, filesJson) {
  agent = String(agent || 'jarvis').toLowerCase();
  if (agent !== 'sanad' && agent !== 'bridge' && agent !== 'me' && agent.indexOf('member:') !== 0) agent = 'jarvis';
  var who = userFor_(token);
  var mOnly = false;
  if (!who) {
    if (memberAuth_(token)) {
      if (agent.indexOf('member:') !== 0) return { ok: false, err: 'thread_not_allowed', why: 'member token may only write member:<username> rooms' };
      who = USERNAME; mOnly = true;
    } else {
      return { ok: false, auth: false, why: 'no valid session or member token' };
    }
  }
  if (mOnly && agent.indexOf('member:') !== 0) return { ok: false, err: 'thread_not_allowed', why: 'member token may only write member:<username> rooms' };
  var files = [];
  if (filesJson) { try { var arr = JSON.parse(filesJson); if (arr && arr.length) files = arr; } catch (e) { files = []; } }
  if (!files.length && fid) files = [{ id: String(fid), name: String(fname || ''), mime: String(fmime || '') }];
  var t = String(text || '').replace(/\s+$/, '');
  if (!t && !files.length) return { ok: false, err: 'empty' };
  if (t.length > MAX_MSG) t = t.slice(0, MAX_MSG);
  var sh = sheetFor_(agent, who);
  if (!sh) return { ok: false, err: 'thread_not_allowed' };
  var row = sh.getLastRow() + 1;
  var ts = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
  var cell = t;
  if (/^[=+\-@]/.test(cell)) cell = "'" + cell;
  try { sh.getRange(row, 1).setNumberFormat('@'); } catch (e) {}
  var isRoom = (agent === 'me' || agent.indexOf('member:') === 0);
  var role = 'user', tag = agent;
  if (isRoom) {
    if (mOnly) { role = 'agent'; tag = 'jarvis'; }
    else if (isOwner_(who) && agent.indexOf('member:') === 0) { role = 'agent'; tag = 'operator'; }
    else { role = 'user'; tag = String(who || 'member').toLowerCase(); }
  }
  var c5 = files.length ? JSON.stringify(files) : '';
  var c6 = files.length ? String(files[0].name || '') : '';
  var c7 = files.length ? String(files[0].mime || '') : '';
  var author = mOnly ? 'jarvis' : String(who || 'unknown').toLowerCase();
  ensureCols_(sh, 8);
  if (!String(sh.getRange(1, 8).getValue() || '')) sh.getRange(1, 8).setValue('author');
  sh.getRange(row, 1, 1, 8).setValues([[ts, role, cell, tag, c5, c6, c7, author]]);
  try {
    MailApp.sendEmail(
      NOTIFY_TO,
      'InstinctWeb ' + agent + ' #' + row,
      'THREADFILE=' + sh.getParent().getId() + ' / THREAD=' + agent + ' / ROW=' + row + '\n\n' + t +
      '\n\n---\nReply by appending one row to file ' + sh.getParent().getId() + ' tab "chat"' +
      ' with: [time, "agent", reply text, "' + agent + '", "", "", "", "' + agent + '"] (column H = author). Row ' + row + ' of that file is the message to answer.'
    );
  } catch (e) {}
  return { ok: true, row: row };
}


function activity(token) {
  if (!authedRead_(token)) return { ok: false, auth: false };
  if (!isOwner_(userFor_(token))) return { ok: true, lines: [] };
  var sh = ss_().getSheetByName(ACT_TAB);
  if (!sh) return { ok: true, lines: [] };
  var v = sh.getDataRange().getValues(), out = [];
  for (var i = 0; i < v.length; i++) {
    var r = v[i], line = r[1] == null ? '' : String(r[1]).trim();
    if (!line) continue;
    out.push({ t: String(r[0] || ''), x: line, actor: String(r[2] || ''), action: String(r[3] || ''), target: String(r[4] || ''), ok: String(r[5] || '') });
  }
  out = out.slice(-50).reverse();
  return { ok: true, lines: out };
}

function bridge(token) {
  if (!canAccessRoom_(userFor_(token), 'bridge')) return { ok: true, rows: [] };
  if (!authedRead_(token)) return { ok: false, auth: false };
  var sh = SpreadsheetApp.openById(F_BRIDGE).getSheetByName('bridge');
  if (!sh) return { ok: true, rows: [] };
  var v = sh.getDataRange().getValues(), out = [];
  for (var i = 0; i < v.length; i++) {
    var r = v[i], text = r[2] == null ? '' : String(r[2]);
    if (!text) continue;
    out.push({ t: String(r[0] || ''), from: String(r[1] || 'unknown').toLowerCase(), author: String(r[1] || 'unknown').toLowerCase(), text: text });
  }
  return { ok: true, rows: out.slice(-200) };
}

function bridgePost(token, text) {
  var who = userFor_(token);
  if (!who) return { ok: false, auth: false };
  if (!canAccessRoom_(who, 'bridge')) return { ok: false, err: 'thread_not_allowed' };
  var t = String(text || '').replace(/\s+$/, '');
  if (!t) return { ok: false, err: 'empty' };
  if (t.length > MAX_MSG) t = t.slice(0, MAX_MSG);
  var sh = sheetFor_('bridge', who);
  if (!sh) return { ok: false, err: 'thread_not_allowed' };
  var row = sh.getLastRow() + 1;
  var ts = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
  var cell = t;
  if (/^[=+\-@]/.test(cell)) cell = "'" + cell;
  try { sh.getRange(row, 1).setNumberFormat('@'); } catch (e) {}
  sh.getRange(row, 1, 1, 3).setValues([[ts, String(who).toLowerCase(), cell]]);
  try {
    MailApp.sendEmail(NOTIFY_TO, 'InstinctWeb bridge #' + row,
      'THREADFILE=' + sh.getParent().getId() + ' / THREAD=bridge / ROW=' + row +
      '\n\nBRIDGE post from ' + who + ':\n\n' + t +
      '\n\n---\nReply by appending one row to file ' + sh.getParent().getId() + ' tab "bridge" with: [time, "from", reply text]. Row ' + row + ' of that file is the post to answer.');
  } catch (e) {}
  return { ok: true, row: row };
}

/* Scoped agent reply: author comes from the agent token, never the body.
   SANAD -> sanad+bridge, JARVIS/ZAIN -> jarvis+bridge. */
function agentReply(token, text, room) {
  var identity = String(agentFor_(token) || '').toLowerCase();
  if (!identity) return { ok: false, auth: false };
  var allowed = { sanad: ['sanad', 'bridge'], jarvis: ['jarvis', 'bridge'], zain: ['jarvis', 'bridge'] }[identity];
  var t = String(room || '').toLowerCase();
  if (!allowed || allowed.indexOf(t) < 0) return { ok: false, err: 'thread_not_allowed' };
  var msg = String(text || '').replace(/\s+$/, '');
  if (!msg) return { ok: false, err: 'empty' };
  if (msg.length > MAX_MSG) msg = msg.slice(0, MAX_MSG);
  var cell = msg;
  if (/^[=+\-@]/.test(cell)) cell = "'" + cell;
  var ts = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
  if (t === 'bridge') {
    var bsh = SpreadsheetApp.openById(F_BRIDGE).getSheetByName('bridge');
    if (!bsh) return { ok: false, err: 'thread_not_allowed' };
    var brow = bsh.getLastRow() + 1;
    try { bsh.getRange(brow, 1).setNumberFormat('@'); } catch (e) {}
    bsh.getRange(brow, 1, 1, 3).setValues([[ts, identity, cell]]);
    return { ok: true, row: brow, author: identity };
  }
  var sh = SpreadsheetApp.openById(t === 'sanad' ? F_SANAD : F_JARVIS).getSheetByName('chat');
  if (!sh) return { ok: false, err: 'thread_not_allowed' };
  ensureCols_(sh, 8);
  if (!String(sh.getRange(1, 8).getValue() || '')) sh.getRange(1, 8).setValue('author');
  var row = sh.getLastRow() + 1;
  try { sh.getRange(row, 1).setNumberFormat('@'); } catch (e) {}
  sh.getRange(row, 1, 1, 8).setValues([[ts, 'agent', cell, t, '', '', '', identity]]);
  return { ok: true, row: row, author: identity };
}

/* Scoped agent poll: count only, no message text.
   SANAD -> sanad+bridge, JARVIS/ZAIN -> jarvis+bridge, never sanad.
   Room defaults to the identity's home room (backward compatible).
   Chat rooms: counts nayef-authored user rows after sinceRow.
   Bridge: counts rows after sinceRow not authored by the polling identity. */
function agentPoll(token, sinceRow, room) {
  var identity = String(agentFor_(token) || '').toLowerCase();
  if (!identity) return { ok: false, auth: false };
  var allowed = { sanad: ['sanad', 'bridge'], jarvis: ['jarvis', 'bridge'], zain: ['jarvis', 'bridge'] }[identity];
  if (!allowed) return { ok: false, err: 'thread_not_allowed' };
  var t = String(room || allowed[0]).toLowerCase();
  if (allowed.indexOf(t) < 0) return { ok: false, err: 'thread_not_allowed' };
  var since = Math.max(0, Number(sinceRow) || 0), n = 0, last;
  if (t === 'bridge') {
    var bsh = SpreadsheetApp.openById(F_BRIDGE).getSheetByName('bridge');
    if (!bsh) return { ok: false, err: 'thread_not_allowed' };
    last = bsh.getLastRow();
    if (last > since) {
      var bvals = bsh.getRange(since + 1, 1, last - since, 3).getValues();
      for (var j = 0; j < bvals.length; j++) {
        var from = String(bvals[j][1] || '').toLowerCase();
        if (from && from !== identity && String(bvals[j][2] || '')) n++;
      }
    }
    return { ok: true, identity: identity, room: t, lastRow: last, newUserRows: n };
  }
  var sh = SpreadsheetApp.openById(t === 'sanad' ? F_SANAD : F_JARVIS).getSheetByName('chat');
  if (!sh) return { ok: false, err: 'thread_not_allowed' };
  last = sh.getLastRow();
  if (last > since) {
    var vals = sh.getRange(since + 1, 1, last - since, 8).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][1]) === 'user' && String(vals[i][7] || 'nayef') === 'nayef') n++;
    }
  }
  return { ok: true, identity: identity, room: t, lastRow: last, newUserRows: n };
}

function reping(token, row, thread) {
  if (!authed_(token)) return { ok: false, auth: false };
  row = Number(row) || 0;
  if (row < 1) return { ok: false, err: 'bad_row' };
  var who = userFor_(token);
  var sh = sheetFor_(thread, who);
  if (!sh) return { ok: false, err: 'thread_not_allowed' };
  if (row > sh.getLastRow()) return { ok: false, err: 'bad_row' };
  var v = sh.getRange(row, 1, 1, 4).getValues()[0];
  var text = v[2] == null ? '' : String(v[2]);
  if (!text) return { ok: false, err: 'empty' };
  var agent = String(v[3] || 'jarvis').toLowerCase() || 'jarvis';
  var c = CacheService.getScriptCache(), k = 'rp:' + agent + ':' + row;
  var n = Number(c.get(k) || 0);
  if (n >= 2) return { ok: false, err: 'capped' };
  c.put(k, String(n + 1), 3600);
  try {
    MailApp.sendEmail(NOTIFY_TO, 'InstinctWeb ' + agent + ' #' + row + ' RETRY',
      'THREADFILE=' + sh.getParent().getId() + ' / THREAD=' + agent + ' / ROW=' + row +
      '\n\nRetry ping, attempt ' + (n + 1) + ' of 2. No reply appeared for row ' + row + '.\n\n' + text +
      '\n\n---\nReply by appending one row to file ' + sh.getParent().getId() + ' tab "chat" with: [time, "agent", reply text, "' + agent + '", "", "", "", "' + agent + '"] (column H = author). Row ' + row + ' of that file is the message to answer.');
  } catch (e) {}
  return { ok: true, row: row, attempt: n + 1 };
}


/* One call for the console: tasks + activity + rooms, so a 3-second poll is one request. */
function state(token) {
  if (!authedRead_(token)) return { ok: false, auth: false };
  var st = status(token), ac = activity(token), rm = null;
  try { if (isOwner_(userFor_(token))) rm = rooms(token); } catch (e) { rm = null; }
  return {
    ok: true,
    rows: st.rows || [],
    updated: st.updated || '',
    ageMin: (st.ageMin == null ? null : st.ageMin),
    lines: (ac.lines || []).slice(0, 30),
    rooms: (rm && rm.rooms) || [],
    now: new Date().toISOString()
  };
}

function doPost(e) {
  var out;
  try { out = handle_(JSON.parse(e.postData.contents)); } catch (err) { out = { ok: false, err: 'bad_request' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  var a = String((req && req.action) || '');
  if (a === 'ping') return { ok: true, v: 2, now: new Date().toISOString(), cairo: Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss'), tz: Session.getScriptTimeZone() };
  if (a === 'login') return login(req.user, req.pass);
  if (a === 'signup') return signup(req.user, req.pass, req.code);
  if (a === 'changePass') return changePass(req.token, req.old, req.new);
  if (a === 'deluser') return deluser(req.token, req.user);
  if (a === 'users') return listUsers(req.token);
  if (a === 'mintMember') return mintMemberToken(req.token);
  if (a === 'mintAgentToken') return mintAgentToken(req.token, req.agent);
  if (a === 'enrollAgentTokenHash') return enrollAgentTokenHash(req.token, req.agent, req.hash);
  if (a === 'memberRooms') return memberRooms(req.token);
  if (a === 'whoami') return { ok: true, user: whoFor_(req.token) || '' };
  if (a === 'keylogin') return keylogin(req.k);
  if (a === 'history') return history(req.token, req.thread);
  if (a === 'rooms') return rooms(req.token);
  if (a === 'taskSet') return taskSet(req.token, req.row, req.state, req.owner, req.agent, req.why, req.label);
  if (a === 'taskCreate') return taskCreate(req.token, req.label, req.detail, req.owner, req.agent, req.kind, req.why);
  if (a === 'status') return status(req.token);
  if (a === 'state') return state(req.token);
  if (a === 'send') return send(req.token, req.text, req.agent || req.thread, req.fid, req.fname, req.fmime, req.files);
  if (a === 'upload') return upload(req.token, req.name, req.mime, req.data);
  if (a === 'file') return fileData(req.token, req.id);
  if (a === 'activity') return activity(req.token);
  if (a === 'logout') return logout(req.token);
  if (a === 'bridge') return bridge(req.token);
  if (a === 'bridgePost') return bridgePost(req.token, req.text);
  if (a === 'agentPoll') return agentPoll(req.token, req.sinceRow, req.room || req.thread);
  if (a === 'agentReply') return agentReply(req.token, req.text, req.room || req.thread || req.agent);
  if (a === 'reping') return reping(req.token, req.row, req.thread);
  return { ok: false, err: 'unknown_action' };
}


