import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MKT = path.join(__dirname, '..', 'public', 'marketing');

// Captura cada conceito (um unico .slide por arquivo) em PNG.
// Aceita lista de slugs via argv, ou usa o default abaixo.
const slugs = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['ig-appstore-A', 'ig-appstore-B', 'ig-appstore-C'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  headless: true,
  executablePath: '/usr/bin/chromium-browser',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});

for (const slug of slugs) {
  const htmlPath = path.join(MKT, `${slug}.html`);
  if (!fs.existsSync(htmlPath)) {
    console.log(`SKIP ${slug}: arquivo nao encontrado`);
    continue;
  }
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle0', timeout: 30000 });
  await page.evaluateHandle('document.fonts.ready');

  // Snap chromium bloqueia subrecursos file:// — injeta cada imagem como base64
  const srcs = await page.$$eval('img', (els) => [...new Set(els.map((e) => e.getAttribute('src')))]);
  const dataUris = {};
  for (const src of srcs) {
    if (!src) continue;
    const abs = path.resolve(MKT, src);
    if (fs.existsSync(abs)) {
      const mime = src.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png';
      dataUris[src] = `data:${mime};base64,` + fs.readFileSync(abs).toString('base64');
    }
  }
  await page.evaluate((map) => {
    document.querySelectorAll('img').forEach((img) => {
      const s = img.getAttribute('src');
      if (map[s]) img.src = map[s];
    });
  }, dataUris);
  await page.evaluate(() =>
    Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))))
  );
  await sleep(600);

  const el = (await page.$('.slide')) || (await page.$('#post')) || (await page.$('body'));
  const out = path.join(MKT, `${slug}.png`);
  await el.screenshot({ path: out });
  console.log(`Saved ${slug}.png`);
  await page.close();
}

await browser.close();
console.log('Done.');
