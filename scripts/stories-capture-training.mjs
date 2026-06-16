// Captura p/ o vídeo TREINO: /training (fichas + sessões + progresso/PRs).
// Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture-training.mjs
import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import fs from 'fs';
import path from 'path';
const OUT = '/home/ubuntu/lumeon-stories/assets6';
const BASE = 'https://lumeonapp.com';
const USER = { id: 'demo-stories-user', email: 'demo-stories@lumeon.app', name: 'Lumeon' };
const VP = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const mint = async () => encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret: process.env.NEXTAUTH_SECRET, salt: '__Secure-authjs.session-token' });
const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); console.log('📸', name); };
async function load(page, url) {
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3600);
  if (/\/login|\/assinatura/.test(page.url())) throw new Error('redirect: ' + page.url());
  await page.evaluate(() => document.querySelectorAll('button').forEach((b) => { const al = (b.getAttribute('aria-label') || '').toLowerCase(); if (al.includes('close') || al.includes('fechar')) b.click(); }));
  await sleep(400);
}
async function scrollText(page, txt) {
  return page.evaluate((txt) => {
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && e.offsetParent !== null; };
    const els = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].filter((e) => vis(e) && new RegExp(txt, 'i').test((e.textContent || '').trim()) && (e.textContent || '').trim().length < 40);
    els.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width * ra.height - rb.width * rb.height; });
    if (!els[0]) return false; (els[0].closest('[class*="rounded"]') || els[0]).scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); return true;
  }, txt);
}
async function main() {
  const token = await mint();
  const browser = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium-browser', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb'] });
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });

  await load(page, '/training');
  console.log('URL:', page.url());
  // lazy-load scroll-through
  await page.evaluate(async () => { const s = (ms) => new Promise((r) => setTimeout(r, ms)); for (let y = 0; y <= document.body.scrollHeight; y += 460) { window.scrollTo(0, y); await s(120); } window.scrollTo(0, 0); await s(300); });
  await sleep(500);
  await shot(page, 't1-training');
  // progresso / recordes
  const p1 = await scrollText(page, 'Recorde|PR|Progresso|Volume|Evolu');
  await sleep(700); await shot(page, 't2-progress'); console.log('progress scroll:', p1);
  // sessões / histórico
  const p2 = await scrollText(page, 'Hist[óo]rico|Sess|[ÚU]ltimos treinos|treinos');
  await sleep(700); await shot(page, 't3-history'); console.log('history scroll:', p2);

  await browser.close();
  console.log('✅ captura treino ok');
}
main().catch((e) => { console.error('FATAL', e); process.exit(1); });
