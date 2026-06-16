// Captura p/ o vídeo FINANCEIRO: /finance, modal +Despesa preenchido, orçamentos e metas.
// Gentil: loads espaçados 5s. Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture-finance.mjs
import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import fs from 'fs';
import path from 'path';

const OUT = '/home/ubuntu/lumeon-stories/assets4';
const BASE = 'https://lumeonapp.com';
const USER = { id: 'demo-stories-user', email: 'demo-stories@lumeon.app', name: 'Lumeon' };
const VP = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const mint = async () => encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret: process.env.NEXTAUTH_SECRET, salt: '__Secure-authjs.session-token' });
const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); console.log('📸', name); };

async function load(page, url) {
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3400);
  if (/\/login|\/assinatura/.test(page.url())) throw new Error('redirect: ' + page.url());
  await page.evaluate(() => document.querySelectorAll('button').forEach((b) => { const al = (b.getAttribute('aria-label') || '').toLowerCase(); if (al.includes('close') || al.includes('fechar')) b.click(); }));
  await sleep(400);
  if (url.startsWith('/finance')) {
    const prep = await page.evaluate(() => {
      const out = { revealed: false, banner: false };
      // revela valores: botão com ícone eye-off
      const eyeBtn = document.querySelector('svg.lucide-eye-off')?.closest('button');
      if (eyeBtn) { eyeBtn.click(); out.revealed = true; }
      // dispensa banner Open Finance ("Entendi")
      const ent = [...document.querySelectorAll('button')].find((b) => /^entendi!?$/i.test((b.textContent || '').trim()));
      if (ent) { ent.click(); out.banner = true; }
      return out;
    });
    console.log('prep finance:', JSON.stringify(prep));
    await sleep(500);
  }
}

async function main() {
  const token = await mint();
  const browser = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium-browser', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb'] });
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });

  // ---- f1: /finance topo ----
  await load(page, '/finance');
  console.log('URL:', page.url());
  await shot(page, 'f1-finance');
  // f1b: rola até gráfico/gastos por categoria (mesma sessão, sem load extra)
  const scrolled = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    const h = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length <= 4 && /por categoria|categorias|gastos do mês|maiores gastos|despesas por/i.test((e.textContent || '').trim()) && (e.textContent || '').trim().length < 40 && vis(e));
    if (h) { h.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); return 'found'; }
    window.scrollBy(0, 1050); return 'fallback';
  });
  await sleep(900);
  await shot(page, 'f1b-breakdown');
  console.log('breakdown scroll:', scrolled);

  // ---- f2: modal nova despesa ----
  await sleep(5000);
  await load(page, '/finance');
  // 1) clica "+ Adicionar"
  const addClicked = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; };
    const b = [...document.querySelectorAll('button')].find((b) => /adicionar/i.test(b.textContent || '') && vis(b));
    if (b) { b.click(); return true; } return false;
  });
  await sleep(800);
  // 2) se abriu menu/modal com opções, escolhe "Despesa"
  const desp = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && e.offsetParent !== null; };
    const b = [...document.querySelectorAll('button, [role="menuitem"], a')].find((e) => /despesa/i.test(e.textContent || '') && !/receita/i.test(e.textContent || '') && (e.textContent || '').trim().length < 30 && vis(e));
    if (b) { b.click(); return (b.textContent || '').trim(); } return null;
  });
  console.log('add:', addClicked, '| despesa:', JSON.stringify(desp));
  await sleep(900);
  const fillInfo = await page.evaluate(() => {
    const isModal = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && r.height > 80 && s.display !== 'none' && s.visibility !== 'hidden'; };
    const cands = [...document.querySelectorAll('div')].filter((e) => isModal(e) && e.querySelector('input,textarea,select'));
    const modal = cands[cands.length - 1]; if (!modal) return { ok: false };
    const setVal = (el, val) => {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const out = { ok: true, num: false, note: false, select: false };
    const n = modal.querySelector('input[type="number"]'); if (n) { setVal(n, '95.50'); out.num = true; }
    // nota: primeiro input de texto (depois do valor) — placeholder contém "Almoço"/"Ex:"
    const texts = [...modal.querySelectorAll('input[type="text"], input:not([type])')];
    const note = texts.find((t) => /almoç|ex:|nota|pizzaria/i.test(t.placeholder || '')) || texts[0];
    if (note) { setVal(note, 'Mercado da semana'); out.note = true; }
    // categoria: select nativo → opção Alimentação
    const sel = [...modal.querySelectorAll('select')].find((s) => [...s.options].some((o) => /alimenta/i.test(o.textContent || '')));
    if (sel) { const opt = [...sel.options].find((o) => /alimenta/i.test(o.textContent || '')); setVal(sel, opt.value); out.select = 'native'; }
    else {
      // dropdown custom: clica gatilho com "Categoria"/"Selecione"
      const trig = [...modal.querySelectorAll('button')].find((b) => /categoria|selecione/i.test(b.textContent || ''));
      if (trig) { trig.click(); out.select = 'custom-open'; }
    }
    return out;
  });
  console.log('fill:', JSON.stringify(fillInfo));
  if (fillInfo.select === 'custom-open') {
    await sleep(500);
    const picked = await page.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
      const opt = [...document.querySelectorAll('button, [role="option"], li')].find((e) => /alimenta/i.test(e.textContent || '') && vis(e));
      if (opt) { opt.click(); return true; } return false;
    });
    console.log('picked categoria:', picked);
    await sleep(400);
  }
  await sleep(500);
  await shot(page, 'f2-tx-modal');

  // ---- f3: orçamentos ----
  await sleep(5000);
  await load(page, '/finance/orcamentos');
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);
  await shot(page, 'f3-orcamentos');

  // ---- f4: metas ----
  await sleep(5000);
  await load(page, '/finance/metas');
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);
  await shot(page, 'f4-metas');

  await browser.close();
  console.log('✅ captura finanças ok');
}
main().catch((e) => { console.error('FATAL', e); process.exit(1); });
