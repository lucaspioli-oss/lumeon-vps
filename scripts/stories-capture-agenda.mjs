// Captura p/ o vídeo da AGENDA: /agenda (semana), modal Novo Evento, e "Próximos Eventos" no /dash.
// Gentil: 3 loads espaçados. Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture-agenda.mjs
import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import fs from 'fs';
import path from 'path';

const OUT = '/home/ubuntu/lumeon-stories/assets3';
const BASE = 'https://lumeonapp.com';
const USER = { id: 'demo-stories-user', email: 'demo-stories@lumeon.app', name: 'Lumeon' };
const VP = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const mint = async () => encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret: process.env.NEXTAUTH_SECRET, salt: '__Secure-authjs.session-token' });
const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); console.log('📸', name); };

async function load(page, url) {
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3200);
  if (/\/login|\/assinatura/.test(page.url())) throw new Error('redirect: ' + page.url());
  await page.evaluate(() => document.querySelectorAll('button').forEach((b) => { const al = (b.getAttribute('aria-label') || '').toLowerCase(); if (al.includes('close') || al.includes('fechar')) b.click(); }));
  await sleep(400);
}

async function main() {
  const token = await mint();
  const browser = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium-browser', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb'] });
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });

  // ---- a1: /agenda (semana com eventos) ----
  await load(page, '/agenda');
  console.log('URL:', page.url());
  // rola o grid de horas p/ ~09:00 (mostrar os blocos da manhã + 15:00)
  await page.evaluate(() => {
    const scrollables = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 200 && e.clientHeight > 250);
    const grid = scrollables.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
    if (grid) grid.scrollTop = grid.scrollHeight * (8.6 / 24);
    else window.scrollTo(0, document.body.scrollHeight * (8.6 / 24));
  });
  await sleep(600);
  await shot(page, 'a1-agenda');

  // ---- a2: modal Novo Evento (reload p/ não precisar fechar) ----
  await sleep(5000);
  await load(page, '/agenda');
  const opened = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; };
    const b = [...document.querySelectorAll('button')].find((b) => /novo evento/i.test(b.textContent || '') && vis(b));
    if (b) { b.click(); return true; } return false;
  });
  await sleep(800);
  // preenche: título + horários
  await page.evaluate(() => {
    const isModal = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && r.height > 80 && s.display !== 'none' && s.visibility !== 'hidden'; };
    const cands = [...document.querySelectorAll('div')].filter((e) => isModal(e) && e.querySelector('input,textarea'));
    const modal = cands[cands.length - 1]; if (!modal) return;
    const setVal = (el, val) => { const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    const t = modal.querySelector('input[type="text"], input:not([type])'); if (t) setVal(t, 'Jantar em família');
    const times = [...modal.querySelectorAll('input[type="time"]')];
    if (times[0]) setVal(times[0], '20:00');
    if (times[1]) setVal(times[1], '22:00');
    // cor rosa (5º botão de cor, se existir grid de cores redondas)
    const pink = [...modal.querySelectorAll('button')].find((b) => (b.getAttribute('style') || '').toLowerCase().includes('ec4899'));
    if (pink) pink.click();
  });
  await sleep(600);
  await shot(page, 'a2-event-modal');
  console.log('modal opened:', opened);

  // ---- a3: /dash "Próximos Eventos" ----
  await sleep(5000);
  await load(page, '/dash');
  await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    const h = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length <= 3 && /Próximos Eventos/i.test(e.textContent || '') && e.textContent.trim().length < 30 && vis(e));
    if (h) { h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }
  });
  await sleep(700);
  await shot(page, 'a3-upcoming');

  await browser.close();
  console.log('✅ captura agenda ok');
}
main().catch((e) => { console.error('FATAL', e); process.exit(1); });
