// Vercel serverless function: sends an email to zentra dev. subscribers.
// Only the admin (verified through the Firebase ID token) can call it.
//
// Environment variables (Vercel -> Project -> Settings -> Environment Variables):
//   ADMIN_UID          your Firebase Auth UID (same as in admin.html / firestore.rules)
//   GMAIL_USER         the Gmail address that sends the emails        (Gmail option)
//   GMAIL_APP_PASSWORD a 16 character Google "App password"           (Gmail option)
//   RESEND_API_KEY     optional: use Resend instead of Gmail
//   MAIL_FROM          optional: "zentra dev. <updates@yourdomain.com>" (needed for Resend)
//   SITE_URL           optional: https://your-domain (used in the email footer)

const PROJECT_ID = 'zentra-dev-f17b6';
const API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyCgGZNzd80jjn42hPtmMr88ryeGjyHg0Pw';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function json(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function verifyAdmin(idToken) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken })
  });
  if (!r.ok) return null;
  const data = await r.json();
  const u = data.users && data.users[0];
  if (!u || !process.env.ADMIN_UID || u.localId !== process.env.ADMIN_UID) return null;
  return { uid: u.localId, email: u.email || '' };
}

async function listSubscribers(idToken) {
  const out = [];
  let pageToken = '';
  for (let i = 0; i < 20; i++) {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/subscribers?pageSize=300${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${idToken}` } });
    if (!r.ok) throw new Error('Could not read subscribers (' + r.status + '). Check the Firestore rules and ADMIN_UID.');
    const data = await r.json();
    (data.documents || []).forEach((d) => {
      const f = d.fields || {};
      const email = f.email && f.email.stringValue;
      if (email) out.push({ id: d.name.split('/').pop(), email, name: (f.name && f.name.stringValue) || '' });
    });
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return out;
}

async function listBetaMembers(idToken, releaseId) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: 'betaMembers' }],
      where: { fieldFilter: { field: { fieldPath: 'releaseId' }, op: 'EQUAL', value: { stringValue: releaseId } } },
      limit: 500
    } })
  });
  if (!r.ok) throw new Error('Could not read beta testers (' + r.status + '). Publish the Firestore rules and check ADMIN_UID.');
  const rows = await r.json();
  const out = [];
  (rows || []).forEach((row) => {
    const f = row.document && row.document.fields;
    if (!f) return;
    const email = f.email && f.email.stringValue;
    const uid = f.uid && f.uid.stringValue;
    if (email && uid) out.push({ id: uid, email });
  });
  return out;
}

function buildHtml({ message, buttonText, buttonUrl }) {
  const site = process.env.SITE_URL || '';
  const body = esc(message).replace(/\r?\n/g, '<br>');
  const button = buttonText && buttonUrl
    ? `<p style="margin:28px 0 4px"><a href="${esc(buttonUrl)}" style="display:inline-block;background:#121214;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:999px">${esc(buttonText)}</a></p>`
    : '';
  const foot = site
    ? `You are receiving this because you joined updates on <a href="${esc(site)}" style="color:#1988D8">${esc(site.replace(/^https?:\/\//, ''))}</a>. To stop these emails, sign in on the site and choose “Unsubscribe”.`
    : 'You are receiving this because you joined zentra dev. updates. To stop these emails, sign in on the site and choose “Unsubscribe”.';
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;border:1px solid #e4e4e7">
<tr><td style="padding:28px 32px 8px;font-size:20px;font-weight:800;color:#18181b;letter-spacing:-0.5px">zentra <span style="color:#1988D8">dev.</span></td></tr>
<tr><td style="padding:8px 32px 28px;font-size:15px;line-height:1.65;color:#3f3f46">${body}${button}</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #f4f4f5;font-size:11px;line-height:1.6;color:#a1a1aa">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}

async function sendViaResend(list, subject, html, text) {
  const from = process.env.MAIL_FROM;
  if (!from) throw new Error('MAIL_FROM is not set (needed for Resend).');
  let sent = 0, failed = 0;
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100).map((to) => ({ from, to: [to], subject, html, text }));
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(chunk)
    });
    if (r.ok) sent += chunk.length; else failed += chunk.length;
  }
  return { sent, failed };
}

async function sendViaGmail(list, subject, html, text) {
  const user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error('Email is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD (or RESEND_API_KEY) in Vercel.');
  const nodemailer = require('nodemailer');
  const tr = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  const from = process.env.MAIL_FROM || `zentra dev. <${user}>`;
  let sent = 0, failed = 0, lastError = '';
  // one message per 40 people, everyone in BCC so addresses stay private
  for (let i = 0; i < list.length; i += 40) {
    const chunk = list.slice(i, i + 40);
    try {
      await tr.sendMail({ from, to: user, bcc: chunk, subject, html, text });
      sent += chunk.length;
    } catch (e) {
      console.error('send failed', e && e.message);
      lastError = (e && e.message) || 'send failed';
      failed += chunk.length;
    }
  }
  return { sent, failed, error: lastError };
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    // Open /api/send-email in a browser to check the setup (no secrets are shown).
    let nodemailerOk = false;
    try { require.resolve('nodemailer'); nodemailerOk = true; } catch (e) { /* not installed */ }
    return json(res, 200, {
      ok: true,
      adminUidSet: !!process.env.ADMIN_UID,
      gmailUserSet: !!process.env.GMAIL_USER,
      gmailPasswordSet: !!process.env.GMAIL_APP_PASSWORD,
      resendKeySet: !!process.env.RESEND_API_KEY,
      nodemailerInstalled: nodemailerOk,
      node: process.version
    });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  try {
    const auth = String(req.headers.authorization || '');
    const idToken = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!idToken) return json(res, 401, { error: 'Not signed in.' });
    if (!process.env.ADMIN_UID) return json(res, 500, { error: 'ADMIN_UID is not set in Vercel environment variables.' });

    const admin = await verifyAdmin(idToken);
    if (!admin) return json(res, 403, { error: 'This account is not the admin.' });

    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body || '{}');
    if (!body || typeof body !== 'object') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    }
    const subject = String(body.subject || '').trim().slice(0, 150);
    const message = String(body.message || '').trim().slice(0, 5000);
    const buttonText = String(body.buttonText || '').trim().slice(0, 40);
    const buttonUrl = String(body.buttonUrl || '').trim().slice(0, 500);
    if (!subject || !message) return json(res, 400, { error: 'Subject and message are required.' });
    if (buttonUrl && !/^https:\/\//i.test(buttonUrl)) return json(res, 400, { error: 'Button link must start with https://' });

    let recipients;
    if (body.test) {
      if (!admin.email) return json(res, 400, { error: 'Your admin account has no email address.' });
      recipients = [admin.email];
    } else {
      const ids = Array.isArray(body.ids) ? new Set(body.ids.map(String)) : null;
      if (!ids || !ids.size) return json(res, 400, { error: 'Select at least one recipient.' });
      const releaseId = String(body.releaseId || '').slice(0, 80);
      const all = body.source === 'beta' && releaseId ? await listBetaMembers(idToken, releaseId) : await listSubscribers(idToken);
      recipients = all.filter((s) => ids.has(s.id)).map((s) => s.email);
      if (!recipients.length) return json(res, 400, { error: 'No matching recipients found.' });
      if (recipients.length > 200) return json(res, 400, { error: 'Send to at most 200 people at a time.' });
    }

    const html = buildHtml({ message, buttonText, buttonUrl });
    const text = message + (buttonText && buttonUrl ? `\n\n${buttonText}: ${buttonUrl}` : '');
    const result = process.env.RESEND_API_KEY
      ? await sendViaResend(recipients, subject, html, text)
      : await sendViaGmail(recipients, subject, html, text);
    if (!result.sent) return json(res, 502, { error: 'Gmail rejected the email: ' + (result.error || 'unknown error') + ' (check GMAIL_USER and the 16-letter App password, no spaces)', ...result });
    return json(res, 200, { ...result, total: recipients.length, test: !!body.test });
  } catch (e) {
    console.error(e);
    return json(res, 500, { error: e && e.message ? e.message : 'Something went wrong.' });
  }
};
