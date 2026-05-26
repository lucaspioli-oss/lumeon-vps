import puppeteer from 'puppeteer';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML = path.join(__dirname, '..', 'public', 'marketing', 'ig-comunidade.html');
const OUT = path.join(__dirname, '..', 'public', 'marketing', 'ig-comunidade.png');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({
  headless: true,
  executablePath: '/usr/bin/chromium-browser',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-crashpad', '--disable-crash-reporter', '--disable-gpu', '--no-crashpad'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(HTML).href, { waitUntil: 'networkidle0', timeout: 30000 });
await page.evaluateHandle('document.fonts.ready');
await page.evaluate(() => { const t = document.querySelector('.toolbar'); if (t) t.style.display = 'none'; });
await sleep(800);

const el = await page.$('#post');
await el.screenshot({ path: OUT });

await browser.close();
console.log('Saved:', OUT);
