/* zentra dev. — Join (email updates) + Google sign-in
   Shared by index.html and app.html. Exposes window.zentraJoin. */
import { initializeApp, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCgGZNzd80jjn42hPtmMr88ryeGjyHg0Pw",
  authDomain: "zentra-dev-f17b6.firebaseapp.com",
  projectId: "zentra-dev-f17b6",
  storageBucket: "zentra-dev-f17b6.firebasestorage.app",
  messagingSenderId: "820116393094",
  appId: "1:820116393094:web:57f055864e4122c69d1507"
};

// Own Firebase app instance for visitor sign-in (keeps visitor sessions separate from the admin session).
// On a custom/Vercel domain, sign-in goes through this site's own /__/auth/ proxy (see vercel.json) so
// mobile browsers that partition storage do not break the Google redirect. Falls back to the default domain.
async function pickAuthDomain() {
  const h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || /(firebaseapp\.com|web\.app)$/.test(h)) return firebaseConfig.authDomain;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch('/__/auth/handler', { method: 'GET', signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (r.ok) return location.host;
  } catch (e) { /* use default */ }
  return firebaseConfig.authDomain;
}
const authDomain = await pickAuthDomain();
const app = (() => { try { return getApp('zentra-join'); } catch (e) { return initializeApp({ ...firebaseConfig, authDomain }, 'zentra-join'); } })();
const auth = getAuth(app);
const db = getFirestore(app);
const CACHE_KEY = 'zentra_join_user_v1';

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } };
const writeCache = (v) => { try { v ? localStorage.setItem(CACHE_KEY, JSON.stringify(v)) : localStorage.removeItem(CACHE_KEY); } catch (e) { /* ignore */ } };

const ICONS = {
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>'
};
const ic = (n, cls = 'w-4 h-4') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const GOOGLE_G = (cls = 'w-4 h-4') => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

// ---------------------------------------------------------------- styles
const style = document.createElement('style');
style.textContent = `
  @keyframes zjPop { from { opacity: 0; transform: translateY(10px) scale(0.95); } to { opacity: 1; transform: none; } }
  @keyframes zjFade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes zjRing { 0% { transform: scale(0.75); opacity: 0.7; } 100% { transform: scale(1.7); opacity: 0; } }
  @keyframes zjDraw { to { stroke-dashoffset: 0; } }
  @keyframes zjFloat { 0%, 100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-4px) rotate(4deg); } }
  @keyframes zjShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
  @keyframes zjSpin { to { transform: rotate(360deg); } }
  .zj-overlay { animation: zjFade 0.2s ease-out; }
  .zj-card { animation: zjPop 0.35s cubic-bezier(0.16, 1, 0.3, 1); }
  .zj-menu {
    transform-origin: top right; opacity: 0; visibility: hidden; pointer-events: none;
    transform: translateY(-10px) scale(0.92); filter: blur(6px);
    background: rgba(255, 255, 255, 0.97); -webkit-backdrop-filter: blur(30px) saturate(160%); backdrop-filter: blur(30px) saturate(160%); border: 1px solid rgba(228, 228, 231, 0.9); box-shadow: 0 30px 60px -20px rgba(18, 18, 20, 0.35), 0 8px 20px -10px rgba(18, 18, 20, 0.15);
    transition: opacity 0.22s ease, transform 0.38s cubic-bezier(0.16, 1, 0.3, 1), filter 0.3s ease, visibility 0s linear 0.38s;
  }
  .zj-menu.open { opacity: 1; visibility: visible; pointer-events: auto; transform: none; filter: none; transition-delay: 0s; }
  .zj-menu > * { opacity: 0; transform: translateY(8px); transition: opacity 0.2s ease, transform 0.2s ease; }
  .zj-menu.open > * { opacity: 1; transform: none; transition: opacity 0.4s ease, transform 0.5s cubic-bezier(0.16, 1, 0.3, 1); }
  .zj-menu.open > *:nth-child(1) { transition-delay: 0.06s; }
  .zj-menu.open > *:nth-child(2) { transition-delay: 0.12s; }
  .zj-menu.open > *:nth-child(3) { transition-delay: 0.18s; }
  @keyframes zjFadeOut { to { opacity: 0; } }
  @keyframes zjPopOut { to { opacity: 0; transform: translateY(12px) scale(0.95); } }
  .zj-overlay.zj-closing { animation: zjFadeOut 0.22s ease forwards; pointer-events: none; }
  .zj-overlay.zj-closing .zj-card { animation: zjPopOut 0.24s cubic-bezier(0.4, 0, 1, 1) forwards; }
  .zj-ring { position: absolute; inset: 0; border-radius: 9999px; border: 2px solid rgba(25, 136, 216, 0.45); animation: zjRing 2.6s ease-out infinite; }
  .zj-ring.b { animation-delay: 1.3s; }
  .zj-bell { animation: zjFloat 3.2s ease-in-out infinite; }
  .zj-check path { stroke-dasharray: 30; stroke-dashoffset: 30; animation: zjDraw 0.55s 0.15s ease forwards; }
  .zj-sk { background: linear-gradient(100deg, #e4e4e7 30%, #f6f6f7 50%, #e4e4e7 70%); background-size: 200% 100%; animation: zjShimmer 1.5s linear infinite; }
  .zj-spin { animation: zjSpin 0.8s linear infinite; }
  .zj-row { opacity: 0; animation: zjPop 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .zj-avatar-ring { background: conic-gradient(from 180deg, #1988D8, #7cc4f5, #1988D8); }
  @media (prefers-reduced-motion: reduce) { .zj-ring, .zj-bell, .zj-spin, .zj-sk { animation: none !important; } .zj-card, .zj-overlay, .zj-row { animation-duration: 0.01ms !important; opacity: 1; } .zj-menu, .zj-menu > * { transition-duration: 0.01ms !important; } .zj-check path { animation-duration: 0.01ms !important; } }
`;
document.head.appendChild(style);

// ---------------------------------------------------------------- state
const state = { ready: false, user: null, joined: false };
const listeners = new Set();
let seq = 0;
let busy = false;
let menuOpen = false;

function publish() {
  listeners.forEach((fn) => { try { fn({ ...state }); } catch (e) { console.warn(e); } });
  window.dispatchEvent(new CustomEvent('zentra-join-change', { detail: { ...state } }));
  renderSlot();
}

async function refreshJoined() {
  const my = ++seq;
  if (!state.user) { state.joined = false; return; }
  try {
    const snap = await getDoc(doc(db, 'subscribers', state.user.uid));
    if (my !== seq) return;
    state.joined = snap.exists();
  } catch (e) {
    console.warn('Could not read subscription:', e);
    if (my !== seq) return;
    state.joined = false;
  }
}

async function subscribe(user) {
  const ref = doc(db, 'subscribers', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      email: user.email || '',
      name: user.displayName || '',
      photo: user.photoURL || '',
      joinedAt: serverTimestamp(),
      source: 'web'
    });
  }
  seq++;
  state.joined = true;
}

onAuthStateChanged(auth, async (user) => {
  state.user = user ? { uid: user.uid, email: user.email || '', name: user.displayName || '', photo: user.photoURL || '' } : null;
  writeCache(state.user ? { name: state.user.name, photo: state.user.photo, email: state.user.email } : null);
  if (!busy) await refreshJoined();
  state.ready = true;
  publish();
});

getRedirectResult(auth).catch(() => { /* ignore, handled by auth state */ });

// ---------------------------------------------------------------- nav slot
function avatarHTML(u, size = 'w-9 h-9') {
  const initial = esc(String(u.name || u.email || '?').trim().charAt(0).toUpperCase());
  const img = u.photo
    ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer" class="w-full h-full object-cover" onerror="this.remove()" />`
    : '';
  return `<span class="${size} rounded-full overflow-hidden bg-zinc-900 text-white flex items-center justify-center text-sm font-bold relative shrink-0"><span class="absolute inset-0 flex items-center justify-center">${initial}</span>${img ? `<span class="absolute inset-0">${img}</span>` : ''}</span>`;
}

function renderSlot() {
  const slot = document.getElementById('join-slot');
  if (!slot) return;
  slot.classList.add('relative');

  const cached = readCache();
  const u = state.ready ? state.user : cached;

  if (!state.ready && !cached) {
    slot.innerHTML = '<span class="zj-sk block w-[84px] h-9 rounded-full"></span>';
    return;
  }

  if (!u) {
    slot.innerHTML = `
      <button type="button" id="zj-join-btn" class="btn-primary-black inline-flex items-center gap-2 pl-1.5 pr-4 py-1.5 rounded-full text-xs font-semibold">
        <span class="w-6 h-6 rounded-full bg-white flex items-center justify-center">${GOOGLE_G('w-3.5 h-3.5')}</span>
        <span>Join</span>
      </button>`;
    slot.querySelector('#zj-join-btn').addEventListener('click', openModal);
    return;
  }

  slot.innerHTML = `
    <button type="button" id="zj-avatar-btn" aria-haspopup="true" aria-expanded="${menuOpen}" aria-label="Your profile" class="group inline-flex items-center gap-1 pl-0.5 pr-1.5 py-0.5 rounded-full hover:bg-zinc-100 transition">
      <span class="zj-avatar-ring p-[2px] rounded-full"><span class="block bg-white p-[2px] rounded-full">${avatarHTML(u, 'w-8 h-8')}</span></span>
      <span class="zj-chev text-zinc-500 transition-transform duration-300 ${menuOpen ? 'rotate-180' : ''}">${ic('chevron', 'w-3.5 h-3.5')}</span>
    </button>
    <div id="zj-menu" class="zj-menu ${menuOpen ? 'open' : ''} absolute right-0 top-full mt-3 w-[288px] max-w-[calc(100vw-2rem)] rounded-[26px] z-50 text-left overflow-hidden">
      <div class="relative px-5 pt-6 pb-4 text-center" style="background: radial-gradient(120% 100% at 50% -10%, rgba(25,136,216,0.16), rgba(25,136,216,0) 70%);">
        <span class="zj-avatar-ring inline-block p-[2.5px] rounded-full"><span class="block bg-white p-[2.5px] rounded-full">${avatarHTML(u, 'w-16 h-16')}</span></span>
        <div class="mt-3 font-display font-bold text-[15px] leading-tight text-zinc-950 truncate">${esc(u.name || 'Your profile')}</div>
        <div class="mt-0.5 text-xs text-zinc-500 truncate">${esc(u.email)}</div>
      </div>
      <div class="px-4 pb-3">
        ${state.ready && state.joined
          ? `<div class="flex items-center justify-center gap-2 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-700 text-xs font-semibold py-2">
               <span class="relative flex w-2 h-2"><span class="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping"></span><span class="relative inline-flex w-2 h-2 rounded-full bg-emerald-500"></span></span>
               Subscribed to email updates
             </div>`
          : state.ready
            ? `<button type="button" id="zj-menu-subscribe" class="btn-primary-black w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-bold">${ic('bell', 'w-3.5 h-3.5')}Subscribe to updates</button>`
            : '<span class="zj-sk block h-9 rounded-full"></span>'}
      </div>
      <div class="px-4 pb-4 pt-1 border-t border-zinc-100/80 mt-1">
        <div class="pt-3 space-y-1.5">
          <button type="button" id="zj-logout" class="w-full inline-flex items-center justify-center gap-2 text-[13px] font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-full py-2.5 transition">${ic('logout', 'w-4 h-4')}Log out</button>
          ${state.joined ? `<button type="button" id="zj-unsub" class="w-full text-[11px] font-medium text-zinc-400 hover:text-red-600 rounded-full py-1.5 transition">Unsubscribe from emails</button>` : ''}
        </div>
      </div>
    </div>`;

  slot.querySelector('#zj-avatar-btn').addEventListener('click', (e) => { e.stopPropagation(); setMenu(!menuOpen); });
  const sub = slot.querySelector('#zj-menu-subscribe');
  if (sub) sub.addEventListener('click', async () => { sub.disabled = true; sub.textContent = 'Subscribing...'; try { await subscribe(auth.currentUser); } catch (e) { toast('Could not subscribe. Please try again.'); } publish(); });
  const un = slot.querySelector('#zj-unsub');
  if (un) un.addEventListener('click', async () => {
    if (!confirm('Stop receiving email updates from zentra dev.?')) return;
    try { await deleteDoc(doc(db, 'subscribers', state.user.uid)); seq++; state.joined = false; toast('You have been unsubscribed.'); } catch (e) { toast('Could not unsubscribe. Please try again.'); }
    publish();
  });
  slot.querySelector('#zj-logout').addEventListener('click', async () => { setMenu(false); await new Promise((r) => setTimeout(r, 320)); await signOut(auth); toast('Logged out.'); });
}

function setMenu(open) {
  menuOpen = open;
  const slot = document.getElementById('join-slot');
  const m = slot && slot.querySelector('#zj-menu');
  const b = slot && slot.querySelector('#zj-avatar-btn');
  if (!m || !b) { renderSlot(); return; }
  m.classList.toggle('open', open);
  b.setAttribute('aria-expanded', String(open));
  const chev = b.querySelector('.zj-chev');
  if (chev) chev.classList.toggle('rotate-180', open);
}
document.addEventListener('click', (e) => {
  if (!menuOpen) return;
  const slot = document.getElementById('join-slot');
  if (slot && !slot.contains(e.target)) setMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (menuOpen) setMenu(false);
  closeModal();
});

// ---------------------------------------------------------------- toast
function toast(msg) {
  let t = document.getElementById('zj-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'zj-toast';
    t.className = 'fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] bg-zinc-950 text-white text-xs font-semibold px-4 py-3 rounded-full shadow-lg border border-zinc-800 hidden';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.remove('hidden');
  t.style.animation = 'zjPop 0.3s cubic-bezier(0.16,1,0.3,1)';
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.add('hidden'), 2800);
}

// ---------------------------------------------------------------- modal
let modalEl = null;

function benefit(icon, title, text, delay) {
  return `<div class="zj-row flex items-start gap-3" style="animation-delay:${delay}ms">
    <span class="w-9 h-9 rounded-xl bg-zinc-100 text-zinc-800 flex items-center justify-center shrink-0">${ic(icon, 'w-[18px] h-[18px]')}</span>
    <div><div class="text-sm font-semibold text-zinc-950">${title}</div><div class="text-xs text-zinc-500 leading-relaxed">${text}</div></div>
  </div>`;
}

function modalBody(mode, extra) {
  if (mode === 'success') {
    return `<div class="px-7 py-12 text-center">
      <div class="relative w-20 h-20 mx-auto mb-5"><span class="zj-ring"></span><span class="zj-ring b"></span>
        <span class="relative w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
          <svg class="zj-check w-9 h-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </span></div>
      <h2 class="font-display text-2xl font-extrabold text-zinc-950 tracking-tight mb-1.5">You're in.</h2>
      <p class="text-sm text-zinc-600 leading-relaxed">Updates will be sent to<br><span class="font-semibold text-zinc-900">${esc(extra.email)}</span></p>
    </div>`;
  }
  const u = state.user;
  const cta = u
    ? `<button type="button" id="zj-continue" class="btn-primary-black w-full inline-flex items-center justify-center gap-2.5 py-3.5 rounded-full text-sm font-bold">${ic('bell', 'w-4 h-4')}<span>Subscribe as ${esc(u.name || u.email)}</span></button>`
    : `<button type="button" id="zj-google" class="btn-primary-black w-full inline-flex items-center justify-center gap-3 py-3 rounded-full text-sm font-bold">
         <span class="w-7 h-7 rounded-full bg-white flex items-center justify-center">${GOOGLE_G('w-4 h-4')}</span><span>Join now with Google</span></button>`;
  return `
    <div class="relative px-7 pt-9 pb-6 text-center overflow-hidden" style="background: radial-gradient(120% 90% at 50% 0%, rgba(25,136,216,0.14), rgba(25,136,216,0) 70%);">
      <button type="button" id="zj-close" aria-label="Close" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/80 hover:bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-600 transition">${ic('x', 'w-4 h-4')}</button>
      <div class="relative w-[72px] h-[72px] mx-auto mb-5">
        <span class="zj-ring"></span><span class="zj-ring b"></span>
        <span class="zj-bell relative w-[72px] h-[72px] rounded-[22px] bg-zinc-950 text-white flex items-center justify-center shadow-xl shadow-zinc-950/20">${ic('bell', 'w-8 h-8')}</span>
      </div>
      <h2 class="font-display text-2xl font-extrabold text-zinc-950 tracking-tight mb-2">Be the first to know.</h2>
      <p class="text-sm text-zinc-600 leading-relaxed max-w-sm mx-auto">Get an email when a new app is released, when an app gets an update, and for important news from <span class="font-semibold text-zinc-900">zentra <span class="text-zentraBlue">dev.</span></span></p>
    </div>
    <div class="px-7 pb-7">
      <div class="space-y-4 pb-6 border-b border-zinc-100">
        ${benefit('package', 'New releases', 'Know the moment a new app or project goes live.', 80)}
        ${benefit('refresh', 'Updates', 'Hear about new versions of the apps you use.', 160)}
        ${benefit('sparkles', 'Important news', 'Only things worth your time. No spam.', 240)}
      </div>
      <div class="pt-6">
        ${cta}
        <p id="zj-error" class="hidden mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed"></p>
        <button type="button" id="zj-later" class="w-full mt-2 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-900 transition">Maybe later</button>
        <p class="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 mt-2">${ic('lock', 'w-3 h-3')}We only use your name, email and photo from Google. Leave any time.</p>
      </div>
    </div>`;
}

function errorText(err) {
  const code = (err && err.code) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/unauthorized-domain') return 'This website address is not allowed to sign in yet. (Firebase Console → Authentication → Settings → Authorized domains)';
  if (code === 'auth/operation-not-allowed') return 'Google sign-in is not turned on yet. (Firebase Console → Authentication → Sign-in method → Google)';
  if (code === 'auth/network-request-failed') return 'Network problem. Check your connection and try again.';
  if (code === 'permission-denied' || /permission/i.test((err && err.message) || '')) return 'Signed in, but saving your subscription was blocked. The site owner needs to update the Firestore rules.';
  return 'Something went wrong. Please try again.';
}

function setError(msg) {
  const el = modalEl && modalEl.querySelector('#zj-error');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('hidden', !msg);
}

function setLoading(on, label) {
  const btn = modalEl && (modalEl.querySelector('#zj-google') || modalEl.querySelector('#zj-continue'));
  if (!btn) return;
  if (!btn._html) btn._html = btn.innerHTML;
  btn.disabled = on;
  btn.style.opacity = on ? '0.85' : '';
  btn.innerHTML = on ? `<svg class="zj-spin w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg><span>${esc(label || 'Please wait...')}</span>` : btn._html;
}

async function runJoin(viaGoogle) {
  setError('');
  busy = true;
  try {
    let user = auth.currentUser;
    if (viaGoogle || !user) {
      setLoading(true, 'Opening Google...');
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        const cred = await signInWithPopup(auth, provider);
        user = cred.user;
      } catch (err) {
        if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw err;
      }
    }
    setLoading(true, 'Joining...');
    state.user = { uid: user.uid, email: user.email || '', name: user.displayName || '', photo: user.photoURL || '' };
    writeCache({ name: state.user.name, photo: state.user.photo, email: state.user.email });
    await subscribe(user);
    state.ready = true;
    busy = false;
    publish();
    showSuccess(user.email || '');
  } catch (err) {
    console.warn('Join failed:', err);
    busy = false;
    setLoading(false);
    setError(errorText(err));
    state.ready = true;
    if (auth.currentUser) { await refreshJoined(); }
    publish();
  } finally {
    busy = false;
  }
}

function showSuccess(email) {
  if (!modalEl) return;
  modalEl.querySelector('.zj-card').innerHTML = modalBody('success', { email });
  setTimeout(closeModal, 2400);
}

function openModal() {
  if (state.user && state.joined) { setMenu(true); return; }
  closeModal();
  menuOpen = false;
  modalEl = document.createElement('div');
  modalEl.className = 'zj-overlay fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm overflow-y-auto';
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.innerHTML = `<div class="zj-card bg-white rounded-[28px] w-full max-w-[26rem] shadow-2xl border border-zinc-200 overflow-hidden my-auto">${modalBody('ask')}</div>`;
  document.body.appendChild(modalEl);
  document.body.style.overflow = 'hidden';
  modalEl.addEventListener('mousedown', (e) => { if (e.target === modalEl) closeModal(); });
  modalEl.querySelector('#zj-close').addEventListener('click', closeModal);
  modalEl.querySelector('#zj-later').addEventListener('click', closeModal);
  const g = modalEl.querySelector('#zj-google');
  if (g) g.addEventListener('click', () => runJoin(true));
  const c = modalEl.querySelector('#zj-continue');
  if (c) c.addEventListener('click', () => runJoin(false));
}

function closeModal() {
  if (!modalEl) return;
  const el = modalEl;
  modalEl = null;
  document.body.style.overflow = '';
  el.classList.add('zj-closing');
  setTimeout(() => el.remove(), 260);
}

// ---------------------------------------------------------------- public API
// Sign in with Google WITHOUT subscribing to email updates (used by the Beta program).
async function signInOnly() {
  busy = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    let user;
    try {
      user = (await signInWithPopup(auth, provider)).user;
    } catch (err) {
      if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
        await signInWithRedirect(auth, provider);
        return null;
      }
      throw err;
    }
    state.user = { uid: user.uid, email: user.email || '', name: user.displayName || '', photo: user.photoURL || '' };
    writeCache({ name: state.user.name, photo: state.user.photo, email: state.user.email });
    busy = false;
    await refreshJoined();
    state.ready = true;
    publish();
    return state.user;
  } finally {
    busy = false;
  }
}

window.zentraJoin = {
  signIn: signInOnly,
  errorText,
  db,
  auth,
  open: openModal,
  get state() { return { ...state }; },
  onChange(fn) { listeners.add(fn); fn({ ...state }); return () => listeners.delete(fn); }
};

renderSlot();
