// Shared by the browser tests of several pages: a local copy of the site and a browser.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.CHECKAUTO_PLAYWRIGHT_MODULE || 'playwright');
export const root = fileURLToPath(new URL('../', import.meta.url));
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

const server = http.createServer(async (req, res) => {
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const filename = path.resolve(root, `.${pathname}`);
    if (!filename.startsWith(root)) throw new Error('Outside root');
    const data = await fs.readFile(filename);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(filename)] || 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html' }).end(await fs.readFile(path.join(root, '404.html')));
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
export const base = `http://127.0.0.1:${server.address().port}`;

// Software graphics, so that the services page's car scene also runs where there is no graphics card.
export const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
export const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
export const desktop = { viewport: { width: 1440, height: 900 } };

// data: a function that changes the published cases before the page gets them.
export async function open(url, { data, before, ...options } = {}) {
  const context = await browser.newContext({ ...desktop, ...options });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => response.status() > 399 && errors.push(`${response.status()} ${response.url()}`));
  if (data) {
    const gallery = JSON.parse(await fs.readFile(path.join(root, 'data/gallery.json'), 'utf8'));
    await page.route('**/data/gallery.json*', route =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data(gallery)) })
    );
  }
  // The homepage and the booking form ask for free times; nothing reaches the real booking system.
  await page.route('**/*.supabase.co/**', route =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      contentType: 'application/json',
      body: '{"slots":[]}'
    })
  );
  if (before) await before(page);
  await page.goto(base + url);
  return { context, page, errors };
}

// Waits until something is true in the page.
export const until = (page, fn, arg, timeout = 9000) => page.waitForFunction(fn, arg, { timeout });
export const setLanguage = async (page, lang) => {
  await page.evaluate(lang => window.checkautoI18n.setLanguage(lang), lang);
  await until(page, lang => document.documentElement.lang === lang, lang);
};

// The place of something once it stands still, counted in drawn frames, because a busy computer draws few of them.
export async function still(page, locator) {
  let box = await locator.boundingBox();
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(60);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const next = await locator.boundingBox();
    const isStill = box && next && Math.abs(box.x - next.x) + Math.abs(box.y - next.y) < 0.5;
    box = next;
    if (isStill) break;
  }
  return box;
}

// Clicks a place on the screen once it stands still, as a hand would, without scrolling the page first.
export async function press(page, locator, touch) {
  const box = await still(page, locator);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

// Drags a finger across the screen.
export async function swipe(page, from, to) {
  const client = await page.context().newCDPSession(page);
  const send = (type, x, y) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', ...from);
  for (let i = 1; i <= 5; i++) await send('touchMove', from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5);
  await send('touchEnd');
  await client.detach();
}

// Every text the page and its scripts ask for exists in English.
export async function assertTranslated(html, chunk, scripts) {
  const english = {};
  for (const name of ['common', chunk])
    Object.assign(english, JSON.parse(await fs.readFile(path.join(root, 'lang/en', `${name}.json`), 'utf8')));
  const has = key => typeof key.split('.').reduce((value, part) => value && value[part], english) === 'string';
  const keys = new Set(
    [...(await fs.readFile(path.join(root, html), 'utf8')).matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map(match => match[1])
  );
  for (const script of scripts) {
    const code = await fs.readFile(path.join(root, 'js', script), 'utf8');
    for (const [, key] of code.matchAll(/\b(?:t|say)\(\s*'([a-z][\w.]+)'/g))
      if (key.startsWith(`${chunk}.`) || !/^(gallery|services)\./.test(key)) keys.add(key); // js/cases.js also draws the gallery's cards and the services' report
    for (const [, key] of code.matchAll(/\[\s*'((?:about|services)\.[\w.]+)',/g)) keys.add(key);
  }
  const missing = [...keys].filter(key => !has(key) && !(has(`${key}_one`) && has(`${key}_other`)));
  assert.deepEqual(missing, [], `${html}: every text has an English translation`);
  return keys.size;
}

export async function finish(message) {
  await browser.close();
  server.close();
  console.log(message);
}
