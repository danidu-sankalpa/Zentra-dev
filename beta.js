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
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
};
const ic = (n, cls = 'w-4 h-4') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const GOOGLE_G = (cls = 'w-4 h-4') => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

// ---------------------------------------------------------------- styles
const style = document.createElement('style');
style.textContent = `
  @keyframes zbShift { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
  @keyframes zbShine { 0% { transform: translateX(-140%) skewX(-20deg); } 55%, 100% { transform: translateX(260%) skewX(-20deg); } }
  @keyframes zbGlow { 0%, 100% { box-shadow: 0 10px 30px -8px rgba(124,58,237,0.65), 0 0 0 0 rgba(124,58,237,0.35); } 50% { box-shadow: 0 14px 38px -8px rgba(37,99,235,0.7), 0 0 0 8px rgba(124,58,237,0); } }
  @keyframes zbWobble { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-9deg); } 75% { transform: rotate(9deg); } }
  @keyframes zbBar { from { width: 0; } }
  @keyframes zbIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
  .zb-panel { animation: zbIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }
  .zb-btn {
    position: relative; overflow: hidden; isolation: isolate; color: #fff; font-weight: 800;
    background: linear-gradient(115deg, #7c3aed, #2563eb, #06b6d4, #7c3aed); background-size: 300% 100%;
    animation: zbShift 7s ease-in-out infinite, zbGlow 3s ease-in-out infinite;
    transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .zb-btn:hover { transform: translateY(-2px) scale(1.02); }
  .zb-btn:active { transform: scale(0.97); }
  .zb-btn::after { content: ''; position: absolute; top: 0; bottom: 0; left: 0; width: 36%; z-index: -1; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent); animation: zbShine 3.4s ease-in-out infinite; }
  .zb-btn .zb-flask { animation: zbWobble 2.6s ease-in-out infinite; transform-origin: 50% 80%; }
  .zb-btn[disabled] { animation: none; background: #e4e4e7; color: #71717a; box-shadow: none; cursor: not-allowed; }
  .zb-btn[disabled]::after { display: none; }
  .zb-bar { height: 100%; border-radius: 9999px; background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); animation: zbBar 1.1s cubic-bezier(0.16, 1, 0.3, 1) both; }
  @media (prefers-reduced-motion: reduce) { .zb-btn, .zb-btn::after, .zb-btn .zb-flask, .zb-bar, .zb-panel { animation: none !important; } }
`;
document.head.appendChild(style);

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
    action = `<div class="flex flex-wrap items-center gap-3">
        <span class="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">${ic('check', 'w-4 h-4')} You're in the beta</span>
        <span class="text-xs text-zinc-500">We'll let you know when a beta build is ready.</span>
      </div>
      <div class="flex items-center gap-4 mt-3 text-[11px] font-medium text-zinc-400">
        <button type="button" id="zb-edit" class="hover:text-zinc-900 transition underline underline-offset-2">${member.whatsapp ? 'Change WhatsApp number' : 'Add WhatsApp number'}</button>
        <button type="button" id="zb-leave" class="hover:text-red-600 transition underline underline-offset-2">Leave beta</button>
      </div>`;
  } else if (full) {
    action = `<button type="button" disabled class="zb-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm">${ic('flask', 'w-4 h-4')}<span>Beta is full</span></button>`;
  } else {
    action = `<button type="button" id="zb-join" class="zb-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm">
        <span class="zb-flask inline-flex">${ic('flask', 'w-[18px] h-[18px]')}</span><span>Join beta</span>${ic('sparkles', 'w-3.5 h-3.5 opacity-90')}
      </button>`;
  }

  s.innerHTML = `
    <div class="zb-panel rounded-3xl border border-violet-200/80 bg-gradient-to-br from-violet-50 via-white to-sky-50 p-5 sm:p-6 mb-6 shadow-[0_18px_40px_-26px_rgba(124,58,237,0.55)]">
      <div class="flex items-center justify-between gap-3 mb-1.5">
        <span class="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-violet-700">${ic('flask', 'w-3.5 h-3.5')} Beta program${ver ? ` · ${esc(ver)}` : ''}</span>
        ${limit ? `<span class="text-[11px] font-bold ${full ? 'text-red-600' : 'text-violet-700'}">${full ? 'Full' : `${left} ${left === 1 ? 'seat' : 'seats'} left`}</span>` : ''}
      </div>
      <p class="text-sm text-zinc-700 leading-relaxed mb-1">Try this app before everyone else and help shape it. Beta testers get early builds and a direct line to the developer.</p>
      ${notes ? `<p class="text-xs text-zinc-500 leading-relaxed mb-1"><span class="font-semibold text-zinc-700">What to test:</span> ${esc(notes)}</p>` : ''}
      ${limit ? `<div class="mt-3 mb-4">
        <div class="h-2 rounded-full bg-violet-100 overflow-hidden"><div class="zb-bar" style="width:${pct}%"></div></div>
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

function shell(inner) {
  return `<div class="relative px-7 pt-8 pb-5 text-center overflow-hidden" style="background: radial-gradient(120% 90% at 50% 0%, rgba(124,58,237,0.16), rgba(124,58,237,0) 70%);">
      <button type="button" id="zb-close" aria-label="Close" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/80 hover:bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-600 transition">${ic('x', 'w-4 h-4')}</button>
      <div class="relative w-[68px] h-[68px] mx-auto mb-4">
        <span class="zj-ring" style="border-color: rgba(124,58,237,0.45)"></span><span class="zj-ring b" style="border-color: rgba(124,58,237,0.45)"></span>
        <span class="relative w-[68px] h-[68px] rounded-[22px] flex items-center justify-center text-white shadow-xl shadow-violet-600/30" style="background: linear-gradient(135deg, #7c3aed, #2563eb)">${ic('flask', 'w-8 h-8')}</span>
      </div>
      ${inner}
    </div>`;
}

function modalHTML(mode) {
  const title = esc(work.title);
  if (mode === 'signin') {
    return shell(`<h2 class="font-display text-2xl font-extrabold text-zinc-950 tracking-tight mb-2">Join the ${title} beta</h2>
      <p class="text-sm text-zinc-600 leading-relaxed max-w-xs mx-auto">Beta testers need a zentra account so we know who is testing. Sign in with Google to continue.</p>
    </div>
    <div class="px-7 pb-7">
      <button type="button" id="zb-google" class="btn-primary-black w-full inline-flex items-center justify-center gap-3 py-3 rounded-full text-sm font-bold">
        <span class="w-7 h-7 rounded-full bg-white flex items-center justify-center">${GOOGLE_G('w-4 h-4')}</span><span>Continue with Google</span></button>
      <p id="zb-error" class="hidden mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed"></p>
      <button type="button" id="zb-later" class="w-full mt-2 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 transition">Maybe later</button>
      <p class="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 mt-2">${ic('lock', 'w-3 h-3')}We only use your name, email and photo from Google.</p>
    </div>`);
  }
  if (mode === 'success') {
    return `<div class="px-7 py-12 text-center">
      <div class="relative w-20 h-20 mx-auto mb-5"><span class="zj-ring"></span><span class="zj-ring b"></span>
        <span class="relative w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
          <svg class="zj-check w-9 h-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </span></div>
      <h2 class="font-display text-2xl font-extrabold text-zinc-950 tracking-tight mb-1.5">You're in the beta!</h2>
      <p class="text-sm text-zinc-600 leading-relaxed">We'll email <span class="font-semibold text-zinc-900">${esc(user ? user.email : '')}</span><br>when a build of ${title} is ready.</p>
    </div>`;
  }
  const editing = mode === 'edit';
  return shell(`<h2 class="font-display text-2xl font-extrabold text-zinc-950 tracking-tight mb-2">${editing ? 'WhatsApp number' : `Join the ${title} beta`}</h2>
      <p class="text-sm text-zinc-600 leading-relaxed max-w-xs mx-auto">${editing ? 'Update the number we use to message you.' : `You'll join as <span class="font-semibold text-zinc-900">${esc((user && (user.name || user.email)) || '')}</span>.`}</p>
    </div>
    <form id="zb-form" class="px-7 pb-7" novalidate>
      <label for="zb-phone" class="block text-xs font-semibold text-zinc-700 mb-1.5">WhatsApp number <span class="font-normal text-zinc-400">(optional)</span></label>
      <div class="relative">
        <span class="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600">${ic('chat', 'w-4 h-4')}</span>
        <input id="zb-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="07X XXX XXXX or +94 7X XXX XXXX" value="${esc((member && member.whatsapp) || '')}" class="w-full bg-zinc-50 border border-zinc-200 focus:border-violet-500 focus:bg-white rounded-full pl-11 pr-4 py-3 text-sm outline-none transition" />
      </div>
      <p class="text-[11px] text-zinc-500 leading-relaxed mt-2.5">When we release an app, we'll message you on WhatsApp as well as by email. You can leave this empty and still join the beta.</p>
      <p id="zb-error" class="hidden mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed"></p>
      <button type="submit" id="zb-submit" class="zb-btn w-full mt-5 inline-flex items-center justify-center gap-2.5 py-3.5 rounded-full text-sm">
        <span class="zb-flask inline-flex">${ic('flask', 'w-[18px] h-[18px]')}</span><span>${editing ? 'Save number' : 'Join beta'}</span>
      </button>
      <button type="button" id="zb-later" class="w-full mt-2 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 transition">${editing ? 'Cancel' : 'Maybe later'}</button>
    </form>`);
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
  modalEl.className = 'zj-overlay fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm overflow-y-auto';
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.innerHTML = `<div class="zj-card bg-white rounded-[28px] w-full max-w-[26rem] shadow-2xl border border-zinc-200 overflow-hidden my-auto">${modalHTML(mode)}</div>`;
  document.body.appendChild(modalEl);
  document.body.style.overflow = 'hidden';
  modalEl.addEventListener('mousedown', (e) => { if (e.target === modalEl) closeModal(); });
  const q = (id) => modalEl.querySelector(id);
  if (q('#zb-close')) q('#zb-close').addEventListener('click', closeModal);
  if (q('#zb-later')) q('#zb-later').addEventListener('click', closeModal);
  if (q('#zb-google')) q('#zb-google').addEventListener('click', doSignIn);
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
  const raw = modalEl.querySelector('#zb-phone').value;
  const phone = normPhone(raw);
  if (phone === null) { setError('Enter a valid number like 0771234567 or +94771234567, or leave it empty.'); return; }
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
