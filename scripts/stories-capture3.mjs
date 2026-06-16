// Captura v3 — UMA única sessão/load (gentil com o servidor). Abre/fecha modais in-page.
// Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture3.mjs
import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import fs from 'fs';
import path from 'path';

const OUT = '/home/ubuntu/lumeon-stories/assets2';
const BASE = 'https://lumeonapp.com';
const USER = { id: 'demo-stories-user', email: 'demo-stories@lumeon.app', name: 'Lumeon' };
const VP = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const meta = {};

const mint = async () => encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret: process.env.NEXTAUTH_SECRET, salt: '__Secure-authjs.session-token' });

async function scrollToSection(page, label, offset = 90) {
  return await page.evaluate((label, offset) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    const h = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length <= 3 && e.textContent.trim() === label && vis(e));
    if (!h) return false;
    h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -offset); return true;
  }, label, offset);
}

async function checkboxOf(page, name) {
  return await page.evaluate((name) => {
    const cls = (e) => (e?.className?.toString?.() || '');
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    let el = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && e.textContent.trim() === name && vis(e));
    let card = el; while (card && !cls(card).includes('overflow-hidden')) card = card.parentElement;
    const btn = card?.querySelector('button[class*="w-14"]') || card?.querySelector('button');
    if (!btn) return null; const r = btn.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }, name);
}

async function openSectionModal(page, label, titleReSrc) {
  await scrollToSection(page, label);
  await sleep(500);
  const how = await page.evaluate((label, reSrc) => {
    const re = new RegExp(reSrc, 'i');
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; };
    let b = [...document.querySelectorAll('button')].find((b) => { const t = b.getAttribute('title') || b.getAttribute('aria-label') || ''; return re.test(t) && !/gerenciar|ver todos|todos/i.test(t) && vis(b); });
    if (b) { b.click(); return 'title'; }
    const header = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length <= 3 && e.textContent.trim() === label && vis(e));
    if (!header) return false;
    const hr = header.getBoundingClientRect();
    const btns = [...document.querySelectorAll('button')].filter(vis).filter((b) => {
      const r = b.getBoundingClientRect();
      return Math.abs(r.top - hr.top) < 46 && r.left > hr.left && (b.textContent || '').trim().length === 0 && b.querySelector('svg');
    }).sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
    if (btns[0]) { btns[0].click(); return 'plus'; }
    return false;
  }, label, titleReSrc);
  await sleep(800);
  return how;
}

async function fillModal(page, spec) {
  return await page.evaluate((spec) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && e.offsetParent !== null; };
    const cands = [...document.querySelectorAll('div')].filter((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && e.querySelector('input,textarea') && r.height > 80 && s.display !== 'none' && s.visibility !== 'hidden'; });
    const modal = cands[cands.length - 1];
    if (!modal) return { ok: false };
    const setVal = (el, val) => { const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    if (spec.clickText) for (const txt of spec.clickText) { const b = [...modal.querySelectorAll('button')].find((b) => (b.textContent || '').includes(txt)); if (b) b.click(); }
    if (spec.text != null) { const t = modal.querySelector('input[type="text"], input:not([type])'); if (t) setVal(t, spec.text); }
    if (spec.number != null) { const n = modal.querySelector('input[type="number"]'); if (n) setVal(n, String(spec.number)); }
    if (spec.date != null) { const d = modal.querySelector('input[type="date"]'); if (d) setVal(d, spec.date); }
    if (spec.time != null) { const tm = modal.querySelector('input[type="time"]'); if (tm) setVal(tm, spec.time); }
    if (spec.icon) { const ic = [...modal.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === spec.icon); if (ic) ic.click(); }
    return { ok: true };
  }, spec);
}

async function closeModal(page) {
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const visBtn = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && e.offsetParent !== null; };
      const isModal = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && r.height > 80 && s.display !== 'none' && s.visibility !== 'hidden'; };
      const cands = [...document.querySelectorAll('div')].filter((e) => isModal(e) && e.querySelector('button'));
      const modal = cands[cands.length - 1]; if (!modal) return;
      // guard de descartar alterações?
      const discard = [...modal.querySelectorAll('button')].find((b) => /descartar|sair sem salvar|sim, sair/i.test(b.textContent || ''));
      if (discard) { discard.click(); return; }
      let x = modal.querySelector('svg.lucide-x')?.closest('button');
      if (!x) x = [...modal.querySelectorAll('button')].find((b) => /close|fechar/i.test(b.getAttribute('aria-label') || ''));
      if (!x) { const bs = [...modal.querySelectorAll('button')].filter(visBtn).sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.top - rb.top || rb.right - ra.right; }); x = bs[0]; }
      if (x) x.click();
    });
    await sleep(420);
    await page.keyboard.press('Escape').catch(() => {});
    await sleep(330);
    const stillOpen = await page.evaluate(() => { const isModal = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && r.height > 80 && s.display !== 'none' && s.visibility !== 'hidden'; }; return [...document.querySelectorAll('div')].some((e) => isModal(e) && e.querySelector('input,textarea')); });
    if (!stillOpen) return true;
  }
  return false;
}

const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); console.log('📸', name); };

async function main() {
  const token = await mint();
  const browser = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium-browser', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb', '--lang=pt-BR'] });
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'pt-BR,pt;q=0.9' });
  await page.emulateTimezone('America/Sao_Paulo').catch(() => {});
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });
  const today = new Date().toISOString().slice(0, 10);

  async function load() {
    await page.goto(`${BASE}/dash`, { waitUntil: 'networkidle2', timeout: 45000 });
    await sleep(3500);
    if (/\/login|\/assinatura/.test(page.url())) throw new Error('redirect: ' + page.url());
    await page.evaluate(() => document.querySelectorAll('button').forEach((b) => { const al = (b.getAttribute('aria-label') || '').toLowerCase(); if (al.includes('close') || al.includes('fechar')) b.click(); }));
    await sleep(400);
  }

  // ===== Sessão de LISTAS (1 load, sem modais) =====
  await load();
  console.log('URL:', page.url());
  await scrollToSection(page, 'Hábitos'); await sleep(700); await shot(page, 's1-habits');
  meta.habitTreinar = await checkboxOf(page, 'Treinar'); console.log('cb Treinar', JSON.stringify(meta.habitTreinar));
  await scrollToSection(page, 'Tarefas'); await sleep(700); await shot(page, 's3-tasks');
  meta.taskReuniao = await checkboxOf(page, 'Reunião com cliente'); console.log('cb task', JSON.stringify(meta.taskReuniao));
  await scrollToSection(page, 'Lembretes'); await sleep(700); await shot(page, 's5-reminders');
  await page.evaluate(() => { const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; }; const el = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && e.textContent.trim() === 'Vitamina D' && vis(e)); if (el) el.scrollIntoView({ block: 'center' }); });
  await sleep(700); await shot(page, 's8-meds');

  // ===== MODAIS (1 reload por modal, espaçado — sem precisar fechar) =====
  const MODALS = [
    { name: 's2-habit-modal', section: 'Hábitos', re: 'novo h[áa]bito', spec: { text: 'Correr 5km', icon: '🏃' } },
    { name: 's4-task-modal', section: 'Tarefas', re: 'nova tarefa', spec: { text: 'Reunião com cliente', clickText: ['Alta'], time: '15:00' } },
    { name: 's6-reminder-modal', section: 'Lembretes', re: 'lembrete', spec: { text: 'Pagar internet', number: 120, date: today } },
    { name: 's7-med-modal', section: 'Hábitos', re: 'novo h[áa]bito', spec: { clickText: ['Remédio'], text: 'Vitamina D', time: '08:00' } },
  ];
  for (const m of MODALS) {
    await sleep(5000); // gap gentil entre reloads (memória)
    await load();
    const how = await openSectionModal(page, m.section, m.re);
    await fillModal(page, m.spec);
    await sleep(700);
    await shot(page, m.name);
    console.log(m.name, 'open=', how);
  }

  fs.writeFileSync(path.join(OUT, 'meta2.json'), JSON.stringify({ ...meta, vp: VP, today }, null, 2));
  console.log('📝 meta2.json'); await browser.close(); console.log('✅ v3 ok');
}
main().catch((e) => { console.error('FATAL', e); process.exit(1); });
