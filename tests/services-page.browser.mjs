import assert from 'node:assert/strict';
import { assertTranslated, base, browser, desktop, finish, open, phone, press, setLanguage, swipe, until } from './site.mjs';

await assertTranslated('paslaugos/index.html', 'services', ['cases.js', 'case-sheet.js', 'services.js']);
const text = value => value.replace(/\s+/g, ' ').trim();
const ready = page => until(page, () => document.querySelector('.car-view.is-ready'), undefined, 20000);
const intoSteps = page =>
  page.evaluate(() => {
    const view = document.querySelector('.car-view');
    const wide = innerWidth >= 900 || innerWidth / innerHeight > 1.35;
    scrollTo({ top: wide ? (view.clientHeight + 64) * 0.36 : view.clientHeight * 0.4, behavior: 'instant' });
  });
const step = page =>
  page.evaluate(() => [...document.querySelectorAll('.step-list:not([hidden])>li')].findIndex(item => item.classList.contains('is-now')));
const pocketStep = page =>
  page.evaluate(() => [...document.querySelectorAll('.pocket-step')].findIndex(item => item.classList.contains('is-current')));
const reading = page => until(page, () => document.querySelector('.car-reading.is-shown'), undefined, 30000);

// ---------- Desktop: the two services, the steps while scrolling, a finding, both languages ----------
async function onDesktop() {
  const { page, errors, context } = await open('/paslaugos/');
  assert.equal(
    text(await page.locator('.service-options').innerText()),
    'Išsami patikra prieš pirkimą Atsako, ar automobilį verta pirkti. nuo 100 € Kompiuterinė diagnostika Nuskaito valdymo blokų klaidas. nuo 20 €'
  );
  await page.locator('.service-option').nth(1).click();
  assert.equal(await page.locator('[data-book]').innerText(), 'Rezervuoti diagnostiką');
  assert.equal(await page.locator('[data-book]').getAttribute('href'), '/kontaktai/?service=computer_diagnostics#booking-form');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator('.service-option').first().getAttribute('aria-checked'), 'true');
  await ready(page);

  await intoSteps(page);
  await until(page, () => document.querySelector('.step-list li.is-now'));
  assert.equal(await step(page), 0);
  await reading(page);
  assert.equal(await page.locator('.car-reading').innerText(), '0,40 mm');
  const place = await page.evaluate(() => scrollY);
  await press(page, page.locator('.finding-card.is-shown'));
  await until(page, () => document.querySelector('.case-modal.is-open'));
  assert.match(await page.locator('.case-sheet h2').innerText(), /Audi A7/);
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('.case-modal.is-open'));
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - place) < 3, 'Closing a finding keeps the place');

  await setLanguage(page, 'en');
  await until(page, () => document.querySelector('.car-reading').textContent === '0.40 mm');
  await until(page, () => /Filler under the paint/.test(document.querySelector('.finding-card.is-shown')?.textContent));
  assert.equal(text(await page.locator('.step-list:not([hidden])').innerText()).slice(0, 19), '1 Body and interior');
  await press(page, page.locator('.service-switch button').nth(1));
  await until(page, () => document.querySelector('.step-list:not([hidden])').dataset.s === '1');
  assert.equal(await step(page), 0, 'The other service starts at its own first step');
  assert.equal(await page.locator('.steps-note').isVisible(), true);
  assert.equal(await page.locator('[data-book]').textContent(), 'Book diagnostics', 'The first screen follows the choice');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Prices: towns, the map, and prices sent by the booking system ----------
async function prices() {
  const { page, errors, context } = await open('/paslaugos/');
  const sums = async () => (await page.locator('.town-service p').allInnerTexts()).map(text);
  const choices = async () => (await page.locator('.service-option-price').allTextContents()).map(text);
  await until(page, () => document.querySelectorAll('.town-pin').length > 5);
  assert.deepEqual(await sums(), ['nuo 100 €', 'nuo 20 €']);
  await page.selectOption('#town', 'Vilnius');
  await until(page, () => /195/.test(document.querySelector('.town-service p').textContent));
  assert.deepEqual(await sums(), ['apie 195 €', 'apie 115 €']);
  assert.deepEqual(await choices(), ['apie 195 €', 'apie 115 €'], 'The first screen shows the same price');
  assert.equal(
    text(await page.locator('.town-note').innerText()),
    'Su kelione į Vilnių (apie 95 €). Tikslią kainą suderinsime prieš vizitą.'
  );
  await page.locator('.town-pin[data-town="Kaunas"]').click();
  assert.deepEqual(await sums(), ['100 €', '20 €']);
  assert.deepEqual(await choices(), ['100 €', '20 €']);
  assert.equal(await page.locator('#town').inputValue(), 'Kaunas');
  await page.selectOption('#town', 'other');
  assert.deepEqual(await sums(), ['nuo 100 €', 'nuo 20 €']);
  await page.evaluate(() => window.checkautoPricing.update({ full_inspection: 110, computer_diagnostics: 25, travelPerKm: 0.6 }));
  assert.deepEqual(await sums(), ['nuo 110 €', 'nuo 25 €']);
  assert.deepEqual(await choices(), ['nuo 110 €', 'nuo 25 €']);
  await page.selectOption('#town', '');
  assert.match(await page.locator('.town-note').innerText(), /0,60\s€\/km/);
  await setLanguage(page, 'en');
  await until(page, () => /€0\.60\/km/.test(document.querySelector('.town-note').textContent));
  assert.deepEqual(await sums(), ['from €110', 'from €25']);
  assert.match(text(await page.locator('.report-sheet').innerText()), /Sample report Hyundai Tucson .* Engine Thick black sludge/);
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Phone: the steps move on by themselves and follow a finger, one flick leaves them behind ----------
async function onPhone() {
  const { page, errors, context } = await open('/paslaugos/', phone);
  await ready(page);
  const book = await page.locator('[data-book]').boundingBox();
  assert.ok(book.y + book.height < 844, 'The button is on the first screen');
  await intoSteps(page);
  await page.waitForTimeout(500);
  assert.equal(await pocketStep(page), 0);
  const box = await page.locator('.pocket-step.is-current').boundingBox();
  await swipe(page, [300, box.y + 30], [215, box.y + 32]);
  await page.waitForTimeout(500);
  assert.equal(await pocketStep(page), 1, 'Swiping the text');
  await swipe(page, [300, 260], [215, 262]);
  await page.waitForTimeout(500);
  assert.equal(await pocketStep(page), 2, 'Swiping the car');
  await until(page, () => document.querySelectorAll('.pocket-step')[3].classList.contains('is-current'), undefined, 12000);
  const room = await page.evaluate(() => {
    const view = document.querySelector('.car-view').getBoundingClientRect();
    return (
      view.bottom - Math.max(...[...document.querySelectorAll('.pocket-step *')].map(element => element.getBoundingClientRect().bottom))
    );
  });
  assert.ok(room > 24, "The browser's own bar has room below the text");
  await page.evaluate(() => scrollTo({ top: innerHeight * 2, behavior: 'instant' }));
  assert.ok(
    await page.evaluate(() => document.querySelector('.car-stage').getBoundingClientRect().bottom < innerHeight * 0.1),
    'One flick passes the steps'
  );
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Without 3D graphics, and with motion switched off: the same content, standing still ----------
async function without() {
  for (const options of [
    { reducedMotion: 'reduce' },
    {
      before: page =>
        page.addInitScript(() => {
          HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
            apply: (target, canvas, args) => (/webgl/.test(args[0]) ? null : Reflect.apply(target, canvas, args))
          });
        })
    },
    { before: page => page.route('**/car-scene/map.webp', route => route.abort()) }
  ]) {
    const { page, errors, context } = await open('/paslaugos/', options);
    await until(page, () => document.querySelector('.car-stage.is-flat'), undefined, 15000);
    for (const selector of ['.car-intro h1', '.car-still', '.step-list:not([hidden]) .step-fold li', '.report-sheet h3'])
      await page.locator(selector).first().waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }
}

// ---------- The illustration stands where the scene will draw the car, so nothing jumps while it loads ----------
async function loading() {
  const context = await browser.newContext(desktop);
  const page = await context.newPage();
  let release;
  const held = new Promise(resolve => {
    release = resolve;
  });
  await page.route('**/car-scene/roll.webp', async route => {
    await held;
    await route.continue();
  });
  await page.goto(`${base}/paslaugos/`);
  await page.waitForTimeout(900);
  const spot = { x: 640, y: 180, width: 760, height: 620 };
  assert.equal(await page.locator('.car-view.is-ready').count(), 0);
  const still = await page.screenshot({ clip: spot });
  release();
  await ready(page);
  await page.waitForTimeout(1600);
  const scene = await page.screenshot({ clip: spot });
  const differs = await page.evaluate(
    async images => {
      const [a, b] = await Promise.all(
        images.map(async data => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, canvas.width, canvas.height).data;
        })
      );
      let count = 0;
      for (let i = 0; i < a.length; i += 4)
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 90) count++;
      return count / (a.length / 4);
    },
    [still.toString('base64'), scene.toString('base64')]
  );
  assert.ok(differs < 0.01, `The picture and the scene match (${(differs * 100).toFixed(2)} % differ)`);
  await context.close();
}

const parts = { onDesktop, prices, onPhone, without, loading };
const [only] = process.argv.slice(2);
if (only) await parts[only]();
else {
  await Promise.all([prices(), onPhone(), without()]);
  await onDesktop();
  await loading();
}
await finish(
  `Passed: services page${only ? ` (${only})` : ''} — both services, steps by scrolling and swiping, findings, town prices, both languages, no graphics, calm mode, loading.`
);
