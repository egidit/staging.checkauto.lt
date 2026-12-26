// What follows a visitor from page to page. Without a cookie window the site remembers the language and the town until
// the tab is closed (js/visit.js; the unfinished booking is in booking.browser.mjs), and on a phone one booking button
// and the menu are always at hand.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { base, finish, open, phone, press, root, setLanguage, until } from './site.mjs';

const TRANSLATED = [
  '/',
  '/paslaugos/',
  '/galerija/',
  '/apie/',
  '/duk/',
  '/kontaktai/',
  '/privatumo-politika/',
  '/taisykles-ir-salygos/',
  '/sutarties-atsisakymas/',
  '/vizitas/',
  '/404.html'
];
const PAGES = [...TRANSLATED, '/unsubscribe/'];
const text = value => value.replace(/\s+/g, ' ').trim();
const kept = page => page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookies: document.cookie }));

// ---------- Nothing is asked, and nothing outlives the tab ----------
async function nothingToAsk() {
  const { page, errors, context } = await open('/');
  for (const url of PAGES) {
    await page.goto(base + url);
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.cookie-banner').count(), 0, `${url}: no cookie window`);
    assert.equal(await page.locator('[data-cookie-settings]:visible').count(), 0, `${url}: and no way to its settings`);
    const { local, session, cookies } = await kept(page);
    assert.deepEqual(
      [local, Object.keys(session).filter(key => key !== 'checkauto-visit'), cookies],
      [{}, [], ''],
      `${url}: only the visit's own record`
    );
  }
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- English stays for the visit, also for someone who had agreed to it in the former window ----------
async function language() {
  const { page, errors, context } = await open('/');
  await setLanguage(page, 'en');
  for (const url of TRANSLATED) {
    await page.goto(base + url);
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', `${url} opens in English`);
  }
  const otherTab = await context.newPage();
  await otherTab.route('**/*.supabase.co/**', route => route.fulfill({ contentType: 'application/json', body: '{"slots":[]}' }));
  await otherTab.goto(`${base}/`);
  assert.equal(await otherTab.evaluate(() => document.documentElement.lang), 'lt', 'A new tab is a new visit');
  await page.goto(`${base}/duk/`);
  await setLanguage(page, 'lt');
  assert.deepEqual((await kept(page)).session, { 'checkauto-visit': '{}' }, 'Lithuanian needs no record');
  assert.deepEqual(errors, []);
  await context.close();

  const old = await open('/apie/', {
    before: page =>
      page.addInitScript(() => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(
          'checkauto-cookie-consent',
          JSON.stringify({ version: 'cookies-2026-10-14', preferences: true, savedAt: Date.now(), expiresAt: Date.now() + 864e5 })
        );
        localStorage.setItem('checkauto-lang', 'en');
      })
  });
  assert.equal(await old.page.evaluate(() => document.documentElement.lang), 'en');
  assert.deepEqual((await kept(old.page)).local, {}, 'The former records are gone');
  await old.page.goto(`${base}/duk/`);
  assert.equal(await old.page.evaluate(() => document.documentElement.lang), 'en', 'and the language stays for this visit');
  assert.deepEqual(old.errors, []);
  await old.context.close();
}

// ---------- A town is chosen once ----------
async function town() {
  const { page, errors, context } = await open('/');
  await page.selectOption('[data-price-town]', 'Vilnius');
  await page.goto(`${base}/paslaugos/`);
  assert.deepEqual((await page.locator('.service-option-price').allTextContents()).map(text), ['apie 195 €', 'apie 115 €']);
  assert.equal(await page.inputValue('#town'), 'Vilnius');
  await page.goto(`${base}/kontaktai/`);
  assert.equal(await page.inputValue('#contact-town'), 'Vilnius');
  await page.selectOption('#contact-town', 'Klaipėda');
  await page.goto(`${base}/`);
  assert.equal(await page.inputValue('[data-price-town]'), 'Klaipėda');
  assert.match(text(await page.locator('[data-price-fee]').textContent()), /305/);
  await page.selectOption('[data-price-town]', '');
  await page.goto(`${base}/paslaugos/`);
  assert.equal(await page.inputValue('#town'), '', 'Taking the choice back is remembered too');

  // A booking begun with one town, and another town chosen on the way: the last choice counts.
  await page.goto(`${base}/kontaktai/`);
  await page.selectOption('#contact-town', 'Vilnius');
  await page.locator('[data-value="full_inspection"]').click();
  await page.locator('[data-step="2"].is-settled').waitFor();
  await page.goto(`${base}/`);
  await page.selectOption('[data-price-town]', 'Klaipėda');
  await page.goto(`${base}/kontaktai/`);
  assert.equal(await page.inputValue('#contact-town'), 'Klaipėda');
  assert.match(text(await page.locator('[data-booking-summary]').textContent()), /apie 305 €/);
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- On a phone there is always one way to book on the screen, and never two ----------
async function headerButton() {
  const { page, errors, context } = await open('/', { ...phone, viewport: { width: 390, height: 664 } });
  for (const url of ['/', '/paslaugos/', '/galerija/', '/apie/', '/duk/', '/privatumo-politika/']) {
    await page.goto(base + url);
    await page.waitForTimeout(400);
    const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const places = [0, 1, 2, 3, 4, 5, 6].map(part => Math.round((height * part) / 6));
    // The first screen of the services page fades out while the page scrolls under it.
    if (url === '/paslaugos/') places.push(150, 300, 450, 600, 750, 900, 1050);
    for (const place of places) {
      await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), place);
      await page.waitForTimeout(url === '/paslaugos/' ? 700 : 350);
      const { own, header } = await page.evaluate(() => {
        const shown = element => {
          const box = element.getBoundingClientRect();
          return Math.max(0, Math.min(innerHeight, box.bottom) - Math.max(56, box.top)) / box.height;
        };
        const button = document.querySelector('[data-header-book]');
        return {
          own: Math.max(
            0,
            ...[...document.querySelectorAll('main a[href*="/kontaktai/"]')]
              .filter(link => link.offsetParent && !link.closest('[inert]'))
              .map(shown)
          ),
          header: getComputedStyle(button).visibility === 'visible' && Number(getComputedStyle(button).opacity) > 0.5
        };
      });
      if (own > 0.65) assert.equal(header, false, `${url} at ${place}px: the page's own button is enough`);
      if (own < 0.55) assert.equal(header, true, `${url} at ${place}px: the header offers it`);
    }
  }

  await page.goto(`${base}/kontaktai/`);
  assert.equal(await page.locator('[data-header-book]').count(), 0, 'The booking page does not lead to itself');
  assert.equal(await page.locator('.header-call').getAttribute('href'), 'tel:+37060945238');
  assert.equal(await page.locator('.header-call').isVisible(), true, 'It offers a call instead');
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await page.locator('.header-call').isVisible(), false);
  await page.goto(`${base}/duk/`);
  assert.equal(await page.locator('[data-header-book]').isVisible(), false, 'The desktop menu has its own link');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- The phone menu ----------
async function menu() {
  const { page, errors, context } = await open('/paslaugos/', phone);
  const toggle = page.locator('.nav-toggle');
  await toggle.click();
  await until(page, () => document.body.classList.contains('nav-open'));
  await page.waitForTimeout(400);
  assert.deepEqual((await page.locator('#mobile-nav a:not([data-language-switch])').allInnerTexts()).map(text), [
    'Pradžia',
    'Paslaugos',
    'Galerija',
    'Apie',
    'D.U.K.',
    '+370 609 45 238'
  ]);
  assert.equal(await page.locator('[data-header-book]').isVisible(), true, 'Booking stays at hand above the menu');
  const languages = page.locator('[data-language-switch]');
  assert.equal(text(await languages.innerText()), 'English');
  await press(page, languages, true);
  await until(
    page,
    () => document.documentElement.lang === 'en' && document.querySelector('[data-language-name]').textContent === 'Lietuviškai'
  );
  assert.equal(await page.locator('#mobile-nav a').nth(1).innerText(), 'Services');
  await press(page, languages, true);
  await until(page, () => document.documentElement.lang === 'lt');
  const inside = await page.evaluate(() =>
    [...document.querySelectorAll('#mobile-nav a, #mobile-nav button')].every(item => {
      const box = item.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight && box.height >= 44;
    })
  );
  assert.equal(inside, true, 'All of it is on the screen and easy to hit');
  const reached = [];
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press('Tab');
    reached.push(await page.evaluate(() => document.activeElement.className || document.activeElement.textContent.trim()));
  }
  for (const name of ['logo', 'header-book is-visible', 'nav-toggle', 'nav-mobile-lang'])
    assert.ok(
      reached.some(item => item.includes(name)),
      `${name} is reached with the keyboard: ${reached.join(', ')}`
    );
  assert.equal(new Set(reached).size < reached.length, true, 'and the keyboard stays in the menu');
  await page.locator('.site-header .logo').click();
  await page.waitForURL(`${base}/`);

  // The header stays above an open case, but the menu and a case are never open together.
  await page.goto(`${base}/galerija/`);
  await until(page, () => document.querySelectorAll('.gallery-tile').length > 0);
  await page.waitForTimeout(600);
  await press(page, page.locator('.gallery-tile').first(), true);
  await until(page, () => document.querySelector('.case-modal.is-open'));
  await page.waitForTimeout(700);
  await toggle.click();
  await until(page, () => document.body.classList.contains('nav-open') && !document.querySelector('.case-modal.is-open'));
  await press(page, languages, true);
  await until(page, () => document.documentElement.lang === 'en' && /inspected cars/.test(document.querySelector('h1').textContent));
  await page.keyboard.press('Escape');
  await until(page, () => !document.body.classList.contains('nav-open'));
  assert.equal(new URL(page.url()).hash, '');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- A browser that keeps nothing ----------
async function blocked() {
  const { page, errors, context } = await open('/', {
    before: page =>
      page.addInitScript(() => {
        for (const name of ['getItem', 'setItem', 'removeItem'])
          Storage.prototype[name] = () => {
            throw new DOMException('Blocked', 'SecurityError');
          };
      })
  });
  await page.selectOption('[data-price-town]', 'Vilnius');
  assert.match(text(await page.locator('[data-price-fee]').textContent()), /195/);
  await setLanguage(page, 'en');
  await page.goto(`${base}/kontaktai/`);
  await page.selectOption('#contact-town', 'Kaunas');
  await page.locator('[data-value="full_inspection"]').click();
  await page.locator('[data-step="2"].is-settled').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- One small file that did not arrive does not take the page with it ----------
async function missingFile() {
  const { page, errors, context } = await open('/duk/', { before: page => page.route('**/js/visit.js*', route => route.abort()) });
  await setLanguage(page, 'en');
  await page.goto(`${base}/kontaktai/`);
  await page.selectOption('#contact-town', 'Kaunas');
  await page.locator('[data-value="full_inspection"]').click();
  await page.locator('[data-step="2"].is-settled').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- The privacy policy names every record the code keeps, and the form accepts the texts that are shown ----------
async function policy() {
  const read = file => fs.readFile(path.join(root, file), 'utf8');
  const policies = [await read('privatumo-politika/index.html'), await read('lang/en/privacy.json')];
  const code = (await Promise.all((await fs.readdir(path.join(root, 'js'))).map(file => read(`js/${file}`)))).join('\n');
  const records = new Set([...code.matchAll(/(?:Storage\.\w+Item\(|KEY = )'(checkauto-[\w-]+)'/g)].map(match => match[1]));
  assert.ok(records.size >= 4);
  for (const record of records)
    policies.forEach((policy, index) =>
      assert.ok(policy.includes(`<code>${record}</code>`), `${index ? 'English' : 'Lithuanian'} policy: ${record}`)
    );
  for (const [name, files] of [
    ['PRIVACY', ['privatumo-politika/index.html', 'lang/en/privacy.json']],
    ['TERMS', ['taisykles-ir-salygos/index.html', 'lang/en/terms.json']]
  ]) {
    const version = code.match(new RegExp(`${name}_TEXT_VERSION = '([^']+)'`))[1];
    for (const file of files) assert.ok((await read(file)).includes(version), `${file} is ${version}`);
  }
  // The words that were agreed to are kept as evidence, version by version.
  const kept = JSON.parse(await read('data/legal-consents.json'))[code.match(/EARLY_SERVICE_CONSENT_TEXT_VERSION = '([^']+)'/)[1]];
  assert.ok(
    (await read('kontaktai/index.html')).includes(`>${kept.lt}<`) && (await read('en/booking/index.html')).includes(`>${kept.en}<`),
    'The request to begin within 14 days is written as in data/legal-consents.json'
  );
}

await Promise.all([nothingToAsk(), language(), town(), menu(), blocked(), missingFile(), policy()]);
await headerButton();
await finish(
  'Passed: no cookie window, language and town for the visit, former records removed, header booking button, phone menu, blocked storage, privacy text against the code.'
);
