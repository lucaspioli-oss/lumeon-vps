// Captura p/ o vídeo REFEIÇÕES: /meals (lista), macros, água (com coords do +500ml), e modal Nova Refeição com IA estimando.
// Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture-meals.mjs
import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import fs from 'fs';
import path from 'path';

const OUT = '/home/ubuntu/lumeon-stories/assets5';
const BASE = 'https://lumeonapp.com';
const USER = { id: 'demo-stories-user', email: 'demo-stories@lumeon.app', name: 'Lumeon' };
const VP = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const meta = {};
const mint = async () => encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret: process.env.NEXTAUTH_SECRET, salt: '__Secure-authjs.session-token' });
const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); console.log('📸', name); };

async function load(page, url) {
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3400);
  if (/\/login|\/assinatura/.test(page.url())) throw new Error('redirect: ' + page.url());
  await page.evaluate(() => document.querySelectorAll('button').forEach((b) => { const al = (b.getAttribute('aria-label') || '').toLowerCase(); if (al.includes('close') || al.includes('fechar')) b.click(); }));
  await sleep(400);
}
async function scrollTo(page, re) {
  return await page.evaluate((reSrc) => {
    const r = new RegExp(reSrc, 'i');
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && e.offsetParent !== null; };
    const h = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length <= 4 && r.test((e.textContent || '').trim()) && (e.textContent || '').trim().length < 40 && vis(e));
    if (h) { h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); return true; }
    return false;
  }, re.source);
}

async function main() {
  const token = await mint();
  const browser = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium-browser', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb'] });
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });

  // ---- sessão 1: lista de refeições ----
  await load(page, '/meals');
  console.log('URL:', page.url());
  await shot(page, 'm1-meals');

  // ---- sessão 2: modal Nova Refeição ----
  await sleep(5000);
  await load(page, '/meals');
  const opened = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; };
    const b = [...document.querySelectorAll('button')].find((b) => /refei[çc][ãa]o/i.test(b.textContent || '') && vis(b));
    if (b) { b.click(); return (b.textContent || '').trim(); } return false;
  });
  console.log('open meal modal:', JSON.stringify(opened));
  await sleep(900);
  // digita a comida no textarea (dispara estimativa IA ~2s)
  const typed = await page.evaluate(() => {
    const isModal = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && r.height > 80 && s.display !== 'none' && s.visibility !== 'hidden'; };
    const modal = [...document.querySelectorAll('div')].filter((e) => isModal(e) && e.querySelector('textarea,input')).pop();
    if (!modal) return false;
    const ta = modal.querySelector('textarea') || modal.querySelector('input[type="text"]');
    if (!ta) return false;
    const proto = ta.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(ta, 'Macarrão à bolonhesa com salada');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  });
  console.log('typed food:', typed);
  await sleep(5500); // espera debounce 2s + resposta IA
  await shot(page, 'm2-meal-modal');

  // ---- sessão 3: água + macros no /dash ----
  await sleep(5000);
  await load(page, '/dash');
  // dispara lazy-load (widgets de baixo só renderizam ao rolar perto)
  await page.evaluate(async () => { const s = (ms) => new Promise((r) => setTimeout(r, ms)); for (let y = 0; y <= document.body.scrollHeight; y += 480) { window.scrollTo(0, y); await s(130); } window.scrollTo(0, 0); await s(300); });
  await sleep(500);
  // macros: rola o card "Macros" pro centro
  const macOk = await page.evaluate(() => {
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && e.offsetParent !== null; };
    const e = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((x) => /^Macros/i.test((x.textContent || '').trim()) && x.getBoundingClientRect().height < 420 && vis(x));
    if (!e) return false; (e.closest('[class*="rounded"]') || e).scrollIntoView({ block: 'center' }); return true;
  });
  await sleep(700); await shot(page, 'm4-macros'); console.log('macros scroll:', macOk);
  // água: rola o botão +500 pro centro
  const watOk = await page.evaluate(() => {
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && e.offsetParent !== null; };
    const btn = [...document.querySelectorAll('button')].find((b) => /500/.test((b.textContent || '')) && (b.textContent || '').length < 14 && vis(b));
    if (!btn) return false; (btn.closest('[class*="rounded"]') || btn).scrollIntoView({ block: 'center' }); return true;
  });
  await sleep(700); await shot(page, 'm3-water'); console.log('water scroll:', watOk);
  meta.water500 = await page.evaluate(() => {
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && e.offsetParent !== null; };
    const btn = [...document.querySelectorAll('button')].find((b) => /500/.test((b.textContent || '')) && (b.textContent || '').length < 14 && vis(b));
    if (!btn) return null; const r = btn.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  });
  console.log('water500 coords:', JSON.stringify(meta.water500));

  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ ...meta, vp: VP }, null, 2));
  await browser.close();
  console.log('✅ captura refeições ok');
}
main().catch((e) => { console.error('FATAL', e); process.exit(1); });
