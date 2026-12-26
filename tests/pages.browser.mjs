// The pages tools/pages.mjs writes: a case's own page, the English addresses, and the gallery before its scripts have
// arrived.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { assertConversation } from './conversation.mjs';
import { base, browser, finish, open, phone, press, root, setLanguage, still, until } from './site.mjs';

const text = value => value.replace(/\s+/g, ' ').trim();
const at = page => {
  const { pathname, search, hash } = new URL(page.url());
  return pathname + search + hash;
};
const cars = [
  ...(await fs.readFile(path.join(root, 'galerija/index.html'), 'utf8')).matchAll(/class="gallery-tile" href="([^"]*)" data-id="(\d+)"/g)
].map(([, address, id]) => ({ address, id: Number(id) }));
const { items } = JSON.parse(await fs.readFile(path.join(root, 'data/gallery.json'), 'utf8'));
const lithuanian = /[ąčęėįšųūž]/i;
const towns = /Klaipėda|Šiauliai|Panevėžys|Marijampolė|Lietuvi\S+/g;

// ---------- A case's own page, as someone from a search engine or a shared link sees it ----------
async function onComputer() {
  const { page, errors, context } = await open('/galerija/volkswagen-passat-2015-2/');
  assert.equal(text(await page.locator('h1').innerText()), 'Volkswagen Passat 2.0 TDI, 2015');
  await until(page, () => document.querySelector('[data-is] .visually-hidden')?.textContent.replace(/\s/g, ' ') === '328 000 km');
  await assertConversation(page, 'main .case-sheet', '.case-sheet-photos', 'Computer: the conversation stands beside the photos');
  assert.equal(text(await page.locator('.nav-desktop [aria-current]').innerText()), 'Galerija');
  const front = () => page.locator('.case-sheet-photos .is-front').getAttribute('data-p');
  assert.equal(await front(), '0');
  await press(page, page.locator('.case-sheet-photos [data-p="2"]'));
  assert.equal(await front(), '2', 'A small photo comes to the front');
  assert.equal(await page.locator('.is-front.is-whole .photo-backdrop').count(), 1, 'and is shown whole');

  // From car to car, and to all of them
  await page.locator('.case-sheet footer a').last().click();
  await page.waitForURL('**/galerija/bmw-5-2015/');
  await page.locator('.case-sheet footer a').first().click();
  await page.waitForURL('**/galerija/volkswagen-passat-2015-2/');
  await page.locator('.case-sheet-all').click();
  await page.waitForURL(`${base}/galerija/`);
  await until(page, () => document.querySelector('.gallery-wall.is-live'));
  assert.equal(await page.locator('.case-modal.is-open').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
}
async function onPhone() {
  const { page, errors, context } = await open('/galerija/volkswagen-passat-2015-2/', phone);
  await still(page, page.locator('main .case-sheet'));
  await assertConversation(page, 'main .case-sheet', '.case-sheet-photos', 'Phone: the conversation stands under the photos');
  const look = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const footer = [...document.querySelectorAll('.case-sheet footer a')].map(link => link.getBoundingClientRect());
    return {
      underHeader: box('main .case-sheet').top >= box('.site-header').bottom,
      fullWidth: box('main .case-sheet').width === innerWidth,
      inReach: footer.every(link => link.height >= 44 && link.left >= 0 && link.right <= innerWidth),
      apart: footer.slice(1).every((link, i) => link.left >= footer[i].right)
    };
  });
  assert.deepEqual(look, { underHeader: true, fullWidth: true, inReach: true, apart: true });
  await page.locator('.case-sheet-photos').evaluate(row => row.scrollTo({ left: row.scrollWidth, behavior: 'instant' }));
  await until(page, () => document.querySelector('.case-sheet-count').textContent === '4 / 4');

  // The words change on the spot, and the address with them; the photos stay.
  const photo = await page
    .locator('[data-p="0"] img')
    .first()
    .evaluateHandle(image => image);
  await setLanguage(page, 'en');
  await until(page, () => /Seller/.test(document.querySelector('.case-chat').textContent));
  assert.equal(at(page), '/en/gallery/volkswagen-passat-2015-2/');
  assert.match(await page.title(), /^Volkswagen Passat .*2015: mileage rolled back by 126,000 km/);
  assert.equal(await photo.evaluate(image => image.isConnected), true, 'The photos are not loaded again');
  assert.ok(!lithuanian.test(await page.locator('main').innerText()), 'No Lithuanian is left');
  assert.deepEqual(
    await page
      .locator('.case-sheet footer a')
      .evaluateAll(links => links.map(link => link.getAttribute('href').startsWith('/en/gallery/'))),
    [true, true, true]
  );
  await page.reload();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', 'Loaded again it is the same page');
  await setLanguage(page, 'lt');
  await until(page, () => /Pardavėjas/.test(document.querySelector('.case-chat').textContent));
  assert.equal(at(page), '/galerija/volkswagen-passat-2015-2/');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Every case, in both languages, on small and large screens ----------
async function everyCase(lang) {
  const { page, errors, context } = await open('/404.html', { reducedMotion: 'reduce' });
  for (const [i, { address, id }] of cars.entries()) {
    const words = items.find(item => item.id === id)[lang];
    const url = lang === 'en' ? address.replace('/galerija/', '/en/gallery/') : address;
    await page.setViewportSize(
      [
        { width: 320, height: 568 },
        { width: 360, height: 740 },
        { width: 375, height: 812 },
        { width: 768, height: 1024 },
        { width: 1280, height: 800 }
      ][i % 5]
    );
    await page.goto(base + url, { waitUntil: 'domcontentloaded' });
    const seen = await page.evaluate(() => ({
      car: document.querySelector('h1').textContent,
      talk: document.querySelector('.case-chat').innerText,
      sideways: document.documentElement.scrollWidth - innerWidth,
      cut: [...document.querySelectorAll('.case-sheet h1, .case-bubble p, .case-sheet footer a')].some(
        part => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline'
      )
    }));
    assert.equal(text(seen.car), text(words.title.replace(', ', ' ')), url);
    for (const part of [words.seller, words.found, words.verdict]) assert.ok(text(seen.talk).includes(text(part)), `${url}: ${part}`);
    assert.deepEqual([seen.sideways, seen.cut], [0, false], `${url}: everything fits`);
    const row = await page.evaluate(() => {
      const card = document.querySelector('main .case-sheet').getBoundingClientRect();
      const links = [...document.querySelectorAll('.case-sheet footer a')].map(link => link.getBoundingClientRect());
      return links.every(
        (link, i) =>
          link.left >= card.left &&
          link.right <= card.right &&
          link.height < 50 &&
          link.width >= 44 &&
          (!i || link.left >= links[i - 1].right)
      );
    });
    assert.ok(row, `${url}: the three links stand in one row at ${page.viewportSize().width}px`);
  }
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- English addresses ----------
async function english() {
  const asked = [];
  const { page, errors, context } = await open('/en/', {
    before: page => page.on('request', request => asked.push(new URL(request.url()).pathname))
  });
  for (const [address, words] of [
    ['/en/', 'The seller knows'],
    ['/en/services/', 'What we check'],
    ['/en/gallery/', 'Of 27 inspected cars'],
    ['/en/about/', 'We advised not to buy'],
    ['/en/faq/', 'How long does the inspection take'],
    ['/en/booking/', 'Book an inspection'],
    ['/en/privacy-policy/', 'Data Controller'],
    ['/en/terms/', 'Service Provider']
  ]) {
    await page.goto(base + address);
    await until(page, words => document.querySelector('main').textContent.replace(/\s+/g, ' ').includes(words), words);
    assert.equal(
      await page.evaluate(() => document.documentElement.lang + document.documentElement.className),
      'en',
      `${address} is English from the start`
    );
    const left = text(await page.locator('body').innerText()).replace(towns, '');
    assert.ok(!lithuanian.test(left), `${address}: Lithuanian is left: ${left.match(/.{0,30}[ąčęėįšųūž].{0,30}/i)}`);
    assert.deepEqual(
      await page.$$eval('a[href^="/"]:not([data-language-switch])', links =>
        links.map(link => link.getAttribute('href')).filter(href => !href.startsWith('/en/'))
      ),
      [],
      `${address}: its links stay in English`
    );
  }
  assert.deepEqual(
    asked.filter(address => address.startsWith('/lang/')),
    [],
    'Nothing has to be fetched for it'
  );
  assert.equal(await page.evaluate(() => sessionStorage.getItem('checkauto-visit') || '{}'), '{}', 'and nothing is remembered');

  // The service and the place on the page stay when the language changes.
  await page.goto(`${base}/en/booking/?service=computer_diagnostics#booking-form`);
  await page.locator('[data-value="computer_diagnostics"][aria-pressed="true"]').waitFor();
  assert.match(await page.locator('[data-contact-form]').innerText(), /Computer diagnostics|OBD computer diagnostics/);
  await setLanguage(page, 'lt');
  assert.equal(at(page), '/kontaktai/?service=computer_diagnostics#booking-form');
  await until(page, () => document.querySelector('h1').textContent === 'Rezervuokite patikrą' && /Rezervuoti|patikr/i.test(document.title));
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- A half-filled booking survives the change of language, also on a page written in English ----------
async function booking() {
  const { page, errors, context } = await open('/en/booking/', phone);
  await page.selectOption('#contact-town', 'other');
  await page.locator('[data-value="full_inspection"]').click();
  await page.evaluate(() => {
    document.querySelector('#contact-vehicle').value = 'Volvo V60, 2019';
    document.querySelector('#contact-name').value = 'Jonas Łukasz';
  });
  await page.locator('.nav-toggle').click();
  await press(page, page.locator('[data-language-switch]'), true);
  await until(page, () => document.documentElement.lang === 'lt' && document.body.classList.contains('nav-open'));
  assert.equal(at(page), '/kontaktai/', 'The language link of the menu changes the page on the spot');
  await page.keyboard.press('Escape');
  assert.deepEqual(
    await page.evaluate(() => [
      document.querySelector('#contact-town').value,
      document.querySelector('#contact-vehicle').value,
      document.querySelector('#contact-name').value,
      document.querySelector('[data-value="full_inspection"]').getAttribute('aria-pressed')
    ]),
    ['other', 'Volvo V60, 2019', 'Jonas Łukasz', 'true']
  );
  assert.match(await page.locator('main').innerText(), /Kada atvykti\?/);
  assert.deepEqual(errors, []);
  await context.close();

  // Without an answer the Lithuanian page itself is opened.
  const lost = await open('/en/faq/', {
    before: page =>
      page.route(
        url => url.pathname === '/duk/',
        (route, request) => (request.resourceType() === 'fetch' ? route.abort() : route.continue())
      )
  });
  await lost.page.evaluate(() => {
    window.checkautoI18n.setLanguage('lt');
  });
  await lost.page.waitForURL(`${base}/duk/`);
  assert.equal(await lost.page.evaluate(() => document.documentElement.lang), 'lt');
  await lost.context.close();
}

// ---------- An address that does not exist ----------
async function nowhere() {
  for (const [url, words, title] of [
    ['/en/gallery/none/', 'Page not found', /404/],
    ['/galerija/nera/', 'Puslapis nerastas', /404/]
  ]) {
    const { page, context } = await open(url);
    await until(page, words => document.querySelector('h1').textContent === words, words);
    assert.match(await page.title(), title);
    assert.equal(at(page), url);
    await context.close();
  }
}

// ---------- Before the scripts, and without them: the same cards in the same places, each a way to its case ----------
async function plainPage() {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 760, height: 900 },
    { width: 768, height: 1024 },
    { width: 1280, height: 800 }
  ]) {
    const places = [];
    for (const javaScriptEnabled of [false, true]) {
      const { page, context } = await open('/galerija/', { viewport, javaScriptEnabled, reducedMotion: 'reduce' });
      if (javaScriptEnabled) await until(page, () => document.querySelector('.gallery-wall.is-live') && document.fonts.status === 'loaded');
      const cards = page.locator('.gallery-tile');
      const boxes = [];
      for (const n of [0, 1, 2, 3, 10, cars.length - 1]) {
        const [card, frame] = [await cards.nth(n).boundingBox(), await cards.nth(n).locator('.photo-frame').boundingBox()];
        boxes.push([card.x, card.y, card.width, card.height, frame.width, frame.height]);
      }
      places.push(boxes);
      if (!javaScriptEnabled) {
        assert.match(text(await cards.nth(1).innerText()), /Tikroji rida 538 000 km/, 'The readings can be read');
        await cards.nth(1).click();
        await page.waitForURL('**/galerija/volkswagen-passat-2016/');
        assert.match(
          text(await page.locator('.case-chat').innerText()),
          /Pardavėjas Nepriekaištingos būklės.* 538 000 km .*Nerekomenduota pirkti/
        );
      }
      await context.close();
    }
    for (const [n, box] of places[0].entries())
      for (const [i, value] of box.entries())
        assert.ok(
          Math.abs(value - places[1][n][i]) < (i === 1 ? 6 : 1.1),
          `${viewport.width}px: card ${n + 1} would jump when the scripts take over (${box} → ${places[1][n]})`
        );
  }
}

await Promise.all([onComputer(), onPhone(), everyCase('lt'), everyCase('en'), english(), booking(), nowhere(), plainPage()]);
assert.ok(browser.isConnected());
await finish(
  `Passed: ${cars.length} cases with their own pages on every screen, English addresses, the language changed on the spot, unknown addresses, the gallery without scripts.`
);
