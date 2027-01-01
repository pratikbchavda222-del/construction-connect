'use strict';
/* Construction Connect — public website frontend (vanilla JS, permanent login) */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ROLES = {
  contractor: 'Contractor (Thekedar)', builder: 'Builder', broker: 'Real Estate Broker',
  supplier: 'Material Supplier', customer: 'Customer / Public',
};
const CATEGORIES = {
  'work-available': 'Work Available', 'work-wanted': 'Work Wanted',
  'property-sale-rent': 'Property Sale/Rent', 'plot-land': 'Plot / Land',
  'material-available': 'Material Available', 'material-wanted': 'Material Wanted',
  'property-wanted': 'Property Wanted', 'construction-wanted': 'Construction Wanted',
};
const WANTS = ['I want to build a house', 'I want to buy a flat', 'I need a house on rent',
  'I want to buy a plot', 'I need renovation work', 'I want to buy material', 'I need a shop/office'];
// purani profiles mein Hinglish wants saved ho sakte hain — display par English dikhao
const WANTS_OLD = { 'Ghar banwana hai': 'I want to build a house', 'Flat kharidna hai': 'I want to buy a flat',
  'Kiraye par ghar chahiye': 'I need a house on rent', 'Plot kharidna hai': 'I want to buy a plot',
  'Renovation karwana hai': 'I need renovation work', 'Material kharidna hai': 'I want to buy material',
  'Dukaan/Office chahiye': 'I need a shop/office' };
const wantsLabel = w => WANTS_OLD[w] || w;
const TRADES = {
  contractor: 'RCC, Brickwork, Plaster, Painting, Plumbing, Electric, Tiles, POP…',
  builder: 'Flats, Bungalows, Commercial, Plotting…',
  broker: 'Flats, Plots, Bungalows, Shops, Rentals…',
  supplier: 'Cement, TMT Steel, Sand, Aggregate, Bricks, Tiles…',
  customer: '',
};

// ---------- identity (permanent account login, Instagram style) ----------
function deviceId() {
  let id = localStorage.getItem('cc_device');
  if (!id) {
    id = 'dev-' + (crypto.randomUUID ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2));
    localStorage.setItem('cc_device', id);
  }
  return id;
}
const DEVICE = deviceId();
function myAccount() {
  try { return JSON.parse(localStorage.getItem('cc_account') || 'null'); } catch { return null; }
}
function saveAccount(acc) {
  if (!acc) return;
  localStorage.setItem('cc_account', JSON.stringify(acc));
  localStorage.setItem('cc_identity', JSON.stringify(
    { name: acc.name, role: acc.role, city: acc.city, phone: acc.phone, photo: acc.photo || '' }));
}
function clearAccount() { localStorage.removeItem('cc_account'); }
function myIdentity() {
  let old = {};
  try { old = JSON.parse(localStorage.getItem('cc_identity') || '{}'); } catch { /* ignore */ }
  const acc = myAccount();
  return acc ? { ...old, ...acc } : old;
}
function saveIdentity(x) { localStorage.setItem('cc_identity', JSON.stringify(x)); }
function authorBody() {
  const i = myIdentity();
  return { device_id: DEVICE, name: i.name || '', role: i.role || 'customer',
    city: i.city || '', phone: i.phone || '' };
}
// logged in = permanent account hai. Bina login sirf dekh sakte ho (browse).
function hasIdentity() { const a = myAccount(); return !!(a && a.username); }
function handleHtml(username) {
  return username ? ` <small class="handle">@${esc(username)}</small>` : '';
}
function requireLogin() {
  if (hasIdentity()) return true;
  toast('Please log in or create an account first');
  openAuth('login');
  return false;
}

// ---------- api ----------
async function api(path, opts) {
  const res = await fetch(path, opts);
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) {
    if (data.login_required) { clearAccount(); setTimeout(() => openAuth('login'), 50); }
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}
const get = path => api(path + (path.includes('?') ? '&' : '?') + 'device_id=' + encodeURIComponent(DEVICE));
const post = (path, body) => api(path, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) { const m = Math.floor(s / 60); return m + (m === 1 ? ' minute ago' : ' minutes ago'); }
  if (s < 86400) { const h = Math.floor(s / 3600); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
  const d = Math.floor(s / 86400); return d + (d === 1 ? ' day ago' : ' days ago');
}
function avatarHtml(name, role, photo) {
  if (photo) return `<span class="avatar"><img src="${esc(photo)}" alt=""></span>`;
  const initial = esc((name || '?').trim().charAt(0).toUpperCase() || '?');
  return `<span class="avatar role-${esc(role)}">${initial}</span>`;
}
function badgeHtml(role) {
  return `<span class="badge role-${esc(role)}">${esc(ROLES[role] || role)}</span>`;
}
// Privacy: koi Call/WhatsApp nahi, number kabhi nahi dikhta — sirf in-app Chat.
function chatBtn(type, item) {
  if (item.mine) return '';
  return `<button class="act chat-act" onclick="openChatWith('${type}',${item.id},'${esc(item.name).replace(/'/g, '')}')">💬 Chat</button>`;
}

// ---------- sheets ----------
function openSheet(html) {
  $('#sheetRoot').innerHTML = `<div class="sheet-back" id="sheetBack">
    <div class="sheet" role="dialog">${html}</div></div>`;
  $('#sheetBack').addEventListener('click', e => { if (e.target.id === 'sheetBack') closeSheet(); });
}
function closeSheet() { $('#sheetRoot').innerHTML = ''; }
function sheetHead(title) {
  return `<button class="close-x" onclick="closeSheet()" aria-label="Close">✕</button><h2>${esc(title)}</h2>`;
}
window.closeSheet = closeSheet;

function identityFields() { return ''; }
function collectIdentity() { return authorBody(); }
function fileField(id, accept, label) {
  return `<div class="field"><label>${esc(label)}</label>
    <label class="file-pick"><span id="${id}_label">📷 Tap to choose</span>
    <input type="file" id="${id}" accept="${accept}"></label></div>`;
}
function wireFilePreview(id, kind) {
  const input = document.getElementById(id);
  if (!input) return;
  input.addEventListener('change', () => {
    const f = input.files[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    document.getElementById(id + '_label').innerHTML = kind === 'video'
      ? `<video src="${url}" controls muted playsinline></video>`
      : `<img src="${url}" alt="">`;
  });
}
function readFileAsDataUrl(id) {
  const input = document.getElementById(id);
  const f = input && input.files[0];
  if (!f) return Promise.resolve('');
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(f);
  });
}
async function submitBtn(btn, fn) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = 'Sending…';
  try { await fn(); } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = old; }
}

// ---------- report / block / delete menu ----------
function openItemMenu(type, id, mine, extra) {
  if (!mine && !requireLogin()) return;
  let items = '';
  if (mine) {
    items += (extra || '');
    if (type !== 'requirement') items += `<button class="menu-item danger" id="m_delete">
      <span class="mi">🗑</span>Delete</button>`;
  } else {
    items += `<button class="menu-item" id="m_report"><span class="mi">🚩</span>Report</button>
      <button class="menu-item" id="m_block"><span class="mi">🚫</span>Block</button>`;
  }
  openSheet(sheetHead('Options') + items);
  const del = $('#m_delete');
  if (del) del.onclick = async () => {
    if (!confirm('Are you sure you want to delete this?')) return;
    try { await post('/api/delete', { ...authorBody(), type, id }); closeSheet(); toast('Deleted'); render(); }
    catch (e) { toast(e.message); }
  };
  const rep = $('#m_report');
  if (rep) rep.onclick = () => openReport(type, id);
  const blk = $('#m_block');
  if (blk) blk.onclick = async () => {
    if (!confirm('Block this person? You will no longer see any of their posts.')) return;
    try {
      const r = await post('/api/block', { ...authorBody(), type, id });
      closeSheet(); toast((r.blocked_name || 'User') + ' has been blocked'); render();
    } catch (e) { toast(e.message); }
  };
}
function openReport(type, id) {
  const reasons = [['fraud', 'Fraud'], ['spam', 'Spam'], ['fake', 'Fake profile/post'],
    ['abusive', 'Abusive language'], ['inappropriate', 'Inappropriate content']];
  openSheet(sheetHead('Report — choose a reason') + reasons.map(([k, v]) =>
    `<button class="menu-item" data-reason="${k}"><span class="mi">🚩</span>${v}</button>`).join(''));
  document.querySelectorAll('[data-reason]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await post('/api/report', { ...authorBody(), type, id, reason: btn.dataset.reason });
        closeSheet(); toast('Report sent. Thank you 🙏'); render();
      } catch (e) { toast(e.message); }
    };
  });
}
window.openItemMenu = openItemMenu;

// ---------- comments (Instagram-style bottom sheet) ----------
function commentHtml(type, c) {
  const likes = c.likes || 0;
  return `<div class="ig-comment" data-comment="${c.id}">${avatarHtml(c.name, c.role, c.photo)}
    <div class="ig-c-body"><span class="ig-c-line"><b>${esc(c.name)}</b>${handleHtml(c.username)} ${badgeHtml(c.role)}
      <span class="ig-c-text">${esc(c.text)}</span></span>
      <span class="ig-c-meta"><span>${timeAgo(c.created_at)}</span>
        <span class="ig-c-likes" data-clikes="${c.id}" ${likes ? '' : 'hidden'}>${likes} like${likes === 1 ? '' : 's'}</span>
        <button class="ig-reply-btn" data-reply="${c.id}" data-reply-name="${esc(c.name)}"
          data-reply-parent="${c.parent_id || c.id}">Reply</button>
        <button class="dots ig-c-dots" onclick="openItemMenu('${type}_comment',${c.id},${c.mine})">⋯</button>
      </span></div>
    <button class="ig-heart ${c.liked ? 'liked' : ''}" data-clike="${c.id}"
      aria-label="Like comment">${c.liked ? '♥' : '♡'}</button>
  </div>`;
}
// comments ko thread karo: replies parent ke neeche indented, toggle ke saath.
// Parent deleted/blocked ho toh reply top-level par aa jata hai (orphan promote).
function commentsListHtml(type, comments) {
  const byId = new Map(comments.map(c => [c.id, c]));
  const repliesOf = new Map();
  const top = [];
  for (const c of comments) {
    if (c.parent_id && byId.has(c.parent_id)) {
      if (!repliesOf.has(c.parent_id)) repliesOf.set(c.parent_id, []);
      repliesOf.get(c.parent_id).push(c);
    } else top.push(c);
  }
  return top.map(c => {
    const reps = repliesOf.get(c.id) || [];
    return `<div class="ig-thread" data-thread="${c.id}">${commentHtml(type, c)}
      ${reps.length ? `<button class="ig-toggle-replies" data-toggle-replies="${c.id}">
          — View ${reps.length} ${reps.length === 1 ? 'reply' : 'replies'}</button>
        <div class="ig-replies" data-replies="${c.id}" hidden>
          ${reps.map(r => commentHtml(type, r)).join('')}</div>` : ''}
    </div>`;
  }).join('');
}
function bumpCommentCounts(type, id, delta) {
  document.querySelectorAll(`[data-comment-count="${type}-${id}"]`).forEach(el => {
    el.textContent = Math.max(0, (parseInt(el.textContent, 10) || 0) + delta);
  });
}
async function openComments(type, id) {
  const i = myIdentity();
  $('#sheetRoot').innerHTML = `<div class="ig-back" id="igBack">
    <div class="ig-sheet" id="igSheet" role="dialog" aria-label="Comments">
      <div class="ig-grab" id="igGrab"><span></span></div>
      <div class="ig-head"><b>Comments</b>
        <button class="ig-x" id="igClose" aria-label="Close">✕</button></div>
      <div class="ig-list" id="commentList"><p class="ig-empty">Loading…</p></div>
      ${hasIdentity() ? '' : `<div class="ig-login-note">
        <span>Log in to comment</span>
        <button class="btn small" onclick="closeSheet();openAuth('login')">Log in</button>
        <button class="btn small ghost" onclick="closeSheet();openAuth('signup')">Sign up</button>
      </div>`}
      <div class="ig-reply-chip" id="replyChip" hidden>
        <span id="replyChipText"></span>
        <button id="replyCancel" aria-label="Cancel reply">✕</button>
      </div>
      ${hasIdentity() ? `<div class="ig-inputbar">
        ${avatarHtml(i.name || '?', i.role || 'customer', i.photo)}
        <input id="c_text" placeholder="Write a comment…" maxlength="500" autocomplete="off">
        <button class="ig-post" id="c_send">Post</button>
      </div>` : ''}
    </div></div>`;
  const sheet = $('#igSheet');
  const close = () => { $('#sheetRoot').innerHTML = ''; };
  $('#igClose').onclick = close;
  $('#igBack').addEventListener('click', e => { if (e.target.id === 'igBack') close(); });
  // swipe-down band karne ke liye (grab handle / header se)
  let startY = null;
  const dragStart = e => { startY = e.touches ? e.touches[0].clientY : e.clientY; sheet.style.transition = 'none'; };
  const dragMove = e => {
    if (startY === null) return;
    const y = (e.touches ? e.touches[0].clientY : e.clientY) - startY;
    if (y > 0) sheet.style.transform = `translateY(${y}px)`;
  };
  const dragEnd = e => {
    if (startY === null) return;
    const y = ((e.changedTouches ? e.changedTouches[0].clientY : e.clientY) || startY) - startY;
    startY = null; sheet.style.transition = '';
    if (y > 90) close(); else sheet.style.transform = '';
  };
  [$('#igGrab'), sheet.querySelector('.ig-head')].forEach(el => {
    el.addEventListener('touchstart', dragStart, { passive: true });
    el.addEventListener('touchmove', dragMove, { passive: true });
    el.addEventListener('touchend', dragEnd);
  });
  const list = $('#commentList');
  const scrollBottom = () => { list.scrollTop = list.scrollHeight; };
  // reply mode state
  let replyTo = null; // { parentId, name }
  const setReply = (parentId, name) => {
    replyTo = parentId ? { parentId, name } : null;
    const chip = $('#replyChip'); const input = $('#c_text');
    if (!chip || !input) return;
    chip.hidden = !replyTo;
    if (replyTo) {
      $('#replyChipText').textContent = `Replying to ${name}`;
      input.placeholder = `Reply to ${name}…`;
      input.focus();
    } else input.placeholder = 'Write a comment…';
  };
  const rc = $('#replyCancel'); if (rc) rc.onclick = () => setReply(null);
  // heart like / Reply / replies toggle — event delegation
  list.addEventListener('click', async e => {
    const heart = e.target.closest('[data-clike]');
    if (heart) {
      const cid = parseInt(heart.dataset.clike, 10);
      heart.disabled = true;
      try {
        const r = await post('/api/comments/like', { ...authorBody(), type, comment_id: cid });
        heart.classList.toggle('liked', r.liked);
        heart.textContent = r.liked ? '♥' : '♡';
        const label = list.querySelector(`[data-clikes="${cid}"]`);
        if (label) {
          label.textContent = `${r.likes} like${r.likes === 1 ? '' : 's'}`;
          label.hidden = !r.likes;
        }
      } catch (err) { toast(err.message); }
      finally { heart.disabled = false; }
      return;
    }
    const rep = e.target.closest('[data-reply]');
    // clicked comment ka id bhejo — server thread top-level par rakhta hai
    // aur notification usi bande ko jata hai jiske comment/reply par tap kiya
    if (rep) { setReply(parseInt(rep.dataset.reply, 10), rep.dataset.replyName); return; }
    const tog = e.target.closest('[data-toggle-replies]');
    if (tog) {
      const box = list.querySelector(`[data-replies="${tog.dataset.toggleReplies}"]`);
      if (!box) return;
      const n = box.querySelectorAll('.ig-comment').length;
      box.hidden = !box.hidden;
      tog.textContent = box.hidden
        ? `— View ${n} ${n === 1 ? 'reply' : 'replies'}` : '— Hide replies';
    }
  });
  try {
    const { comments } = await get(`/api/comments?type=${type}&id=${id}`);
    if (!$('#commentList')) return; // sheet band ho gayi
    list.innerHTML = comments.length ? commentsListHtml(type, comments)
      : '<p class="ig-empty">No comments yet.<br>Be the first to comment! 💬</p>';
    scrollBottom();
  } catch (e) { if ($('#commentList')) list.innerHTML = `<p class="ig-empty">${esc(e.message)}</p>`; }
  const send = async () => {
    const input = $('#c_text');
    const text = input.value.trim();
    if (!text) return;
    const btn = $('#c_send'); btn.disabled = true;
    try {
      const author = collectIdentity();
      const body = { ...author, type, id, text };
      if (replyTo) body.parent_id = replyTo.parentId;
      const r = await post('/api/comments', body);
      const empty = list.querySelector('.ig-empty'); if (empty) empty.remove();
      const c = r.comment;
      if (c.parent_id) {
        // reply ko parent thread ke neeche lagao, khula hua dikhao
        const thread = list.querySelector(`[data-thread="${c.parent_id}"]`);
        if (thread) {
          let box = thread.querySelector(`[data-replies="${c.parent_id}"]`);
          let tog = thread.querySelector(`[data-toggle-replies="${c.parent_id}"]`);
          if (!box) {
            thread.insertAdjacentHTML('beforeend',
              `<button class="ig-toggle-replies" data-toggle-replies="${c.parent_id}"></button>
               <div class="ig-replies" data-replies="${c.parent_id}"></div>`);
            box = thread.querySelector(`[data-replies="${c.parent_id}"]`);
            tog = thread.querySelector(`[data-toggle-replies="${c.parent_id}"]`);
          }
          box.insertAdjacentHTML('beforeend', commentHtml(type, c));
          box.hidden = false;
          if (tog) tog.textContent = '— Hide replies';
          box.lastElementChild.scrollIntoView({ block: 'nearest' });
        } else list.insertAdjacentHTML('beforeend', commentsListHtml(type, [c]));
      } else {
        list.insertAdjacentHTML('beforeend', commentsListHtml(type, [c]));
        scrollBottom();
      }
      input.value = ''; setReply(null); bumpCommentCounts(type, id, 1);
      input.focus();
    } catch (e) { toast(e.message); }
    finally { btn.disabled = false; }
  };
  const cs = $('#c_send'); if (cs) cs.onclick = send;
  const ct = $('#c_text');
  if (ct) ct.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
}
window.openComments = openComments;

// ---------- enquiry ----------
function openEnquiry(type, id, ownerName) {
  if (!requireLogin()) return;
  openSheet(sheetHead('Send an enquiry') +
    `<p style="color:var(--muted);margin-top:0">${esc(ownerName)} will receive your name and message.
     Your mobile number is never shared with anyone.</p>` +
    identityFields(false) +
    `<div class="field"><label>Message</label>
       <textarea id="e_msg" placeholder="For example: I would like more information about this…" maxlength="500"></textarea></div>
     <button class="btn" id="e_send" style="width:100%;justify-content:center">Send enquiry</button>`);
  $('#e_send').onclick = e => submitBtn(e.target, async () => {
    const author = collectIdentity();
    await post('/api/enquiries', { ...author, target_type: type, target_id: id,
      message: $('#e_msg').value.trim() });
    closeSheet(); toast('Enquiry sent ✅');
  });
}
window.openEnquiry = openEnquiry;

// ---------- like ----------
async function toggleLike(type, id, btn) {
  if (!requireLogin()) return;
  try {
    const r = await post('/api/like', { ...authorBody(), type, id });
    if (btn) {
      btn.classList.toggle('liked', r.liked);
      const label = btn.querySelector('[data-likes]');
      if (label) label.textContent = r.likes;
      const small = btn.parentElement && btn.parentElement.querySelector('small');
      if (small && type === 'reel') small.textContent = r.likes;
    }
  } catch (e) { toast(e.message); }
}
window.toggleLike = toggleLike;

// ---------- HOME ----------
async function viewHome(el) {
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  const [storiesData, feedData] = await Promise.all([get('/api/stories'),
    get('/api/feed' + (homeState.hashtag ? '?hashtag=' + encodeURIComponent(homeState.hashtag) : ''))]);
  const { stories, highlights } = storiesData;
  const seen = new Set();
  const storyPeople = stories.filter(s => { if (seen.has(s.name + s.role)) return false; seen.add(s.name + s.role); return true; });
  let html = '<div class="section-title">Site Updates</div><div class="story-row">';
  html += `<button class="story-item story-add" onclick="openCreate('story')">
    <span class="story-tile">+</span><small>Your update</small></button>`;
  html += storyPeople.map(s => `
    <button class="story-item" onclick="openStoryViewer(${s.id})">
      <span class="story-tile">${s.photo ? `<img src="${esc(s.photo)}" alt="">`
        : `<span class="initial">${esc((s.name || '?').charAt(0).toUpperCase())}</span>`}
        ${s.author_photo ? `<span class="story-ava"><img src="${esc(s.author_photo)}" alt=""></span>` : ''}</span>
      <small>${esc(s.name)}</small></button>`).join('');
  html += '</div>';
  if (highlights.length) {
    html += '<div class="section-title">Showcase</div><div class="story-row">' +
      highlights.map(s => `
        <button class="story-item" onclick="openStoryViewer(${s.id},true)">
          <span class="story-tile" style="border-color:var(--muted)">${s.photo
            ? `<img src="${esc(s.photo)}" alt="">`
            : `<span class="initial">${esc((s.name || '?').charAt(0).toUpperCase())}</span>`}
            ${s.author_photo ? `<span class="story-ava"><img src="${esc(s.author_photo)}" alt=""></span>` : ''}</span>
          <small>⭐ ${esc(s.name)}</small></button>`).join('') + '</div>';
  }
  html += '<div class="section-title">Feed</div>' + hashtagBanner(homeState.hashtag, 'home');
  if (!feedData.posts.length) {
    html += `<div class="empty"><b>The feed is empty</b>
      Be the first to post — a site photo, a work update, anything!<br><br>
      <button class="btn" onclick="openCreate('feed')">+ Create a post</button></div>`;
  }
  html += feedData.posts.map(p => `
    <article class="card">
      <div class="card-head">${avatarHtml(p.name, p.role, p.author_photo)}
        <div class="who"><b>${esc(p.name)}</b>${handleHtml(p.username)}
        <small>${badgeHtml(p.role)} ${p.city ? '· ' + esc(p.city) : ''} · ${timeAgo(p.created_at)}</small></div>
        <button class="dots" onclick="openItemMenu('feed',${p.id},${p.mine})">⋯</button></div>
      ${p.photo ? `<img class="card-photo" src="${esc(p.photo)}" alt="" loading="lazy">` : ''}
      ${p.caption ? `<div class="card-caption">${esc(p.caption)}</div>` : ''}
      ${hashtagsHtml(p.hashtags, 'home')}
      <div class="action-bar">
        <button class="act ${p.liked ? 'liked' : ''}" onclick="toggleLike('feed',${p.id},this)">
          👍 Like · <span data-likes>${p.likes}</span></button>
        <button class="act" onclick="openComments('feed',${p.id})">💬 Comments · <span data-comment-count="feed-${p.id}">${p.comments}</span></button>
        ${chatBtn('feed', p)}
      </div>
    </article>`).join('');
  el.innerHTML = html;
  window._stories = stories; window._highlights = highlights;
}

let storyTimer;
function openStoryViewer(id, isHighlight) {
  const list = isHighlight ? (window._highlights || []) : (window._stories || []);
  const s = list.find(x => x.id === id) || (window._stories || []).find(x => x.id === id);
  if (!s) return;
  $('#sheetRoot').innerHTML = `<div class="story-view">
    <div class="story-progress"><i id="storyBar"></i></div>
    <div class="story-body" id="storyBody">
      ${s.photo ? `<img src="${esc(s.photo)}" alt="">` : ''}
      ${s.caption ? `<div class="story-text" style="${s.photo ? 'position:absolute;bottom:8px;left:0;right:0;text-shadow:0 2px 8px #000' : ''}">${esc(s.caption)}</div>` : ''}
      ${(s.hashtags && s.hashtags.length) ? `<div class="story-tags">${s.hashtags.map(t => '#' + esc(t)).join(' ')}</div>` : ''}
    </div>
    <div class="story-foot">
      <div class="who-line">${avatarHtml(s.name, s.role, s.author_photo)}<b>${esc(s.name)}</b>
        ${badgeHtml(s.role)}<small>${timeAgo(s.created_at)}</small>
        <button class="dots" style="margin-left:auto;color:#fff" onclick="closeSheet();openItemMenu('story',${s.id},${s.mine})">⋯</button></div>
      ${s.mine ? `<button class="story-views-btn" id="storyViewsBtn"
          onclick="openStoryViewers(${s.id})">👁 Viewed by ${s.views ?? 0} ${s.views === 1 ? 'person' : 'people'}</button>` : ''}
      <div class="action-bar" style="padding:0">
        ${s.mine ? '' : chatBtn('story', s)}
        <button class="act" onclick="closeSheet()">Close</button>
      </div>
    </div></div>`;
  const bar = $('#storyBar');
  bar.style.transition = 'none'; bar.style.width = '0';
  requestAnimationFrame(() => { bar.style.transition = 'width 6s linear'; bar.style.width = '100%'; });
  clearTimeout(storyTimer);
  storyTimer = setTimeout(() => { if ($('#storyBar')) closeSheet(); }, 6200);
  $('#storyBody').onclick = () => { clearTimeout(storyTimer); closeSheet(); };
  if (s.mine) {
    // owner ke liye fresh count lao
    get(`/api/story/viewers?id=${s.id}`).then(r => {
      s.views = r.views;
      const b = $('#storyViewsBtn');
      if (b) b.textContent = `👁 Viewed by ${r.views} ${r.views === 1 ? 'person' : 'people'}`;
    }).catch(() => {});
  } else {
    // dusre ki story dekhi = view record (ek device ek baar, server par)
    post('/api/story/view', { ...authorBody(), id: s.id }).catch(() => {});
  }
}
async function openStoryViewers(id) {
  clearTimeout(storyTimer);
  openSheet(sheetHead('👁 Who viewed this') + '<div id="viewersList">Loading…</div>');
  try {
    const { views, viewers } = await get(`/api/story/viewers?id=${id}`);
    $('#viewersList').innerHTML =
      `<p style="color:var(--muted);margin-top:0"><b style="color:var(--yellow)">${views}</b> ${views === 1 ? 'person has' : 'people have'} viewed your story.</p>` +
      (viewers.length ? viewers.map(v => `
        <div class="person">${avatarHtml(v.name, v.role, v.photo)}
          <div class="who"><b>${esc(v.name)}</b>
          <small>${badgeHtml(v.role)}${v.city ? ' · ' + esc(v.city) : ''} · ${timeAgo(v.created_at)}</small></div>
        </div>`).join('')
        : '<p style="color:var(--muted)">No one has viewed it yet.</p>');
  } catch (e) { $('#viewersList').textContent = e.message; }
}
window.openStoryViewers = openStoryViewers;
window.openStoryViewer = openStoryViewer;

// ---------- REELS ----------
async function viewReels(el) {
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  const { reels } = await get('/api/reels' + (reelState.hashtag ? '?hashtag=' + encodeURIComponent(reelState.hashtag) : ''));
  if (!reels.length) {
    el.innerHTML = `<div class="section-title">Site Videos / Reels</div>
      <div class="empty"><b>No reels yet</b>
      Share a short video of your work — a site, a machine, a finished house, anything!<br><br>
      <button class="btn" onclick="openCreate('reel')">🎬 Create a reel</button></div>`;
    return;
  }
  el.innerHTML = hashtagBanner(reelState.hashtag, 'reels') +
    '<div class="reel-wrap" id="reelWrap">' + reels.map(r => `
    <section class="reel">
      <video src="${esc(r.video)}" loop playsinline preload="metadata"
        onclick="this.paused?this.play():this.pause()"></video>
      <div class="reel-meta"><span class="reel-who">${avatarHtml(r.name, r.role, r.author_photo)}<b>${esc(r.name)}</b>${handleHtml(r.username)}</span> ${badgeHtml(r.role)}
        ${r.city ? `<small>· ${esc(r.city)}</small>` : ''}
        ${r.caption ? `<p>${esc(r.caption)}</p>` : ''}
        ${hashtagsHtml(r.hashtags, 'reels')}</div>
      <div class="reel-side">
        <span><button class="${r.liked ? 'liked' : ''}" onclick="toggleLike('reel',${r.id},this)">👍</button>
        <small style="display:block;text-align:center">${r.likes}</small></span>
        <span><button onclick="openComments('reel',${r.id})">💬</button>
        <small style="display:block;text-align:center" data-comment-count="reel-${r.id}">${r.comments}</small></span>
        ${r.mine ? '' : `<span><button onclick="openChatWith('reel',${r.id},'${esc(r.name).replace(/'/g, '')}')" aria-label="Chat">✉️</button>
        <small style="display:block;text-align:center">Chat</small></span>`}
        <button onclick="openItemMenu('reel',${r.id},${r.mine})">⋯</button>
      </div>
    </section>`).join('') + '</div>';
  const wrap = $('#reelWrap');
  const obs = new IntersectionObserver(entries => {
    entries.forEach(en => {
      const v = en.target.querySelector('video');
      if (!v) return;
      if (en.intersectionRatio > 0.6) v.play().catch(() => {});
      else v.pause();
    });
  }, { root: wrap, threshold: [0.6] });
  wrap.querySelectorAll('.reel').forEach(s => obs.observe(s));
}

// ---------- BOARD ----------
const boardState = { sub: 'requirements', category: '', role: '', city: '', search: '',
  peopleRole: '', peopleSearch: '' };
function boardSubTabs() {
  return `<div class="grid-tabs" style="margin-top:4px">
    <button class="${boardState.sub === 'requirements' ? 'on' : ''}" data-bsub="requirements">📋 Requirements</button>
    <button class="${boardState.sub === 'people' ? 'on' : ''}" data-bsub="people">👥 People</button>
  </div>`;
}
function wireBoardSubTabs(el) {
  el.querySelectorAll('[data-bsub]').forEach(b =>
    b.onclick = () => { boardState.sub = b.dataset.bsub; render(); });
}
async function viewBoard(el) {
  if (boardState.sub === 'people') return viewPeople(el);
  const qs = new URLSearchParams(Object.entries(boardState)
    .filter(([k, v]) => v && ['category', 'role', 'city', 'search'].includes(k))).toString();
  const { requirements } = await get('/api/requirements' + (qs ? '?' + qs : ''));
  const openCount = requirements.filter(r => r.status === 'open').length;
  let html = boardSubTabs() + `<div class="section-title">Requirement Board · ${openCount} open</div>
    <div class="searchbar">
      <input id="b_search" placeholder="🔍 Search by work, city, name…" value="${esc(boardState.search)}">
      <button class="btn small" id="b_go">Search</button>
    </div>
    <div class="chips">
      <button class="chip ${!boardState.category ? 'on' : ''}" data-cat="">All</button>
      ${Object.entries(CATEGORIES).map(([k, v]) =>
        `<button class="chip ${boardState.category === k ? 'on' : ''}" data-cat="${k}">${v}</button>`).join('')}
    </div>
    <div class="chips">
      <button class="chip ${!boardState.role ? 'on' : ''}" data-role="">Everyone</button>
      ${Object.entries(ROLES).map(([k, v]) =>
        `<button class="chip ${boardState.role === k ? 'on' : ''}" data-role="${k}">${v.split(' (')[0].split(' /')[0]}</button>`).join('')}
    </div>
    <button class="btn" style="width:100%;justify-content:center;margin-bottom:14px"
      onclick="openCreate('requirement')">+ Post a requirement</button>`;
  if (!requirements.length) {
    html += `<div class="empty"><b>Nothing here yet</b>
      Post your requirement — work, property, material, anything you need.</div>`;
  }
  html += requirements.map(r => `
    <article class="ticket ${r.status === 'done' ? 'done' : ''}">
      <div class="ticket-top"><span class="cat-tag">${esc(CATEGORIES[r.category] || r.category)}</span>
        <span class="open-tag ${r.status === 'done' ? 'done-tag' : ''}">${r.status === 'done' ? 'DONE' : '● OPEN'}</span>
        ${r.budget ? `<span class="rate-tag">${esc(r.budget)}</span>` : ''}</div>
      <h3>${esc(r.title)}</h3>
      ${r.details ? `<p>${esc(r.details)}</p>` : ''}
      <div class="who-line">${avatarHtml(r.name, r.role, r.author_photo)}<b style="color:var(--text)">${esc(r.name)}</b>${handleHtml(r.username)}
        ${badgeHtml(r.role)}${r.city ? '· ' + esc(r.city) : ''}· ${timeAgo(r.created_at)}
        <button class="dots" style="margin-left:auto" onclick="openReqMenu(${r.id},${r.mine},'${r.status}')">⋯</button></div>
      ${r.mine ? '' : `<div class="action-bar" style="padding:10px 0 0">
        ${chatBtn('requirement', r)}
        <button class="act" onclick="openEnquiry('requirement',${r.id},'${esc(r.name).replace(/'/g, '')}')">✉ Enquire</button>
      </div>`}
    </article>`).join('');
  el.innerHTML = html;
  wireBoardSubTabs(el);
  el.querySelectorAll('[data-cat]').forEach(c => c.onclick = () => { boardState.category = c.dataset.cat; render(); });
  el.querySelectorAll('[data-role]').forEach(c => c.onclick = () => { boardState.role = c.dataset.role; render(); });
  $('#b_go').onclick = () => { boardState.search = $('#b_search').value.trim(); render(); };
  $('#b_search').addEventListener('keydown', e => { if (e.key === 'Enter') $('#b_go').click(); });
}
async function viewPeople(el) {
  el.innerHTML = boardSubTabs() + '<p style="color:var(--muted)">Loading…</p>';
  wireBoardSubTabs(el);
  const qs = new URLSearchParams();
  if (boardState.peopleRole) qs.set('role', boardState.peopleRole);
  if (boardState.peopleSearch) qs.set('search', boardState.peopleSearch);
  const { profiles } = await get('/api/profiles' + (qs.toString() ? '?' + qs : ''));
  window._people = profiles;
  let html = boardSubTabs() + `<div class="section-title">Discover People</div>
    <div class="searchbar"><input id="ppl_search" placeholder="🔍 Name, work, city…"
      value="${esc(boardState.peopleSearch)}"><button class="btn small" id="ppl_go">Search</button></div>
    <div class="chips">
      <button class="chip ${!boardState.peopleRole ? 'on' : ''}" data-prole="">All</button>
      ${Object.entries(ROLES).map(([k, v]) =>
        `<button class="chip ${boardState.peopleRole === k ? 'on' : ''}" data-prole="${k}">${v.split(' (')[0].split(' /')[0]}</button>`).join('')}
    </div>`;
  html += profiles.length ? profiles.map((x, idx) => `
      <div class="person"><button onclick="openPersonProfile(window._people[${idx}])"
          style="display:flex;gap:11px;align-items:center;flex:1;min-width:0;text-align:left">
        ${avatarHtml(x.name, x.role, x.photo)}
        <span class="who"><b>${esc(x.name)} ${x.mine ? '(You)' : ''}</b>${handleHtml(x.username)}
        <small>${badgeHtml(x.role)} ${x.firm ? esc(x.firm) + ' · ' : ''}${esc(x.city)}</small>
        <small>${esc(x.trades || wantsLabel(x.wants || ''))}</small></span></button>
        ${x.mine ? '' : `<div class="mini-actions">
          <button onclick="openChatWith('profile',${x.id},'${esc(x.name).replace(/'/g, '')}')" aria-label="Chat">💬</button>
          <button onclick="openEnquiry('profile',${x.id},'${esc(x.name).replace(/'/g, '')}')" aria-label="Enquiry">✉</button>
          <button onclick="openItemMenu('profile',${x.id},false)" aria-label="Options">⋯</button>
        </div>`}
      </div>`).join('')
      : '<p style="color:var(--muted)">No profiles found. Start inviting people!</p>';
  el.innerHTML = html;
  wireBoardSubTabs(el);
  el.querySelectorAll('[data-prole]').forEach(c =>
    c.onclick = () => { boardState.peopleRole = c.dataset.prole; render(); });
  $('#ppl_go').onclick = () => { boardState.peopleSearch = $('#ppl_search').value.trim(); render(); };
  $('#ppl_search').addEventListener('keydown', e => { if (e.key === 'Enter') $('#ppl_go').click(); });
}
function openReqMenu(id, mine, status) {
  if (!mine) return openItemMenu('requirement', id, false);
  openSheet(sheetHead('My requirement') +
    `<button class="menu-item" id="rq_edit"><span class="mi">✏️</span>Edit</button>
     ${status === 'open'
       ? '<button class="menu-item" id="rq_done"><span class="mi">✅</span>Mark as done</button>'
       : '<button class="menu-item" id="rq_reopen"><span class="mi">↩</span>Reopen</button>'}
     <button class="menu-item danger" id="rq_delete"><span class="mi">🗑</span>Delete</button>`);
  const act = async action => {
    try { await post('/api/requirements/update', { ...authorBody(), id, action }); closeSheet(); toast('Done ✅'); render(); }
    catch (e) { toast(e.message); }
  };
  $('#rq_done') && ($('#rq_done').onclick = () => act('done'));
  $('#rq_reopen') && ($('#rq_reopen').onclick = () => act('reopen'));
  $('#rq_delete').onclick = () => { if (confirm('Are you sure you want to delete this?')) act('delete'); };
  $('#rq_edit').onclick = () => openEditRequirement(id);
}
window.openReqMenu = openReqMenu;
async function openEditRequirement(id) {
  const { requirements } = await get('/api/requirements');
  const r = requirements.find(x => x.id === id);
  if (!r) { toast('Post not found'); return; }
  openSheet(sheetHead('Edit requirement') +
    `<div class="field"><label>Title</label><input id="er_title" value="${esc(r.title)}" maxlength="140"></div>
     <div class="field"><label>Details</label><textarea id="er_details" maxlength="1000">${esc(r.details)}</textarea></div>
     <div class="field"><label>Budget / Rate</label><input id="er_budget" value="${esc(r.budget)}" maxlength="60"></div>
     <div class="field"><label>City</label><input id="er_city" value="${esc(r.city)}" maxlength="60"></div>
     <button class="btn" id="er_save" style="width:100%;justify-content:center">Save</button>`);
  $('#er_save').onclick = e => submitBtn(e.target, async () => {
    await post('/api/requirements/update', { ...authorBody(), id, action: 'edit',
      title: $('#er_title').value.trim(), details: $('#er_details').value.trim(),
      budget: $('#er_budget').value.trim(), city: $('#er_city').value.trim() });
    closeSheet(); toast('Saved ✅'); render();
  });
}

// ---------- ALERTS / NOTIFICATIONS ----------
const NOTIF_TEXT = {
  like_feed: ['👍', 'liked your post'],
  like_reel: ['👍', 'liked your reel'],
  comment_feed: ['💬', 'commented on your post'],
  comment_reel: ['💬', 'commented on your reel'],
  like_comment_feed: ['❤️', 'liked your comment'],
  like_comment_reel: ['❤️', 'liked your comment'],
  reply_feed: ['↩️', 'replied to your comment'],
  reply_reel: ['↩️', 'replied to your comment'],
  enquiry_requirement: ['✉️', 'sent an enquiry on your requirement'],
  enquiry_profile: ['✉️', 'sent you an enquiry'],
  message: ['💬', 'sent you a message'],
};
function setAlertBadge(n) {
  const b = $('#alertBadge');
  if (!b) return;
  b.textContent = n > 99 ? '99+' : n;
  b.hidden = !n;
}
async function refreshAlertBadge() {
  if (!hasIdentity()) { setAlertBadge(0); return; }
  try {
    const [n, c] = await Promise.all([get('/api/notifications'), get('/api/chats')]);
    setAlertBadge((n.unread || 0) + (c.unread || 0));
  } catch { /* chup raho, agle poll mein try hoga */ }
}
const alertsState = { sub: 'alerts' };
function alertsSubTabs(chatUnread) {
  return `<div class="grid-tabs" style="margin-top:4px">
    <button class="${alertsState.sub === 'alerts' ? 'on' : ''}" data-asub="alerts">🔔 Alerts</button>
    <button class="${alertsState.sub === 'chats' ? 'on' : ''}" data-asub="chats">💬 Chats${chatUnread ? ` (${chatUnread})` : ''}</button>
  </div>`;
}
function wireAlertsSubTabs(el) {
  el.querySelectorAll('[data-asub]').forEach(b =>
    b.onclick = () => { alertsState.sub = b.dataset.asub; render(); });
}
async function viewAlerts(el) {
  if (!hasIdentity()) {
    el.innerHTML = `<div class="empty"><b>Log in to see your alerts 🔔</b>
      Likes, comments, enquiries and chats on your account will appear here.<br><br>
      <button class="btn" onclick="openAuth('login')">Log in</button>
      <button class="btn ghost" onclick="openAuth('signup')">Create account</button></div>`;
    return;
  }
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  const [notifData, chatData] = await Promise.all([get('/api/notifications'), get('/api/chats')]);
  const { notifications } = notifData;
  const chats = chatData.chats || [];
  let html = alertsSubTabs(chatData.unread || 0);
  if (alertsState.sub === 'chats') {
    html += '<div class="section-title">Chats</div>';
    if (!chats.length) {
      html += `<div class="empty"><b>No chats yet 💬</b>
        Tap the Chat button on any post, requirement or profile to start talking.
        Mobile numbers are never shared — everything stays inside the app.</div>`;
    }
    html += chats.map(c => `
      <button class="notif ${c.unread ? 'unread' : ''}" onclick="openChatConv(${c.id})">
        ${avatarHtml(c.other.name, c.other.role, c.other.photo)}
        <span class="n-body"><b>${esc(c.other.name)}</b> ${badgeHtml(c.other.role)}
          <div class="n-preview">${c.last_mine ? 'You: ' : ''}${esc(c.last_message)}</div>
          <small>${timeAgo(c.last_at)}</small></span>
        ${c.unread ? `<span class="chat-unread">${c.unread}</span>` : ''}
      </button>`).join('');
    el.innerHTML = html;
    wireAlertsSubTabs(el);
    return;
  }
  html += '<div class="section-title">Alerts · Notifications</div>';
  if (!notifications.length) {
    html += `<div class="empty"><b>No alerts yet 🔔</b>
      When someone likes or comments on your post or reel, sends you an enquiry or a message,
      it will appear here.</div>`;
  }
  html += notifications.map(n => {
    const [ico, text] = NOTIF_TEXT[n.type] || ['🔔', 'did something'];
    const click = n.type === 'message' ? `openChatConv(${n.target_id})`
      : `switchTab('${n.type.includes('reel') ? 'reels'
        : n.type === 'enquiry_requirement' ? 'board'
        : n.type === 'enquiry_profile' ? 'profile' : 'home'}')`;
    return `<button class="notif ${n.is_read ? '' : 'unread'}" onclick="${click}">
      <span class="n-ava">${avatarHtml(n.actor_name, n.actor_role, n.actor_photo)}<span class="n-ico-sm">${ico}</span></span>
      <span class="n-body"><b>${esc(n.actor_name)}</b> ${badgeHtml(n.actor_role)} ${text}
        ${n.preview ? `<div class="n-preview">“${esc(n.preview)}”</div>` : ''}
        <small>${timeAgo(n.created_at)}</small></span>
      ${n.is_read ? '' : '<span class="n-dot"></span>'}
    </button>`;
  }).join('');
  el.innerHTML = html;
  wireAlertsSubTabs(el);
  // alerts sub-tab khula = notifications read mark; badge mein sirf chat unread bache
  try {
    await post('/api/notifications/read', { device_id: DEVICE });
    setAlertBadge(chatData.unread || 0);
  } catch { /* ignore */ }
}

// ---------- CHAT (in-app, number kabhi share nahi hota) ----------
async function openChatWith(targetType, targetId, name) {
  if (!requireLogin()) return;
  try {
    const r = await post('/api/chat/start', { ...authorBody(),
      target_type: targetType, target_id: targetId });
    openChatConv(r.conversation.id, r.conversation.other);
  } catch (e) { toast(e.message); }
}
window.openChatWith = openChatWith;
async function openChatConv(convId, otherHint) {
  $('#sheetRoot').innerHTML = `<div class="chat-view">
    <div class="chat-head">
      <button class="chat-back" id="chatBack" aria-label="Back">←</button>
      <span id="chatWho">${otherHint ? `${avatarHtml(otherHint.name, otherHint.role, otherHint.photo)}
        <span><b>${esc(otherHint.name)}</b><br><small>${badgeHtml(otherHint.role)}</small></span>` : 'Chat'}</span>
    </div>
    <div class="chat-list" id="chatList"><p class="ig-empty">Loading…</p></div>
    <div class="ig-inputbar chat-inputbar">
      <input id="chat_text" placeholder="Write a message…" maxlength="1000" autocomplete="off">
      <button class="ig-post" id="chat_send">Send</button>
    </div></div>`;
  $('#chatBack').onclick = () => { closeSheet(); refreshAlertBadge(); if (currentTab === 'alerts') render(); };
  const list = $('#chatList');
  const bubble = m => `<div class="chat-row ${m.mine ? 'mine' : ''}">
    <div class="chat-bubble">${esc(m.text)}<small>${timeAgo(m.created_at)}</small></div></div>`;
  const scrollBottom = () => { list.scrollTop = list.scrollHeight; };
  try {
    const data = await get('/api/chat?id=' + convId);
    const o = data.conversation.other;
    $('#chatWho').innerHTML = `${avatarHtml(o.name, o.role, o.photo)}
      <span><b>${esc(o.name)}</b><br><small>${badgeHtml(o.role)}${o.city ? ' · ' + esc(o.city) : ''}</small></span>`;
    list.innerHTML = data.messages.length ? data.messages.map(bubble).join('')
      : `<p class="ig-empty">No messages yet. Say hello to ${esc(o.name)}! 👋<br>
         <small>Mobile numbers are never shared on Construction Connect.</small></p>`;
    scrollBottom();
    await post('/api/chat/read', { device_id: DEVICE, conversation_id: convId });
    refreshAlertBadge();
  } catch (e) { list.innerHTML = `<p class="ig-empty">${esc(e.message)}</p>`; }
  const send = async () => {
    const input = $('#chat_text');
    const text = input.value.trim();
    if (!text) return;
    const btn = $('#chat_send'); btn.disabled = true;
    try {
      const r = await post('/api/chat/send', { ...authorBody(),
        conversation_id: convId, text });
      const empty = list.querySelector('.ig-empty'); if (empty) empty.remove();
      list.insertAdjacentHTML('beforeend', bubble(r.message));
      input.value = ''; scrollBottom(); input.focus();
    } catch (e) { toast(e.message); }
    finally { btn.disabled = false; }
  };
  $('#chat_send').onclick = send;
  $('#chat_text').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
}
window.openChatConv = openChatConv;

// ---------- PROFILE ----------
const profileState = { grid: 'posts' };
async function viewProfile(el) {
  el.innerHTML = '<p style="color:var(--muted)">Loading…</p>';
  const adminKey = localStorage.getItem('cc_admin_key') || '';
  const meRes = await fetch('/api/me?device_id=' + encodeURIComponent(DEVICE),
    { headers: adminKey ? { 'x-admin-key': adminKey } : {} });
  const me = await meRes.json();
  window._profileViewers = me.profile_viewers || [];
  const p = me.profile;
  let html = '';
  if (!hasIdentity()) {
    html += `<div class="empty"><b>Welcome to Construction Connect 🏗</b>
      Create your free account — contractor, builder, broker, supplier or customer.
      Your account is permanent: log in from any phone and your posts, chats and
      enquiries are always with you. Your email and mobile number stay private
      and are never shown to other users.<br><br>
      <button class="btn" onclick="openAuth('signup')">Create account</button>
      <button class="btn ghost" onclick="openAuth('login')">Log in</button></div>`;
  } else if (!p) {
    html += `<div class="empty"><b>Complete your profile</b>
      Add your firm, area and work details so people can find you.<br><br>
      <button class="btn" onclick="openCreate('profile')">👤 Complete profile</button></div>`;
  } else {
    html += `<div class="id-card">
      <div class="id-top">${avatarHtml(p.name, p.role, p.photo)}
        <div><h2>${esc(p.name)}</h2>${p.username ? `<div class="handle">@${esc(p.username)}</div>` : ''}${badgeHtml(p.role)}
        <br><small>${p.firm ? esc(p.firm) + ' · ' : ''}${esc(p.city)}${p.area ? ', ' + esc(p.area) : ''}</small>
        ${p.trades ? `<br><small>🛠 ${esc(p.trades)}</small>` : ''}
        ${p.wants ? `<br><small>🎯 Looking for: ${esc(wantsLabel(p.wants))}</small>` : ''}
        ${p.experience ? `<br><small>⭐ Experience: ${esc(p.experience)}</small>` : ''}
        </div></div>
      <div class="stats">
        <div class="stat"><b>${me.posts.length}</b><small>Posts</small></div>
        <div class="stat"><b>${me.reels.length}</b><small>Reels</small></div>
        <div class="stat"><b>${me.requirements.length}</b><small>Board</small></div>
        <div class="stat"><b>${me.enquiries.length}</b><small>Enquiries</small></div>
      </div>
      <button class="btn ghost small" onclick="openProfileViewers()" style="margin-top:12px">
        👁 Viewed by ${me.profile_views || 0} ${me.profile_views === 1 ? 'person' : 'people'}</button>
      <button class="btn ghost small" onclick="openCreate('profile')" style="margin-top:12px">✏️ Edit profile</button>
    </div>`;
    if (me.highlights.length) {
      html += '<div class="section-title">My Showcase</div><div class="story-row">' +
        me.highlights.map(s => `<button class="story-item" onclick="openMyHighlight(${s.id})">
          <span class="story-tile" style="border-color:var(--muted)">${s.photo
            ? `<img src="${esc(s.photo)}" alt="">`
            : `<span class="initial">${esc((s.name || '?').charAt(0).toUpperCase())}</span>`}</span>
          <small>⭐ Showcase</small></button>`).join('') + '</div>';
      window._highlights = me.highlights;
    }
    html += `<div class="grid-tabs">
      ${[['posts', 'Posts'], ['reels', 'Reels'], ['board', 'Board']].map(([k, v]) =>
        `<button class="${profileState.grid === k ? 'on' : ''}" data-grid="${k}">${v}</button>`).join('')}
    </div><div id="gridArea"></div>`;
  }
  html += `<button class="btn invite-profile" onclick="openInvite()">📤 Invite friends to Construction Connect</button>`;
  if (hasIdentity() && me.account) {
    html += `<div class="account-box">
      <b>🔐 Your account</b>
      <div>Username: <b>@${esc(me.account.username)}</b></div>
      <div>Email: ${esc(me.account.email)}</div>
      <div>Mobile: ${esc(me.account.phone)}</div>
      <small>🔒 Your email and mobile number stay private and are never shown to other users.</small>
      <button class="btn ghost small logout-btn" onclick="doLogout()">Log out</button>
    </div>`;
  }
  // enquiries
  html += hasIdentity() ? '<div class="section-title">My Enquiries</div>' : '';
  html += me.enquiries.length ? me.enquiries.map(e => `
    <div class="enquiry"><span class="enq-who">${avatarHtml(e.name, e.role, e.photo)}<span><b>${esc(e.name)}</b> <small>· ${timeAgo(e.created_at)} ·</small></span></span><small>
      on your ${e.target_type === 'profile' ? 'profile' : 'requirement'}</small>
      ${e.message ? `<div>${esc(e.message)}</div>` : ''}
      <div class="action-bar" style="padding:8px 0 0">
        <button class="act chat-act" onclick="openChatWith('enquiry',${e.id},'${esc(e.name).replace(/'/g, '')}')">💬 Reply in chat</button>
      </div></div>`).join('')
    : (hasIdentity() ? '<p style="color:var(--muted)">No enquiries yet.</p>' : '');
  el.innerHTML = html;

  if (p) {
    const gridArea = $('#gridArea');
    const g = profileState.grid;
    if (g === 'posts') {
      gridArea.innerHTML = me.posts.length ? '<div class="thumb-grid">' + me.posts.map(x =>
        `<button class="th" onclick="openItemMenu('feed',${x.id},true)">${x.photo
          ? `<img src="${esc(x.photo)}" alt="">` : esc(x.caption.slice(0, 60))}</button>`).join('') + '</div>'
        : '<p style="color:var(--muted)">No posts yet.</p>';
    } else if (g === 'reels') {
      gridArea.innerHTML = me.reels.length ? '<div class="thumb-grid">' + me.reels.map(x =>
        `<button class="th" onclick="openItemMenu('reel',${x.id},true)">
          <video src="${esc(x.video)}" muted preload="metadata"></video></button>`).join('') + '</div>'
        : '<p style="color:var(--muted)">No reels yet.</p>';
    } else {
      gridArea.innerHTML = me.requirements.length ? me.requirements.map(r => `
        <article class="ticket ${r.status === 'done' ? 'done' : ''}">
          <div class="ticket-top"><span class="cat-tag">${esc(CATEGORIES[r.category] || r.category)}</span>
          <span class="open-tag ${r.status === 'done' ? 'done-tag' : ''}">${r.status === 'done' ? 'DONE' : '● OPEN'}</span>
          ${r.budget ? `<span class="rate-tag">${esc(r.budget)}</span>` : ''}</div>
          <h3>${esc(r.title)}</h3>
          <button class="btn ghost small" onclick="openReqMenu(${r.id},true,'${r.status}')">Manage</button>
        </article>`).join('')
        : '<p style="color:var(--muted)">No requirements yet.</p>';
    }
    el.querySelectorAll('[data-grid]').forEach(b => b.onclick = () => { profileState.grid = b.dataset.grid; render(); });
  }
}
function openProfileViewers() {
  const viewers = window._profileViewers || [];
  openSheet(sheetHead('👁 Who viewed your profile') +
    `<p style="color:var(--muted);margin-top:0"><b style="color:var(--yellow)">${viewers.length}</b> ${viewers.length === 1 ? 'person has' : 'people have'} viewed your profile.</p>` +
    (viewers.length ? viewers.map(v => `
      <div class="person">${avatarHtml(v.name, v.role)}
        <div class="who"><b>${esc(v.name)}</b>
        <small>${badgeHtml(v.role)}${v.city ? ' · ' + esc(v.city) : ''} · ${timeAgo(v.created_at)}</small></div>
      </div>`).join('')
      : '<p style="color:var(--muted)">No one has viewed your profile yet. Share your link!</p>'));
}
window.openProfileViewers = openProfileViewers;
function openPersonProfile(x) {
  if (!x.mine) post('/api/profile/view', { ...authorBody(), id: x.id }).catch(() => {});
  openSheet(sheetHead('Profile') + `
    <div class="id-top" style="margin-bottom:12px">${avatarHtml(x.name, x.role, x.photo)}
      <div><h2 style="margin:0 0 4px">${esc(x.name)}</h2>${x.username ? `<div class="handle">@${esc(x.username)}</div>` : ''}${badgeHtml(x.role)}
      <br><small style="color:var(--muted)">${x.firm ? esc(x.firm) + ' · ' : ''}${esc(x.city)}${x.area ? ', ' + esc(x.area) : ''}</small>
      ${x.trades ? `<br><small>🛠 ${esc(x.trades)}</small>` : ''}
      ${x.wants ? `<br><small>🎯 Looking for: ${esc(wantsLabel(x.wants))}</small>` : ''}
      ${x.experience ? `<br><small>⭐ Experience: ${esc(x.experience)}</small>` : ''}
      </div></div>
    ${x.mine ? '' : `<div class="action-bar" style="padding:0">
      ${chatBtn('profile', x)}
      <button class="act" onclick="openEnquiry('profile',${x.id},'${esc(x.name).replace(/'/g, '')}')">✉ Enquire</button>
    </div>`}`);
}
function openMyHighlight(id) { openStoryViewer(id, true); }
window.openMyHighlight = openMyHighlight;
async function unblock(blockedDevice) {
  try {
    await post('/api/block', { ...authorBody(), action: 'unblock', blocked_device: blockedDevice });
    toast('Unblocked'); render();
  } catch (e) { toast(e.message); }
}
window.unblock = unblock;

function openAdminPanel() {
  const adminKey = localStorage.getItem('cc_admin_key') || '';
  openSheet(sheetHead('Admin') +
    `<div class="searchbar"><input id="admin_key" type="password" placeholder="Admin key (owner only)"
      value="${esc(adminKey)}"><button class="btn small" id="admin_go">Open</button></div>
     <div class="grid-tabs auth-tabs">
       <button class="on" data-admintab="reports">🚩 Reports</button>
       <button data-admintab="users">👥 Users</button>
     </div>
     <div id="adminArea"></div>`);
  let tab = 'reports';
  const load = () => (tab === 'users' ? loadAdminUsers() : loadAdminReports());
  document.querySelectorAll('[data-admintab]').forEach(b => b.onclick = () => {
    tab = b.dataset.admintab;
    document.querySelectorAll('[data-admintab]').forEach(x =>
      x.classList.toggle('on', x === b));
    load();
  });
  $('#admin_go').onclick = load;
  if (adminKey) load();
}
window.openAdminPanel = openAdminPanel;
function adminHeaders() {
  return { 'x-admin-key': localStorage.getItem('cc_admin_key') || '' };
}
async function loadAdminUsers() {
  const key = $('#admin_key').value.trim();
  if (!key) { toast('Please enter the admin key'); return; }
  localStorage.setItem('cc_admin_key', key);
  const area = $('#adminArea');
  const search = (document.getElementById('admin_user_search') || {}).value || '';
  area.innerHTML = `<div class="searchbar">
      <input id="admin_user_search" placeholder="🔍 Search name, username, email, mobile, city…"
        value="${esc(search)}">
      <button class="btn small" id="admin_user_go">Search</button></div>
    <button class="btn ghost small" id="admin_csv" style="margin-bottom:12px">
      ⬇ Download CSV (all user data)</button>
    <div id="adminUsersList">Loading…</div>`;
  $('#admin_user_go').onclick = loadAdminUsers;
  $('#admin_user_search').addEventListener('keydown', e => {
    if (e.key === 'Enter') loadAdminUsers();
  });
  $('#admin_csv').onclick = async () => {
    try {
      const res = await fetch('/api/admin/users.csv', { headers: adminHeaders() });
      if (!res.ok) throw new Error('Incorrect admin key');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'construction-connect-users.csv';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { toast(e.message); }
  };
  try {
    const res = await fetch('/api/admin/users' +
      (search ? '?search=' + encodeURIComponent(search) : ''), { headers: adminHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Incorrect admin key');
    const list = $('#adminUsersList');
    if (!list) return;
    list.innerHTML = `<p style="color:var(--muted)"><b style="color:var(--yellow)">${data.total}</b>
        registered ${data.total === 1 ? 'user' : 'users'}</p>` +
      (data.users.length ? data.users.map(u => `
        <div class="admin-row">
          <b>${esc(u.name)}</b> <span class="handle">@${esc(u.username)}</span> ${badgeHtml(u.role)}
          <div>📧 ${esc(u.email)}</div>
          <div>📱 ${esc(u.phone)}${u.city ? ' · 📍 ' + esc(u.city) : ''}</div>
          <small>Joined ${new Date(u.created_at).toLocaleDateString('en-IN')} · ${u.posts} posts</small>
          <div class="action-bar" style="padding:8px 0 0">
            <button class="act" onclick="adminResetPassword(${u.id},'${esc(u.username)}')">
              🔑 Reset password</button>
          </div>
        </div>`).join('')
        : '<p style="color:var(--muted)">No users found.</p>');
  } catch (e) {
    const list = $('#adminUsersList');
    if (list) list.innerHTML = `<p style="color:#f87171">${esc(e.message)}</p>`;
  }
}
async function adminResetPassword(accountId, username) {
  const pw = prompt(`New password for @${username} (at least 6 characters):`);
  if (pw === null) return;
  if (pw.length < 6) { toast('Password must be at least 6 characters'); return; }
  try {
    const res = await fetch('/api/admin/reset-password', { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...adminHeaders() },
      body: JSON.stringify({ account_id: accountId, new_password: pw }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Reset failed');
    toast(`Password reset for @${username} ✅ Tell the user their new password.`);
  } catch (e) { toast(e.message); }
}
window.adminResetPassword = adminResetPassword;
async function loadAdminReports() {
  const key = $('#admin_key').value.trim();
  if (!key) { toast('Please enter the admin key'); return; }
  localStorage.setItem('cc_admin_key', key);
  const area = $('#adminArea');
  area.innerHTML = 'Loading…';
  try {
    const res = await fetch('/api/admin/reports', { headers: { 'x-admin-key': key } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Incorrect admin key');
    if (!data.reports.length) { area.innerHTML = '<p style="color:var(--muted)">No pending reports ✅</p>'; return; }
    area.innerHTML = data.reports.map(r => `
      <div class="admin-row"><b>${esc(r.target_type)} #${r.target_id}</b>
        <small>· ${r.reporters} report · ${esc(r.reasons || '')}</small>
        <div>${esc(r.preview || '(no preview)')}</div>
        <div class="action-bar" style="padding:8px 0 0">
          <button class="act" onclick="adminAction('delete','${r.target_type}',${r.target_id})">🗑 Delete</button>
          <button class="act" onclick="adminAction('ban','${r.target_type}',${r.target_id})">🚫 Ban author</button>
          <button class="act" onclick="adminAction('dismiss','${r.target_type}',${r.target_id})">✔ Dismiss</button>
        </div></div>`).join('');
  } catch (e) { area.innerHTML = `<p style="color:#f87171">${esc(e.message)}</p>`; }
}
async function adminAction(action, type, id) {
  if (!confirm('Are you sure you want to ' + action + ' this?')) return;
  try {
    const res = await fetch('/api/admin/action', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': localStorage.getItem('cc_admin_key') || '' },
      body: JSON.stringify({ action, type, id }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Action failed');
    toast('Done ✅'); loadAdminReports();
  } catch (e) { toast(e.message); }
}
window.adminAction = adminAction;

// ---------- CREATE: simple Instagram-jaisa upload page ----------
const TAG_SUGGESTIONS = ['construction', 'contractor', 'sitework', 'home', 'builder',
  'material', 'property', 'renovation'];
function hashtagsHtml(tags, tab) {
  if (!tags || !tags.length) return '';
  return `<div class="hashtag-line">${tags.map(t =>
    `<button class="hashtag" onclick="openHashtag('${esc(t)}','${tab}')">#${esc(t)}</button>`).join(' ')}</div>`;
}
const homeState = { hashtag: '' };
const reelState = { hashtag: '' };
function openHashtag(tag, tab) {
  if (tab === 'reels') { reelState.hashtag = tag; switchTab('reels'); }
  else { homeState.hashtag = tag; switchTab('home'); }
}
window.openHashtag = openHashtag;
function clearHashtag(tab) {
  if (tab === 'reels') reelState.hashtag = ''; else homeState.hashtag = '';
  render();
}
window.clearHashtag = clearHashtag;
function hashtagBanner(tag, tab) {
  if (!tag) return '';
  return `<div class="tag-banner"><span>${tab === 'reels' ? 'Reels' : 'Posts'} with #${esc(tag)}</span>
    <button onclick="clearHashtag('${tab}')">✕ Show all</button></div>`;
}

function openCreate(kind) {
  if (!requireLogin()) return;
  if (kind === 'requirement') return openRequirementForm();
  if (kind === 'profile') return openProfileForm();
  // + button / post / reel / story — sab ek hi simple upload page
  openUpload(kind === 'reel' ? 'reel' : kind === 'story' ? 'story' : 'post');
}
window.openCreate = openCreate;

function openUpload(startTab) {
  let tab = startTab || 'post'; // post | reel | story
  let mediaFile = null; // chuni hui photo/video file
  let mediaUrl = '';
  const tags = [];
  const i = myIdentity();
  const firstTime = false;

  openSheet(`
    <div class="up-head">
      <button class="close-x" onclick="closeSheet()" aria-label="Close">✕</button>
      <h2>New post</h2>
    </div>
    <div class="up-tabs" id="upTabs">
      <button data-uptab="post">🖼 Post</button>
      <button data-uptab="reel">🎬 Reel</button>
      <button data-uptab="story">⚡ Story</button>
    </div>
    <label class="up-preview" id="upPreview">
      <input type="file" id="up_file" accept="image/*,video/mp4,video/webm,video/quicktime">
      <span class="up-preview-empty" id="upPreviewEmpty">
        <span class="up-plus">+</span>
        <b>Choose a photo or video</b>
        <small>Tap to choose from your gallery — a photo becomes a Post, a video becomes a Reel</small>
      </span>
      <span class="up-preview-media" id="upPreviewMedia" hidden></span>
      <span class="up-change" id="upChange" hidden>🔄 Change</span>
    </label>
    ${firstTime ? `<div class="up-ident">
        <p>First time here? Just tell us this once — we will never ask again 👇<br>
        🔒 Your mobile number stays private and is never shown to anyone.</p>
        <input id="u_name" placeholder="Your name" maxlength="60" value="${esc(i.name || '')}">
        <div class="up-ident-row">
          <select id="u_role">${Object.entries(ROLES).map(([k, v]) =>
            `<option value="${k}" ${i.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <input id="u_phone" inputmode="numeric" placeholder="Mobile number" maxlength="13"
            value="${esc(i.phone || '')}">
        </div>
      </div>`
    : `<div class="up-who">${avatarHtml(i.name, i.role, i.photo)}
        <span><b>${esc(i.name)}</b> ${badgeHtml(i.role)}<br>
        <small>Posting as this name</small></span></div>`}
    <textarea id="u_caption" class="up-caption" maxlength="500"
      placeholder="Write a caption… for example: Slab work completed at the site today! 🏗"></textarea>
    <div class="up-tags-head"><span># Hashtags</span><span id="u_tag_count">0/5</span></div>
    <div class="up-tags" id="u_tags">
      <input id="u_tag_input" placeholder="Type a hashtag and press Enter" maxlength="30"
        autocomplete="off" autocapitalize="none">
    </div>
    <div class="up-suggest" id="u_suggest"></div>
    <label class="checkline" id="u_highlight_line" hidden>
      <input type="checkbox" id="u_highlight"> ⭐ Also add to Showcase — it will always be visible</label>
    <button class="btn up-share" id="u_share">Share</button>
    <p class="up-alt">Have a work or property requirement?
      <button onclick="openCreate('requirement')">Post it on the Board →</button></p>`);

  const shareBtn = $('#u_share');
  const syncTab = () => {
    document.querySelectorAll('#upTabs button').forEach(b =>
      b.classList.toggle('on', b.dataset.uptab === tab));
    $('#u_highlight_line').hidden = tab !== 'story';
    shareBtn.textContent = tab === 'reel' ? '🎬 Share reel'
      : tab === 'story' ? '⚡ Share story' : 'Share';
    $('#up_file').accept = tab === 'story'
      ? 'image/*' : 'image/*,video/mp4,video/webm,video/quicktime';
  };
  document.querySelectorAll('#upTabs button').forEach(b =>
    b.onclick = () => { tab = b.dataset.uptab; syncTab(); });

  $('#up_file').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    const isVideo = f.type.startsWith('video/');
    if (tab === 'story' && isVideo) { toast('Stories can only have a photo'); e.target.value = ''; return; }
    if (isVideo && f.size > 25 * 1024 * 1024) { toast('Please keep the video under 25MB'); e.target.value = ''; return; }
    if (!isVideo && f.size > 6 * 1024 * 1024) { toast('Please keep the photo under 6MB'); e.target.value = ''; return; }
    mediaFile = f;
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = URL.createObjectURL(f);
    // photo = Post, video = Reel, apne aap
    if (tab !== 'story') tab = isVideo ? 'reel' : 'post';
    const box = $('#upPreviewMedia');
    box.innerHTML = isVideo
      ? `<video src="${mediaUrl}" controls muted playsinline></video>`
      : `<img src="${mediaUrl}" alt="">`;
    box.hidden = false;
    $('#upPreviewEmpty').hidden = true;
    $('#upChange').hidden = false;
    syncTab();
  });

  // ----- hashtags chips (max 5) -----
  const tagInput = $('#u_tag_input');
  const renderTags = () => {
    document.querySelectorAll('#u_tags .up-chip').forEach(c => c.remove());
    tags.forEach((t, idx) => {
      const chip = document.createElement('span');
      chip.className = 'up-chip';
      chip.innerHTML = `#${esc(t)} <button aria-label="Remove hashtag">✕</button>`;
      chip.querySelector('button').onclick = () => { tags.splice(idx, 1); renderTags(); };
      $('#u_tags').insertBefore(chip, tagInput);
    });
    $('#u_tag_count').textContent = `${tags.length}/5`;
    tagInput.placeholder = tags.length >= 5 ? '5 hashtags added ✅' : 'Type a hashtag and press Enter';
    const sugg = TAG_SUGGESTIONS.filter(t => !tags.includes(t)).slice(0, 6);
    $('#u_suggest').innerHTML = tags.length >= 5 ? '' : sugg.map(t =>
      `<button class="up-sugg" data-sugg="${t}">#${t}</button>`).join('');
    document.querySelectorAll('[data-sugg]').forEach(b =>
      b.onclick = () => addTag(b.dataset.sugg));
  };
  const addTag = raw => {
    const t = String(raw || '').replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 30);
    if (!t) return;
    if (tags.some(x => x.toLowerCase() === t.toLowerCase())) { toast('This hashtag is already added'); return; }
    if (tags.length >= 5) { toast('You can add up to 5 hashtags'); return; }
    tags.push(t); tagInput.value = ''; renderTags(); tagInput.focus();
  };
  tagInput.addEventListener('keydown', e => {
    if (['Enter', ',', ' '].includes(e.key)) { e.preventDefault(); addTag(tagInput.value); }
    else if (e.key === 'Backspace' && !tagInput.value && tags.length) { tags.pop(); renderTags(); }
  });
  tagInput.addEventListener('blur', () => { if (tagInput.value.trim()) addTag(tagInput.value); });
  renderTags();
  syncTab();

  const collectUploadAuthor = () => {
    if (!firstTime) return authorBody();
    const name = $('#u_name').value.trim();
    const role = $('#u_role').value;
    const phone = $('#u_phone').value.replace(/[^\d]/g, '')
      .replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
    if (!name) throw new Error('Please enter your name');
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Please enter a valid 10-digit mobile number');
    const ident = { name, role, city: '', phone };
    saveIdentity(ident);
    return { device_id: DEVICE, ...ident };
  };
  const readMedia = () => new Promise((resolve, reject) => {
    if (!mediaFile) return resolve('');
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(mediaFile);
  });

  shareBtn.onclick = e => submitBtn(e.target, async () => {
    if (tagInput.value.trim()) addTag(tagInput.value);
    const author = collectUploadAuthor();
    const caption = $('#u_caption').value.trim();
    const media = await readMedia();
    if (firstTime) {
      // pehli baar profile bhi bana do taaki log dhundh sakein (fail ho toh post na ruke)
      try { await post('/api/profile', { ...author }); } catch { /* ignore */ }
    }
    if (tab === 'reel') {
      if (!media) throw new Error('Please choose a video first 🎬');
      await post('/api/reels', { ...author, caption, hashtags: tags, video: media });
      closeSheet(); toast('Reel posted 🎬'); switchTab('reels');
    } else if (tab === 'story') {
      if (!media && !caption) throw new Error('Please choose a photo or write something');
      await post('/api/stories', { ...author, caption, hashtags: tags, photo: media,
        highlight: $('#u_highlight').checked });
      closeSheet(); toast('Story posted ⚡'); switchTab('home');
    } else {
      if (!media && !caption) throw new Error('Please choose a photo or write a caption');
      await post('/api/feed', { ...author, caption, hashtags: tags, photo: media });
      closeSheet(); toast('Posted ✅'); switchTab('home');
    }
  });
}

function openRequirementForm() {
  openSheet(sheetHead('Post a requirement') + identityFields(false) +
    `<div class="field"><label>Category</label>
       <select id="f_category">${Object.entries(CATEGORIES).map(([k, v]) =>
         `<option value="${k}">${v}</option>`).join('')}</select></div>
     <div class="field"><label>Title</label>
       <input id="f_title" placeholder="For example: 2BHK flat needed / RCC contractor needed" maxlength="140"></div>
     <div class="field"><label>Details</label>
       <textarea id="f_details" placeholder="Area, size, details of the work…" maxlength="1000"></textarea></div>
     <div class="field"><label>Budget / Rate (optional)</label>
       <input id="f_budget" placeholder="For example: Up to ₹40 lakh / ₹350 per sq ft" maxlength="60"></div>
     <button class="btn" id="f_send" style="width:100%;justify-content:center">Post requirement</button>`);
  $('#f_send').onclick = e => submitBtn(e.target, async () => {
    const author = collectIdentity();
    await post('/api/requirements', { ...author, category: $('#f_category').value,
      title: $('#f_title').value.trim(), details: $('#f_details').value.trim(),
      budget: $('#f_budget').value.trim() });
    closeSheet(); toast('Requirement posted 📋'); switchTab('board');
  });
}

async function openProfileForm() {
  const i = myIdentity();
  let existing = null;
  try { existing = (await get('/api/me')).profile; } catch { /* ignore */ }
  const cur = existing || i;
  let role = cur.role || 'contractor';
  openSheet(sheetHead(existing ? 'Edit profile' : 'Create your profile') +
    `<div class="field"><label>Who are you?</label>
       <div class="role-pick" id="rolePick">
       ${Object.entries(ROLES).map(([k, v]) =>
         `<button type="button" data-role="${k}" class="${k === role ? 'on' : ''} ${k === 'customer' ? 'wide' : ''}">${v}</button>`).join('')}
       </div></div>
     <div class="field"><label>Name</label>
       <input id="pf_name" value="${esc(cur.name || '')}" placeholder="Your name" maxlength="60"></div>
     <div class="field" id="firmField"><label>Firm / Shop name (optional)</label>
       <input id="pf_firm" value="${esc((existing && existing.firm) || '')}" maxlength="80"></div>
     <div class="field"><label>City</label>
       <input id="pf_city" value="${esc(cur.city || '')}" placeholder="For example: Surat" maxlength="60"></div>
     <div class="field"><label>Area (optional)</label>
       <input id="pf_area" value="${esc((existing && existing.area) || '')}" maxlength="80"></div>
     <div class="field" id="tradesField"><label>Work / Trade</label>
       <input id="pf_trades" value="${esc((existing && existing.trades) || '')}" maxlength="200"></div>
     <div class="field" id="wantsField" style="display:none"><label>What are you looking for?</label>
       <select id="pf_wants">${WANTS.map(w =>
         `<option ${existing && wantsLabel(existing.wants) === w ? 'selected' : ''}>${w}</option>`).join('')}</select></div>
     <div class="field" id="expField"><label>Experience (optional)</label>
       <input id="pf_exp" value="${esc((existing && existing.experience) || '')}"
         placeholder="For example: 10 years" maxlength="40"></div>
     <div class="field"><label>Mobile number (private)</label>
       <input id="pf_phone" inputmode="numeric" value="${esc(cur.phone || '')}"
         placeholder="10-digit mobile" maxlength="13">
       <small class="privacy-note">🔒 Your number stays private and is never shown to anyone. People can only chat with you inside the app.</small></div>` +
    fileField('pf_photo', 'image/*', 'Profile photo (optional)') +
    `<button class="btn" id="pf_send" style="width:100%;justify-content:center">
       ${existing ? 'Save' : 'Create profile'}</button>`);
  wireFilePreview('pf_photo', 'image');
  const applyRole = () => {
    document.querySelectorAll('#rolePick button').forEach(b =>
      b.classList.toggle('on', b.dataset.role === role));
    const isCustomer = role === 'customer';
    $('#firmField').style.display = isCustomer ? 'none' : '';
    $('#expField').style.display = isCustomer ? 'none' : '';
    $('#tradesField').style.display = isCustomer ? 'none' : '';
    $('#wantsField').style.display = isCustomer ? '' : 'none';
    const trades = $('#pf_trades');
    if (trades && !trades.value) trades.placeholder = TRADES[role] || '';
  };
  document.querySelectorAll('#rolePick button').forEach(b =>
    b.onclick = () => { role = b.dataset.role; applyRole(); });
  applyRole();
  $('#pf_send').onclick = e => submitBtn(e.target, async () => {
    const name = $('#pf_name').value.trim();
    const phone = $('#pf_phone').value.replace(/[^\d]/g,'').replace(/^91(?=\d{10}$)/,'').replace(/^0(?=\d{10}$)/,'');
    if (!name) throw new Error('Please enter your name');
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Please enter a valid 10-digit mobile number');
    const photo = await readFileAsDataUrl('pf_photo');
    const city = $('#pf_city').value.trim();
    await post('/api/profile', { device_id: DEVICE, name, role, city, phone,
      firm: $('#pf_firm').value.trim(), area: $('#pf_area').value.trim(),
      trades: role === 'customer' ? '' : $('#pf_trades').value.trim(),
      wants: role === 'customer' ? $('#pf_wants').value : '',
      experience: $('#pf_exp').value.trim(), photo });
    saveIdentity({ name, role, city, phone,
      photo: photo ? '' : (myIdentity().photo || '') });
    const acc = myAccount();
    if (acc) saveAccount({ ...acc, name, role, city, phone });
    // server par saved photo identity mein rakho taaki har jagah dikhe
    get('/api/me').then(me => {
      if (me.account) saveAccount({ ...me.account,
        photo: (me.profile && me.profile.photo) || me.account.photo || '' });
      else if (me.profile && me.profile.photo) {
        saveIdentity({ ...myIdentity(), photo: me.profile.photo });
      }
    }).catch(() => {});
    closeSheet(); toast('Profile saved ✅'); switchTab('profile');
  });
}


// ---------- INVITE ----------
const SITE_URL = 'https://construction-connect-tl0v.onrender.com';
const INVITE_TEXT = 'Join me on Construction Connect 🏗\n' +
  'One place for contractors (thekedars), builders, real estate brokers, material suppliers and customers.\n' +
  'Post your work, find work, property and material — and chat safely inside the app. ' +
  'Mobile numbers are never shared with anyone.\n' + SITE_URL;
function openInvite() {
  const wa = 'https://wa.me/?text=' + encodeURIComponent(INVITE_TEXT);
  openSheet(sheetHead('Invite friends') +
    `<p style="color:var(--muted);margin-top:0">Construction Connect grows when good people join.
       Invite your fellow contractors, builders, brokers, suppliers and customers.</p>
     <div class="invite-msg">${esc(INVITE_TEXT).replace(/\n/g, '<br>')}</div>
     <a class="btn invite-wa" href="${wa}" target="_blank" rel="noopener">💬 Invite on WhatsApp</a>
     ${navigator.share ? '<button class="btn ghost invite-btn" id="inv_share">📤 Share…</button>' : ''}
     <button class="btn ghost invite-btn" id="inv_copy">🔗 Copy invite link</button>`);
  const shareBtn = $('#inv_share');
  if (shareBtn) shareBtn.onclick = async () => {
    try { await navigator.share({ title: 'Construction Connect', text: INVITE_TEXT, url: SITE_URL }); }
    catch { /* user ne cancel kiya */ }
  };
  $('#inv_copy').onclick = async () => {
    try { await navigator.clipboard.writeText(INVITE_TEXT); toast('Invite copied ✅ Paste it anywhere'); }
    catch { toast(SITE_URL); }
  };
}
window.openInvite = openInvite;

// ---------- AUTH: permanent login (Instagram style) ----------
function authFormHtml(mode, presetRole, prefix) {
  const i = myIdentity();
  if (mode === 'login') {
    return `<div class="field"><label>Username, email or mobile number</label>
        <input id="${prefix}_identifier" placeholder="For example: ramesh.surat" maxlength="120"
          autocomplete="username" autocapitalize="none"></div>
      <div class="field"><label>Password</label>
        <input id="${prefix}_password" type="password" placeholder="Your password"
          autocomplete="current-password"></div>
      <button class="btn welcome-go" id="${prefix}_go">Log in</button>
      <p class="auth-note">Forgot your password? Please contact the admin to reset it.</p>
      <p class="auth-switch">New here?
        <button data-auth-switch="signup">Create an account</button></p>`;
  }
  return `<div class="field"><label>Full name</label>
      <input id="${prefix}_name" placeholder="Enter your full name" maxlength="60"
        autocomplete="name" value="${esc(i.name || '')}"></div>
    <div class="field"><label>Username</label>
      <input id="${prefix}_username" placeholder="For example: ramesh.surat" maxlength="30"
        autocomplete="username" autocapitalize="none">
      <small class="username-status" id="${prefix}_username_status">
        Small letters, numbers, dots or underscores — this is your @handle</small></div>
    <div class="field"><label>Email</label>
      <input id="${prefix}_email" type="email" placeholder="you@example.com" maxlength="120"
        autocomplete="email"></div>
    <div class="field"><label>Mobile number</label>
      <input id="${prefix}_phone" inputmode="numeric" placeholder="10-digit mobile" maxlength="13"
        autocomplete="tel" value="${esc(i.phone || '')}"></div>
    <div class="field"><label>Who are you?</label>
      <select id="${prefix}_role">${Object.entries(ROLES).map(([k, v]) =>
        `<option value="${k}" ${(presetRole || i.role) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="field"><label>City</label>
      <input id="${prefix}_city" placeholder="For example: Surat, Ahmedabad…" maxlength="60"
        value="${esc(i.city || '')}"></div>
    <div class="field"><label>Password</label>
      <input id="${prefix}_password" type="password" placeholder="At least 6 characters"
        autocomplete="new-password"></div>
    <p class="auth-note">🔒 Your email and mobile number stay private and are never
      shown to other users. People can only chat with you inside the app.</p>
    <button class="btn welcome-go" id="${prefix}_go">Create account 🚀</button>
    <p class="auth-switch">Already have an account?
      <button data-auth-switch="login">Log in</button></p>`;
}
function wireAuthForm(mode, prefix, onSuccess, onSwitch) {
  const go = document.getElementById(prefix + '_go');
  document.querySelectorAll('[data-auth-switch]').forEach(b =>
    b.onclick = () => onSwitch && onSwitch(b.dataset.authSwitch));
  if (mode === 'signup') {
    const u = document.getElementById(prefix + '_username');
    const st = document.getElementById(prefix + '_username_status');
    let timer;
    u.addEventListener('input', () => {
      u.value = u.value.toLowerCase().replace(/[^a-z0-9_.]/g, '');
      clearTimeout(timer);
      const v = u.value;
      if (v.length < 3) {
        st.textContent = 'Small letters, numbers, dots or underscores — this is your @handle';
        st.className = 'username-status'; return;
      }
      timer = setTimeout(async () => {
        try {
          const r = await api('/api/auth/username-available?username=' + encodeURIComponent(v));
          if (u.value !== v) return;
          st.textContent = (r.available ? '✅ ' : '❌ ') + r.message;
          st.className = 'username-status ' + (r.available ? 'ok' : 'bad');
        } catch { /* ignore */ }
      }, 350);
    });
  }
  const submit = e => submitBtn(go, async () => {
    let r;
    if (mode === 'login') {
      const identifier = document.getElementById(prefix + '_identifier').value.trim();
      const password = document.getElementById(prefix + '_password').value;
      if (!identifier) throw new Error('Please enter your username, email or mobile number');
      if (!password) throw new Error('Please enter your password');
      r = await post('/api/auth/login', { identifier, password });
    } else {
      const name = document.getElementById(prefix + '_name').value.trim();
      const username = document.getElementById(prefix + '_username').value.trim();
      const email = document.getElementById(prefix + '_email').value.trim();
      const phone = document.getElementById(prefix + '_phone').value.replace(/[^\d]/g, '')
        .replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
      const role = document.getElementById(prefix + '_role').value;
      const city = document.getElementById(prefix + '_city').value.trim();
      const password = document.getElementById(prefix + '_password').value;
      if (!name) throw new Error('Please enter your full name');
      if (!/^[a-z0-9_.]{3,30}$/.test(username)) {
        throw new Error('Username must be 3-30 characters: small letters, numbers, dots or underscores');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Please enter a valid email address');
      if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Please enter a valid 10-digit mobile number');
      if (!city) throw new Error('Please enter your city');
      if (password.length < 6) throw new Error('Password must be at least 6 characters');
      // device_id bhejne se is phone ki purani posts/profile naye account se jud jati hain
      r = await post('/api/auth/signup',
        { name, username, email, phone, role, city, password, device_id: DEVICE });
    }
    saveAccount(r.account);
    sessionStorage.removeItem('cc_browsed');
    if (onSuccess) onSuccess(r.account);
  });
  go.onclick = submit;
  document.querySelectorAll(`[id^="${prefix}_"]`).forEach(inp => {
    if (inp.tagName === 'INPUT') inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') submit(e);
    });
  });
}
function openAuth(mode, presetRole) {
  const show = m => {
    openSheet(sheetHead(m === 'login' ? 'Log in' : 'Create your account') +
      `<div class="grid-tabs auth-tabs">
        <button class="${m === 'login' ? 'on' : ''}" data-authtab="login">Log in</button>
        <button class="${m === 'signup' ? 'on' : ''}" data-authtab="signup">Sign up</button>
      </div>` + authFormHtml(m, presetRole, 'auth'));
    document.querySelectorAll('[data-authtab]').forEach(b =>
      b.onclick = () => show(b.dataset.authtab));
    wireAuthForm(m, 'auth', acc => {
      closeSheet();
      toast(m === 'login' ? `Welcome back, ${acc.name}! 🎉` : `Welcome, ${acc.name}! 🎉`);
      render(); refreshAlertBadge();
    }, show);
  };
  show(mode || 'login');
}
window.openAuth = openAuth;
async function doLogout() {
  if (!confirm('Log out of Construction Connect?')) return;
  try { await post('/api/auth/logout', {}); } catch { /* ignore */ }
  clearAccount();
  setAlertBadge(0);
  toast('Logged out. See you soon 👋');
  switchTab('home');
}
window.doLogout = doLogout;

// ---------- WELCOME (pehli baar aane walon ke liye) ----------
const WELCOME_ROLES = [
  ['contractor', '👷', 'Contractor (Thekedar)', 'Get work and show your site work'],
  ['builder', '🏢', 'Builder', 'Show your projects and find buyers'],
  ['broker', '🔑', 'Real Estate Broker', 'Post plots, flats and property'],
  ['supplier', '🧱', 'Material Supplier', 'Sell cement, steel, tiles and more'],
  ['customer', '🏠', 'Customer / Public', 'Build a home, buy property or material'],
];
function maybeShowWelcome() {
  if (hasIdentity() || sessionStorage.getItem('cc_browsed')) return;
  if (location.hash === '#admin') return;
  let role = '';
  const root = document.createElement('div');
  root.id = 'welcomeRoot';
  document.body.appendChild(root);
  const close = () => root.remove();
  const browse = () => {
    sessionStorage.setItem('cc_browsed', '1'); close();
    toast('You can log in or create an account anytime from the Profile tab');
  };
  const step1 = () => {
    root.innerHTML = `<div class="welcome">
      <div class="welcome-card">
        <span class="hardhat welcome-hat"><svg viewBox="0 0 100 100"><path d="M20 68a30 30 0 0 1 22-29v-7h16v7a30 30 0 0 1 22 29z"/><rect x="12" y="68" width="76" height="10" rx="4"/></svg></span>
        <h1>Welcome to<br><span>Construction Connect</span></h1>
        <p class="welcome-sub">One place where contractors, builders, brokers,
          material suppliers and customers meet — find work, property and material,
          and chat safely inside the app.</p>
        <p class="welcome-privacy">🔒 Your email and mobile number stay private
          and are never shown to other users.</p>
        <div class="welcome-q">Create your free account — who are you?</div>
        <div class="welcome-roles">
          ${WELCOME_ROLES.map(([k, ico, label, sub]) => `
            <button class="welcome-role" data-wrole="${k}">
              <span class="wr-ico">${ico}</span>
              <span class="wr-text"><b>${label}</b><small>${sub}</small></span>
              <span class="wr-arrow">›</span>
            </button>`).join('')}
        </div>
        <button class="btn welcome-login" id="w_login">Already have an account? Log in</button>
        <button class="welcome-skip" id="w_skip">Just look around →</button>
        <small class="welcome-note">Your account is permanent — log in from any phone
          and your posts, chats and enquiries are always with you.
          Without an account, you can only look.</small>
      </div></div>`;
    root.querySelectorAll('[data-wrole]').forEach(b =>
      b.onclick = () => { role = b.dataset.wrole; step2('signup'); });
    $('#w_login').onclick = () => step2('login');
    $('#w_skip').onclick = browse;
  };
  const step2 = mode => {
    root.innerHTML = `<div class="welcome">
      <div class="welcome-card">
        <button class="welcome-back" id="w_back">← Back</button>
        <h1 class="welcome-h2">${mode === 'login' ? 'Welcome back 👋' : 'Create your account'}</h1>
        <p class="welcome-sub">${mode === 'login'
          ? 'Log in with your username, email or mobile number.'
          : 'Just 30 seconds — then your account is yours forever.'}</p>
        ${authFormHtml(mode, role, 'w')}
        <button class="welcome-skip" id="w_skip2">Just look around →</button>
      </div></div>`;
    $('#w_back').onclick = step1;
    $('#w_skip2').onclick = browse;
    wireAuthForm(mode, 'w', acc => {
      close();
      toast(mode === 'login' ? `Welcome back, ${acc.name}! 🎉` : `Welcome, ${acc.name}! 🎉`);
      switchTab('home'); refreshAlertBadge();
    }, step2);
  };
  step1();
}
window.maybeShowWelcome = maybeShowWelcome;

// ---------- router ----------
let currentTab = 'home';
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('#bottombar .tab').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab));
  render();
}
async function render() {
  const el = $('#view');
  try {
    if (currentTab === 'home') await viewHome(el);
    else if (currentTab === 'reels') await viewReels(el);
    else if (currentTab === 'board') await viewBoard(el);
    else if (currentTab === 'alerts') await viewAlerts(el);
    else await viewProfile(el);
  } catch (e) {
    el.innerHTML = `<div class="empty"><b>Could not load</b>${esc(e.message)}<br><br>
      <button class="btn" onclick="render()">Try again</button></div>`;
  }
}
window.render = render;
document.querySelectorAll('#bottombar .tab').forEach(b =>
  b.onclick = () => switchTab(b.dataset.tab));
$('#createBtn').onclick = () => openCreate();
$('#inviteBtn').onclick = () => openInvite();
$('#searchBtn').onclick = () => { boardState.sub = 'requirements'; switchTab('board');
  setTimeout(() => { const s = $('#b_search'); s && s.focus(); }, 350); };
function checkAdminHash() { if (location.hash === '#admin') openAdminPanel(); }
window.addEventListener('hashchange', checkAdminHash);
window.switchTab = switchTab;
(async function init() {
  // server session se account sync karo (phone/browser badla ho toh bhi login mile)
  try {
    const r = await api('/api/auth/me');
    saveAccount(r.account);
  } catch { if (myAccount()) clearAccount(); }
  render();
  checkAdminHash();
  maybeShowWelcome();
  refreshAlertBadge();
})();
setInterval(() => { if (currentTab !== 'alerts') refreshAlertBadge(); }, 30000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && currentTab !== 'alerts') refreshAlertBadge();
});
