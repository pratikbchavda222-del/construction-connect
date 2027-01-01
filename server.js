// Construction Connect — standalone public website server.
// Zero npm dependencies: plain Node.js (>=22.5) + built-in node:sqlite.
// Run: npm start   (env: PORT, ADMIN_KEY, DATA_DIR)
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = parseInt(process.env.PORT || '3000', 10);
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'construction-connect.db'));
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS profiles(
  id INTEGER PRIMARY KEY AUTOINCREMENT, device_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL, role TEXT NOT NULL, firm TEXT DEFAULT '', city TEXT DEFAULT '',
  area TEXT DEFAULT '', trades TEXT DEFAULT '', wants TEXT DEFAULT '',
  experience TEXT DEFAULT '', phone TEXT NOT NULL, photo TEXT DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS feed_posts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, device_id TEXT NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL, city TEXT DEFAULT '', phone TEXT DEFAULT '',
  caption TEXT DEFAULT '', photo TEXT DEFAULT '', deleted INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS feed_likes(
  post_id INTEGER NOT NULL, device_id TEXT NOT NULL, PRIMARY KEY(post_id, device_id));
CREATE TABLE IF NOT EXISTS feed_comments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, device_id TEXT NOT NULL,
  name TEXT NOT NULL, role TEXT DEFAULT '', text TEXT NOT NULL,
  deleted INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reels(
  id INTEGER PRIMARY KEY AUTOINCREMENT, device_id TEXT NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL, city TEXT DEFAULT '', phone TEXT DEFAULT '',
  caption TEXT DEFAULT '', video TEXT NOT NULL, deleted INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reel_likes(
  reel_id INTEGER NOT NULL, device_id TEXT NOT NULL, PRIMARY KEY(reel_id, device_id));
CREATE TABLE IF NOT EXISTS reel_comments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, reel_id INTEGER NOT NULL, device_id TEXT NOT NULL,
  name TEXT NOT NULL, role TEXT DEFAULT '', text TEXT NOT NULL,
  deleted INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS stories(
  id INTEGER PRIMARY KEY AUTOINCREMENT, device_id TEXT NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL, city TEXT DEFAULT '', phone TEXT DEFAULT '',
  caption TEXT DEFAULT '', photo TEXT DEFAULT '', highlight INTEGER DEFAULT 0,
  deleted INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS requirements(
  id INTEGER PRIMARY KEY AUTOINCREMENT, device_id TEXT NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL, city TEXT DEFAULT '', phone TEXT DEFAULT '',
  category TEXT NOT NULL, title TEXT NOT NULL, details TEXT DEFAULT '',
  budget TEXT DEFAULT '', status TEXT DEFAULT 'open', deleted INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS enquiries(
  id INTEGER PRIMARY KEY AUTOINCREMENT, target_type TEXT NOT NULL, target_id INTEGER NOT NULL,
  owner_device TEXT NOT NULL, from_device TEXT NOT NULL, name TEXT NOT NULL,
  phone TEXT NOT NULL, message TEXT DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT, target_type TEXT NOT NULL, target_id INTEGER NOT NULL,
  target_device TEXT DEFAULT '', reporter_device TEXT NOT NULL, reason TEXT NOT NULL,
  status TEXT DEFAULT 'pending', created_at INTEGER NOT NULL,
  UNIQUE(target_type, target_id, reporter_device));
CREATE TABLE IF NOT EXISTS blocks(
  device_id TEXT NOT NULL, blocked_device TEXT NOT NULL, blocked_name TEXT DEFAULT '',
  created_at INTEGER NOT NULL, PRIMARY KEY(device_id, blocked_device));
CREATE TABLE IF NOT EXISTS banned(device_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_device TEXT NOT NULL,
  actor_device TEXT NOT NULL, actor_name TEXT NOT NULL, actor_role TEXT DEFAULT '',
  type TEXT NOT NULL, target_type TEXT DEFAULT '', target_id INTEGER DEFAULT 0,
  preview TEXT DEFAULT '', is_read INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_notifications_owner ON notifications(owner_device, id DESC);
CREATE TABLE IF NOT EXISTS story_views(
  story_id INTEGER NOT NULL, viewer_device TEXT NOT NULL,
  name TEXT DEFAULT '', role TEXT DEFAULT '', city TEXT DEFAULT '',
  created_at INTEGER NOT NULL, PRIMARY KEY(story_id, viewer_device));
CREATE TABLE IF NOT EXISTS profile_views(
  profile_id INTEGER NOT NULL, viewer_device TEXT NOT NULL,
  name TEXT DEFAULT '', role TEXT DEFAULT '', city TEXT DEFAULT '',
  created_at INTEGER NOT NULL, PRIMARY KEY(profile_id, viewer_device));
CREATE TABLE IF NOT EXISTS conversations(
  id INTEGER PRIMARY KEY AUTOINCREMENT, a_device TEXT NOT NULL, b_device TEXT NOT NULL,
  a_name TEXT DEFAULT '', a_role TEXT DEFAULT '', b_name TEXT DEFAULT '', b_role TEXT DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE(a_device, b_device));
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
  sender_device TEXT NOT NULL, text TEXT NOT NULL,
  is_read INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id);
CREATE TABLE IF NOT EXISTS accounts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL, phone TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL, role TEXT NOT NULL, city TEXT DEFAULT '',
  pass_salt TEXT NOT NULL, pass_hash TEXT NOT NULL,
  device_id TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);
CREATE TABLE IF NOT EXISTS comment_likes(
  comment_type TEXT NOT NULL, comment_id INTEGER NOT NULL, device_id TEXT NOT NULL,
  created_at INTEGER NOT NULL, PRIMARY KEY(comment_type, comment_id, device_id));
`);
// migration: posts/reels/stories par hashtags column (purani DB safe)
for (const t of ['feed_posts', 'reels', 'stories']) {
  const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
  if (!cols.includes('hashtags')) {
    db.exec(`ALTER TABLE ${t} ADD COLUMN hashtags TEXT DEFAULT ''`);
  }
}
// migration: purani DB mein comments par parent_id (reply threading) add karo
for (const t of ['feed_comments', 'reel_comments']) {
  const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
  if (!cols.includes('parent_id')) {
    db.exec(`ALTER TABLE ${t} ADD COLUMN parent_id INTEGER DEFAULT NULL`);
  }
}

const ROLES = ['contractor', 'builder', 'broker', 'supplier', 'customer'];
const CATEGORIES = ['work-available', 'work-wanted', 'property-sale-rent', 'plot-land',
  'material-available', 'material-wanted', 'property-wanted', 'construction-wanted'];
const REASONS = ['fraud', 'spam', 'fake', 'abusive', 'inappropriate'];
const TABLES = { feed: 'feed_posts', reel: 'reels', story: 'stories',
  requirement: 'requirements', profile: 'profiles',
  feed_comment: 'feed_comments', reel_comment: 'reel_comments' };
const DAY = 24 * 60 * 60 * 1000;

// ---------- helpers ----------
const now = () => Date.now();
function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
function normPhone(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d;
}
function validPhone(p) { return /^[6-9]\d{9}$/.test(normPhone(p)); }
function isBanned(device) {
  return !!db.prepare('SELECT 1 FROM banned WHERE device_id=?').get(device);
}
function reportCount(type, id) {
  const r = db.prepare(
    "SELECT COUNT(DISTINCT reporter_device) c FROM reports WHERE target_type=? AND target_id=? AND status='pending'"
  ).get(type, id);
  return r ? r.c : 0;
}
// content is visible unless deleted, author banned, or 3+ pending reports (auto-hide)
function visible(type, row) {
  if (!row || row.deleted) return false;
  if (isBanned(row.device_id)) return false;
  if (reportCount(type, row.id) >= 3) return false;
  return true;
}
function blockedSet(device) {
  if (!device) return new Set();
  return new Set(db.prepare('SELECT blocked_device FROM blocks WHERE device_id=?')
    .all(device).map(r => r.blocked_device));
}
function authorFields(b) {
  return {
    device_id: clean(b.device_id, 80), name: clean(b.name, 60),
    role: ROLES.includes(b.role) ? b.role : 'customer',
    city: clean(b.city, 60), phone: normPhone(clean(b.phone, 15)),
  };
}
// notification banao — apne khud ke action par kabhi nahi
function notify(ownerDevice, actor, type, targetType, targetId, preview) {
  try {
    if (!ownerDevice || !actor.device_id || ownerDevice === actor.device_id) return;
    if (isBanned(actor.device_id)) return;
    let name = actor.name;
    if (!name) {
      const prof = db.prepare('SELECT name, role FROM profiles WHERE device_id=?').get(actor.device_id);
      name = prof ? prof.name : 'Someone';
      if (prof && !actor.role) actor = { ...actor, role: prof.role };
    }
    // like dobara-dobara karke spam na ho: purani same like notification hata do
    if (type.startsWith('like')) {
      db.prepare(`DELETE FROM notifications WHERE owner_device=? AND actor_device=?
        AND type=? AND target_id=?`).run(ownerDevice, actor.device_id, type, targetId);
    }
    db.prepare(`INSERT INTO notifications(owner_device,actor_device,actor_name,actor_role,
      type,target_type,target_id,preview,created_at) VALUES(?,?,?,?,?,?,?,?,?)`)
      .run(ownerDevice, actor.device_id, clean(name, 60), actor.role || '', type,
        targetType || '', targetId || 0, clean(preview || '', 140), now());
  } catch { /* notification fail ho toh main action na ruke */ }
}
function checkAuthor(a, needPhone) {
  if (!a.device_id || a.device_id.length < 8) return 'device_id missing';
  if (!a.name) return 'Please enter your name';
  if (needPhone && !validPhone(a.phone)) return 'Please enter a valid 10-digit mobile number';
  if (isBanned(a.device_id)) return 'You are banned from posting';
  return null;
}

// ---------- accounts / permanent login (Instagram style) ----------
const SESSION_DAYS = 90;
function normUsername(u) { return clean(u, 30).toLowerCase().replace(/^@/, ''); }
function validUsername(u) {
  return /^[a-z0-9_.]{3,30}$/.test(u) && !u.startsWith('.') && !u.endsWith('.') && !u.includes('..');
}
function normEmail(e) { return clean(e, 120).toLowerCase(); }
function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}
function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
}
function passwordOk(password, account) {
  const got = Buffer.from(hashPassword(password, account.pass_salt), 'hex');
  const want = Buffer.from(account.pass_hash, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sessionAccount(req) {
  const token = parseCookies(req).cc_session;
  if (!token) return null;
  const th = crypto.createHash('sha256').update(token).digest('hex');
  const row = db.prepare(`SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.token_hash=? AND s.expires_at>?`).get(th, now());
  return row || null;
}
function setSessionCookie(req, res, accountId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const th = crypto.createHash('sha256').update(token).digest('hex');
  db.prepare('INSERT INTO sessions(token_hash,account_id,created_at,expires_at) VALUES(?,?,?,?)')
    .run(th, accountId, now(), now() + SESSION_DAYS * DAY);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `cc_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}
function clearSessionCookie(req, res) {
  const token = parseCookies(req).cc_session;
  if (token) {
    const th = crypto.createHash('sha256').update(token).digest('hex');
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(th);
  }
  res.setHeader('Set-Cookie', 'cc_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}
function accountByDevice(device) {
  return device ? db.prepare('SELECT * FROM accounts WHERE device_id=?').get(device) : null;
}
function usernameOf(device) {
  const a = accountByDevice(device);
  return a ? a.username : '';
}
// sirf apne account ki private details (email/phone) — dusre ko kabhi nahi
function ownAccount(account) {
  const prof = profileOf(account.device_id);
  return { id: account.id, username: account.username, email: account.email,
    phone: account.phone, name: account.name, role: account.role, city: account.city,
    photo: prof ? prof.photo : '', created_at: account.created_at };
}

// hashtags: array ya string lo, saaf karo, max 5, JSON string mein save karo
function cleanHashtags(input) {
  let list = [];
  if (Array.isArray(input)) list = input;
  else if (typeof input === 'string') list = input.split(/[\s,]+/);
  const seen = new Set(); const out = [];
  for (const raw of list) {
    const tag = String(raw || '').replace(/^#+/, '')
      .replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 30);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); out.push(tag);
    if (out.length >= 5) break; // 5 se zyada nahi
  }
  return out;
}
function parseHashtags(stored) {
  try { const v = JSON.parse(stored || '[]'); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function hasHashtag(row, tag) {
  const t = String(tag || '').replace(/^#+/, '').toLowerCase();
  return parseHashtags(row.hashtags).some(x => x.toLowerCase() === t);
}

// rate limiting (in-memory, light)
const hits = new Map();
function rateOk(key, limit, windowMs) {
  const t = now();
  const arr = (hits.get(key) || []).filter(x => t - x < windowMs);
  if (arr.length >= limit) { hits.set(key, arr); return false; }
  arr.push(t); hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  return true;
}

// ---------- uploads (base64 JSON, magic-byte checked) ----------
const IMG_TYPES = [
  { ext: 'jpg', mime: 'image/jpeg', magic: b => b[0] === 0xFF && b[1] === 0xD8 },
  { ext: 'png', mime: 'image/png', magic: b => b[0] === 0x89 && b[1] === 0x50 },
  { ext: 'webp', mime: 'image/webp', magic: b => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  { ext: 'gif', mime: 'image/gif', magic: b => b.toString('ascii', 0, 3) === 'GIF' },
];
const VID_TYPES = [
  { ext: 'mp4', mime: 'video/mp4', magic: b => b.toString('ascii', 4, 8) === 'ftyp' },
  { ext: 'webm', mime: 'video/webm', magic: b => b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3 },
  { ext: 'mov', mime: 'video/quicktime', magic: b => b.toString('ascii', 4, 8) === 'ftyp' },
];
function saveUpload(dataUrl, kind) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  const m = dataUrl.match(/^data:[^;]+;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('Invalid file');
  const buf = Buffer.from(m[1], 'base64');
  const max = kind === 'video' ? 25 * 1024 * 1024 : 6 * 1024 * 1024;
  if (buf.length > max) throw new Error(kind === 'video' ? 'Please keep the video under 25MB' : 'Please keep the photo under 6MB');
  if (buf.length < 20) throw new Error('Invalid file');
  const types = kind === 'video' ? VID_TYPES : IMG_TYPES;
  const t = types.find(x => x.magic(buf));
  if (!t) throw new Error(kind === 'video' ? 'Only MP4/WebM/MOV videos are supported' : 'Only JPG/PNG/WebP photos are supported');
  const name = crypto.randomBytes(12).toString('hex') + '.' + t.ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  return '/uploads/' + name;
}

// ---------- http plumbing ----------
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 36 * 1024 * 1024) { reject(new Error('Request too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.mov': 'video/quicktime', '.svg': 'image/svg+xml' };
function serveFile(res, filePath, req) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range && type.startsWith('video/')) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416); return res.end(); }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Content-Length': end - start + 1, 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': filePath.includes('uploads') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(filePath).pipe(res);
  });
}

// ---------- serializers (never expose device_id of others, enquiry phones, etc.) ----------
// PRIVACY: mobile number kabhi dusre user ko nahi jata. Sirf apne /api/me
// response mein apna number include hota hai (includePhone=true).
function pubProfile(r, includePhone) {
  const out = { id: r.id, name: r.name, username: usernameOf(r.device_id), role: r.role, firm: r.firm, city: r.city, area: r.area,
    trades: r.trades, wants: r.wants, experience: r.experience,
    photo: r.photo, created_at: r.created_at, mine: false, _dev: r.device_id };
  if (includePhone) out.phone = r.phone;
  return out;
}
// author ki profile photo (profiles table se) — phone/device kabhi nahi jata
const photoStmt = () => db.prepare('SELECT photo FROM profiles WHERE device_id=?');
function authorPhoto(device) {
  if (!device) return '';
  const r = photoStmt().get(device);
  return r && r.photo ? r.photo : '';
}
function strip(rows, device) {
  return rows.map(r => { const mine = r._dev === device; delete r._dev; r.mine = mine; return r; });
}
function feedRow(r, device) {
  const likes = db.prepare('SELECT COUNT(*) c FROM feed_likes WHERE post_id=?').get(r.id).c;
  const liked = device ? !!db.prepare('SELECT 1 FROM feed_likes WHERE post_id=? AND device_id=?').get(r.id, device) : false;
  const comments = db.prepare('SELECT COUNT(*) c FROM feed_comments WHERE post_id=? AND deleted=0').get(r.id).c;
  return { id: r.id, name: r.name, username: usernameOf(r.device_id), role: r.role, city: r.city, author_photo: authorPhoto(r.device_id),
    caption: r.caption, hashtags: parseHashtags(r.hashtags), photo: r.photo, created_at: r.created_at, likes, liked, comments, _dev: r.device_id };
}
function reelRow(r, device) {
  const likes = db.prepare('SELECT COUNT(*) c FROM reel_likes WHERE reel_id=?').get(r.id).c;
  const liked = device ? !!db.prepare('SELECT 1 FROM reel_likes WHERE reel_id=? AND device_id=?').get(r.id, device) : false;
  const comments = db.prepare('SELECT COUNT(*) c FROM reel_comments WHERE reel_id=? AND deleted=0').get(r.id).c;
  return { id: r.id, name: r.name, username: usernameOf(r.device_id), role: r.role, city: r.city, author_photo: authorPhoto(r.device_id),
    caption: r.caption, hashtags: parseHashtags(r.hashtags), video: r.video, created_at: r.created_at, likes, liked, comments, _dev: r.device_id };
}
function reqRow(r) {
  return { id: r.id, name: r.name, username: usernameOf(r.device_id), role: r.role, city: r.city, author_photo: authorPhoto(r.device_id),
    category: r.category, title: r.title, details: r.details, budget: r.budget,
    status: r.status, created_at: r.created_at, _dev: r.device_id };
}
function storyRow(r, device) {
  const out = { id: r.id, name: r.name, username: usernameOf(r.device_id), role: r.role, city: r.city, author_photo: authorPhoto(r.device_id),
    caption: r.caption, hashtags: parseHashtags(r.hashtags), photo: r.photo, highlight: !!r.highlight,
    created_at: r.created_at, _dev: r.device_id };
  // views count sirf owner ko
  if (device && r.device_id === device) {
    out.views = db.prepare('SELECT COUNT(*) c FROM story_views WHERE story_id=?').get(r.id).c;
  }
  return out;
}

// ---------- chat helpers ----------
function profileOf(device) {
  return db.prepare('SELECT * FROM profiles WHERE device_id=?').get(device);
}
function otherInfo(conv, device) {
  const otherDevice = conv.a_device === device ? conv.b_device : conv.a_device;
  const prof = profileOf(otherDevice);
  if (prof) return { name: prof.name, username: usernameOf(otherDevice), role: prof.role, city: prof.city, photo: prof.photo, profile_id: prof.id };
  const isA = conv.a_device !== device;
  return { name: (isA ? conv.a_name : conv.b_name) || 'User',
    role: (isA ? conv.a_role : conv.b_role) || 'customer', city: '', photo: '', profile_id: null };
}
function chatBlocked(d1, d2) {
  if (isBanned(d1) || isBanned(d2)) return true;
  return !!db.prepare(`SELECT 1 FROM blocks WHERE (device_id=? AND blocked_device=?)
    OR (device_id=? AND blocked_device=?)`).get(d1, d2, d2, d1);
}
// target reference se dusre ka device nikalo (device_id client ko kabhi nahi jata)
function resolveChatTarget(b) {
  if (b.target_type === 'enquiry') {
    const e = db.prepare('SELECT * FROM enquiries WHERE id=?').get(parseInt(b.target_id, 10) || 0);
    return e ? { device: e.from_device, name: e.name, role: '' } : null;
  }
  const table = TABLES[b.target_type];
  if (!table) return null;
  const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(parseInt(b.target_id, 10) || 0);
  if (!row) return null;
  return { device: row.device_id, name: row.name, role: row.role || '' };
}
function getOrCreateConv(me, other) {
  const [a, b] = me.device_id < other.device
    ? [{ device: me.device_id, name: me.name, role: me.role }, other]
    : [other, { device: me.device_id, name: me.name, role: me.role }];
  let conv = db.prepare('SELECT * FROM conversations WHERE a_device=? AND b_device=?')
    .get(a.device, b.device);
  if (!conv) {
    const info = db.prepare(`INSERT INTO conversations(a_device,b_device,a_name,a_role,b_name,b_role,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?)`).run(a.device, b.device, clean(a.name || '', 60), a.role || '',
      clean(b.name || '', 60), b.role || '', now(), now());
    conv = db.prepare('SELECT * FROM conversations WHERE id=?').get(info.lastInsertRowid);
  }
  return conv;
}
function convSummary(conv, device) {
  const last = db.prepare('SELECT * FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 1').get(conv.id);
  const unread = db.prepare(`SELECT COUNT(*) c FROM messages WHERE conversation_id=?
    AND sender_device<>? AND is_read=0`).get(conv.id, device).c;
  return { id: conv.id, other: otherInfo(conv, device),
    last_message: last ? last.text : '', last_at: last ? last.created_at : conv.created_at,
    last_mine: last ? last.sender_device === device : false, unread };
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname;
  const q = Object.fromEntries(url.searchParams);
  const account = sessionAccount(req);
  // login hai toh pehchan account ki hai, device_id jo bhi bheja ho
  const device = account ? account.device_id : clean(q.device_id || '', 80);
  const ip = req.socket.remoteAddress || 'ip';
  const isAdmin = ADMIN_KEY && req.headers['x-admin-key'] === ADMIN_KEY;

  if (req.method === 'GET') {
    if (p === '/api/auth/me') {
      if (!account) return send(res, 401, { error: 'Please log in' });
      return send(res, 200, { account: ownAccount(account) });
    }
    if (p === '/api/auth/username-available') {
      const u = normUsername(q.username || '');
      if (!validUsername(u)) return send(res, 200, { available: false,
        message: 'Use 3-30 small letters, numbers, dots or underscores' });
      const taken = db.prepare('SELECT 1 FROM accounts WHERE username=?').get(u);
      return send(res, 200, { available: !taken,
        message: taken ? 'This username is already taken' : 'Username is available' });
    }
    if (p === '/api/admin/users' || p === '/api/admin/users.csv') {
      if (!isAdmin) return send(res, 403, { error: 'Incorrect admin key' });
      let rows = db.prepare('SELECT * FROM accounts ORDER BY id ASC').all();
      if (q.search) {
        const t = q.search.toLowerCase();
        rows = rows.filter(r => (r.name + ' ' + r.username + ' ' + r.email + ' ' + r.phone +
          ' ' + r.role + ' ' + r.city).toLowerCase().includes(t));
      }
      const users = rows.map(r => ({
        id: r.id, name: r.name, username: r.username, email: r.email, phone: r.phone,
        role: r.role, city: r.city, created_at: r.created_at,
        posts: db.prepare(`SELECT (SELECT COUNT(*) FROM feed_posts WHERE device_id=? AND deleted=0)
          + (SELECT COUNT(*) FROM reels WHERE device_id=? AND deleted=0)
          + (SELECT COUNT(*) FROM requirements WHERE device_id=? AND deleted=0) c`)
          .get(r.device_id, r.device_id, r.device_id).c,
      }));
      if (p.endsWith('.csv')) {
        const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
        const lines = [['Name','Username','Email','Mobile','Role','City','Joined','Posts'].join(',')];
        for (const u of users) lines.push([u.name, u.username, u.email, u.phone, u.role,
          u.city, new Date(u.created_at).toISOString(), u.posts].map(cell).join(','));
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="construction-connect-users.csv"',
          'Cache-Control': 'no-store' });
        return res.end(lines.join('\n'));
      }
      return send(res, 200, { total: users.length, users });
    }
    if (p === '/api/health') return send(res, 200, { ok: true, app: 'construction-connect' });
    if (p === '/api/feed') {
      const blocked = blockedSet(device);
      let rows = db.prepare('SELECT * FROM feed_posts ORDER BY id DESC LIMIT 200').all()
        .filter(r => visible('feed', r) && !blocked.has(r.device_id));
      if (q.hashtag) rows = rows.filter(r => hasHashtag(r, q.hashtag));
      return send(res, 200, { posts: strip(rows.map(r => feedRow(r, device)), device) });
    }
    if (p === '/api/reels') {
      const blocked = blockedSet(device);
      let rows = db.prepare('SELECT * FROM reels ORDER BY id DESC LIMIT 200').all()
        .filter(r => visible('reel', r) && !blocked.has(r.device_id));
      if (q.hashtag) rows = rows.filter(r => hasHashtag(r, q.hashtag));
      return send(res, 200, { reels: strip(rows.map(r => reelRow(r, device)), device) });
    }
    if (p === '/api/stories') {
      const blocked = blockedSet(device);
      const rows = db.prepare('SELECT * FROM stories ORDER BY id DESC LIMIT 300').all()
        .filter(r => visible('story', r) && !blocked.has(r.device_id));
      const fresh = rows.filter(r => now() - r.created_at < DAY);
      const highlights = rows.filter(r => r.highlight);
      return send(res, 200, { stories: strip(fresh.map(r => storyRow(r, device)), device),
        highlights: strip(highlights.map(r => storyRow(r, device)), device) });
    }
    if (p === '/api/requirements') {
      const blocked = blockedSet(device);
      let rows = db.prepare('SELECT * FROM requirements ORDER BY id DESC LIMIT 300').all()
        .filter(r => visible('requirement', r) && !blocked.has(r.device_id));
      if (q.category && CATEGORIES.includes(q.category)) rows = rows.filter(r => r.category === q.category);
      if (q.role && ROLES.includes(q.role)) rows = rows.filter(r => r.role === q.role);
      if (q.city) rows = rows.filter(r => r.city.toLowerCase().includes(q.city.toLowerCase()));
      if (q.search) {
        const s = q.search.toLowerCase();
        rows = rows.filter(r => (r.title + ' ' + r.details + ' ' + r.name + ' ' + r.city).toLowerCase().includes(s));
      }
      return send(res, 200, { requirements: strip(rows.map(reqRow), device) });
    }
    if (p === '/api/profiles') {
      const blocked = blockedSet(device);
      let rows = db.prepare('SELECT * FROM profiles ORDER BY id DESC LIMIT 300').all()
        .filter(r => !isBanned(r.device_id) && reportCount('profile', r.id) < 3 && !blocked.has(r.device_id));
      if (q.role && ROLES.includes(q.role)) rows = rows.filter(r => r.role === q.role);
      if (q.city) rows = rows.filter(r => r.city.toLowerCase().includes(q.city.toLowerCase()));
      if (q.search) {
        const s = q.search.toLowerCase();
        rows = rows.filter(r => (r.name + ' ' + r.firm + ' ' + r.trades + ' ' + r.wants + ' ' + r.city).toLowerCase().includes(s));
      }
      return send(res, 200, { profiles: strip(rows.map(r => pubProfile(r)), device) });
    }
    if (p === '/api/me') {
      if (!device) return send(res, 400, { error: 'device_id required' });
      const prof = db.prepare('SELECT * FROM profiles WHERE device_id=?').get(device);
      const myFeed = db.prepare('SELECT * FROM feed_posts WHERE device_id=? AND deleted=0 ORDER BY id DESC').all(device);
      const myReels = db.prepare('SELECT * FROM reels WHERE device_id=? AND deleted=0 ORDER BY id DESC').all(device);
      const myReqs = db.prepare('SELECT * FROM requirements WHERE device_id=? AND deleted=0 ORDER BY id DESC').all(device);
      const myStories = db.prepare('SELECT * FROM stories WHERE device_id=? AND deleted=0 ORDER BY id DESC').all(device);
      const enquiries = db.prepare('SELECT * FROM enquiries WHERE owner_device=? ORDER BY id DESC LIMIT 100').all(device)
        .map(e => ({ id: e.id, target_type: e.target_type, target_id: e.target_id,
          name: e.name, photo: authorPhoto(e.from_device),
          role: (profileOf(e.from_device) || {}).role || '',
          message: e.message, created_at: e.created_at }));
      const blocks = db.prepare('SELECT blocked_device, blocked_name FROM blocks WHERE device_id=?').all(device)
        .map(b => ({ device: b.blocked_device, name: b.blocked_name }));
      const profileViewers = prof
        ? db.prepare('SELECT viewer_device, name, role, city, created_at FROM profile_views WHERE profile_id=? ORDER BY created_at DESC LIMIT 200').all(prof.id)
            .map(v => ({ name: v.name, role: v.role, city: v.city, created_at: v.created_at,
              photo: authorPhoto(v.viewer_device) }))
        : [];
      return send(res, 200, {
        profile: prof ? strip([pubProfile(prof, true)], device)[0] : null,
        profile_views: profileViewers.length, profile_viewers: profileViewers,
        posts: strip(myFeed.map(r => feedRow(r, device)), device),
        reels: strip(myReels.map(r => reelRow(r, device)), device),
        requirements: strip(myReqs.map(reqRow), device),
        highlights: strip(myStories.filter(r => r.highlight).map(r => storyRow(r, device)), device),
        enquiries, blocks, is_admin: !!isAdmin,
        account: account ? ownAccount(account) : null,
      });
    }
    if (p === '/api/notifications') {
      if (!device) return send(res, 400, { error: 'device_id required' });
      const blocked = blockedSet(device);
      const rows = db.prepare(
        'SELECT * FROM notifications WHERE owner_device=? ORDER BY id DESC LIMIT 100')
        .all(device).filter(r => !blocked.has(r.actor_device) && !isBanned(r.actor_device));
      const unread = rows.filter(r => !r.is_read).length;
      return send(res, 200, { unread, notifications: rows.map(r => ({
        id: r.id, actor_name: r.actor_name, actor_role: r.actor_role,
        actor_photo: authorPhoto(r.actor_device), type: r.type,
        target_type: r.target_type, target_id: r.target_id, preview: r.preview,
        is_read: !!r.is_read, created_at: r.created_at })) });
    }
    if (p === '/api/chats') {
      if (!device) return send(res, 400, { error: 'device_id required' });
      const convs = db.prepare(`SELECT * FROM conversations WHERE a_device=? OR b_device=?
        ORDER BY updated_at DESC LIMIT 100`).all(device, device)
        .filter(c => !chatBlocked(device, c.a_device === device ? c.b_device : c.a_device)
          || db.prepare('SELECT 1 FROM messages WHERE conversation_id=?').get(c.id));
      const chats = convs.map(c => convSummary(c, device))
        .filter(c => c.last_message || c.unread);
      return send(res, 200, { chats, unread: chats.reduce((n, c) => n + c.unread, 0) });
    }
    if (p === '/api/chat') {
      if (!device) return send(res, 400, { error: 'device_id required' });
      const conv = db.prepare('SELECT * FROM conversations WHERE id=?').get(parseInt(q.id, 10) || 0);
      if (!conv || (conv.a_device !== device && conv.b_device !== device)) {
        return send(res, 404, { error: 'Chat not found' });
      }
      const rows = db.prepare(`SELECT * FROM messages WHERE conversation_id=?
        ORDER BY id ASC LIMIT 300`).all(conv.id);
      return send(res, 200, { conversation: { id: conv.id, other: otherInfo(conv, device) },
        messages: rows.map(m => ({ id: m.id, text: m.text, mine: m.sender_device === device,
          created_at: m.created_at })) });
    }
    if (p === '/api/comments') {
      const type = q.type === 'reel' ? 'reel' : 'feed';
      const table = type === 'reel' ? 'reel_comments' : 'feed_comments';
      const col = type === 'reel' ? 'reel_id' : 'post_id';
      const blocked = blockedSet(device);
      const rows = db.prepare(`SELECT * FROM ${table} WHERE ${col}=? AND deleted=0 ORDER BY id ASC LIMIT 300`)
        .all(parseInt(q.id, 10) || 0)
        .filter(r => !isBanned(r.device_id) && !blocked.has(r.device_id)
          && reportCount(type + '_comment', r.id) < 3);
      return send(res, 200, { comments: rows.map(r => {
        const likes = db.prepare(
          'SELECT COUNT(*) c FROM comment_likes WHERE comment_type=? AND comment_id=?')
          .get(type, r.id).c;
        const liked = device ? !!db.prepare(
          'SELECT 1 FROM comment_likes WHERE comment_type=? AND comment_id=? AND device_id=?')
          .get(type, r.id, device) : false;
        return { id: r.id, parent_id: r.parent_id || null, name: r.name,
          username: usernameOf(r.device_id), role: r.role,
          photo: authorPhoto(r.device_id),
          text: r.text, created_at: r.created_at, mine: r.device_id === device, likes, liked };
      }) });
    }
    if (p === '/api/story/viewers') {
      const story = db.prepare('SELECT * FROM stories WHERE id=?').get(parseInt(q.id, 10) || 0);
      if (!story) return send(res, 404, { error: 'Story not found' });
      if (!device || story.device_id !== device) {
        return send(res, 403, { error: 'Only the story owner can see the viewers' });
      }
      const viewers = db.prepare(
        'SELECT viewer_device, name, role, city, created_at FROM story_views WHERE story_id=? ORDER BY created_at DESC LIMIT 300')
        .all(story.id)
        .map(v => ({ name: v.name, role: v.role, city: v.city, created_at: v.created_at,
          photo: authorPhoto(v.viewer_device) }));
      return send(res, 200, { views: viewers.length, viewers });
    }
    if (p === '/api/admin/reports') {
      if (!isAdmin) return send(res, 403, { error: 'Incorrect admin key' });
      const rows = db.prepare(
        `SELECT target_type, target_id, target_device, COUNT(DISTINCT reporter_device) reporters,
                GROUP_CONCAT(DISTINCT reason) reasons, MIN(created_at) first_at
         FROM reports WHERE status='pending' GROUP BY target_type, target_id ORDER BY reporters DESC, first_at ASC`
      ).all().map(r => {
        let preview = '';
        const table = TABLES[r.target_type];
        if (table) {
          const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(r.target_id);
          if (row) preview = clean(row.caption || row.title || row.text || row.name || '', 140);
        }
        return { ...r, preview };
      });
      return send(res, 200, { reports: rows });
    }
    return send(res, 404, { error: 'Not found' });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!rateOk('all:' + ip, 240, 60 * 1000)) return send(res, 429, { error: 'Too many requests. Please slow down and try again.' });
  const b = await readBody(req);
  const a = authorFields(b);
  const postLimit = () => rateOk('post:' + (a.device_id || ip), 40, 60 * 60 * 1000);
  // login hai toh author hamesha account se — koi dusre ke naam se post nahi kar sakta
  if (account) {
    a.device_id = account.device_id; a.name = account.name; a.role = account.role;
    a.city = account.city; a.phone = account.phone;
  }
  const PUBLIC_POSTS = ['/api/auth/signup', '/api/auth/login', '/api/auth/logout',
    '/api/story/view', '/api/profile/view', '/api/admin/action', '/api/admin/reset-password'];
  if (!account && !PUBLIC_POSTS.includes(p)) {
    return send(res, 401, { error: 'Please log in or create an account first', login_required: true });
  }

  try {
    if (p === '/api/auth/signup') {
      if (!rateOk('signup:' + ip, 20, 60 * 60 * 1000)) {
        return send(res, 429, { error: 'Too many attempts. Please try again later.' });
      }
      const name = clean(b.name, 60);
      const username = normUsername(b.username || '');
      const email = normEmail(b.email || '');
      const phone = normPhone(clean(b.phone, 15));
      const city = clean(b.city, 60);
      const role = ROLES.includes(b.role) ? b.role : null;
      const password = String(b.password || '');
      if (!name) return send(res, 400, { error: 'Please enter your full name' });
      if (!validUsername(username)) return send(res, 400, { error: 'Username must be 3-30 characters: small letters, numbers, dots or underscores only' });
      if (!validEmail(email)) return send(res, 400, { error: 'Please enter a valid email address' });
      if (!validPhone(phone)) return send(res, 400, { error: 'Please enter a valid 10-digit mobile number' });
      if (!role) return send(res, 400, { error: 'Please choose who you are' });
      if (!city) return send(res, 400, { error: 'Please enter your city' });
      if (password.length < 6) return send(res, 400, { error: 'Password must be at least 6 characters' });
      if (db.prepare('SELECT 1 FROM accounts WHERE username=?').get(username)) {
        return send(res, 409, { error: 'This username is already taken. Please choose another.' });
      }
      if (db.prepare('SELECT 1 FROM accounts WHERE email=?').get(email)) {
        return send(res, 409, { error: 'An account with this email already exists. Please log in.' });
      }
      if (db.prepare('SELECT 1 FROM accounts WHERE phone=?').get(phone)) {
        return send(res, 409, { error: 'An account with this mobile number already exists. Please log in.' });
      }
      // is device par pehle se profile/posts hain (purana bina-login user ya dummy)
      // toh wahi device account se jod do — purana content account ka ho jayega
      const guestDevice = clean(b.device_id, 80);
      let deviceId = 'acc-' + crypto.randomUUID();
      if (guestDevice.length >= 8 && !accountByDevice(guestDevice)) deviceId = guestDevice;
      if (isBanned(deviceId)) return send(res, 403, { error: 'You are banned from posting' });
      const { salt, hash } = makePassword(password);
      const info = db.prepare(`INSERT INTO accounts(username,email,phone,name,role,city,
        pass_salt,pass_hash,device_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
        .run(username, email, phone, name, role, city, salt, hash, deviceId, now(), now());
      const prof = db.prepare('SELECT * FROM profiles WHERE device_id=?').get(deviceId);
      if (prof) {
        db.prepare(`UPDATE profiles SET name=?, role=?, city=?, phone=?, updated_at=?
          WHERE device_id=?`).run(name, role, city, phone, now(), deviceId);
      } else {
        db.prepare(`INSERT INTO profiles(device_id,name,role,city,phone,created_at,updated_at)
          VALUES(?,?,?,?,?,?,?)`).run(deviceId, name, role, city, phone, now(), now());
      }
      const acc = db.prepare('SELECT * FROM accounts WHERE id=?').get(info.lastInsertRowid);
      setSessionCookie(req, res, acc.id);
      return send(res, 200, { ok: true, account: ownAccount(acc) });
    }
    if (p === '/api/auth/login') {
      const identifier = clean(b.identifier, 120);
      const password = String(b.password || '');
      if (!rateOk('login:' + ip + ':' + identifier.toLowerCase(), 15, 15 * 60 * 1000)) {
        return send(res, 429, { error: 'Too many login attempts. Please wait 15 minutes and try again.' });
      }
      let acc = null;
      if (identifier.includes('@')) {
        acc = db.prepare('SELECT * FROM accounts WHERE email=?').get(normEmail(identifier));
      } else if (/^[+\d][\d\s-]{9,}$/.test(identifier) && validPhone(identifier)) {
        acc = db.prepare('SELECT * FROM accounts WHERE phone=?').get(normPhone(identifier));
      } else {
        acc = db.prepare('SELECT * FROM accounts WHERE username=?').get(normUsername(identifier));
      }
      if (!acc || !passwordOk(password, acc)) {
        return send(res, 401, { error: 'Incorrect username, email, mobile number or password' });
      }
      if (isBanned(acc.device_id)) return send(res, 403, { error: 'You are banned from posting' });
      setSessionCookie(req, res, acc.id);
      return send(res, 200, { ok: true, account: ownAccount(acc) });
    }
    if (p === '/api/auth/logout') {
      clearSessionCookie(req, res);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/reset-password') {
      if (!isAdmin) return send(res, 403, { error: 'Incorrect admin key' });
      const acc = db.prepare('SELECT * FROM accounts WHERE id=?')
        .get(parseInt(b.account_id, 10) || 0);
      if (!acc) return send(res, 404, { error: 'User not found' });
      const password = String(b.new_password || '');
      if (password.length < 6) return send(res, 400, { error: 'Password must be at least 6 characters' });
      const { salt, hash } = makePassword(password);
      db.prepare('UPDATE accounts SET pass_salt=?, pass_hash=?, updated_at=? WHERE id=?')
        .run(salt, hash, now(), acc.id);
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(acc.id);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/profile') {
      // profile edit mein form ke naye name/role/city/phone hi lagenge
      a.name = clean(b.name, 60) || a.name;
      if (ROLES.includes(b.role)) a.role = b.role;
      a.city = clean(b.city, 60);
      if (b.phone) a.phone = normPhone(clean(b.phone, 15));
      const err = checkAuthor(a, true); if (err) return send(res, 400, { error: err });
      if (account && db.prepare('SELECT 1 FROM accounts WHERE phone=? AND id<>?')
          .get(a.phone, account.id)) {
        return send(res, 409, { error: 'This mobile number is already used by another account' });
      }
      if (!postLimit()) return send(res, 429, { error: 'You are posting too much. Please try again after some time.' });
      const photo = b.photo ? saveUpload(b.photo, 'image') : clean(b.photo_url, 200);
      const vals = [a.name, a.role, clean(b.firm, 80), a.city, clean(b.area, 80),
        clean(b.trades, 200), clean(b.wants, 200), clean(b.experience, 40), a.phone, photo];
      const existing = db.prepare('SELECT id, photo FROM profiles WHERE device_id=?').get(a.device_id);
      if (existing) {
        db.prepare(`UPDATE profiles SET name=?, role=?, firm=?, city=?, area=?, trades=?,
          wants=?, experience=?, phone=?, photo=?, updated_at=? WHERE device_id=?`)
          .run(...vals.slice(0, 9), photo || existing.photo, now(), a.device_id);
      } else {
        db.prepare(`INSERT INTO profiles(device_id,name,role,firm,city,area,trades,wants,
          experience,phone,photo,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(a.device_id, ...vals, now(), now());
      }
      if (account) {
        const clash = db.prepare('SELECT 1 FROM accounts WHERE phone=? AND id<>?')
          .get(a.phone, account.id);
        if (clash) return send(res, 409, { error: 'This mobile number is already used by another account' });
        db.prepare('UPDATE accounts SET name=?, role=?, city=?, phone=?, updated_at=? WHERE id=?')
          .run(a.name, a.role, a.city, a.phone, now(), account.id);
      }
      const prof = db.prepare('SELECT * FROM profiles WHERE device_id=?').get(a.device_id);
      return send(res, 200, { ok: true, profile: strip([pubProfile(prof, true)], a.device_id)[0] });
    }
    if (p === '/api/feed') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      if (!postLimit()) return send(res, 429, { error: 'You are posting too much. Please try again after some time.' });
      const caption = clean(b.caption, 500);
      const photo = b.photo ? saveUpload(b.photo, 'image') : '';
      if (!caption && !photo) return send(res, 400, { error: 'Please add a photo or a caption' });
      const hashtags = JSON.stringify(cleanHashtags(b.hashtags));
      const info = db.prepare(`INSERT INTO feed_posts(device_id,name,role,city,phone,caption,hashtags,photo,created_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(a.device_id, a.name, a.role, a.city, a.phone, caption, hashtags, photo, now());
      const row = db.prepare('SELECT * FROM feed_posts WHERE id=?').get(info.lastInsertRowid);
      return send(res, 200, { ok: true, post: strip([feedRow(row, a.device_id)], a.device_id)[0] });
    }
    if (p === '/api/reels') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      if (!postLimit()) return send(res, 429, { error: 'You are posting too much. Please try again after some time.' });
      if (!b.video) return send(res, 400, { error: 'Please choose a video' });
      const video = saveUpload(b.video, 'video');
      const hashtags = JSON.stringify(cleanHashtags(b.hashtags));
      const info = db.prepare(`INSERT INTO reels(device_id,name,role,city,phone,caption,hashtags,video,created_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(a.device_id, a.name, a.role, a.city, a.phone, clean(b.caption, 500), hashtags, video, now());
      const row = db.prepare('SELECT * FROM reels WHERE id=?').get(info.lastInsertRowid);
      return send(res, 200, { ok: true, reel: strip([reelRow(row, a.device_id)], a.device_id)[0] });
    }
    if (p === '/api/stories') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      if (!postLimit()) return send(res, 429, { error: 'You are posting too much. Please try again after some time.' });
      const caption = clean(b.caption, 300);
      const photo = b.photo ? saveUpload(b.photo, 'image') : '';
      if (!caption && !photo) return send(res, 400, { error: 'Please add a photo or some text' });
      const hashtags = JSON.stringify(cleanHashtags(b.hashtags));
      const info = db.prepare(`INSERT INTO stories(device_id,name,role,city,phone,caption,hashtags,photo,highlight,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).run(a.device_id, a.name, a.role, a.city, a.phone, caption, hashtags, photo, b.highlight ? 1 : 0, now());
      const row = db.prepare('SELECT * FROM stories WHERE id=?').get(info.lastInsertRowid);
      return send(res, 200, { ok: true, story: strip([storyRow(row, a.device_id)], a.device_id)[0] });
    }
    if (p === '/api/story/highlight') {
      const id = parseInt(b.id, 10);
      const row = db.prepare('SELECT * FROM stories WHERE id=?').get(id);
      if (!row || row.device_id !== a.device_id) return send(res, 403, { error: 'This is not your story' });
      db.prepare('UPDATE stories SET highlight=? WHERE id=?').run(b.highlight ? 1 : 0, id);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/story/view') {
      if (!a.device_id || a.device_id.length < 8) return send(res, 400, { error: 'device_id missing' });
      const story = db.prepare('SELECT * FROM stories WHERE id=? AND deleted=0').get(parseInt(b.id, 10) || 0);
      if (!story) return send(res, 404, { error: 'Story not found' });
      if (story.device_id === a.device_id || isBanned(a.device_id)) {
        return send(res, 200, { ok: true, counted: false });
      }
      let { name, role, city } = a;
      if (!name) {
        const prof = db.prepare('SELECT name, role, city FROM profiles WHERE device_id=?').get(a.device_id);
        if (prof) { name = prof.name; role = prof.role; city = prof.city; }
      }
      const info = db.prepare(`INSERT OR IGNORE INTO story_views(story_id,viewer_device,name,role,city,created_at)
        VALUES(?,?,?,?,?,?)`).run(story.id, a.device_id, clean(name, 60) || 'Guest', role || '', city || '', now());
      return send(res, 200, { ok: true, counted: info.changes > 0 });
    }
    if (p === '/api/profile/view') {
      if (!a.device_id || a.device_id.length < 8) return send(res, 400, { error: 'device_id missing' });
      const prof = db.prepare('SELECT * FROM profiles WHERE id=?').get(parseInt(b.id, 10) || 0);
      if (!prof) return send(res, 404, { error: 'Profile not found' });
      if (prof.device_id === a.device_id || isBanned(a.device_id)) {
        return send(res, 200, { ok: true, counted: false });
      }
      let { name, role, city } = a;
      if (!name) {
        const mine = db.prepare('SELECT name, role, city FROM profiles WHERE device_id=?').get(a.device_id);
        if (mine) { name = mine.name; role = mine.role; city = mine.city; }
      }
      const info = db.prepare(`INSERT OR IGNORE INTO profile_views(profile_id,viewer_device,name,role,city,created_at)
        VALUES(?,?,?,?,?,?)`).run(prof.id, a.device_id, clean(name, 60) || 'Guest', role || '', city || '', now());
      return send(res, 200, { ok: true, counted: info.changes > 0 });
    }
    if (p === '/api/requirements') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      if (!postLimit()) return send(res, 429, { error: 'You are posting too much. Please try again after some time.' });
      const category = CATEGORIES.includes(b.category) ? b.category : null;
      const title = clean(b.title, 140);
      if (!category) return send(res, 400, { error: 'Please choose a category' });
      if (!title) return send(res, 400, { error: 'Please enter a title' });
      const info = db.prepare(`INSERT INTO requirements(device_id,name,role,city,phone,category,title,details,budget,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(a.device_id, a.name, a.role, a.city, a.phone, category,
        title, clean(b.details, 1000), clean(b.budget, 60), now(), now());
      const row = db.prepare('SELECT * FROM requirements WHERE id=?').get(info.lastInsertRowid);
      return send(res, 200, { ok: true, requirement: strip([reqRow(row)], a.device_id)[0] });
    }
    if (p === '/api/requirements/update') {
      const id = parseInt(b.id, 10);
      const row = db.prepare('SELECT * FROM requirements WHERE id=?').get(id);
      if (!row || row.device_id !== a.device_id) return send(res, 403, { error: 'This is not your post' });
      if (b.action === 'delete') db.prepare('UPDATE requirements SET deleted=1 WHERE id=?').run(id);
      else if (b.action === 'done') db.prepare("UPDATE requirements SET status='done', updated_at=? WHERE id=?").run(now(), id);
      else if (b.action === 'reopen') db.prepare("UPDATE requirements SET status='open', updated_at=? WHERE id=?").run(now(), id);
      else if (b.action === 'edit') {
        db.prepare('UPDATE requirements SET title=?, details=?, budget=?, city=?, updated_at=? WHERE id=?')
          .run(clean(b.title, 140) || row.title, clean(b.details, 1000), clean(b.budget, 60),
            clean(b.city, 60) || row.city, now(), id);
      } else return send(res, 400, { error: 'Unknown action' });
      return send(res, 200, { ok: true });
    }
    if (p === '/api/delete') { // own feed/reel/story/comment
      const table = TABLES[b.type];
      if (!table || b.type === 'profile') return send(res, 400, { error: 'Unknown type' });
      const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(parseInt(b.id, 10));
      if (!row || row.device_id !== a.device_id) return send(res, 403, { error: 'This is not your content' });
      db.prepare(`UPDATE ${table} SET deleted=1 WHERE id=?`).run(row.id);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/like') {
      if (!a.device_id) return send(res, 400, { error: 'device_id missing' });
      const isReel = b.type === 'reel';
      const table = isReel ? 'reel_likes' : 'feed_likes';
      const col = isReel ? 'reel_id' : 'post_id';
      const id = parseInt(b.id, 10);
      const existing = db.prepare(`SELECT 1 FROM ${table} WHERE ${col}=? AND device_id=?`).get(id, a.device_id);
      if (existing) db.prepare(`DELETE FROM ${table} WHERE ${col}=? AND device_id=?`).run(id, a.device_id);
      else {
        db.prepare(`INSERT OR IGNORE INTO ${table}(${col},device_id) VALUES(?,?)`).run(id, a.device_id);
        const owner = db.prepare(`SELECT device_id, caption FROM ${isReel ? 'reels' : 'feed_posts'} WHERE id=?`).get(id);
        if (owner) notify(owner.device_id, a, isReel ? 'like_reel' : 'like_feed',
          isReel ? 'reel' : 'feed', id, owner.caption);
      }
      const likes = db.prepare(`SELECT COUNT(*) c FROM ${table} WHERE ${col}=?`).get(id).c;
      return send(res, 200, { ok: true, liked: !existing, likes });
    }
    if (p === '/api/comments') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      const text = clean(b.text, 500);
      if (!text) return send(res, 400, { error: 'Please write a comment' });
      const isReel = b.type === 'reel';
      const table = isReel ? 'reel_comments' : 'feed_comments';
      const col = isReel ? 'reel_id' : 'post_id';
      const targetId = parseInt(b.id, 10);
      // reply: parent comment isi post/reel ka hona chahiye; reply-ke-reply ko
      // top-level parent ke neeche hi rakho (Instagram jaisa ek hi level)
      let parent = null;
      if (b.parent_id) {
        parent = db.prepare(`SELECT * FROM ${table} WHERE id=? AND ${col}=? AND deleted=0`)
          .get(parseInt(b.parent_id, 10), targetId);
        if (!parent) return send(res, 404, { error: 'The comment you are replying to was not found' });
      }
      const parentId = parent ? (parent.parent_id || parent.id) : null;
      const info = db.prepare(`INSERT INTO ${table}(${col},parent_id,device_id,name,role,text,created_at)
        VALUES(?,?,?,?,?,?,?)`)
        .run(targetId, parentId, a.device_id, a.name, a.role, text, now());
      if (parent) {
        // notification usi ko jiske comment ka reply diya (self par notify() khud rokta hai)
        notify(parent.device_id, a, isReel ? 'reply_reel' : 'reply_feed',
          isReel ? 'reel' : 'feed', targetId, text);
      } else {
        const owner = db.prepare(`SELECT device_id FROM ${isReel ? 'reels' : 'feed_posts'} WHERE id=?`)
          .get(targetId);
        if (owner) notify(owner.device_id, a, isReel ? 'comment_reel' : 'comment_feed',
          isReel ? 'reel' : 'feed', targetId, text);
      }
      return send(res, 200, { ok: true, comment: { id: Number(info.lastInsertRowid),
        parent_id: parentId, name: a.name, username: usernameOf(a.device_id),
        role: a.role, photo: authorPhoto(a.device_id),
        text, created_at: now(),
        mine: true, likes: 0, liked: false } });
    }
    if (p === '/api/comments/like') {
      if (!a.device_id || a.device_id.length < 8) return send(res, 400, { error: 'device_id missing' });
      if (isBanned(a.device_id)) return send(res, 403, { error: 'You are banned from posting' });
      const isReel = b.type === 'reel';
      const type = isReel ? 'reel' : 'feed';
      const table = isReel ? 'reel_comments' : 'feed_comments';
      const commentId = parseInt(b.comment_id, 10);
      const comment = db.prepare(`SELECT * FROM ${table} WHERE id=? AND deleted=0`).get(commentId);
      if (!comment) return send(res, 404, { error: 'Comment not found' });
      const existing = db.prepare(
        'SELECT 1 FROM comment_likes WHERE comment_type=? AND comment_id=? AND device_id=?')
        .get(type, commentId, a.device_id);
      if (existing) {
        db.prepare('DELETE FROM comment_likes WHERE comment_type=? AND comment_id=? AND device_id=?')
          .run(type, commentId, a.device_id);
      } else {
        db.prepare(`INSERT OR IGNORE INTO comment_likes(comment_type,comment_id,device_id,created_at)
          VALUES(?,?,?,?)`).run(type, commentId, a.device_id, now());
        notify(comment.device_id, a, isReel ? 'like_comment_reel' : 'like_comment_feed',
          isReel ? 'reel' : 'feed', commentId, comment.text);
      }
      const likes = db.prepare(
        'SELECT COUNT(*) c FROM comment_likes WHERE comment_type=? AND comment_id=?')
        .get(type, commentId).c;
      return send(res, 200, { ok: true, liked: !existing, likes });
    }
    if (p === '/api/enquiries') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      const type = b.target_type === 'profile' ? 'profile' : 'requirement';
      const table = TABLES[type];
      const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(parseInt(b.target_id, 10));
      if (!row) return send(res, 404, { error: 'Post not found' });
      if (row.device_id === a.device_id) return send(res, 400, { error: 'You cannot send an enquiry on your own post' });
      db.prepare(`INSERT INTO enquiries(target_type,target_id,owner_device,from_device,name,phone,message,created_at)
        VALUES(?,?,?,?,?,?,?,?)`).run(type, row.id, row.device_id, a.device_id, a.name, '',
        clean(b.message, 500), now());
      notify(row.device_id, a, type === 'profile' ? 'enquiry_profile' : 'enquiry_requirement',
        type, row.id, type === 'profile' ? clean(b.message, 140) : (row.title || ''));
      return send(res, 200, { ok: true });
    }
    if (p === '/api/chat/start' || p === '/api/chat/send') {
      const err = checkAuthor(a, false); if (err) return send(res, 400, { error: err });
      let conv = null;
      if (b.conversation_id) {
        conv = db.prepare('SELECT * FROM conversations WHERE id=?').get(parseInt(b.conversation_id, 10) || 0);
        if (!conv || (conv.a_device !== a.device_id && conv.b_device !== a.device_id)) {
          return send(res, 404, { error: 'Chat not found' });
        }
      } else {
        const other = resolveChatTarget(b);
        if (!other) return send(res, 404, { error: 'Person not found' });
        if (other.device === a.device_id) return send(res, 400, { error: 'You cannot chat with yourself' });
        if (chatBlocked(a.device_id, other.device)) {
          return send(res, 403, { error: 'You cannot message this person' });
        }
        conv = getOrCreateConv(a, other);
      }
      const otherDevice = conv.a_device === a.device_id ? conv.b_device : conv.a_device;
      if (p === '/api/chat/start') {
        return send(res, 200, { ok: true, conversation: { id: conv.id, other: otherInfo(conv, a.device_id) } });
      }
      if (chatBlocked(a.device_id, otherDevice)) {
        return send(res, 403, { error: 'You cannot message this person' });
      }
      if (!rateOk('chat:' + a.device_id, 120, 60 * 60 * 1000)) {
        return send(res, 429, { error: 'You are sending too many messages. Please slow down.' });
      }
      const text = clean(b.text, 1000);
      if (!text) return send(res, 400, { error: 'Please write a message' });
      const info = db.prepare(`INSERT INTO messages(conversation_id,sender_device,text,created_at)
        VALUES(?,?,?,?)`).run(conv.id, a.device_id, text, now());
      db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').run(now(), conv.id);
      notify(otherDevice, a, 'message', 'chat', conv.id, text);
      return send(res, 200, { ok: true, conversation_id: conv.id,
        message: { id: Number(info.lastInsertRowid), text, mine: true, created_at: now() } });
    }
    if (p === '/api/chat/read') {
      if (!a.device_id) return send(res, 400, { error: 'device_id missing' });
      const conv = db.prepare('SELECT * FROM conversations WHERE id=?').get(parseInt(b.conversation_id, 10) || 0);
      if (!conv || (conv.a_device !== a.device_id && conv.b_device !== a.device_id)) {
        return send(res, 404, { error: 'Chat not found' });
      }
      db.prepare(`UPDATE messages SET is_read=1 WHERE conversation_id=? AND sender_device<>?`)
        .run(conv.id, a.device_id);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/notifications/read') {
      if (!a.device_id) return send(res, 400, { error: 'device_id missing' });
      db.prepare('UPDATE notifications SET is_read=1 WHERE owner_device=? AND is_read=0')
        .run(a.device_id);
      return send(res, 200, { ok: true, unread: 0 });
    }
    if (p === '/api/report') {
      if (!a.device_id) return send(res, 400, { error: 'device_id missing' });
      const type = TABLES[b.type] ? b.type : null;
      const reason = REASONS.includes(b.reason) ? b.reason : null;
      if (!type || !reason) return send(res, 400, { error: 'Invalid report type or reason' });
      const row = db.prepare(`SELECT * FROM ${TABLES[type]} WHERE id=?`).get(parseInt(b.id, 10));
      if (!row) return send(res, 404, { error: 'Content not found' });
      if (row.device_id === a.device_id) return send(res, 400, { error: 'You cannot report your own content' });
      db.prepare(`INSERT OR IGNORE INTO reports(target_type,target_id,target_device,reporter_device,reason,created_at)
        VALUES(?,?,?,?,?,?)`).run(type, row.id, row.device_id, a.device_id, reason, now());
      return send(res, 200, { ok: true, auto_hidden: reportCount(type, row.id) >= 3 });
    }
    if (p === '/api/block') {
      if (!a.device_id) return send(res, 400, { error: 'device_id missing' });
      // block by content reference so we never expose other device ids to clients
      const type = TABLES[b.type] ? b.type : null;
      if (b.action === 'unblock') {
        db.prepare('DELETE FROM blocks WHERE device_id=? AND blocked_device=?')
          .run(a.device_id, clean(b.blocked_device, 80));
        return send(res, 200, { ok: true });
      }
      if (!type) return send(res, 400, { error: 'Unknown type' });
      const row = db.prepare(`SELECT * FROM ${TABLES[type]} WHERE id=?`).get(parseInt(b.id, 10));
      if (!row) return send(res, 404, { error: 'Content not found' });
      if (row.device_id === a.device_id) return send(res, 400, { error: 'You cannot block yourself' });
      db.prepare('INSERT OR IGNORE INTO blocks(device_id,blocked_device,blocked_name,created_at) VALUES(?,?,?,?)')
        .run(a.device_id, row.device_id, clean(row.name, 60), now());
      return send(res, 200, { ok: true, blocked_name: row.name });
    }
    if (p === '/api/admin/action') {
      if (!isAdmin) return send(res, 403, { error: 'Incorrect admin key' });
      const type = TABLES[b.type] ? b.type : null;
      if (!type) return send(res, 400, { error: 'Unknown type' });
      const row = db.prepare(`SELECT * FROM ${TABLES[type]} WHERE id=?`).get(parseInt(b.id, 10));
      if (!row) return send(res, 404, { error: 'Content not found' });
      if (b.action === 'delete') {
        if (type !== 'profile') db.prepare(`UPDATE ${TABLES[type]} SET deleted=1 WHERE id=?`).run(row.id);
        db.prepare("UPDATE reports SET status='actioned' WHERE target_type=? AND target_id=?").run(type, row.id);
      } else if (b.action === 'dismiss') {
        db.prepare("UPDATE reports SET status='dismissed' WHERE target_type=? AND target_id=?").run(type, row.id);
      } else if (b.action === 'ban') {
        db.prepare('INSERT OR IGNORE INTO banned(device_id,created_at) VALUES(?,?)').run(row.device_id, now());
        db.prepare("UPDATE reports SET status='actioned' WHERE target_device=?").run(row.device_id);
      } else if (b.action === 'unban') {
        db.prepare('DELETE FROM banned WHERE device_id=?').run(row.device_id);
      } else return send(res, 400, { error: 'Unknown action' });
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) {
    return send(res, 400, { error: e.message || 'Something went wrong' });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url).catch(e => send(res, 500, { error: 'Server error' }));
    return;
  }
  if (url.pathname.startsWith('/uploads/')) {
    const name = path.basename(url.pathname);
    if (!/^[a-f0-9]{24}\.(jpg|png|webp|gif|mp4|webm|mov)$/.test(name)) {
      res.writeHead(404); return res.end('Not found');
    }
    return serveFile(res, path.join(UPLOAD_DIR, name), req);
  }
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR) || !/\.(html|css|js|svg)$/.test(filePath)) {
    return serveFile(res, path.join(PUBLIC_DIR, 'index.html'), req);
  }
  serveFile(res, filePath, req);
});
server.listen(PORT, () => {
  console.log(`Construction Connect is running: http://localhost:${PORT}`);
  console.log(`Data folder: ${DATA_DIR}`);
  if (!ADMIN_KEY) console.log('WARNING: ADMIN_KEY is not set — the admin reports queue will be disabled.');
});
