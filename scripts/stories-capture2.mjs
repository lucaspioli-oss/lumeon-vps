// Captura expandida p/ o vídeo "Organize sua rotina": listas + modais de criação reais.
// Viewport cheio 390×844 @3x (consistente). Conta demo. Rodar:
//   node --env-file=/home/ubuntu/lumeon/.env scripts/stories-capture2.mjs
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

async function mintToken() {
  const secret = process.env.NEXTAUTH_SECRET;
  return encode({ token: { id: USER.id, sub: USER.id, email: USER.email, name: USER.name }, secret, salt: '__Secure-authjs.session-token' });
}

async function fresh(page) {
  await page.goto(`${BASE}/dash`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(2600);
  // fecha banners (comunidade/whatsapp) e modais residuais
  await page.evaluate(() => {
    document.querySelectorAll('button').forEach((b) => {
      const al = (b.getAttribute('aria-label') || '').toLowerCase();
      if (al.includes('close') || al.includes('fechar') || al.includes('dispensar')) b.click();
    });
  });
  await sleep(400);
}

// rola até a seção com o header de texto = label
async function scrollToSection(page, label) {
  return await page.evaluate((label) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    const h = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length <= 3 && e.textContent.trim() === label && vis(e));
    if (!h) return { ok: false };
    h.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -90);
    return { ok: true };
  }, label);
}

// centro do checkbox (botão w-14) do card que contém `name`, em coords de viewport
async function checkboxOf(page, name) {
  return await page.evaluate((name) => {
    const cls = (e) => (e?.className?.toString?.() || '');
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
    let el = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && e.textContent.trim() === name && vis(e));
    let card = el; while (card && !cls(card).includes('overflow-hidden')) card = card.parentElement;
    const btn = card?.querySelector('button[class*="w-14"]') || card?.querySelector('button');
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }, name);
}

// abre modal clicando num botão visível cujo title bate com o regex
async function openModal(page, titleRe) {
  const ok = await page.evaluate((reSrc) => {
    const re = new RegExp(reSrc, 'i');
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; };
    const b = [...document.querySelectorAll('button')].find((b) => re.test(b.getAttribute('title') || b.getAttribute('aria-label') || '') && vis(b));
    if (b) { b.click(); return true; }
    return false;
  }, titleRe.source);
  await sleep(700);
  return ok;
}

// preenche o modal topo (fixed, z>=40) conforme spec
async function fillModal(page, spec) {
  return await page.evaluate((spec) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && e.offsetParent !== null; };
    const cands = [...document.querySelectorAll('div')].filter((e) => {
      const s = getComputedStyle(e);
      return s.position === 'fixed' && parseInt(s.zIndex || '0') >= 40 && e.querySelector('input,textarea') && vis(e);
    });
    const modal = cands[cands.length - 1];
    if (!modal) return { ok: false, reason: 'no-modal' };
    const setVal = (el, val) => {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // clica botões por texto ANTES (ex: tipo Remédio, prioridade)
    if (spec.clickText) for (const txt of spec.clickText) {
      const b = [...modal.querySelectorAll('button')].find((b) => (b.textContent || '').includes(txt));
      if (b) b.click();
    }
    if (spec.text != null) { const t = modal.querySelector('input[type="text"], input:not([type])'); if (t) setVal(t, spec.text); }
    if (spec.number != null) { const n = modal.querySelector('input[type="number"]'); if (n) setVal(n, String(spec.number)); }
    if (spec.date != null) { const d = modal.querySelector('input[type="date"]'); if (d) setVal(d, spec.date); }
    if (spec.time != null) { const tm = modal.querySelector('input[type="time"]'); if (tm) setVal(tm, spec.time); }
    if (spec.icon) { const ic = [...modal.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === spec.icon); if (ic) ic.click(); }
    return { ok: true };
  }, spec);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
  console.log('📸', name);
}

async function main() {
  const token = await mintToken();
  const browser = await puppeteer.launch({
    headless: true, executablePath: '/usr/bin/chromium-browser',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport(VP);
  const cb = { value: token, domain: '.lumeonapp.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
  await page.setCookie({ ...cb, name: '__Secure-authjs.session-token' }, { ...cb, name: 'authjs.session-token' });

  const today = new Date().toISOString().slice(0, 10);

  // ---- BEAT 1: lista de Hábitos + coords do Treinar ----
  try {
    await fresh(page);
    const r = await scrollToSection(page, 'Hábitos');
    await sleep(500);
    await shot(page, 's1-habits');
    meta.habitTreinar = await checkboxOf(page, 'Treinar');
    console.log('  scroll Hábitos', JSON.stringify(r), 'cb', JSON.stringify(meta.habitTreinar));
  } catch (e) { console.log('ERR beat1', e.message); }

  // ---- BEAT 2: modal criar Hábito ----
  try {
    await fresh(page);
    const ok = await openModal(page, /h[áa]bito/);
    await fillModal(page, { text: 'Correr 5km', icon: '🏃' });
    await sleep(500);
    await shot(page, 's2-habit-modal');
    console.log('  habit modal opened:', ok);
  } catch (e) { console.log('ERR beat2', e.message); }

  // ---- BEAT 3: lista de Tarefas + coords da tarefa ----
  try {
    await fresh(page);
    await scrollToSection(page, 'Tarefas');
    await sleep(500);
    await shot(page, 's3-tasks');
    meta.taskReuniao = await checkboxOf(page, 'Reunião com cliente');
    console.log('  cb task', JSON.stringify(meta.taskReuniao));
  } catch (e) { console.log('ERR beat3', e.message); }

  // ---- BEAT 4: modal criar Tarefa ----
  try {
    await fresh(page);
    const ok = await openModal(page, /tarefa/);
    await fillModal(page, { text: 'Reunião com cliente', clickText: ['Alta'], time: '15:00' });
    await sleep(500);
    await shot(page, 's4-task-modal');
    console.log('  task modal opened:', ok);
  } catch (e) { console.log('ERR beat4', e.message); }

  // ---- BEAT 5: lista de Lembretes ----
  try {
    await fresh(page);
    await scrollToSection(page, 'Lembretes');
    await sleep(500);
    await shot(page, 's5-reminders');
  } catch (e) { console.log('ERR beat5', e.message); }

  // ---- BEAT 6: modal criar Lembrete ----
  try {
    await fresh(page);
    const ok = await openModal(page, /lembrete/);
    await fillModal(page, { text: 'Pagar internet', number: 120, date: today });
    await sleep(500);
    await shot(page, 's6-reminder-modal');
    console.log('  reminder modal opened:', ok);
  } catch (e) { console.log('ERR beat6', e.message); }

  // ---- BEAT 7: modal criar Remédio (mesmo modal de hábito) ----
  try {
    await fresh(page);
    const ok = await openModal(page, /h[áa]bito/);
    await fillModal(page, { clickText: ['Remédio'], text: 'Vitamina D', time: '08:00' });
    await sleep(500);
    await shot(page, 's7-med-modal');
    console.log('  med modal opened:', ok);
  } catch (e) { console.log('ERR beat7', e.message); }

  // ---- BEAT 8: remédio na lista (fundo dos hábitos) ----
  try {
    await fresh(page);
    await page.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && e.offsetParent !== null; };
      const el = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div')].find((e) => e.children.length === 0 && e.textContent.trim() === 'Vitamina D' && vis(e));
      if (el) { el.scrollIntoView({ block: 'center' }); }
    });
    await sleep(500);
    await shot(page, 's8-meds');
  } catch (e) { console.log('ERR beat8', e.message); }

  fs.writeFileSync(path.join(OUT, 'meta2.json'), JSON.stringify({ ...meta, vp: VP, today }, null, 2));
  console.log('📝 meta2.json');
  await browser.close();
  console.log('✅ Captura 2 concluída');
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
