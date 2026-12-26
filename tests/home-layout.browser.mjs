import assert from 'node:assert/strict';
import { assertConversation } from './conversation.mjs';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.CHECKAUTO_PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = http.createServer(async (req, res) => {
  try {
    let pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname.endsWith('/')) pathname += 'index.html';
    const filename = path.resolve(root, `.${pathname}`);
    if (!filename.startsWith(root)) throw new Error('Outside root');
    const data = await fs.readFile(filename);
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
const base = `http://127.0.0.1:${server.address().port}`;

const text = value => value.replace(/\s+/g, ' ').trim();

async function translationKeys() {
  const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  const keys = new Set([...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map(match => match[1]));
  const english = {};
  for (const chunk of ['common', 'home'])
    Object.assign(english, JSON.parse(await fs.readFile(path.join(root, 'lang/en', `${chunk}.json`), 'utf8')));
  const resolve = key => key.split('.').reduce((value, part) => value && value[part], english);
  return [...keys].filter(key => typeof resolve(key) !== 'string');
}

// A fake booking system: the page asks it for the nearest free time, and nothing reaches the real one. times: a list of
// start times, "error" or "offline".
async function fakeTimes(page, times = []) {
  await page.route('**/*.supabase.co/**', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (times === 'offline') return route.abort();
    if (times === 'error') return route.fulfill({ status: 500, headers, body: '{}' });
    const slots = times.map((start, index) => ({
      slot_id: String(index),
      service_code: 'full_inspection',
      start_at: start,
      end_at: start
    }));
    return route.fulfill({ headers, contentType: 'application/json', body: JSON.stringify({ slots }) });
  });
}

async function openHome({ times, now, ...options } = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await fakeTimes(page, times);
  if (now) await page.clock.setFixedTime(new Date(now));
  await page.goto(`${base}/`);
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors };
}

try {
  assert.deepEqual(await translationKeys(), [], 'Every homepage key has an English translation');

  const { context, page, errors } = await openHome();

  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1440, 900],
    [2560, 1250]
  ]) {
    await page.setViewportSize({ width, height });
    for (const lang of ['lt', 'en']) {
      await page.evaluate(lang => window.checkautoI18n.setLanguage(lang), lang);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const layout = await page.evaluate(() => {
        const stage = document.querySelector('.home-scope-stage').getBoundingClientRect();
        const copy = document.querySelector('.home-hero-copy').getBoundingClientRect();
        const art = document.querySelector('[data-hero-art]').getBoundingClientRect();
        const card = document.querySelector('[data-evidence]').getBoundingClientRect();
        const leader = document.querySelector('[data-leader]');
        return {
          heroCopyCentre: (copy.top + copy.bottom) / 2,
          heroArtCentre: (art.top + art.bottom) / 2,
          heroGapBelow: art.bottom - copy.bottom,
          cardTop: card.top - art.top,
          leaderShown: leader.classList.contains('is-ready'),
          leaderDotY: Number(leader.querySelector('circle').getAttribute('cy')),
          leaderEndY: Number(leader.querySelector('path').getAttribute('d').split('V').pop()),
          artWidth: document.querySelector('.home-hero-illustration img').getBoundingClientRect().width,
          overflow: document.documentElement.scrollWidth > innerWidth,
          titleBottom: document.querySelector('#home-title').getBoundingClientRect().bottom,
          ctaBottom: document.querySelector('.home-hero-actions .btn-primary').getBoundingClientRect().bottom,
          evidenceBottom: document.querySelector('[data-evidence]').getBoundingClientRect().bottom,
          spotsOnImage: (() => {
            const image = document.querySelector('.home-scope-stage img').getBoundingClientRect();
            return [...document.querySelectorAll('.home-scope-stage > .home-spot')].every(spot => {
              const box = spot.getBoundingClientRect();
              const x = ((box.left + box.width / 2 - image.left) / image.width) * 100;
              const y = ((box.top + box.height / 2 - image.top) / image.height) * 100;
              return (
                Math.abs(x - parseFloat(spot.style.getPropertyValue('--x'))) < 0.5 &&
                Math.abs(y - parseFloat(spot.style.getPropertyValue('--y'))) < 0.5
              );
            });
          })(),
          spotsInside: [...document.querySelectorAll('.home-scope-stage > .home-spot')].every(spot => {
            const box = spot.getBoundingClientRect();
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            return x >= stage.left && x <= stage.right && y >= stage.top && y <= stage.bottom;
          })
        };
      });
      const label = `${width}px/${lang}`;
      assert.equal(layout.overflow, false, `${label}: horizontal overflow`);
      assert.ok(layout.spotsInside, `${label}: hotspots outside the illustration`);
      assert.ok(layout.spotsOnImage, `${label}: hotspots drift from their place on the illustration`);
      if (width !== 768) assert.ok(layout.titleBottom <= height, `${label}: headline below the first viewport`);
      if (width !== 768) assert.ok(layout.ctaBottom <= height * 0.75, `${label}: booking button below the first viewport`);
      if (width >= 1000) {
        assert.ok(layout.artWidth <= 700, `${label}: the hero illustration outgrows its laptop size (${Math.round(layout.artWidth)}px)`);
        assert.ok(layout.evidenceBottom <= height, `${label}: odometer card below the first viewport`);
        assert.ok(Math.abs(layout.heroCopyCentre - layout.heroArtCentre) <= 40, `${label}: hero text not centred against the illustration`);
        assert.ok(layout.heroGapBelow <= 160, `${label}: large empty space under the hero text`);
        assert.ok(layout.leaderShown, `${label}: connector line hidden`);
        assert.ok(layout.cardTop - layout.leaderDotY >= 24, `${label}: odometer card covers the connector start`);
        assert.ok(Math.abs(layout.leaderEndY - layout.cardTop) < 1, `${label}: connector line does not reach the card`);
      }
    }
  }

  await page.evaluate(() => window.checkautoI18n.setLanguage('lt'));
  await page.locator('[data-case="3"]').click();
  assert.equal(await page.locator('[data-case="3"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-case="9"]').getAttribute('aria-pressed'), 'false');
  assert.equal(text(await page.locator('[data-odo="shown"] .visually-hidden').textContent()), '215 000 km');
  assert.equal(text(await page.locator('[data-odo="actual"] .visually-hidden').textContent()), '319 000 km');
  assert.equal(text(await page.locator('[data-case="3"]').textContent()), 'Atsukta 104 000', 'The chosen car says what its number is');
  assert.equal(text(await page.locator('[data-case="9"]').textContent()), '+126 000');
  assert.equal(await page.locator('[data-evidence-case="3"]').isVisible(), true);
  assert.equal(await page.locator('[data-evidence-case="9"]').isHidden(), true);

  await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
  assert.equal(text(await page.locator('[data-case="3"]').textContent()), 'Hidden 104,000');
  assert.equal(text(await page.locator('[data-case="12"]').textContent()), '+38,000');

  const caseMedia = await page.$$eval('.home-case:not(.home-case--phone) [data-case-image]', items =>
    items.map(item => {
      const box = item.getBoundingClientRect();
      return Math.round((box.width / box.height) * 100) / 100;
    })
  );
  assert.deepEqual(caseMedia, [1.6, 1.6], 'Case photos use the gallery 8:5 frame');
  assert.equal(
    await page.locator('.home-case--phone:visible, [data-cases-nav]:visible').count(),
    0,
    'The extra cases and swipe controls are for phones only'
  );
  for (const card of [1, 2])
    await assertConversation(
      page,
      `.home-case:nth-child(${card})`,
      '.case-media',
      `Desktop: the conversation of card ${card} stands beside its photo`
    );
  const size = page.viewportSize();
  for (const width of [960, 1000]) {
    await page.setViewportSize({ width, height: 800 });
    const spare = await page.$$eval('.home-case:not(.home-case--phone)', cards =>
      cards.map(card => Math.round(card.offsetHeight - card.querySelector('.case-media').offsetHeight))
    );
    assert.deepEqual(spare, [16, 16], `${width}px: the photo fills its side of the card, however long the conversation is`);
  }
  await page.setViewportSize(size);
  const cardLinks = await page.$$eval('.home-case', cards =>
    cards.map(card => ({
      href: card.querySelector('.home-case-open').getAttribute('href'),
      car: card.querySelector('.home-case-open').getAttribute('aria-label').split(': ')[1]
    }))
  );
  const published = JSON.parse(await fs.readFile(path.join(root, 'data/gallery.json'), 'utf8')).items;
  const pages = new Map(
    [
      ...(await fs.readFile(path.join(root, 'en/gallery/index.html'), 'utf8')).matchAll(
        /class="gallery-tile" href="([^"]*)" data-id="(\d+)"/g
      )
    ].map(([, href, id]) => [href, Number(id)])
  );
  for (const { href, car } of cardLinks) {
    const item = published.find(item => item.id === pages.get(href));
    assert.ok(item, `${href} is the page of a published case`);
    assert.equal(item.en.title.split(' ')[0], car.split(' ')[0], `${href} is the car on the card`);
  }
  await page.locator('[data-case-image]').first().scrollIntoViewIfNeeded();
  await page.locator('[data-case-image]').first().click({ force: true });
  await page.waitForURL(`**${cardLinks[0].href}`);
  await page.locator('.case-modal.is-open').waitFor();
  assert.ok((await page.locator('.gallery-tile').count()) > 20, 'It opens in the gallery, among the others');
  await page.goto(`${base}/`);
  await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
  await page.waitForFunction(() => document.documentElement.lang === 'en' && !document.documentElement.classList.contains('i18n-loading'));

  const tip = id => page.locator(`#home-scope-tip-${id}`);
  await page.locator('#home-spot-electronics').hover();
  assert.equal(await tip('electronics').isVisible(), true, 'Hovering a hotspot opens its popover');
  assert.equal(await page.locator('#home-spot-electronics').getAttribute('aria-expanded'), 'true');
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  assert.equal(await tip('electronics').isHidden(), true, 'Moving the mouse away closes the popover');
  await page.locator('#home-spot-drive').click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  assert.equal(await tip('drive').isVisible(), true, 'A click keeps the popover open');
  await page.keyboard.press('Escape');
  assert.equal(await tip('drive').isHidden(), true, 'Escape closes the popover');
  await page.locator('#home-spot-body').hover();
  const driveBox = await page.locator('#home-spot-drive').boundingBox();
  await page.mouse.move(driveBox.x + driveBox.width / 2, driveBox.y + driveBox.height / 2);
  assert.equal(await tip('drive').isVisible(), true, 'Hovering a dot under a hover popover switches to it');
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  await page.locator('#home-spot-body').click();
  await page.mouse.move(0, 0);
  await page.locator('#home-spot-mechanics').click();
  assert.equal(await tip('mechanics').isVisible(), true, 'Clicking another hotspot switches the popover');
  await page.keyboard.press('Escape');
  await page.locator('#home-spot-drive').click();
  assert.equal(await tip('drive').isVisible(), true, 'Clicking another hotspot switches the popover');
  assert.equal(await tip('body').isHidden(), true);
  await page.locator('#home-spot-drive').focus();
  await page.keyboard.press('Tab');
  assert.equal(await tip('drive').isHidden(), true, 'Tabbing to the next hotspot closes the popover');

  const priceCard = page.locator('[data-price]');
  assert.equal(await page.locator('[data-price-input]').isDisabled(), true, 'The slider waits for a town');
  assert.doesNotMatch(
    await priceCard.evaluate(card => [...card.querySelectorAll('output, [data-price-value]')].map(el => el.textContent).join('')),
    /\d/,
    'No numbers before a town is picked'
  );
  assert.equal(await page.locator('[data-price-fee]').isVisible(), false);
  assert.equal(await page.locator('[data-price-hint]').isVisible(), true);
  await page.locator('[data-price-town]').selectOption('Kaunas');
  assert.equal(text(await page.locator('[data-price-fee]').textContent()), '€100', 'No travel fee in Kaunas');
  await page.locator('[data-price-input]').fill('20000');
  assert.equal(text(await page.locator('[data-price-share]').textContent()), '0.5%');
  await page.locator('[data-price-town]').selectOption('Vilnius');
  assert.equal(text(await page.locator('[data-price-fee]').textContent()), 'about €195', 'Travel is charged both ways at 0.50 EUR per km');
  assert.equal(text(await page.locator('[data-price-share]').textContent()), '1%', 'The share uses the price including travel');
  assert.equal(await page.locator('[data-price-hint]').isVisible(), false);
  await page.evaluate(() => window.checkautoI18n.setLanguage('lt'));
  assert.equal(text(await page.locator('[data-price-fee]').textContent()), 'apie 195 €');
  assert.equal(await page.locator('[data-price-town]').inputValue(), 'Vilnius', 'Changing the language keeps the town');
  await page.locator('[data-price-town]').selectOption('');
  assert.equal(await page.locator('[data-price-input]').isDisabled(), true, 'Clearing the town puts the slider back to sleep');
  assert.equal(text(await page.locator('[data-price-value]').textContent()), '');

  const tipImages = await page.$$eval('.home-scope-tip-media', images => images.map(image => image.complete && image.naturalWidth > 0));
  assert.deepEqual(tipImages, new Array(5).fill(true), 'Popover pictures are loaded before a popover opens');

  const roadShape = target =>
    target.evaluate(() => {
      const map = document.querySelector('[data-road]');
      const box = map.getBoundingClientRect();
      const base = map.querySelector('.home-road-base');
      const pictures = [...map.querySelectorAll('.home-steps img')].map(image => image.getBoundingClientRect());
      const ends = [base.getPointAtLength(0), base.getPointAtLength(base.getTotalLength())];
      const inside = (point, picture) =>
        point.x + box.left > picture.left &&
        point.x + box.left < picture.right &&
        point.y + box.top > picture.top &&
        point.y + box.top < picture.bottom;
      return {
        joinsIslands: inside(ends[0], pictures[0]) && inside(ends[1], pictures[2]),
        underIslands: Boolean(
          map.querySelector('.home-road').compareDocumentPosition(map.querySelector('.home-steps')) & Node.DOCUMENT_POSITION_FOLLOWING
        ),
        insidePage: base.getBoundingClientRect().left >= 0 && base.getBoundingClientRect().right <= innerWidth
      };
    });
  const carX = target =>
    target.evaluate(() => {
      const x = Number(
        document
          .querySelector('[data-road-car]')
          .getAttribute('transform')
          .match(/-?[\d.]+/)[0]
      );
      return x + document.querySelector('[data-road]').getBoundingClientRect().left;
    });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-road]').scrollIntoViewIfNeeded();
  assert.deepEqual(
    await roadShape(page),
    { joinsIslands: true, underIslands: true, insidePage: true },
    'Desktop: the road runs under the islands from the first to the last'
  );
  for (const x of [820, 520]) {
    await page.mouse.move(x, 450);
    await page.waitForTimeout(2000);
    assert.ok(Math.abs((await carX(page)) - x) < 4, `The car drives to the cursor at ${x}px`);
  }
  assert.deepEqual(errors, []);
  await context.close();

  const reduced = await openHome({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  const strip = await reduced.page.evaluate(() => {
    const first = document.querySelector('[data-odo="actual"] .home-odo-strip');
    return {
      rolling: document.querySelector('[data-evidence]').classList.contains('is-rolling'),
      digit: first.style.getPropertyValue('--digit'),
      offset: new DOMMatrix(getComputedStyle(first).transform).m42,
      cell: first.parentElement.getBoundingClientRect().height
    };
  });
  const parked = await reduced.page.locator('[data-road-car]').getAttribute('transform');
  await reduced.page.locator('[data-road]').scrollIntoViewIfNeeded();
  await reduced.page.mouse.move(900, 450);
  await reduced.page.waitForTimeout(300);
  assert.equal(await reduced.page.locator('[data-road-car]').getAttribute('transform'), parked, 'Reduced motion: the car stays parked');
  assert.equal(strip.rolling, false, 'Reduced motion: no rolling state');
  assert.equal(strip.digit, '3');
  assert.ok(Math.abs(strip.offset + 3 * strip.cell) < 1, 'Reduced motion: final digit shown immediately');
  assert.deepEqual(reduced.errors, []);
  await reduced.context.close();

  const gallery = JSON.parse(await fs.readFile(path.join(root, 'data/gallery.json'), 'utf8'));
  const template = gallery.items.find(item => item.id === 9);
  const extra = [
    { ...template, id: 101, odometer: { shown: 150000, actual: 330000 } },
    ...[102, 103, 104].map(id => ({ ...gallery.items.find(item => item.id === 1), id, recommended: true }))
  ];
  const figuresFor = async (items, lang) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await fakeTimes(page);
    await page.route('**/data/gallery.json*', route =>
      items ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...gallery, items }) }) : route.abort()
    );
    const loaded = page.waitForResponse('**/data/gallery.json*').catch(() => null);
    await page.goto(`${base}/`);
    await loaded;
    await page.evaluate(lang => window.checkautoI18n.setLanguage(lang), lang);
    await page.waitForTimeout(50);
    const figures = await page.evaluate(() => {
      const clean = value => value.replace(/\s+/g, ' ').trim();
      return {
        tally: [...document.querySelectorAll('.home-tally-grid > div')].map(
          item => `${clean(item.querySelector('dd').textContent)} | ${clean(item.querySelector('dt').textContent)}`
        ),
        link: clean(document.querySelector('[data-gallery-copy="casesLink"]').textContent),
        buttons: [...document.querySelectorAll('.home-evidence-buttons [data-case]')].map(button => clean(button.textContent)),
        pressed: document.querySelector('.home-evidence-buttons [aria-pressed="true"]').dataset.case,
        car: clean(document.querySelector('.home-evidence-case:not([hidden]) .home-evidence-car').textContent),
        label: clean(document.querySelector('.home-evidence-buttons [data-case]').getAttribute('aria-label'))
      };
    });
    await context.close();
    assert.deepEqual(errors, []);
    return figures;
  };

  const grown = await figuresFor([...gallery.items, ...extra], 'lt');
  assert.deepEqual(
    grown.tally,
    ['31 | paskelbta patikra', '16 | kartų patarėme nepirkti', '15 | kartų patarėme pirkti', '5 | kartus radome atsuktą ridą'],
    'Tally follows gallery.json with Lithuanian plural forms'
  );
  assert.equal(grown.link, '31 atvejis galerijoje');
  assert.deepEqual(grown.buttons, ['Atsukta 180 000', '+126 000', '+104 000'], 'Hero shows the three largest rollbacks');
  assert.equal(grown.pressed, '101');
  assert.equal(grown.car, template.lt.title);
  assert.equal(grown.label, `${template.lt.title}: rida atsukta 180 000 km`);

  const grownEnglish = await figuresFor([...gallery.items, ...extra], 'en');
  assert.deepEqual(grownEnglish.tally, [
    '31 | published inspections',
    '16 | times we advised not to buy',
    '15 | times we advised buying',
    '5 | rolled-back odometers found'
  ]);
  assert.equal(grownEnglish.link, 'All 31 cases in the gallery');
  assert.equal(grownEnglish.label, `${template.en.title}: mileage rolled back by 180,000 km`);

  const unavailable = await figuresFor(null, 'en');
  assert.deepEqual(
    unavailable.tally,
    ['27 | published inspections', '15 | times we advised not to buy', '12 | times we advised buying', '4 | rolled-back odometers found'],
    'HTML figures remain when gallery.json cannot load'
  );
  assert.deepEqual(unavailable.buttons, ['Hidden 126,000', '+104,000', '+38,000']);

  const touch = await openHome({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const touchTip = touch.page.locator('#home-scope-tip-mechanics');
  const isOpen = () => touchTip.evaluate(el => !el.hidden);
  await touch.page.locator('#home-spot-mechanics').tap();
  assert.equal(await isOpen(), true, 'Tapping a hotspot opens its popover');
  const tipBox = await touchTip.boundingBox();
  assert.ok(tipBox.x >= 0 && tipBox.x + tipBox.width <= 390, 'Popover stays on screen');
  await touch.page.touchscreen.tap(tipBox.x + tipBox.width / 2, tipBox.y + tipBox.height / 2);
  assert.equal(await isOpen(), true, 'Tapping inside the popover keeps it open');
  await touch.page.locator('#home-spot-mechanics').tap();
  assert.equal(await isOpen(), true, 'Tapping the open hotspot again keeps the popover open');
  // A tap may bring the page into motion, so the popover is measured again once it stands still.
  await touch.page.waitForTimeout(600);
  const pressBox = await touchTip.boundingBox();
  const cdp = await touch.context.newCDPSession(touch.page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pressBox.x + 20, y: pressBox.y + 20 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 4, y: pressBox.y + 20 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await isOpen(), true, 'Pressing inside and releasing outside keeps the popover open');
  await touch.page.touchscreen.tap(4, pressBox.y + pressBox.height + 40);
  assert.equal(await isOpen(), false, 'Tapping outside closes the popover');
  for (const block of ['start', 'end']) {
    await touch.page.locator('.home-scope-stage').evaluate((stage, block) => stage.scrollIntoView({ block, behavior: 'instant' }), block);
    await touch.page.waitForTimeout(100);
    for (const id of ['body', 'mechanics', 'electronics', 'drive', 'report']) {
      const clear = await touch.page.evaluate(id => {
        const button = document.querySelector(`[data-spot="${id}"]`);
        const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
        const spot = button.getBoundingClientRect();
        if (spot.top < headerBottom || spot.bottom > innerHeight) return true;
        button.click();
        const box = document.getElementById(`home-scope-tip-${id}`).getBoundingClientRect();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return box.top >= headerBottom - 1 && box.bottom <= innerHeight + 1;
      }, id);
      assert.ok(clear, `Popover ${id} opens clear of the header (illustration at ${block})`);
    }
  }
  assert.deepEqual(touch.errors, []);
  await touch.context.close();

  // One booking button on a phone: the page's own, or the header's when none of them is on the screen.
  const mobile = await openHome({ viewport: { width: 390, height: 844 } });
  const inHeader = async () => {
    await mobile.page.waitForTimeout(400);
    return mobile.page.locator('[data-header-book]').isVisible();
  };
  assert.equal(await inHeader(), false, 'The hero has its own booking button');
  await mobile.page.locator('.home-cases-list').scrollIntoViewIfNeeded();
  assert.equal(await inHeader(), true, 'Further down the header offers it');
  assert.equal(await mobile.page.locator('[data-header-book]').getAttribute('href'), '/kontaktai/');
  await mobile.page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await mobile.page.locator('.final-cta').scrollIntoViewIfNeeded();
  assert.equal(await inHeader(), false, 'The final call to action has its own');
  await mobile.page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  assert.equal(await inHeader(), false);
  assert.deepEqual(
    await roadShape(mobile.page),
    { joinsIslands: true, underIslands: true, insidePage: true },
    'Mobile: the road runs under the islands from the first to the last'
  );

  const swipe = () =>
    mobile.page.evaluate(() => {
      const list = document.querySelector('[data-cases-list]');
      const cards = [...list.children].map(card => card.getBoundingClientRect());
      const start = parseFloat(getComputedStyle(list).paddingLeft);
      return {
        shown: cards.findIndex(card => Math.abs(card.left - start) < 2 || (card.right <= innerWidth && card.left > start)),
        peeking: cards.some(card => card.left > start && card.left < innerWidth && card.right > innerWidth),
        dot: [...document.querySelector('[data-cases-dots]').children].findIndex(dot => dot.classList.contains('is-current')),
        photosClear: [...document.querySelectorAll('.home-cases-arrow')].every(
          arrow => arrow.getBoundingClientRect().top >= Math.max(...cards.map(card => card.bottom))
        )
      };
    });
  await mobile.page.locator('[data-cases-nav]').scrollIntoViewIfNeeded();
  assert.deepEqual(
    await swipe(),
    { shown: 0, peeking: true, dot: 0, photosClear: true },
    'Phones: the next case peeks in and the arrows stay off the photos'
  );
  assert.equal(await mobile.page.locator('[data-cases-prev]').isDisabled(), true);
  for (const card of [1, 2, 3, 4])
    await assertConversation(
      mobile.page,
      `.home-case:nth-child(${card})`,
      '.case-media',
      `Phone: the conversation of card ${card} stands under its photo`
    );
  for (const index of [1, 2, 3]) {
    await mobile.page.locator('[data-cases-next]').click();
    await mobile.page.waitForTimeout(800);
    assert.equal((await swipe()).dot, index, `The arrow moves to case ${index + 1}`);
  }
  assert.equal(await mobile.page.locator('[data-cases-next]').isDisabled(), true, 'The last case is the end of the row');
  assert.equal(
    await mobile.page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Swiping cases never scrolls the page sideways'
  );
  for (const width of [320, 360, 375]) {
    await mobile.page.setViewportSize({ width, height: 740 });
    const spilling = await mobile.page.$$eval('.home-case .case-bubble, .home-case .case-verdict', items =>
      items.filter(item => item.scrollWidth > item.clientWidth + 1).map(item => item.textContent.trim())
    );
    assert.deepEqual(spilling, [], `${width}px: case text stays inside its card`);
  }
  // The odometer card keeps its margins on every phone, whichever car is chosen: its buttons never push it wider.
  for (const lang of ['lt', 'en']) {
    await mobile.page.evaluate(lang => window.checkautoI18n.setLanguage(lang), lang);
    await mobile.page.waitForFunction(
      lang => document.documentElement.lang === lang && !document.documentElement.classList.contains('i18n-loading'),
      lang
    );
    for (const width of [320, 350, 360, 375, 390, 412, 430, 600]) {
      await mobile.page.setViewportSize({ width, height: 740 });
      for (const index of [0, 1, 2]) {
        const card = await mobile.page.evaluate(index => {
          const buttons = [...document.querySelectorAll('.home-evidence-buttons button')];
          buttons[index].click();
          const box = document.querySelector('[data-evidence]').getBoundingClientRect();
          return {
            uneven: Math.abs(box.left - (innerWidth - box.right)) > 1,
            cut: buttons.some(button => button.getBoundingClientRect().right > box.right - 8 || button.scrollWidth > button.clientWidth + 1)
          };
        }, index);
        assert.deepEqual(card, { uneven: false, cut: false }, `${width}px/${lang}: the odometer card with car ${index + 1}`);
      }
    }
  }
  assert.deepEqual(mobile.errors, []);
  await mobile.context.close();

  // The nearest free time, on Monday 28 December 2026, 10:00 in Lithuania.
  const phone = { viewport: { width: 390, height: 664 }, now: '2026-12-28T08:00:00Z' };
  for (const [times, lt, en] of [
    [['2026-12-28T14:00:00Z', '2026-12-28T12:00:00Z'], 'Anksčiausiai šiandien, 14:00', 'Earliest today, 14:00'],
    [['2026-12-29T10:00:00Z'], 'Anksčiausiai rytoj, 12:00', 'Earliest tomorrow, 12:00'],
    [['2026-12-31T08:00:00Z'], 'Anksčiausiai ketvirtadienį, 10:00', 'Earliest Thursday, 10:00'],
    [['2027-01-04T08:00:00Z'], 'Anksčiausiai sausio 4 d., 10:00', 'Earliest 4 January, 10:00'],
    [[], null],
    ['error', null],
    ['offline', null]
  ]) {
    const { context, page, errors } = await openHome({ ...phone, times });
    const line = page.locator('[data-next-time]');
    if (lt) {
      await line.waitFor();
      assert.equal(text(await line.innerText()), lt);
      const [words, button] = await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('[data-next-time]'));
        return [range, document.querySelector('.home-hero-actions .btn-primary')]
          .map(item => item.getBoundingClientRect())
          .map(box => ({ left: box.left, right: box.right, centre: (box.left + box.right) / 2, bottom: box.bottom, top: box.top }));
      });
      assert.ok(
        words.top >= button.bottom && words.left >= button.left && words.right <= button.right,
        'It stands under the button and no wider'
      );
      await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
      await page.waitForFunction(value => document.querySelector('[data-next-time]').innerText.replace(/\s+/g, ' ').trim() === value, en);
    } else {
      await page.waitForTimeout(300);
      assert.equal(await line.isVisible(), false, `Without a free time there is no line (${JSON.stringify(times)})`);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }

  console.log(
    'Passed: homepage layout 390–2560px LT/EN, evidence cases, swiped cases that open in the gallery, hotspots, town price, road and car, reduced motion, header booking button, nearest free time.'
  );
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
