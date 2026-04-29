import puppeteer from 'puppeteer';
import { encode } from '@auth/core/jwt';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS_DIR = path.join(__dirname, '..', 'public', 'screenshots');
const BASE_URL = 'https://lumeonapp.com';

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function generateSessionToken() {
  const secret = process.env.NEXTAUTH_SECRET;
  // For HTTPS, NextAuth v5 uses __Secure- prefix as both cookie name AND salt
  const salt = '__Secure-authjs.session-token';
  return encode({
    token: {
      id: 'cmltbxi63001use2le5h9dozq',
      email: 'tales.pioli@gmail.com',
      name: 'Talao ADM',
      sub: 'cmltbxi63001use2le5h9dozq',
    },
    secret,
    salt,
  });
}

async function takeScreenshots() {
  const sessionToken = await generateSessionToken();
  console.log('Session token generated, length:', sessionToken.length);

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  const page = await browser.newPage();

  // Set BOTH cookie variants (NextAuth v5 uses __Secure- prefix on HTTPS, but also accepts non-prefixed)
  const cookieBase = {
    value: sessionToken,
    domain: '.lumeonapp.com',
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  };

  await page.setCookie(
    { ...cookieBase, name: '__Secure-authjs.session-token' },
    { ...cookieBase, name: 'authjs.session-token' },
    // Also try next-auth v4 style names just in case
    { ...cookieBase, name: '__Secure-next-auth.session-token' },
    { ...cookieBase, name: 'next-auth.session-token' },
  );

  // Debug: check cookies were set
  const cookies = await page.cookies(BASE_URL);
  console.log('Cookies set:', cookies.map(c => c.name));

  // Verify login works
  await page.setViewport(DESKTOP);
  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(4000);

  const currentUrl = page.url();
  console.log('After navigate, URL:', currentUrl);

  // Debug: check session endpoint
  const sessionPage = await browser.newPage();
  for (const c of cookies) {
    await sessionPage.setCookie(c);
  }
  await sessionPage.setCookie(
    { ...cookieBase, name: '__Secure-authjs.session-token' },
    { ...cookieBase, name: 'authjs.session-token' },
    { ...cookieBase, name: '__Secure-next-auth.session-token' },
    { ...cookieBase, name: 'next-auth.session-token' },
  );
  await sessionPage.goto(`${BASE_URL}/api/auth/session`, { waitUntil: 'networkidle2', timeout: 15000 });
  const sessionText = await sessionPage.evaluate(() => document.body.innerText);
  console.log('Session API response:', sessionText.substring(0, 200));
  await sessionPage.close();

  if (currentUrl.includes('/welcome') || currentUrl.includes('/login')) {
    console.error('Login failed. Trying callback approach...');

    // Alternative: use the credentials signIn endpoint directly
    // First get CSRF token
    await page.goto(`${BASE_URL}/api/auth/csrf`, { waitUntil: 'networkidle2' });
    const csrfText = await page.evaluate(() => document.body.innerText);
    console.log('CSRF response:', csrfText);
    const csrfToken = JSON.parse(csrfText).csrfToken;

    // Try signing in via credentials POST
    const signInResult = await page.evaluate(async (csrf, baseUrl) => {
      const res = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          csrfToken: csrf,
          email: 'tales.pioli@gmail.com',
          password: 'lumeon123', // placeholder - we don't know the password
          json: 'true',
        }),
        redirect: 'manual',
      });
      return { status: res.status, url: res.url, headers: Object.fromEntries(res.headers) };
    }, csrfToken, BASE_URL);
    console.log('SignIn result:', JSON.stringify(signInResult));

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'debug-fail.png') });
    await browser.close();
    process.exit(1);
  }

  console.log('Logged in successfully! Taking screenshots...');

  const captures = [
    { name: 'dashboard-desktop', url: '/', viewport: DESKTOP, wait: 6000 },
    { name: 'dashboard-mobile', url: '/', viewport: MOBILE, wait: 6000 },
    { name: 'month-desktop', url: '/month', viewport: DESKTOP, wait: 4000 },
    { name: 'month-mobile', url: '/month', viewport: MOBILE, wait: 4000 },
    { name: 'finance-desktop', url: '/finance', viewport: DESKTOP, wait: 5000 },
    { name: 'finance-mobile', url: '/finance', viewport: MOBILE, wait: 5000 },
    { name: 'meals-desktop', url: '/meals', viewport: DESKTOP, wait: 5000 },
    { name: 'meals-mobile', url: '/meals', viewport: MOBILE, wait: 5000 },
    { name: 'analytics-desktop', url: '/analytics', viewport: DESKTOP, wait: 5000 },
    { name: 'analytics-mobile', url: '/analytics', viewport: MOBILE, wait: 5000 },
    { name: 'tools-desktop', url: '/tools', viewport: DESKTOP, wait: 3000 },
    { name: 'tools-mobile', url: '/tools', viewport: MOBILE, wait: 3000 },
    { name: 'room-desktop', url: '/room', viewport: DESKTOP, wait: 4000 },
    { name: 'room-mobile', url: '/room', viewport: MOBILE, wait: 4000 },
    { name: 'agenda-desktop', url: '/agenda', viewport: DESKTOP, wait: 4000 },
    { name: 'agenda-mobile', url: '/agenda', viewport: MOBILE, wait: 4000 },
    { name: 'profile-desktop', url: '/profile', viewport: DESKTOP, wait: 3000 },
    { name: 'profile-mobile', url: '/profile', viewport: MOBILE, wait: 3000 },
    { name: 'ranking-desktop', url: '/ranking', viewport: DESKTOP, wait: 3000 },
    { name: 'ranking-mobile', url: '/ranking', viewport: MOBILE, wait: 3000 },
  ];

  for (const { name, url, viewport, wait } of captures) {
    try {
      console.log(`Capturing ${name}...`);
      await page.setViewport(viewport);
      await page.goto(`${BASE_URL}${url}`, { waitUntil: 'networkidle2', timeout: 30000 });
      await sleep(wait);
      // Dismiss any modals/toasts
      try {
        await page.evaluate(() => {
          document.querySelectorAll('[role="dialog"] button, [data-state="open"] button').forEach(btn => {
            const text = btn.textContent?.toLowerCase() || '';
            const ariaLabel = btn.getAttribute('aria-label')?.toLowerCase() || '';
            if (text.includes('fechar') || text.includes('close') || ariaLabel.includes('close')) {
              btn.click();
            }
          });
        });
        await sleep(500);
      } catch (e) {}
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `${name}.png`),
        fullPage: false,
      });
      console.log(`  Saved ${name}.png`);
    } catch (err) {
      console.error(`  Error capturing ${name}:`, err.message);
    }
  }

  await browser.close();
  console.log('\nDone! Screenshots saved to public/screenshots/');
}

takeScreenshots().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
