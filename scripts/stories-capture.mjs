// Captura a tela REAL de Hábitos (conta demo) no app de produção, em viewport mobile @3x.
// Recorta a seção de hábitos via clip (coords reais dos cards no layout mobile).
// Gera: habits-A.png (antes), habits-toast.png (viewport c/ toast), habits-B.png (depois),
//       habits-full.png (dash inteiro) e meta.json (clip + coords do checkbox p/ o Remotion).
// Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture.mjs
import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import fs from 'fs';
import path from 'path';

const OUT = '/home/ubuntu/lumeon-stories/assets';
const BASE = 'https://lumeonapp.com';
const USER = { id: 'demo-stories-user', email: 'demo-stories@lumeon.app', name: 'Lumeon' };
const VP = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mintToken() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET ausente no env');
  return encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret, salt: '__Secure-authjs.session-token' });
}

async function main() {
  const token = await mintToken();
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: '/usr/bin/chromium-browser',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });

  await page.goto(`${BASE}/dash`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3500);
  console.log('URL:', page.url());
  if (/\/login|\/assinatura|\/bem-vindo/.test(page.url())) {
    await page.screenshot({ path: path.join(OUT, 'debug-redirect.png') });
    throw new Error('Redirecionado — ver debug-redirect.png');
  }

  // fecha banners/modais
  await page.evaluate(() => document.querySelectorAll('button[aria-label*="close" i], button[aria-label*="fechar" i]').forEach((b) => b.click()));
  // dispara lazy-load: rola até o fim e volta
  await page.evaluate(async () => {
    const s = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let y = 0; y <= document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await s(80); }
    window.scrollTo(0, 0); await s(300);
  });
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, 'habits-full.png'), fullPage: true });
  console.log('📸 habits-full.png');

  // Calcula o clip da seção de hábitos (do header "Hábitos" ao fim do último card) — só elementos VISÍVEIS
  const info = await page.evaluate(() => {
    window.scrollTo(0, 0);
    const cls = (e) => (e?.className?.toString?.() || '');
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    const leafWith = (txt) => [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && e.textContent.trim() === txt && vis(e));
    const cardOf = (txt) => { let el = leafWith(txt); while (el && !cls(el).includes('overflow-hidden')) el = el.parentElement; return el && vis(el) ? el : null; };
    const first = cardOf('Treinar');
    const last = cardOf('Comer bem');
    if (!first || !last) return { ok: false, first: !!first, last: !!last };
    const r = (e) => e.getBoundingClientRect();
    const fr = r(first), lr = r(last);
    const header = [...document.querySelectorAll('h1,h2,h3,h4,span,div,p')].find((e) => /^\s*Hábitos\s*$/i.test(e.textContent || '') && e.children.length <= 3 && vis(e) && r(e).top < fr.top);
    const topY = header ? Math.max(0, r(header).top - 12) : Math.max(0, fr.top - 12);
    const minLeft = Math.max(0, Math.min(fr.left, lr.left) - 12);
    const maxRight = Math.min(390, Math.max(fr.right, lr.right) + 12);
    const clip = { x: Math.round(minLeft), y: Math.round(topY), width: Math.round(maxRight - minLeft), height: Math.round(lr.bottom - topY + 12) };
    const btn = first.querySelector('button[class*="w-14"]') || first.querySelector('button');
    const br = btn ? r(btn) : null;
    const checkbox = br ? { x: br.left + br.width / 2 - clip.x, y: br.top + br.height / 2 - clip.y, w: br.width, h: br.height } : null;
    return { ok: !!btn, clip, checkbox, header: !!header };
  });
  console.log('info:', JSON.stringify(info));
  if (!info.ok) throw new Error('não localizei os cards de hábito');

  // Estado A — antes
  await page.screenshot({ path: path.join(OUT, 'habits-A.png'), clip: info.clip, captureBeyondViewport: true });
  console.log('📸 habits-A.png');

  // Marca "Treinar" (só o card visível do mobile)
  const clicked = await page.evaluate(() => {
    const cls = (e) => (e?.className?.toString?.() || '');
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    let el = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && e.textContent.trim() === 'Treinar' && vis(e));
    let card = el; while (card && !cls(card).includes('overflow-hidden')) card = card.parentElement;
    const btn = card?.querySelector('button[class*="w-14"]') || card?.querySelector('button');
    if (btn) { btn.click(); return true; } return false;
  });
  console.log('clicked:', clicked);

  // Toast/confetti (viewport, topo)
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(360);
  await page.screenshot({ path: path.join(OUT, 'habits-toast.png'), fullPage: false });
  console.log('📸 habits-toast.png');

  // Estado B — depois
  await sleep(3200);
  await page.screenshot({ path: path.join(OUT, 'habits-B.png'), clip: info.clip, captureBeyondViewport: true });
  console.log('📸 habits-B.png');

  // Desfaz (idempotência da conta demo)
  await page.evaluate(() => {
    const undo = [...document.querySelectorAll('button')].find((b) => /desfazer/i.test(b.textContent || ''));
    if (undo) undo.click();
  });
  await sleep(800);

  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ ...info, vp: VP, capturedAt: new Date().toISOString() }, null, 2));
  console.log('📝 meta.json');
  await browser.close();
  console.log('✅ Captura concluída');
}

main().catch((e) => { console.error('FATAL:', e); process.exit(1); });
