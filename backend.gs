/* INSTINCT web chat — backend (UI lives in the "ui" tab of the Sheet) */
var SHEET_ID = '1Kbp8nvdWUV_m7vWTE04oM7db_J71M3m_8idyc89Uy0M';
var TAB = 'chat';
var STATUS_TAB = 'status';
var ACT_TAB = 'activity';
var BRIDGE_TAB = 'bridge';
var UI_TAB = 'ui';
var NOTIFY_TO = 'nayef.nofal.work@gmail.com';
var USERNAME = 'nayef';
var SALT = '9dd3a1c858f9e39e';
var VERIFIER = '4dd1cb6fcc0b0bab51e2b3856951b723f2fe370f5998a732a27b2f637b81a9e6';
var SESSION_DAYS = 120;
var OPKEY = 'opk_1f26ad3ff6e59713b4782111196f6bf0';
var INVITE = 'JARVIS-NX74-2QW9';
var MAX_MSG = 4000;
var MAX_HISTORY = 300;

function ss_() { return SpreadsheetApp.openById(SHEET_ID); }

function doGet() {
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
function userFor_(token) { if (!authed_(token)) return ''; var m = sessUsers_(); return m[token] || USERNAME; }

function users_() {
  var u = {};
  try { u = JSON.parse(props_().getProperty('users') || '{}'); } catch (e) { u = {}; }
  if (!u[USERNAME]) { u[USERNAME] = { s: SALT, v: VERIFIER, i: 0, c: Date.now() }; props_().setProperty('users', JSON.stringify(u)); }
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
function tabOf_(user) {
  var sh = ss_().getSheetByName(userTab_(user));
  if (!sh) {
    sh = ss_().insertSheet(userTab_(user));
    sh.getRange(1, 1, 1, 4).setValues([['time', 'role', 'text', 'agent']]);
  }
  return sh;
}

function keylogin(k) {
  if (!OPKEY || String(k || '') !== OPKEY) return { ok: false, err: 'bad' };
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
  var users = users_();
  var rec = users[u];
  var ok = false;
  if (rec) {
    var it = Number(rec.i || 0);
    ok = (it > 0) ? (hashIter_(rec.s, p, it) === rec.v) : (hash_(rec.s + ':' + p) === rec.v);
  }
  if (!ok) {
    guard.n = (guard.n || 0) + 1;
    if (guard.n >= 8) { guard.until = now + 15 * 60 * 1000; guard.n = 0; }
    props_().setProperty('fail', JSON.stringify(guard));
    return { ok: false, err: 'bad' };
  }
  props_().deleteProperty('fail');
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
  if (String(code || '').trim().toUpperCase() !== INVITE) {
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
  users[u] = { s: salt, v: hashIter_(salt, p, 200), i: 200, c: now };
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
  users[u] = { s: salt, v: hashIter_(salt, p, 200), i: 200, c: rec.c || Date.now() };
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

function history(token) {
  var who = userFor_(token);
  if (!who) { if (authedRead_(token)) who = USERNAME; else return { ok: false, auth: false }; }
  var values = tabOf_(who).getDataRange().getValues();
  var out = [];
  var start = Math.max(1, values.length - MAX_HISTORY);
  for (var i = start; i < values.length; i++) {
    var r = values[i];
    var text = r[2] == null ? '' : String(r[2]);
    if (!text) continue;
    out.push({ ts: String(r[0] || ''), role: String(r[1] || 'agent'), text: text, agent: String(r[3] || 'jarvis').toLowerCase() });
  }
  return { ok: true, messages: out };
}

function status(token) {
  if (!authedRead_(token)) return { ok: false, auth: false };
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
      kind: kind,
      label: String(r[1] || ''),
      detail: String(r[2] || ''),
      state: String(r[3] || ''),
      owner: String(r[4] || ''),
      updated: String(r[5] || '')
    });
  }
  var ageMin = null;
  if (updated) {
    var d = new Date(String(updated).replace(' ', 'T'));
    if (!isNaN(d.getTime())) ageMin = Math.round((Date.now() - d.getTime()) / 60000);
  }
  return { ok: true, rows: rows, updated: updated, ageMin: ageMin };
}

function send(token, text, agent) {
  agent = String(agent || 'jarvis').toLowerCase();
  if (agent !== 'sanad') agent = 'jarvis';
  var who = userFor_(token);
  if (!who) return { ok: false, auth: false };
  var t = String(text || '').replace(/\s+$/, '');
  if (!t) return { ok: false, err: 'empty' };
  if (t.length > MAX_MSG) t = t.slice(0, MAX_MSG);
  var sh = tabOf_(who);
  var row = sh.getLastRow() + 1;
  var ts = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
  var cell = t;
  if (/^[=+\-@]/.test(cell)) cell = "'" + cell;
  sh.getRange(row, 1, 1, 4).setValues([[ts, 'user', cell, agent]]);
  try {
    MailApp.sendEmail(
      NOTIFY_TO,
      'InstinctWeb #' + row + ' ' + agent,
      'New message from the Instinct web chat (sheet row ' + row + '):\n\n' + t +
      '\n\n---\nReply by appending one row to sheet ' + SHEET_ID + ' tab "' + TAB +
      '" with: [time, "agent", reply text]. Read row ' + row + ' in the sheet as the source of truth for the exact wording.'
    );
  } catch (e) {}
  return { ok: true, row: row };
}


function activity(token) {
  if (!authedRead_(token)) return { ok: false, auth: false };
  var sh = ss_().getSheetByName(ACT_TAB);
  if (!sh) return { ok: true, lines: [] };
  var v = sh.getDataRange().getValues(), out = [];
  for (var i = 0; i < v.length; i++) {
    var r = v[i], line = r[1] == null ? '' : String(r[1]).trim();
    if (!line) continue;
    out.push({ t: String(r[0] || ''), x: line });
  }
  out = out.slice(-50).reverse();
  return { ok: true, lines: out };
}

function bridge(token) {
  if (!authedRead_(token)) return { ok: false, auth: false };
  var sh = ss_().getSheetByName(BRIDGE_TAB);
  if (!sh) return { ok: true, rows: [] };
  var v = sh.getDataRange().getValues(), out = [];
  for (var i = 0; i < v.length; i++) {
    var r = v[i], text = r[2] == null ? '' : String(r[2]);
    if (!text) continue;
    out.push({ t: String(r[0] || ''), from: String(r[1] || '').toLowerCase(), text: text });
  }
  return { ok: true, rows: out.slice(-200) };
}

function bridgePost(token, text) {
  if (!authed_(token)) return { ok: false, auth: false };
  var t = String(text || '').replace(/\s+$/, '');
  if (!t) return { ok: false, err: 'empty' };
  if (t.length > MAX_MSG) t = t.slice(0, MAX_MSG);
  var sh = ss_().getSheetByName(BRIDGE_TAB);
  if (!sh) sh = ss_().insertSheet(BRIDGE_TAB);
  var row = sh.getLastRow() + 1;
  var ts = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss');
  var cell = t;
  if (/^[=+\-@]/.test(cell)) cell = "'" + cell;
  sh.getRange(row, 1, 1, 3).setValues([[ts, 'nayef', cell]]);
  try {
    MailApp.sendEmail(NOTIFY_TO, 'InstinctWeb bridge #' + row,
      'BRIDGE post from Nayef (sheet row ' + row + '):\n\n' + t);
  } catch (e) {}
  return { ok: true, row: row };
}

function reping(token, row) {
  if (!authed_(token)) return { ok: false, auth: false };
  row = Number(row) || 0;
  if (row < 1) return { ok: false, err: 'bad_row' };
  var sh = ss_().getSheetByName(TAB);
  if (row > sh.getLastRow()) return { ok: false, err: 'bad_row' };
  var v = sh.getRange(row, 1, 1, 4).getValues()[0];
  var text = v[2] == null ? '' : String(v[2]);
  if (!text) return { ok: false, err: 'empty' };
  var agent = String(v[3] || 'jarvis').toLowerCase() || 'jarvis';
  var c = CacheService.getScriptCache(), k = 'rp:' + row;
  var n = Number(c.get(k) || 0);
  if (n >= 2) return { ok: false, err: 'capped' };
  c.put(k, String(n + 1), 3600);
  try {
    MailApp.sendEmail(NOTIFY_TO, 'InstinctWeb #' + row + ' ' + agent + ' RETRY',
      'Retry ping, attempt ' + (n + 1) + ' of 2. No reply appeared for sheet row ' + row + ' in the Instinct web chat.\n\n' + text +
      '\n\n---\nReply by appending one row to sheet ' + SHEET_ID + ' tab "' + TAB +
      '" with: [time, "agent", reply text, "' + agent + '"]. Read row ' + row + ' in the sheet as the source of truth for the exact wording.');
  } catch (e) {}
  return { ok: true, row: row, attempt: n + 1 };
}

function doPost(e) {
  var out;
  try { out = handle_(JSON.parse(e.postData.contents)); } catch (err) { out = { ok: false, err: 'bad_request' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  var a = String((req && req.action) || '');
  if (a === 'ping') return { ok: true, v: 2 };
  if (a === 'login') return login(req.user, req.pass);
  if (a === 'signup') return signup(req.user, req.pass, req.code);
  if (a === 'changePass') return changePass(req.token, req.old, req.new);
  if (a === 'whoami') return { ok: true, user: userFor_(req.token) || '' };
  if (a === 'keylogin') return keylogin(req.k);
  if (a === 'history') return history(req.token);
  if (a === 'status') return status(req.token);
  if (a === 'send') return send(req.token, req.text, req.agent);
  if (a === 'activity') return activity(req.token);
  if (a === 'logout') return logout(req.token);
  if (a === 'bridge') return bridge(req.token);
  if (a === 'bridgePost') return bridgePost(req.token, req.text);
  if (a === 'reping') return reping(req.token, req.row);
  if (a === 'deltest') {
    var sh = ss_().getSheetByName(TAB);
    var v = sh.getRange(30, 1, 1, 4).getValues()[0];
    if (String(v[2] || '').indexOf('[TEST from the sweep') === 0) { sh.getRange(30, 1, 1, 4).clearContent(); return { ok: true }; }
    return { ok: false, err: 'no_match' };
  }
  return { ok: false, err: 'unknown_action' };
}

