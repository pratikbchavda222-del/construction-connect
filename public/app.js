'use strict';
/* Construction Connect — public website frontend (vanilla JS, no login) */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ROLES = {
  contractor: 'Contractor / Thekedar', builder: 'Builder', broker: 'Real Estate Broker',
  supplier: 'Material Supplier', customer: 'Customer / Public',
};
const CATEGORIES = {
  'work-available': 'Work Available', 'work-wanted': 'Work Wanted',
  'property-sale-rent': 'Property Sale/Rent', 'plot-land': 'Plot / Land',
  'material-available': 'Material Available', 'material-wanted': 'Material Wanted',
  'property-wanted': 'Property Wanted', 'construction-wanted': 'Construction Wanted',
};
const WANTS = ['Ghar banwana hai', 'Flat kharidna hai', 'Kiraye par ghar chahiye',
  'Plot kharidna hai', 'Renovation karwana hai', 'Material kharidna hai', 'Dukaan/Office chahiye'];
const TRADES = {
  contractor: 'RCC, Brickwork, Plaster, Painting, Plumbing, Electric, Tiles, POP…',
  builder: 'Flats, Bungalow, Commercial, Plotting…',
  broker: 'Flat, Plot, Bungalow, Dukaan, Kiraya…',
  supplier: 'Cement, TMT Steel, Ret, Gitti, Bricks, Tiles…',
  customer: '',
};

// ---------- identity (device only, no login) ----------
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
function myIdentity() {
  try { return JSON.parse(localStorage.getItem('cc_identity') || '{}'); } catch { return {}; }
}
function saveIdentity(x) { localStorage.setItem('cc_identity', JSON.stringify(x)); }
function authorBody() {
  const i = myIdentity();
  return { device_id: DEVICE, name: i.name || '', role: i.role || 'customer',
    city: i.city || '', phone: i.phone || '' };
}
function hasIdentity() { const i = myIdentity(); return !!(i.name && i.phone); }

// ---------- api ----------
async function api(path, opts) {
  const res = await fetch(path, opts);
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new Error(data.error || 'Kuch galat ho gaya, phir try karo');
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
  if (s < 60) return 'abhi abhi';
  if (s < 3600) return Math.floor(s / 60) + ' min pehle';
  if (s < 86400) return Math.floor(s / 3600) + ' ghante pehle';
  return Math.floor(s / 86400) + ' din pehle';
}
function avatarHtml(name, role, photo) {
  if (photo) return `<span class="avatar"><img src="${esc(photo)}" alt=""></span>`;
  const initial = esc((name || '?').trim().charAt(0).toUpperCase() || '?');
  return `<span class="avatar role-${esc(role)}">${initial}</span>`;
}
function badgeHtml(role) {
  return `<span class="badge role-${esc(role)}">${esc(ROLES[role] || role)}</span>`;
}
function waLink(phone, text) {
  return `https://wa.me/91${esc(phone)}?text=${encodeURIComponent(text)}`;
}
function contactBar(item, contextText) {
  if (!item.phone) return '';
  return `<a class="act call" href="tel:+91${esc(item.phone)}">📞 Call</a>
    <a class="act wa" target="_blank" rel="noopener" href="${waLink(item.phone, contextText)}">💬 WhatsApp</a>`;
}

// ---------- sheets ----------
function openSheet(html) {
  $('#sheetRoot').innerHTML = `<div class="sheet-back" id="sheetBack">
    <div class="sheet" role="dialog">${html}</div></div>`;
  $('#sheetBack').addEventListener('click', e => { if (e.target.id === 'sheetBack') closeSheet(); });
}
function closeSheet() { $('#sheetRoot').innerHTML = ''; }
function sheetHead(title) {
  return `<button class="close-x" onclick="closeSheet()" aria-label="Band karo">✕</button><h2>${esc(title)}</h2>`;
}
window.closeSheet = closeSheet;

function identityFields(needPhone) {
  const i = myIdentity();
  if (hasIdentity()) return '';
  return `<div class="field"><label>Tumhara naam</label>
      <input id="f_name" value="${esc(i.name || '')}" placeholder="Naam likho" maxlength="60"></div>
    <div class="field"><label>Tum kaun ho?</label>
      <select id="f_role">${Object.entries(ROLES).map(([k, v]) =>
        `<option value="${k}" ${i.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="field"><label>Sheher / City</label>
      <input id="f_city" value="${esc(i.city || '')}" placeholder="Jaise Surat, Ahmedabad…" maxlength="60"></div>
    <div class="field"><label>Mobile number ${needPhone ? '' : '(optional, contact ke liye)'}</label>
      <input id="f_phone" inputmode="numeric" value="${esc(i.phone || '')}" placeholder="10-digit mobile" maxlength="13"></div>`;
}
function collectIdentity() {
  const nameEl = $('#f_name');
  if (!nameEl) return authorBody();
  const ident = { name: nameEl.value.trim(), role: $('#f_role').value,
    city: $('#f_city').value.trim(),
    phone: $('#f_phone').value.replace(/[^\d]/g,'').replace(/^91(?=\d{10}$)/,'').replace(/^0(?=\d{10}$)/,'') };
  if (!ident.name) throw new Error('Naam likho');
  saveIdentity(ident);
  return { device_id: DEVICE, ...ident };
}
function fileField(id, accept, label) {
  return `<div class="field"><label>${esc(label)}</label>
    <label class="file-pick"><span id="${id}_label">📷 Tap karke chuno</span>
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
    r.onerror = () => reject(new Error('File padh nahi paye'));
    r.readAsDataURL(f);
  });
}
async function submitBtn(btn, fn) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = 'Bhej raha hai…';
  try { await fn(); } catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.textContent = old; }
}

// ---------- report / block / delete menu ----------
function openItemMenu(type, id, mine, extra) {
  let items = '';
  if (mine) {
    items += (extra || '');
    if (type !== 'requirement') items += `<button class="menu-item danger" id="m_delete">
      <span class="mi">🗑</span>Delete karo</button>`;
  } else {
    items += `<button class="menu-item" id="m_report"><span class="mi">🚩</span>Report karo</button>
      <button class="menu-item" id="m_block"><span class="mi">🚫</span>Block karo</button>`;
  }
  openSheet(sheetHead('Options') + items);
  const del = $('#m_delete');
  if (del) del.onclick = async () => {
    if (!confirm('Pakka delete karna hai?')) return;
    try { await post('/api/delete', { ...authorBody(), type, id }); closeSheet(); toast('Delete ho gaya'); render(); }
    catch (e) { toast(e.message); }
  };
  const rep = $('#m_report');
  if (rep) rep.onclick = () => openReport(type, id);
  const blk = $('#m_block');
  if (blk) blk.onclick = async () => {
    if (!confirm('Is bande ko block karna hai? Uski saari posts tumhe dikhna band ho jayengi.')) return;
    try {
      const r = await post('/api/block', { ...authorBody(), type, id });
      closeSheet(); toast((r.blocked_name || 'User') + ' block ho gaya'); render();
    } catch (e) { toast(e.message); }
  };
}
function openReport(type, id) {
  const reasons = [['fraud', 'Fraud / Dhokha'], ['spam', 'Spam'], ['fake', 'Fake profile/post'],
    ['abusive', 'Gali-galoch / Abusive'], ['inappropriate', 'Galat content']];
  openSheet(sheetHead('Report karo — wajah chuno') + reasons.map(([k, v]) =>
    `<button class="menu-item" data-reason="${k}"><span class="mi">🚩</span>${v}</button>`).join(''));
  document.querySelectorAll('[data-reason]').forEach(btn => {
    btn.onclick = async () => {
      try {
        await post('/api/report', { ...authorBody(), type, id, reason: btn.dataset.reason });
        closeSheet(); toast('Report bhej di gayi. Dhanyavaad 🙏'); render();
      } catch (e) { toast(e.message); }
    };
  });
}
window.openItemMenu = openItemMenu;

// ---------- comments (Instagram-style bottom sheet) ----------
function commentHtml(type, c) {
  const likes = c.likes || 0;
  return `<div class="ig-comment" data-comment="${c.id}">${avatarHtml(c.name, c.role)}
    <div class="ig-c-body"><span class="ig-c-line"><b>${esc(c.name)}</b> ${badgeHtml(c.role)}
      <span class="ig-c-text">${esc(c.text)}</span></span>
      <span class="ig-c-meta"><span>${timeAgo(c.created_at)}</span>
        <span class="ig-c-likes" data-clikes="${c.id}" ${likes ? '' : 'hidden'}>${likes} like${likes === 1 ? '' : 's'}</span>
        <button class="ig-reply-btn" data-reply="${c.id}" data-reply-name="${esc(c.name)}"
          data-reply-parent="${c.parent_id || c.id}">Reply</button>
        <button class="dots ig-c-dots" onclick="openItemMenu('${type}_comment',${c.id},${c.mine})">⋯</button>
      </span></div>
    <button class="ig-heart ${c.liked ? 'liked' : ''}" data-clike="${c.id}"
      aria-label="Comment like karo">${c.liked ? '♥' : '♡'}</button>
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
          — ${reps.length} ${reps.length === 1 ? 'reply' : 'replies'} dekho</button>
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
        <button class="ig-x" id="igClose" aria-label="Band karo">✕</button></div>
      <div class="ig-list" id="commentList"><p class="ig-empty">Load ho raha hai…</p></div>
      ${hasIdentity() ? '' : `<div class="ig-ident">
        <input id="f_name" placeholder="Tumhara naam" maxlength="60" value="${esc(i.name || '')}">
        <select id="f_role">${Object.entries(ROLES).map(([k, v]) =>
          `<option value="${k}" ${i.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <input id="f_city" placeholder="Sheher" maxlength="60" value="${esc(i.city || '')}">
        <input id="f_phone" inputmode="numeric" placeholder="Mobile (optional)" maxlength="13" value="${esc(i.phone || '')}">
      </div>`}
      <div class="ig-reply-chip" id="replyChip" hidden>
        <span id="replyChipText"></span>
        <button id="replyCancel" aria-label="Reply cancel karo">✕</button>
      </div>
      <div class="ig-inputbar">
        ${avatarHtml(i.name || '?', i.role || 'customer')}
        <input id="c_text" placeholder="Comment likho…" maxlength="500" autocomplete="off">
        <button class="ig-post" id="c_send">Post</button>
      </div>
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
      $('#replyChipText').textContent = `${name} ko reply kar rahe ho`;
      input.placeholder = `${name} ko reply…`;
      input.focus();
    } else input.placeholder = 'Comment likho…';
  };
  $('#replyCancel').onclick = () => setReply(null);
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
        ? `— ${n} ${n === 1 ? 'reply' : 'replies'} dekho` : '— replies chhupao';
    }
  });
  try {
    const { comments } = await get(`/api/comments?type=${type}&id=${id}`);
    if (!$('#commentList')) return; // sheet band ho gayi
    list.innerHTML = comments.length ? commentsListHtml(type, comments)
      : '<p class="ig-empty">Abhi koi comment nahi hai.<br>Pehle tum likho! 💬</p>';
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
          if (tog) tog.textContent = '— replies chhupao';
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
  $('#c_send').onclick = send;
  $('#c_text').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
}
window.openComments = openComments;

// ---------- enquiry ----------
function openEnquiry(type, id, ownerName) {
  openSheet(sheetHead('Enquiry bhejo') +
    `<p style="color:var(--muted);margin-top:0">${esc(ownerName)} ko tumhara naam aur number milega.
     Number sirf unhi ko dikhega, public nahi hoga.</p>` +
    identityFields(true) +
    `<div class="field"><label>Message</label>
       <textarea id="e_msg" placeholder="Jaise: Mujhe iske baare mein jaankari chahiye…" maxlength="500"></textarea></div>
     <button class="btn" id="e_send" style="width:100%;justify-content:center">Enquiry bhejo</button>`);
  $('#e_send').onclick = e => submitBtn(e.target, async () => {
    const author = collectIdentity();
    if (!/^[6-9]\d{9}$/.test(author.phone)) throw new Error('Sahi 10-digit mobile number likho');
    await post('/api/enquiries', { ...author, target_type: type, target_id: id,
      message: $('#e_msg').value.trim() });
    closeSheet(); toast('Enquiry bhej di gayi ✅');
  });
}
window.openEnquiry = openEnquiry;

// ---------- like ----------
async function toggleLike(type, id, btn) {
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
  el.innerHTML = '<p style="color:var(--muted)">Load ho raha hai…</p>';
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
        : `<span class="initial">${esc((s.name || '?').charAt(0).toUpperCase())}</span>`}</span>
      <small>${esc(s.name)}</small></button>`).join('');
  html += '</div>';
  if (highlights.length) {
    html += '<div class="section-title">Showcase</div><div class="story-row">' +
      highlights.map(s => `
        <button class="story-item" onclick="openStoryViewer(${s.id},true)">
          <span class="story-tile" style="border-color:var(--muted)">${s.photo
            ? `<img src="${esc(s.photo)}" alt="">`
            : `<span class="initial">${esc((s.name || '?').charAt(0).toUpperCase())}</span>`}</span>
          <small>⭐ ${esc(s.name)}</small></button>`).join('') + '</div>';
  }
  html += '<div class="section-title">Feed</div>' + hashtagBanner(homeState.hashtag, 'home');
  if (!feedData.posts.length) {
    html += `<div class="empty"><b>Abhi feed khaali hai</b>
      Pehli post tum daalo — site ki photo, kaam ki update, kuch bhi!<br><br>
      <button class="btn" onclick="openCreate('feed')">+ Post daalo</button></div>`;
  }
  html += feedData.posts.map(p => `
    <article class="card">
      <div class="card-head">${avatarHtml(p.name, p.role)}
        <div class="who"><b>${esc(p.name)}</b>
        <small>${badgeHtml(p.role)} ${p.city ? '· ' + esc(p.city) : ''} · ${timeAgo(p.created_at)}</small></div>
        <button class="dots" onclick="openItemMenu('feed',${p.id},${p.mine})">⋯</button></div>
      ${p.photo ? `<img class="card-photo" src="${esc(p.photo)}" alt="" loading="lazy">` : ''}
      ${p.caption ? `<div class="card-caption">${esc(p.caption)}</div>` : ''}
      ${hashtagsHtml(p.hashtags, 'home')}
      <div class="action-bar">
        <button class="act ${p.liked ? 'liked' : ''}" onclick="toggleLike('feed',${p.id},this)">
          👍 Like · <span data-likes>${p.likes}</span></button>
        <button class="act" onclick="openComments('feed',${p.id})">💬 Baat · <span data-comment-count="feed-${p.id}">${p.comments}</span></button>
        ${contactBar(p, `Namaste ${p.name}, maine Construction Connect par aapki post dekhi.`)}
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
      <div class="who-line">${avatarHtml(s.name, s.role)}<b>${esc(s.name)}</b>
        ${badgeHtml(s.role)}<small>${timeAgo(s.created_at)}</small>
        <button class="dots" style="margin-left:auto;color:#fff" onclick="closeSheet();openItemMenu('story',${s.id},${s.mine})">⋯</button></div>
      ${s.mine ? `<button class="story-views-btn" id="storyViewsBtn"
          onclick="openStoryViewers(${s.id})">👁 ${s.views ?? 0} logo ne dekha</button>` : ''}
      <div class="action-bar" style="padding:0">
        ${s.mine ? '' : contactBar(s, `Namaste ${s.name}, Construction Connect par aapka site update dekha.`)}
        <button class="act" onclick="closeSheet()">Band karo</button>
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
      if (b) b.textContent = `👁 ${r.views} logo ne dekha`;
    }).catch(() => {});
  } else {
    // dusre ki story dekhi = view record (ek device ek baar, server par)
    post('/api/story/view', { ...authorBody(), id: s.id }).catch(() => {});
  }
}
async function openStoryViewers(id) {
  clearTimeout(storyTimer);
  openSheet(sheetHead('👁 Kis-kis ne dekha') + '<div id="viewersList">Load ho raha hai…</div>');
  try {
    const { views, viewers } = await get(`/api/story/viewers?id=${id}`);
    $('#viewersList').innerHTML =
      `<p style="color:var(--muted);margin-top:0">Kul <b style="color:var(--yellow)">${views}</b> logo ne tumhari story dekhi.</p>` +
      (viewers.length ? viewers.map(v => `
        <div class="person">${avatarHtml(v.name, v.role)}
          <div class="who"><b>${esc(v.name)}</b>
          <small>${badgeHtml(v.role)}${v.city ? ' · ' + esc(v.city) : ''} · ${timeAgo(v.created_at)}</small></div>
        </div>`).join('')
        : '<p style="color:var(--muted)">Abhi kisi ne nahi dekha.</p>');
  } catch (e) { $('#viewersList').textContent = e.message; }
}
window.openStoryViewers = openStoryViewers;
window.openStoryViewer = openStoryViewer;

// ---------- REELS ----------
async function viewReels(el) {
  el.innerHTML = '<p style="color:var(--muted)">Load ho raha hai…</p>';
  const { reels } = await get('/api/reels' + (reelState.hashtag ? '?hashtag=' + encodeURIComponent(reelState.hashtag) : ''));
  if (!reels.length) {
    el.innerHTML = `<div class="section-title">Site Videos / Reels</div>
      <div class="empty"><b>Abhi koi reel nahi hai</b>
      Apne kaam ki chhoti video daalo — site, machine, taiyaar ghar, kuch bhi!<br><br>
      <button class="btn" onclick="openCreate('reel')">🎬 Reel daalo</button></div>`;
    return;
  }
  el.innerHTML = hashtagBanner(reelState.hashtag, 'reels') +
    '<div class="reel-wrap" id="reelWrap">' + reels.map(r => `
    <section class="reel">
      <video src="${esc(r.video)}" loop playsinline preload="metadata"
        onclick="this.paused?this.play():this.pause()"></video>
      <div class="reel-meta"><b>${esc(r.name)}</b> ${badgeHtml(r.role)}
        ${r.city ? `<small>· ${esc(r.city)}</small>` : ''}
        ${r.caption ? `<p>${esc(r.caption)}</p>` : ''}
        ${hashtagsHtml(r.hashtags, 'reels')}</div>
      <div class="reel-side">
        <span><button class="${r.liked ? 'liked' : ''}" onclick="toggleLike('reel',${r.id},this)">👍</button>
        <small style="display:block;text-align:center">${r.likes}</small></span>
        <span><button onclick="openComments('reel',${r.id})">💬</button>
        <small style="display:block;text-align:center" data-comment-count="reel-${r.id}">${r.comments}</small></span>
        ${r.phone ? `<a href="tel:+91${esc(r.phone)}"><button>📞</button></a>
        <a target="_blank" rel="noopener" href="${waLink(r.phone, `Namaste ${r.name}, Construction Connect par aapki reel dekhi.`)}"><button>💬</button></a>` : ''}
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
const boardState = { category: '', role: '', city: '', search: '' };
async function viewBoard(el) {
  const qs = new URLSearchParams(Object.entries(boardState).filter(([, v]) => v)).toString();
  const { requirements } = await get('/api/requirements' + (qs ? '?' + qs : ''));
  const openCount = requirements.filter(r => r.status === 'open').length;
  let html = `<div class="section-title">Requirement Board · ${openCount} open</div>
    <div class="searchbar">
      <input id="b_search" placeholder="🔍 Dhundho — kaam, sheher, naam…" value="${esc(boardState.search)}">
      <button class="btn small" id="b_go">Dhundho</button>
    </div>
    <div class="chips">
      <button class="chip ${!boardState.category ? 'on' : ''}" data-cat="">Sab</button>
      ${Object.entries(CATEGORIES).map(([k, v]) =>
        `<button class="chip ${boardState.category === k ? 'on' : ''}" data-cat="${k}">${v}</button>`).join('')}
    </div>
    <div class="chips">
      <button class="chip ${!boardState.role ? 'on' : ''}" data-role="">Sab log</button>
      ${Object.entries(ROLES).map(([k, v]) =>
        `<button class="chip ${boardState.role === k ? 'on' : ''}" data-role="${k}">${v.split(' /')[0]}</button>`).join('')}
    </div>
    <button class="btn" style="width:100%;justify-content:center;margin-bottom:14px"
      onclick="openCreate('requirement')">+ Requirement post karo</button>`;
  if (!requirements.length) {
    html += `<div class="empty"><b>Yahan abhi kuch nahi hai</b>
      Apni requirement post karo — kaam chahiye, property chahiye, material chahiye, sab chalega.</div>`;
  }
  html += requirements.map(r => `
    <article class="ticket ${r.status === 'done' ? 'done' : ''}">
      <div class="ticket-top"><span class="cat-tag">${esc(CATEGORIES[r.category] || r.category)}</span>
        <span class="open-tag ${r.status === 'done' ? 'done-tag' : ''}">${r.status === 'done' ? 'DONE' : '● OPEN'}</span>
        ${r.budget ? `<span class="rate-tag">${esc(r.budget)}</span>` : ''}</div>
      <h3>${esc(r.title)}</h3>
      ${r.details ? `<p>${esc(r.details)}</p>` : ''}
      <div class="who-line">${avatarHtml(r.name, r.role)}<b style="color:var(--text)">${esc(r.name)}</b>
        ${badgeHtml(r.role)}${r.city ? '· ' + esc(r.city) : ''}· ${timeAgo(r.created_at)}
        <button class="dots" style="margin-left:auto" onclick="openReqMenu(${r.id},${r.mine},'${r.status}')">⋯</button></div>
      ${r.mine ? '' : `<div class="action-bar" style="padding:10px 0 0">
        ${contactBar(r, `Namaste ${r.name}, Construction Connect par aapki requirement dekhi: ${r.title}`)}
        <button class="act" onclick="openEnquiry('requirement',${r.id},'${esc(r.name).replace(/'/g, '')}')">✉ Enquire</button>
      </div>`}
    </article>`).join('');
  el.innerHTML = html;
  el.querySelectorAll('[data-cat]').forEach(c => c.onclick = () => { boardState.category = c.dataset.cat; render(); });
  el.querySelectorAll('[data-role]').forEach(c => c.onclick = () => { boardState.role = c.dataset.role; render(); });
  $('#b_go').onclick = () => { boardState.search = $('#b_search').value.trim(); render(); };
  $('#b_search').addEventListener('keydown', e => { if (e.key === 'Enter') $('#b_go').click(); });
}
function openReqMenu(id, mine, status) {
  if (!mine) return openItemMenu('requirement', id, false);
  openSheet(sheetHead('Meri requirement') +
    `<button class="menu-item" id="rq_edit"><span class="mi">✏️</span>Edit karo</button>
     ${status === 'open'
       ? '<button class="menu-item" id="rq_done"><span class="mi">✅</span>Kaam ho gaya (Done)</button>'
       : '<button class="menu-item" id="rq_reopen"><span class="mi">↩</span>Phir se Open karo</button>'}
     <button class="menu-item danger" id="rq_delete"><span class="mi">🗑</span>Delete karo</button>`);
  const act = async action => {
    try { await post('/api/requirements/update', { ...authorBody(), id, action }); closeSheet(); toast('Ho gaya ✅'); render(); }
    catch (e) { toast(e.message); }
  };
  $('#rq_done') && ($('#rq_done').onclick = () => act('done'));
  $('#rq_reopen') && ($('#rq_reopen').onclick = () => act('reopen'));
  $('#rq_delete').onclick = () => { if (confirm('Pakka delete karna hai?')) act('delete'); };
  $('#rq_edit').onclick = () => openEditRequirement(id);
}
window.openReqMenu = openReqMenu;
async function openEditRequirement(id) {
  const { requirements } = await get('/api/requirements');
  const r = requirements.find(x => x.id === id);
  if (!r) { toast('Post nahi mili'); return; }
  openSheet(sheetHead('Requirement edit karo') +
    `<div class="field"><label>Title</label><input id="er_title" value="${esc(r.title)}" maxlength="140"></div>
     <div class="field"><label>Details</label><textarea id="er_details" maxlength="1000">${esc(r.details)}</textarea></div>
     <div class="field"><label>Budget / Rate</label><input id="er_budget" value="${esc(r.budget)}" maxlength="60"></div>
     <div class="field"><label>Sheher</label><input id="er_city" value="${esc(r.city)}" maxlength="60"></div>
     <button class="btn" id="er_save" style="width:100%;justify-content:center">Save karo</button>`);
  $('#er_save').onclick = e => submitBtn(e.target, async () => {
    await post('/api/requirements/update', { ...authorBody(), id, action: 'edit',
      title: $('#er_title').value.trim(), details: $('#er_details').value.trim(),
      budget: $('#er_budget').value.trim(), city: $('#er_city').value.trim() });
    closeSheet(); toast('Save ho gaya ✅'); render();
  });
}

// ---------- ALERTS / NOTIFICATIONS ----------
const NOTIF_TEXT = {
  like_feed: ['👍', 'ne tumhari post like ki'],
  like_reel: ['👍', 'ne tumhari reel like ki'],
  comment_feed: ['💬', 'ne tumhari post par comment kiya'],
  comment_reel: ['💬', 'ne tumhari reel par comment kiya'],
  like_comment_feed: ['❤️', 'ne tumhara comment like kiya'],
  like_comment_reel: ['❤️', 'ne tumhara comment like kiya'],
  reply_feed: ['↩️', 'ne tumhare comment ka reply diya'],
  reply_reel: ['↩️', 'ne tumhare comment ka reply diya'],
  enquiry_requirement: ['✉️', 'ne tumhari requirement par enquiry bheji'],
  enquiry_profile: ['✉️', 'ne tumhe enquiry bheji'],
};
function setAlertBadge(n) {
  const b = $('#alertBadge');
  if (!b) return;
  b.textContent = n > 99 ? '99+' : n;
  b.hidden = !n;
}
async function refreshAlertBadge() {
  try {
    const { unread } = await get('/api/notifications');
    setAlertBadge(unread);
  } catch { /* chup raho, agle poll mein try hoga */ }
}
async function viewAlerts(el) {
  el.innerHTML = '<p style="color:var(--muted)">Load ho raha hai…</p>';
  const { notifications } = await get('/api/notifications');
  let html = '<div class="section-title">Alerts · Notifications</div>';
  if (!notifications.length) {
    html += `<div class="empty"><b>Abhi koi alert nahi hai 🔔</b>
      Jab koi tumhari post/reel like karega, comment karega ya enquiry bhejega,
      toh yahan dikhega.</div>`;
  }
  html += notifications.map(n => {
    const [ico, text] = NOTIF_TEXT[n.type] || ['🔔', 'ne kuch kiya'];
    const goTab = n.type.includes('reel') ? 'reels'
      : n.type === 'enquiry_requirement' ? 'board'
      : n.type === 'enquiry_profile' ? 'profile' : 'home';
    return `<button class="notif ${n.is_read ? '' : 'unread'}" onclick="switchTab('${goTab}')">
      <span class="n-ico">${ico}</span>
      <span class="n-body"><b>${esc(n.actor_name)}</b> ${badgeHtml(n.actor_role)} ${text}
        ${n.preview ? `<div class="n-preview">“${esc(n.preview)}”</div>` : ''}
        <small>${timeAgo(n.created_at)}</small></span>
      ${n.is_read ? '' : '<span class="n-dot"></span>'}
    </button>`;
  }).join('');
  el.innerHTML = html;
  // tab khul gaya = sab read mark kar do, badge saaf
  try { await post('/api/notifications/read', { device_id: DEVICE }); setAlertBadge(0); }
  catch { /* ignore */ }
}

// ---------- PROFILE ----------
const profileState = { grid: 'posts', peopleRole: '', peopleSearch: '' };
async function viewProfile(el) {
  el.innerHTML = '<p style="color:var(--muted)">Load ho raha hai…</p>';
  const adminKey = localStorage.getItem('cc_admin_key') || '';
  const meRes = await fetch('/api/me?device_id=' + encodeURIComponent(DEVICE),
    { headers: adminKey ? { 'x-admin-key': adminKey } : {} });
  const me = await meRes.json();
  window._profileViewers = me.profile_viewers || [];
  const p = me.profile;
  let html = '';
  if (!p) {
    html += `<div class="empty"><b>Apni profile banao</b>
      Thekedar, builder, broker, supplier ya customer — profile banegi toh log tumhe dhundh kar
      Call/WhatsApp kar sakenge. Koi login/password nahi hai.<br><br>
      <button class="btn" onclick="openCreate('profile')">👤 Profile banao</button></div>`;
  } else {
    html += `<div class="id-card">
      <div class="id-top">${avatarHtml(p.name, p.role, p.photo)}
        <div><h2>${esc(p.name)}</h2>${badgeHtml(p.role)}
        <br><small>${p.firm ? esc(p.firm) + ' · ' : ''}${esc(p.city)}${p.area ? ', ' + esc(p.area) : ''}</small>
        ${p.trades ? `<br><small>🛠 ${esc(p.trades)}</small>` : ''}
        ${p.wants ? `<br><small>🎯 Mujhe chahiye: ${esc(p.wants)}</small>` : ''}
        ${p.experience ? `<br><small>⭐ Experience: ${esc(p.experience)}</small>` : ''}
        </div></div>
      <div class="stats">
        <div class="stat"><b>${me.posts.length}</b><small>Posts</small></div>
        <div class="stat"><b>${me.reels.length}</b><small>Reels</small></div>
        <div class="stat"><b>${me.requirements.length}</b><small>Board</small></div>
        <div class="stat"><b>${me.enquiries.length}</b><small>Enquiries</small></div>
      </div>
      <button class="btn ghost small" onclick="openProfileViewers()" style="margin-top:12px">
        👁 ${me.profile_views || 0} logo ne profile dekhi</button>
      <button class="btn ghost small" onclick="openCreate('profile')" style="margin-top:12px">✏️ Profile edit karo</button>
    </div>`;
    if (me.highlights.length) {
      html += '<div class="section-title">Mera Showcase</div><div class="story-row">' +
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
  // enquiries
  html += '<div class="section-title">Meri Enquiries</div>';
  html += me.enquiries.length ? me.enquiries.map(e => `
    <div class="enquiry"><b>${esc(e.name)}</b> <small>· ${timeAgo(e.created_at)} ·
      ${e.target_type === 'profile' ? 'profile' : 'requirement'} par</small>
      ${e.message ? `<div>${esc(e.message)}</div>` : ''}
      <div class="action-bar" style="padding:8px 0 0">
        <a class="act call" href="tel:+91${esc(e.phone)}">📞 ${esc(e.phone)}</a>
        <a class="act wa" target="_blank" rel="noopener"
          href="${waLink(e.phone, 'Namaste, Construction Connect se baat kar raha hoon.')}">💬 WhatsApp</a>
      </div></div>`).join('')
    : '<p style="color:var(--muted)">Abhi koi enquiry nahi aayi.</p>';
  // safety
  html += '<div class="section-title">Safety</div>';
  html += me.blocks.length ? me.blocks.map(b => `
    <div class="person"><div class="who"><b>${esc(b.name || 'Blocked user')}</b>
      <small>Block kiya hua hai</small></div>
      <button class="btn ghost small" onclick="unblock('${esc(b.device)}')">Unblock</button></div>`).join('')
    : '<p style="color:var(--muted)">Koi block nahi hai. Kisi post ke ⋯ menu se report/block kar sakte ho.</p>';
  // admin
  html += `<div class="section-title">Admin</div>
    <div class="searchbar"><input id="admin_key" type="password" placeholder="Admin key (sirf owner ke liye)"
      value="${esc(adminKey)}"><button class="btn small" id="admin_go">Reports dekho</button></div>
    <div id="adminArea"></div>`;
  // discover people
  html += `<div class="section-title">Log dhundho / Discover</div>
    <div class="searchbar"><input id="ppl_search" placeholder="🔍 Naam, kaam, sheher…"
      value="${esc(profileState.peopleSearch)}"><button class="btn small" id="ppl_go">Dhundho</button></div>
    <div class="chips">
      <button class="chip ${!profileState.peopleRole ? 'on' : ''}" data-prole="">Sab</button>
      ${Object.entries(ROLES).map(([k, v]) =>
        `<button class="chip ${profileState.peopleRole === k ? 'on' : ''}" data-prole="${k}">${v.split(' /')[0]}</button>`).join('')}
    </div><div id="peopleArea">Load ho raha hai…</div>`;
  el.innerHTML = html;

  if (p) {
    const gridArea = $('#gridArea');
    const g = profileState.grid;
    if (g === 'posts') {
      gridArea.innerHTML = me.posts.length ? '<div class="thumb-grid">' + me.posts.map(x =>
        `<button class="th" onclick="openItemMenu('feed',${x.id},true)">${x.photo
          ? `<img src="${esc(x.photo)}" alt="">` : esc(x.caption.slice(0, 60))}</button>`).join('') + '</div>'
        : '<p style="color:var(--muted)">Abhi koi post nahi.</p>';
    } else if (g === 'reels') {
      gridArea.innerHTML = me.reels.length ? '<div class="thumb-grid">' + me.reels.map(x =>
        `<button class="th" onclick="openItemMenu('reel',${x.id},true)">
          <video src="${esc(x.video)}" muted preload="metadata"></video></button>`).join('') + '</div>'
        : '<p style="color:var(--muted)">Abhi koi reel nahi.</p>';
    } else {
      gridArea.innerHTML = me.requirements.length ? me.requirements.map(r => `
        <article class="ticket ${r.status === 'done' ? 'done' : ''}">
          <div class="ticket-top"><span class="cat-tag">${esc(CATEGORIES[r.category] || r.category)}</span>
          <span class="open-tag ${r.status === 'done' ? 'done-tag' : ''}">${r.status === 'done' ? 'DONE' : '● OPEN'}</span>
          ${r.budget ? `<span class="rate-tag">${esc(r.budget)}</span>` : ''}</div>
          <h3>${esc(r.title)}</h3>
          <button class="btn ghost small" onclick="openReqMenu(${r.id},true,'${r.status}')">Manage karo</button>
        </article>`).join('')
        : '<p style="color:var(--muted)">Abhi koi requirement nahi.</p>';
    }
    el.querySelectorAll('[data-grid]').forEach(b => b.onclick = () => { profileState.grid = b.dataset.grid; render(); });
  }
  el.querySelectorAll('[data-prole]').forEach(c => c.onclick = () => { profileState.peopleRole = c.dataset.prole; render(); });
  $('#ppl_go').onclick = () => { profileState.peopleSearch = $('#ppl_search').value.trim(); render(); };
  $('#admin_go').onclick = () => loadAdminReports();
  const qs = new URLSearchParams();
  if (profileState.peopleRole) qs.set('role', profileState.peopleRole);
  if (profileState.peopleSearch) qs.set('search', profileState.peopleSearch);
  try {
    const { profiles } = await get('/api/profiles' + (qs.toString() ? '?' + qs : ''));
    window._people = profiles;
    $('#peopleArea').innerHTML = profiles.length ? profiles.map((x, idx) => `
      <div class="person"><button onclick="openPersonProfile(window._people[${idx}])"
          style="display:flex;gap:11px;align-items:center;flex:1;min-width:0;text-align:left">
        ${avatarHtml(x.name, x.role, x.photo)}
        <span class="who"><b>${esc(x.name)} ${x.mine ? '(Tum)' : ''}</b>
        <small>${badgeHtml(x.role)} ${x.firm ? esc(x.firm) + ' · ' : ''}${esc(x.city)}</small>
        <small>${esc(x.trades || x.wants || '')}</small></span></button>
        ${x.mine ? '' : `<div class="mini-actions">
          <a href="tel:+91${esc(x.phone)}" aria-label="Call">📞</a>
          <a target="_blank" rel="noopener" aria-label="WhatsApp"
            href="${waLink(x.phone, `Namaste ${x.name}, Construction Connect par aapki profile dekhi.`)}">💬</a>
          <button onclick="openEnquiry('profile',${x.id},'${esc(x.name).replace(/'/g, '')}')" aria-label="Enquiry">✉</button>
          <button onclick="openItemMenu('profile',${x.id},false)" aria-label="Options">⋯</button>
        </div>`}
      </div>`).join('')
      : '<p style="color:var(--muted)">Koi profile nahi mili. Logon ko bulana shuru karo!</p>';
  } catch (e) { $('#peopleArea').textContent = e.message; }
}
function openProfileViewers() {
  const viewers = window._profileViewers || [];
  openSheet(sheetHead('👁 Profile kisne dekhi') +
    `<p style="color:var(--muted);margin-top:0">Kul <b style="color:var(--yellow)">${viewers.length}</b> logo ne tumhari profile dekhi.</p>` +
    (viewers.length ? viewers.map(v => `
      <div class="person">${avatarHtml(v.name, v.role)}
        <div class="who"><b>${esc(v.name)}</b>
        <small>${badgeHtml(v.role)}${v.city ? ' · ' + esc(v.city) : ''} · ${timeAgo(v.created_at)}</small></div>
      </div>`).join('')
      : '<p style="color:var(--muted)">Abhi kisi ne profile nahi dekhi. Link share karo!</p>'));
}
window.openProfileViewers = openProfileViewers;
function openPersonProfile(x) {
  if (!x.mine) post('/api/profile/view', { ...authorBody(), id: x.id }).catch(() => {});
  openSheet(sheetHead('Profile') + `
    <div class="id-top" style="margin-bottom:12px">${avatarHtml(x.name, x.role, x.photo)}
      <div><h2 style="margin:0 0 4px">${esc(x.name)}</h2>${badgeHtml(x.role)}
      <br><small style="color:var(--muted)">${x.firm ? esc(x.firm) + ' · ' : ''}${esc(x.city)}${x.area ? ', ' + esc(x.area) : ''}</small>
      ${x.trades ? `<br><small>🛠 ${esc(x.trades)}</small>` : ''}
      ${x.wants ? `<br><small>🎯 Mujhe chahiye: ${esc(x.wants)}</small>` : ''}
      ${x.experience ? `<br><small>⭐ Experience: ${esc(x.experience)}</small>` : ''}
      </div></div>
    ${x.mine ? '' : `<div class="action-bar" style="padding:0">
      ${contactBar(x, `Namaste ${x.name}, Construction Connect par aapki profile dekhi.`)}
      <button class="act" onclick="openEnquiry('profile',${x.id},'${esc(x.name).replace(/'/g, '')}')">✉ Enquire</button>
    </div>`}`);
}
function openMyHighlight(id) { openStoryViewer(id, true); }
window.openMyHighlight = openMyHighlight;
async function unblock(blockedDevice) {
  try {
    await post('/api/block', { ...authorBody(), action: 'unblock', blocked_device: blockedDevice });
    toast('Unblock ho gaya'); render();
  } catch (e) { toast(e.message); }
}
window.unblock = unblock;

async function loadAdminReports() {
  const key = $('#admin_key').value.trim();
  if (!key) { toast('Admin key likho'); return; }
  localStorage.setItem('cc_admin_key', key);
  const area = $('#adminArea');
  area.innerHTML = 'Load ho raha hai…';
  try {
    const res = await fetch('/api/admin/reports', { headers: { 'x-admin-key': key } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Admin key galat hai');
    if (!data.reports.length) { area.innerHTML = '<p style="color:var(--muted)">Koi pending report nahi hai ✅</p>'; return; }
    area.innerHTML = data.reports.map(r => `
      <div class="admin-row"><b>${esc(r.target_type)} #${r.target_id}</b>
        <small>· ${r.reporters} report · ${esc(r.reasons || '')}</small>
        <div>${esc(r.preview || '(preview nahi)')}</div>
        <div class="action-bar" style="padding:8px 0 0">
          <button class="act" onclick="adminAction('delete','${r.target_type}',${r.target_id})">🗑 Delete</button>
          <button class="act" onclick="adminAction('ban','${r.target_type}',${r.target_id})">🚫 Ban author</button>
          <button class="act" onclick="adminAction('dismiss','${r.target_type}',${r.target_id})">✔ Dismiss</button>
        </div></div>`).join('');
  } catch (e) { area.innerHTML = `<p style="color:#f87171">${esc(e.message)}</p>`; }
}
async function adminAction(action, type, id) {
  if (!confirm('Pakka? ' + action + ' karna hai?')) return;
  try {
    const res = await fetch('/api/admin/action', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': localStorage.getItem('cc_admin_key') || '' },
      body: JSON.stringify({ action, type, id }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Fail ho gaya');
    toast('Ho gaya ✅'); loadAdminReports();
  } catch (e) { toast(e.message); }
}
window.adminAction = adminAction;

// ---------- CREATE: simple Instagram-jaisa upload page ----------
const TAG_SUGGESTIONS = ['construction', 'thekedar', 'sitework', 'ghar', 'builder',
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
  return `<div class="tag-banner"><span>#${esc(tag)} wali ${tab === 'reels' ? 'reels' : 'posts'}</span>
    <button onclick="clearHashtag('${tab}')">✕ Sab dikhao</button></div>`;
}

function openCreate(kind) {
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
  const firstTime = !hasIdentity();

  openSheet(`
    <div class="up-head">
      <button class="close-x" onclick="closeSheet()" aria-label="Band karo">✕</button>
      <h2>Nayi post</h2>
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
        <b>Photo ya video chuno</b>
        <small>Tap karke gallery se chuno — photo hogi toh Post, video hogi toh Reel ban jayegi</small>
      </span>
      <span class="up-preview-media" id="upPreviewMedia" hidden></span>
      <span class="up-change" id="upChange" hidden>🔄 Badlo</span>
    </label>
    ${firstTime ? `<div class="up-ident">
        <p>Pehli baar hai, bas ye bata do — phir kabhi nahi poochhenge 👇</p>
        <input id="u_name" placeholder="Tumhara naam" maxlength="60" value="${esc(i.name || '')}">
        <div class="up-ident-row">
          <select id="u_role">${Object.entries(ROLES).map(([k, v]) =>
            `<option value="${k}" ${i.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <input id="u_phone" inputmode="numeric" placeholder="Mobile number" maxlength="13"
            value="${esc(i.phone || '')}">
        </div>
      </div>`
    : `<div class="up-who">${avatarHtml(i.name, i.role)}
        <span><b>${esc(i.name)}</b> ${badgeHtml(i.role)}<br>
        <small>Isi naam se post hoga</small></span></div>`}
    <textarea id="u_caption" class="up-caption" maxlength="500"
      placeholder="Caption likho… jaise: Aaj site par slab dal gaya! 🏗"></textarea>
    <div class="up-tags-head"><span># Hashtags</span><span id="u_tag_count">0/5</span></div>
    <div class="up-tags" id="u_tags">
      <input id="u_tag_input" placeholder="hashtag likho aur Enter dabao" maxlength="30"
        autocomplete="off" autocapitalize="none">
    </div>
    <div class="up-suggest" id="u_suggest"></div>
    <label class="checkline" id="u_highlight_line" hidden>
      <input type="checkbox" id="u_highlight"> ⭐ Showcase mein bhi rakho — hamesha dikhega</label>
    <button class="btn up-share" id="u_share">Share karo</button>
    <p class="up-alt">Kaam/property ki requirement hai?
      <button onclick="openCreate('requirement')">Board par post karo →</button></p>`);

  const shareBtn = $('#u_share');
  const syncTab = () => {
    document.querySelectorAll('#upTabs button').forEach(b =>
      b.classList.toggle('on', b.dataset.uptab === tab));
    $('#u_highlight_line').hidden = tab !== 'story';
    shareBtn.textContent = tab === 'reel' ? '🎬 Reel share karo'
      : tab === 'story' ? '⚡ Story lagao' : 'Share karo';
    $('#up_file').accept = tab === 'story'
      ? 'image/*' : 'image/*,video/mp4,video/webm,video/quicktime';
  };
  document.querySelectorAll('#upTabs button').forEach(b =>
    b.onclick = () => { tab = b.dataset.uptab; syncTab(); });

  $('#up_file').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    const isVideo = f.type.startsWith('video/');
    if (tab === 'story' && isVideo) { toast('Story mein sirf photo chalegi'); e.target.value = ''; return; }
    if (isVideo && f.size > 25 * 1024 * 1024) { toast('Video 25MB se chhota rakho'); e.target.value = ''; return; }
    if (!isVideo && f.size > 6 * 1024 * 1024) { toast('Photo 6MB se chhota rakho'); e.target.value = ''; return; }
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
      chip.innerHTML = `#${esc(t)} <button aria-label="Hashtag hatao">✕</button>`;
      chip.querySelector('button').onclick = () => { tags.splice(idx, 1); renderTags(); };
      $('#u_tags').insertBefore(chip, tagInput);
    });
    $('#u_tag_count').textContent = `${tags.length}/5`;
    tagInput.placeholder = tags.length >= 5 ? '5 hashtag ho gaye ✅' : 'hashtag likho aur Enter dabao';
    const sugg = TAG_SUGGESTIONS.filter(t => !tags.includes(t)).slice(0, 6);
    $('#u_suggest').innerHTML = tags.length >= 5 ? '' : sugg.map(t =>
      `<button class="up-sugg" data-sugg="${t}">#${t}</button>`).join('');
    document.querySelectorAll('[data-sugg]').forEach(b =>
      b.onclick = () => addTag(b.dataset.sugg));
  };
  const addTag = raw => {
    const t = String(raw || '').replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 30);
    if (!t) return;
    if (tags.some(x => x.toLowerCase() === t.toLowerCase())) { toast('Ye hashtag pehle se hai'); return; }
    if (tags.length >= 5) { toast('Sirf 5 hashtag chalenge'); return; }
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
    if (!name) throw new Error('Naam likho');
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Sahi 10-digit mobile number likho');
    const ident = { name, role, city: '', phone };
    saveIdentity(ident);
    return { device_id: DEVICE, ...ident };
  };
  const readMedia = () => new Promise((resolve, reject) => {
    if (!mediaFile) return resolve('');
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('File padh nahi paye'));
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
      if (!media) throw new Error('Pehle video chuno 🎬');
      await post('/api/reels', { ...author, caption, hashtags: tags, video: media });
      closeSheet(); toast('Reel post ho gayi 🎬'); switchTab('reels');
    } else if (tab === 'story') {
      if (!media && !caption) throw new Error('Photo chuno ya kuch likho');
      await post('/api/stories', { ...author, caption, hashtags: tags, photo: media,
        highlight: $('#u_highlight').checked });
      closeSheet(); toast('Story lag gayi ⚡'); switchTab('home');
    } else {
      if (!media && !caption) throw new Error('Photo chuno ya caption likho');
      await post('/api/feed', { ...author, caption, hashtags: tags, photo: media });
      closeSheet(); toast('Post ho gaya ✅'); switchTab('home');
    }
  });
}

function openRequirementForm() {
  openSheet(sheetHead('Requirement post karo') + identityFields(true) +
    `<div class="field"><label>Category</label>
       <select id="f_category">${Object.entries(CATEGORIES).map(([k, v]) =>
         `<option value="${k}">${v}</option>`).join('')}</select></div>
     <div class="field"><label>Title</label>
       <input id="f_title" placeholder="Jaise: 2BHK flat chahiye / RCC thekedar chahiye" maxlength="140"></div>
     <div class="field"><label>Details</label>
       <textarea id="f_details" placeholder="Area, size, kaam ki jaankari…" maxlength="1000"></textarea></div>
     <div class="field"><label>Budget / Rate (optional)</label>
       <input id="f_budget" placeholder="Jaise: ₹40 lakh tak / ₹350 per sq ft" maxlength="60"></div>
     <button class="btn" id="f_send" style="width:100%;justify-content:center">Requirement post karo</button>`);
  $('#f_send').onclick = e => submitBtn(e.target, async () => {
    const author = collectIdentity();
    if (!/^[6-9]\d{9}$/.test(author.phone)) throw new Error('Sahi 10-digit mobile number likho');
    await post('/api/requirements', { ...author, category: $('#f_category').value,
      title: $('#f_title').value.trim(), details: $('#f_details').value.trim(),
      budget: $('#f_budget').value.trim() });
    closeSheet(); toast('Requirement post ho gayi 📋'); switchTab('board');
  });
}

async function openProfileForm() {
  const i = myIdentity();
  let existing = null;
  try { existing = (await get('/api/me')).profile; } catch { /* ignore */ }
  const cur = existing || i;
  let role = cur.role || 'contractor';
  openSheet(sheetHead(existing ? 'Profile edit karo' : 'Apni profile banao') +
    `<div class="field"><label>Tum kaun ho?</label>
       <div class="role-pick" id="rolePick">
       ${Object.entries(ROLES).map(([k, v]) =>
         `<button type="button" data-role="${k}" class="${k === role ? 'on' : ''} ${k === 'customer' ? 'wide' : ''}">${v}</button>`).join('')}
       </div></div>
     <div class="field"><label>Naam</label>
       <input id="pf_name" value="${esc(cur.name || '')}" placeholder="Tumhara naam" maxlength="60"></div>
     <div class="field" id="firmField"><label>Firm / Dukaan ka naam (optional)</label>
       <input id="pf_firm" value="${esc((existing && existing.firm) || '')}" maxlength="80"></div>
     <div class="field"><label>Sheher / City</label>
       <input id="pf_city" value="${esc(cur.city || '')}" placeholder="Jaise Surat" maxlength="60"></div>
     <div class="field"><label>Area (optional)</label>
       <input id="pf_area" value="${esc((existing && existing.area) || '')}" maxlength="80"></div>
     <div class="field" id="tradesField"><label>Kaam / Trade</label>
       <input id="pf_trades" value="${esc((existing && existing.trades) || '')}" maxlength="200"></div>
     <div class="field" id="wantsField" style="display:none"><label>Mujhe kya chahiye</label>
       <select id="pf_wants">${WANTS.map(w =>
         `<option ${existing && existing.wants === w ? 'selected' : ''}>${w}</option>`).join('')}</select></div>
     <div class="field" id="expField"><label>Experience (optional)</label>
       <input id="pf_exp" value="${esc((existing && existing.experience) || '')}"
         placeholder="Jaise: 10 saal" maxlength="40"></div>
     <div class="field"><label>Mobile number (log isi par call karenge)</label>
       <input id="pf_phone" inputmode="numeric" value="${esc(cur.phone || '')}"
         placeholder="10-digit mobile" maxlength="13"></div>` +
    fileField('pf_photo', 'image/*', 'Profile photo (optional)') +
    `<button class="btn" id="pf_send" style="width:100%;justify-content:center">
       ${existing ? 'Save karo' : 'Profile banao'}</button>`);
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
    if (!name) throw new Error('Naam likho');
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Sahi 10-digit mobile number likho');
    const photo = await readFileAsDataUrl('pf_photo');
    const city = $('#pf_city').value.trim();
    await post('/api/profile', { device_id: DEVICE, name, role, city, phone,
      firm: $('#pf_firm').value.trim(), area: $('#pf_area').value.trim(),
      trades: role === 'customer' ? '' : $('#pf_trades').value.trim(),
      wants: role === 'customer' ? $('#pf_wants').value : '',
      experience: $('#pf_exp').value.trim(), photo });
    saveIdentity({ name, role, city, phone });
    closeSheet(); toast('Profile ban gayi ✅'); switchTab('profile');
  });
}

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
    el.innerHTML = `<div class="empty"><b>Load nahi ho paya</b>${esc(e.message)}<br><br>
      <button class="btn" onclick="render()">Phir try karo</button></div>`;
  }
}
window.render = render;
document.querySelectorAll('#bottombar .tab').forEach(b =>
  b.onclick = () => switchTab(b.dataset.tab));
$('#createBtn').onclick = () => openCreate();
$('#searchBtn').onclick = () => { switchTab('board'); setTimeout(() => { const s = $('#b_search'); s && s.focus(); }, 350); };
window.switchTab = switchTab;
render();
refreshAlertBadge();
setInterval(() => { if (currentTab !== 'alerts') refreshAlertBadge(); }, 30000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && currentTab !== 'alerts') refreshAlertBadge();
});
