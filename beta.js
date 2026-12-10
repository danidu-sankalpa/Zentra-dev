/* zentra dev. — Beta program (app page)
   Needs join.js (Google sign-in) on the same page. Renders into #beta-slot. */
import { doc, getDoc, onSnapshot, writeBatch, updateDoc, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  flask: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
};
const ic = (n, cls = 'w-4 h-4') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const GOOGLE_G = (cls = 'w-4 h-4') => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

// ---------------------------------------------------------------- styles
// Beta styles (.zb-*) live in dark.css so index.html and app.html share them.

// ---------------------------------------------------------------- state
let work = null;
let prog = null;        // betaPrograms/{id} data or null
let member = null;      // my betaMembers doc or null
let user = null;
let unsubProg = null;
let unsubJoin = null;
let J = null;           // window.zentraJoin
let modalEl = null;
let busy = false;
let secret = null;      // betaSecrets/{id}: only readable by members
let unsubSecret = null;

function stopSecret() { if (unsubSecret) { unsubSecret(); unsubSecret = null; } secret = null; }
function watchSecret() {
  if (unsubSecret || !work || !J) return;
  unsubSecret = onSnapshot(doc(J.db, 'betaSecrets', work.id), (snap) => { secret = snap.exists() ? snap.data() : null; render(); }, () => { secret = null; });
}
function httpsUrl(u) { const v = String(u || '').trim(); return /^https?:\/\//i.test(v) ? v : ''; }

const slot = () => document.getElementById('beta-slot');
const progRef = () => doc(J.db, 'betaPrograms', work.id);
const memberRef = (uid) => doc(J.db, 'betaMembers', work.id + '_' + uid);

function emit(active) {
  window.dispatchEvent(new CustomEvent('zentra-beta-state', { detail: { active, joined: !!member, open: !!(prog && prog.open) } }));
}

async function waitForJoin() {
  for (let i = 0; i < 150; i++) {
    if (window.zentraJoin && window.zentraJoin.db) return window.zentraJoin;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

function unmount() {
  if (unsubProg) { unsubProg(); unsubProg = null; }
  if (unsubJoin) { unsubJoin(); unsubJoin = null; }
  stopSecret();
  prog = null; member = null;
  const s = slot();
  if (s) s.innerHTML = '';
}

async function loadMember() {
  if (!user || !work) { member = null; return; }
  const id = work.id;
  try {
    const snap = await getDoc(memberRef(user.uid));
    if (!work || work.id !== id) return;
    member = snap.exists() ? snap.data() : null;
  } catch (e) { member = null; }
  if (member) watchSecret(); else stopSecret();
}

let mountSeq = 0;
async function mount(w) {
  if (work && w && work.id === w.id && unsubProg) { work = w; return; }
  const my = ++mountSeq;
  unmount();
  work = w && w.beta && w.beta.enabled ? w : null;
  if (!work) { emit(false); return; }
  J = await waitForJoin();
  if (my !== mountSeq) return;
  if (!J) { emit(false); return; }
  unsubProg = onSnapshot(progRef(), (snap) => {
    prog = snap.exists() ? snap.data() : null;
    render();
  }, () => { prog = null; render(); });
  unsubJoin = J.onChange(async (st) => {
    user = st.user;
    await loadMember();
    render();
  });
}

// ---------------------------------------------------------------- panel
function render() {
  const s = slot();
  if (!s || !work) return;
  const open = !!(prog && prog.open);
  if (!open && !member) { s.innerHTML = ''; emit(false); return; }

  const count = Math.max(0, Number(prog && prog.count) || 0);
  const limit = Math.max(0, Number(prog && prog.limit) || 0);
  const left = Math.max(0, limit - count);
  const pct = limit ? Math.min(100, Math.round(count / limit * 100)) : 0;
  const full = open && left <= 0;
  const notes = work.beta && work.beta.notes ? String(work.beta.notes) : '';
  const ver = (prog && prog.version) || (work.beta && work.beta.version) || '';

  let action;
  if (member) {
    const dl = httpsUrl(secret && secret.downloadUrl);
    const dver = (secret && secret.version) || ver;
    action = `<div class="flex flex-wrap items-center gap-3">
        <span class="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">${ic('check', 'w-4 h-4')} You're in the beta</span>
        ${dl ? '' : '<span class="text-xs text-zinc-500">The beta build is not ready yet. We\'ll let you know when it is.</span>'}
      </div>
      ${dl ? `<a href="${esc(dl)}" target="_blank" rel="noopener" class="zb-btn mt-4 inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm">
          ${ic('download', 'w-[18px] h-[18px]')}<span>Download beta${dver ? ' ' + esc(dver) : ''}</span>
        </a>
        <p class="text-[11px] text-zinc-500 mt-2">This link is only for beta testers. Please don't share it.</p>` : ''}
      <div class="flex items-center gap-4 mt-3 text-[11px] font-medium text-zinc-400">
        <button type="button" id="zb-edit" class="hover:text-zinc-900 transition underline underline-offset-2">${member.whatsapp ? 'Change WhatsApp number' : 'Add WhatsApp number'}</button>
        <button type="button" id="zb-leave" class="zb-leave transition underline underline-offset-2">Leave beta</button>
      </div>`;
  } else if (full) {
    action = `<button type="button" disabled class="zb-btn is-off inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm">${ic('flask', 'w-4 h-4')}<span>Beta is full</span></button>`;
  } else {
    action = `<button type="button" id="zb-join" class="zb-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm">
        <span class="zb-flask inline-flex">${ic('flask', 'w-[18px] h-[18px]')}</span><span>Join beta</span>${ic('sparkles', 'w-3.5 h-3.5 opacity-90')}
      </button>`;
  }

  s.innerHTML = `
    <div class="zb-panel">
      <div class="flex items-center justify-between gap-3 mb-1.5">
        <span class="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider zb-text">${ic('flask', 'w-3.5 h-3.5')} Beta program${ver ? ` · ${esc(ver)}` : ''}</span>
        ${limit ? `<span class="text-[11px] font-bold ${full ? 'text-red-600' : 'zb-text'}">${full ? 'Full' : `${left} ${left === 1 ? 'seat' : 'seats'} left`}</span>` : ''}
      </div>
      <p class="text-sm text-zinc-700 leading-relaxed mb-1">Try this app before everyone else and help shape it. Beta testers get early builds and a direct line to the developer.</p>
      ${notes ? `<p class="text-xs text-zinc-500 leading-relaxed mb-1"><span class="font-semibold text-zinc-700">What to test:</span> ${esc(notes)}</p>` : ''}
      ${limit ? `<div class="mt-3 mb-4">
        <div class="h-2 rounded-full zb-track overflow-hidden"><div class="zb-bar" style="width:${pct}%"></div></div>
        <div class="flex items-center justify-between mt-1.5 text-[11px] text-zinc-500"><span class="inline-flex items-center gap-1">${ic('users', 'w-3 h-3')} ${count} of ${limit} seats taken</span><span>${pct}%</span></div>
      </div>` : '<div class="mb-3"></div>'}
      ${action}
    </div>`;

  const j = s.querySelector('#zb-join');
  if (j) j.addEventListener('click', openFlow);
  const l = s.querySelector('#zb-leave');
  if (l) l.addEventListener('click', leaveBeta);
  const e = s.querySelector('#zb-edit');
  if (e) e.addEventListener('click', () => openModal('edit'));
  emit(true);
}

// ---------------------------------------------------------------- modal
function normPhone(v) {
  v = String(v || '').replace(/[\s\-().]/g, '');
  if (!v) return '';
  if (/^0\d{9}$/.test(v)) return '+94' + v.slice(1);
  if (/^94\d{9}$/.test(v)) return '+' + v;
  if (/^\+\d{8,15}$/.test(v)) return v;
  return null;
}

function closeModal() {
  if (!modalEl) return;
  const el = modalEl;
  modalEl = null;
  document.body.style.overflow = '';
  el.classList.add('zj-closing');
  setTimeout(() => el.remove(), 260);
}

function perk(icon, title, text) {
  return `<div class="zp-item"><span class="zp-ico">${ic(icon, 'w-[18px] h-[18px]')}</span><div><b>${title}</b><span class="d">${text}</span></div></div>`;
}

function head(title, sub) {
  return `<div class="zp-head">
      <button type="button" id="zb-close" aria-label="Close" class="zp-close">${ic('x', 'w-4 h-4')}</button>
      <div class="zp-kicker">${ic('flask', 'w-3.5 h-3.5')} Beta program</div>
      <h2 class="zp-title">${title}</h2>
      <p class="zp-sub">${sub}</p>
    </div>`;
}

function modalHTML(mode) {
  const title = esc(work.title);
  if (mode === 'signin') {
    return head(`Join the ${title} beta`, 'Beta testers need a zentra account so we know who is testing. Sign in with Google to continue.') + `
    <div class="zp-body">
      <div class="zp-list">
        ${perk('zap', 'Early builds', 'Try new versions before everyone else.')}
        ${perk('chat', 'Direct line', 'Tell the developer what works and what does not.')}
        ${perk('lock', 'Private download', 'The beta link is only shown to testers.')}
      </div>
      <button type="button" id="zb-google" class="btn-primary-black w-full inline-flex items-center justify-center gap-3 py-3 rounded-full text-sm font-bold">
        <span class="w-7 h-7 rounded-full g-badge flex items-center justify-center">${GOOGLE_G('w-4 h-4')}</span><span>Continue with Google</span></button>
      <p id="zb-error" class="hidden mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed"></p>
      <button type="button" id="zb-later" class="w-full mt-2 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 transition">Maybe later</button>
      <p class="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 mt-1">${ic('lock', 'w-3 h-3')}We only use your name, email and photo from Google.</p>
    </div>`;
  }
  if (mode === 'success') {
    return `<div class="px-7 py-10 text-center">
      <span class="zp-done"><svg class="zj-check w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
      <h2 class="zp-title" style="padding:0">You're in the beta!</h2>
      <p class="zp-sub">We'll email <span class="font-semibold text-zinc-900">${esc(user ? user.email : '')}</span><br>when a build of ${title} is ready.</p>
    </div>`;
  }
  const editing = mode === 'edit';
  const hasWa = editing && !!(member && member.whatsapp);
  return head(editing ? 'WhatsApp number' : `Join the ${title} beta`, editing ? 'Update the number we use to message you.' : `You'll join as <span class="font-semibold text-zinc-900">${esc((user && (user.name || user.email)) || '')}</span>.`) + `
    <form id="zb-form" class="zp-body" novalidate>
      <button type="button" id="zb-wa-link" class="zb-wa-link" aria-expanded="${hasWa}">${ic('chat', 'w-3.5 h-3.5')}<span>Add WhatsApp number (optional)</span><span class="zb-wa-chev">${ic('chevron', 'w-3 h-3')}</span></button>
      <div id="zb-wa-box" class="zb-wa-box ${hasWa ? 'open' : ''}"><div class="zb-wa-in">
        <div class="relative mt-3">
          <span class="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600">${ic('chat', 'w-4 h-4')}</span>
          <input id="zb-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="07X XXX XXXX or +94 7X XXX XXXX" value="${esc((member && member.whatsapp) || '')}" class="zp-input w-full rounded-full pl-11 pr-4 py-3 text-sm outline-none transition" />
        </div>
        <label class="zp-check mt-3"><input type="checkbox" id="zb-wa" ${hasWa ? 'checked' : ''}><span class="zp-box">${ic('check', 'w-3.5 h-3.5')}</span><span>Also message me on WhatsApp when a build is ready</span></label>
        <p class="text-[11px] text-zinc-500 leading-relaxed mt-2">If ticked, a valid number is required. Leave it unticked to join with email only.</p>
      </div></div>
      <p id="zb-error" class="hidden mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed"></p>
      <button type="button" id="zb-later" class="w-full mt-2 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 transition">Maybe later</button>
      <p class="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 mt-1">${ic('lock', 'w-3 h-3')}We only use your name, email and photo from Google.</p>
    </div>`;
  }
  if (mode === 'success') {
    return `<div class="px-7 py-10 text-center">
      <span class="zp-done"><svg class="zj-check w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
      <h2 class="zp-title" style="padding:0">You're in the beta!</h2>
      <p class="zp-sub">We'll email <span class="font-semibold text-zinc-900">${esc(user ? user.email : '')}</span><br>when a build of ${title} is ready.</p>
    </div>`;
  }
  const editing = mode === 'edit';
  const hasWa = editing && !!(member && member.whatsapp);
  return head(editing ? 'WhatsApp number' : `Join the ${title} beta`, editing ? 'Update the number we use to message you.' : `You'll join as <span class="font-semibold text-zinc-900">${esc((user && (user.name || user.email)) || '')}</span>.`) + `
    <form id="zb-form" class="zp-body" novalidate>
      <div id="zb-wa-wrap" class="${hasWa ? '' : 'zb-wa-off'}">
        <label for="zb-phone" class="block text-xs font-semibold text-zinc-700 mb-1.5">WhatsApp number</label>
        <div class="relative">
          <span class="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600">${ic('chat', 'w-4 h-4')}</span>
          <input id="zb-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" ${hasWa ? '' : 'disabled'} placeholder="07X XXX XXXX or +94 7X XXX XXXX" value="${esc((member && member.whatsapp) || '')}" class="zp-input w-full rounded-full pl-11 pr-4 py-3 text-sm outline-none transition" />
        </div>
      </div>
      <label class="zp-check mt-3"><input type="checkbox" id="zb-wa" ${hasWa ? 'checked' : ''}><span class="zp-box">${ic('check', 'w-3.5 h-3.5')}</span><span>Also message me on WhatsApp when a build is ready</span></label>
      <p class="text-[11px] text-zinc-500 leading-relaxed mt-2">Optional. Without it you still join and get everything by email.</p>
      <p id="zb-error" class="hidden mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed"></p>
      <button type="submit" id="zb-submit" class="zb-btn w-full mt-5 inline-flex items-center justify-center gap-2.5 py-3.5 rounded-full text-sm">
        <span class="zb-flask inline-flex">${ic('flask', 'w-[18px] h-[18px]')}</span><span>${editing ? 'Save number' : 'Join beta'}</span>
      </button>
      <button type="button" id="zb-later" class="w-full mt-2 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 transition">${editing ? 'Cancel' : 'Maybe later'}</button>
    </form>`;
}

function setError(msg) {
  const el = modalEl && modalEl.querySelector('#zb-error');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

function openModal(mode) {
  closeModal();
  modalEl = document.createElement('div');
  modalEl.className = 'zj-overlay fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto';
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.innerHTML = `<div class="zj-card rounded-[28px] w-full max-w-[26rem] shadow-2xl border overflow-hidden my-auto">${modalHTML(mode)}</div>`;
  document.body.appendChild(modalEl);
  document.body.style.overflow = 'hidden';
  modalEl.addEventListener('mousedown', (e) => { if (e.target === modalEl) closeModal(); });
  const q = (id) => modalEl.querySelector(id);
  if (q('#zb-close')) q('#zb-close').addEventListener('click', closeModal);
  if (q('#zb-later')) q('#zb-later').addEventListener('click', closeModal);
  if (q('#zb-google')) q('#zb-google').addEventListener('click', doSignIn);
  const link = q('#zb-wa-link');
  if (link) link.addEventListener('click', () => {
    const box = q('#zb-wa-box');
    const open = !box.classList.contains('open');
    box.classList.toggle('open', open);
    link.setAttribute('aria-expanded', open);
    if (open) setTimeout(() => q('#zb-phone').focus(), 250);
  });
  if (q('#zb-form')) q('#zb-form').addEventListener('submit', (e) => { e.preventDefault(); submitForm(mode === 'edit'); });
}

function setBusy(on, label) {
  const btn = modalEl && (modalEl.querySelector('#zb-submit') || modalEl.querySelector('#zb-google'));
  if (!btn) return;
  if (!btn._html) btn._html = btn.innerHTML;
  btn.disabled = on;
  btn.innerHTML = on ? `<svg class="zj-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg><span>${esc(label || 'Please wait...')}</span>` : btn._html;
}

function openFlow() {
  if (!J) return;
  const st = J.state;
  user = st.user;
  openModal(user ? 'form' : 'signin');
}

async function doSignIn() {
  setError('');
  setBusy(true, 'Opening Google...');
  try {
    const u = await J.signIn();
    if (!u) return; // redirected
    user = u;
    await loadMember();
    if (member) { closeModal(); render(); return; }
    openModal('form');
  } catch (err) {
    setBusy(false);
    setError(J.errorText ? J.errorText(err) : 'Could not sign in.');
  }
}

async function submitForm(editing) {
  if (busy) return;
  setError('');
  const useWa = modalEl.querySelector('#zb-wa').checked && modalEl.querySelector('#zb-wa-box').classList.contains('open');
  const raw = useWa ? modalEl.querySelector('#zb-phone').value : '';
  const phone = useWa ? normPhone(raw) : '';
  if (useWa && !phone) { setError('Enter a valid WhatsApp number like 0771234567 or +94771234567, or untick the box.'); return; }
  if (!user) { openModal('signin'); return; }
  busy = true;
  setBusy(true, editing ? 'Saving...' : 'Joining...');
  try {
    if (editing) {
      await updateDoc(memberRef(user.uid), { whatsapp: phone });
      member = { ...(member || {}), whatsapp: phone };
      closeModal();
      render();
      return;
    }
    const batch = writeBatch(J.db);
    batch.set(memberRef(user.uid), {
      releaseId: work.id,
      uid: user.uid,
      email: user.email || '',
      name: user.name || '',
      photo: user.photo || '',
      whatsapp: phone,
      joinedAt: serverTimestamp()
    });
    batch.update(progRef(), { count: increment(1) });
    await batch.commit();
    member = { releaseId: work.id, uid: user.uid, whatsapp: phone };
    render();
    modalEl.querySelector('.zj-card').innerHTML = modalHTML('success');
    setTimeout(closeModal, 2600);
  } catch (err) {
    console.warn('Beta join failed', err);
    setBusy(false);
    const code = (err && err.code) || '';
    setError(code === 'permission-denied'
      ? 'Could not join. The beta may be full or closed, or you may already be in it.'
      : (code === 'unavailable' || code === 'auth/network-request-failed') ? 'Network problem. Check your connection and try again.' : 'Something went wrong. Please try again.');
    await loadMember();
    render();
  } finally {
    busy = false;
  }
}

async function leaveBeta() {
  if (!user || !member || busy) return;
  if (!confirm(`Leave the ${work.title} beta? Your seat will be released.`)) return;
  busy = true;
  try {
    const batch = writeBatch(J.db);
    batch.delete(memberRef(user.uid));
    batch.update(progRef(), { count: increment(-1) });
    await batch.commit();
    member = null;
    stopSecret();
    render();
  } catch (err) {
    console.warn('Leave failed', err);
    alert('Could not leave the beta. Please try again.');
  } finally {
    busy = false;
  }
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ---------------------------------------------------------------- public API / wiring
window.zentraBeta = { mount, unmount };
window.addEventListener('zentra-work', (e) => mount(e.detail));
if (window.__zentraWork) mount(window.__zentraWork);
