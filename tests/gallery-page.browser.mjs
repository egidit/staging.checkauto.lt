import assert from 'node:assert/strict';
import { assertConversation } from './conversation.mjs';
import { assertTranslated, base, finish, open, phone, press, setLanguage, still, swipe, until } from './site.mjs';

await assertTranslated('galerija/index.html', 'gallery', ['cases.js', 'case-sheet.js', 'gallery.js']);
const text = value => value.replace(/\s+/g, ' ').trim();
const shown = page => page.locator('.gallery-tile').evaluateAll(tiles => tiles.filter(tile => !tile.inert).length);
// How many there are is said by the heading; the status is for screen readers.
const status = async page => text(await page.locator('.gallery-tally [role=status]').innerText());
const title = async page => text(await page.locator('h1').innerText());
const ready = page => until(page, () => document.querySelector('.gallery-wall.is-live'));
const at = page => {
  const { pathname, hash } = new URL(page.url());
  return pathname + hash;
};
const advisedAgainst = page =>
  page.locator('.gallery-tile').evaluateAll(tiles => tiles.filter(tile => !tile.inert && tile.querySelector('.advice--no')).length);

// ---------- Filters, counts and languages ----------
async function filters() {
  const { page, errors, context } = await open('/galerija/');
  await ready(page);
  const total = await shown(page);
  assert.equal(
    text(await page.locator('h1').innerText()),
    `Iš ${total} patikrintų automobilių ${await page.locator('.gallery-tile .advice--no').count()} patarėme nepirkti`
  );
  assert.equal(await status(page), `Rodoma ${total} iš ${total}`);

  const against = await page.locator('.gallery-tile .advice--no').count();
  await page.locator('[data-v=no]').click();
  assert.equal(await shown(page), against, 'Only the cars we advised against');
  assert.equal(await title(page), `${against} automobilių patarėme nepirkti`, 'The heading answers the filter');
  await page.selectOption('#f-make', 'Volkswagen');
  const both = await shown(page);
  assert.ok(both > 0 && both < against, 'Two filters work together');
  assert.equal(await title(page), `${both} Volkswagen patarėme nepirkti`);
  await page.selectOption('#f-cat', 'mileage');
  const three = await shown(page);
  assert.ok(three > 0 && three <= both, 'And so does the third');

  await setLanguage(page, 'en');
  await until(page, () => /Showing/.test(document.querySelector('.gallery-tally').textContent));
  assert.equal(await title(page), `${three} Volkswagen we advised against`);
  assert.equal(
    text(await page.locator('.gallery-select.has-value span').last().innerText()),
    'Mileage',
    'The chosen problem stays chosen in the other language'
  );
  await page.locator('[data-k=reset]').click();
  assert.equal(await shown(page), total);
  assert.equal(await title(page), `Of ${total} inspected cars, we advised against buying ${against}`);
  assert.ok(!/[ąčęėįšųūž]/i.test(await page.locator('.gallery-wall').innerText()), 'No Lithuanian is left on the English cards');
  await setLanguage(page, 'lt');
  assert.equal(await status(page), `Rodoma ${total} iš ${total}`);

  for (const make of await page.$$eval('#f-make option', options => options.map(option => option.value).filter(Boolean))) {
    await page.selectOption('#f-make', make);
    const [count, no] = [await shown(page), await advisedAgainst(page)];
    const single = count % 10 === 1 && count % 100 !== 11;
    const expected =
      count === 1
        ? `Vienas patikrintas ${make} ${no ? 'patarėme nepirkti' : 'patarėme pirkti'}`
        : `Iš ${count} ${single ? 'patikrinto' : 'patikrintų'} ${make} ${no ? `${no} patarėme nepirkti` : 'visus patarėme pirkti'}`;
    assert.equal(await title(page), expected);
    assert.equal(
      await page.locator('h1 b').evaluate(element => element.classList.contains('is-good')),
      no === 0,
      `${make}: good news is green`
    );
  }
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- The case window: its own address, the back button, the keyboard ----------
async function caseWindow() {
  const { page, errors, context } = await open('/galerija/');
  await ready(page);
  const list = await page.title();
  const tile = page.locator('[data-id="9"]');
  await tile.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const place = await page.evaluate(() => scrollY);
  await press(page, tile);
  await until(page, () => document.querySelector('.case-modal.is-open'));
  assert.equal(at(page), '/galerija/volkswagen-passat-2015-2/', 'The address is that of the case, so it can be shared');
  assert.match(await page.title(), /^Volkswagen Passat .*2015: rida atsukta 126 000 km/);
  assert.match(
    await page.locator('.case-sheet').innerText(),
    /Volkswagen Passat 2\.0 TDI, 2015[\s\S]*Tvarkingas, prižiūrėtas[\s\S]*Rida atsukta 126/
  );
  await page.waitForTimeout(600);
  await assertConversation(page, '.case-sheet', '.case-sheet-photos', 'Desktop: the conversation stands beside the photos');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ct', 'The window takes the focus');
  await page.keyboard.press('ArrowRight');
  await until(page, () => location.pathname === '/galerija/bmw-5-2015/');
  await page.goBack();
  await until(page, () => !document.querySelector('.case-modal.is-open'));
  assert.deepEqual([at(page), await page.title()], ['/galerija/', list]);
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - place) < 3, 'Going back keeps the place in the list');
  await page.goForward();
  await until(page, () => document.querySelector('.case-modal.is-open'));
  assert.match(await page.locator('.case-sheet h2').innerText(), /BMW 5/, 'and going forward opens the case again');
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('.case-modal.is-open'));
  assert.equal(at(page), '/galerija/');
  const [tab] = await Promise.all([context.waitForEvent('page'), page.locator('[data-id="1"]').click({ modifiers: ['ControlOrMeta'] })]);
  await tab.waitForURL('**/galerija/audi-a7-2012/');
  assert.equal(await page.locator('.case-modal.is-open').count(), 0, 'In a new tab a card opens its own page');
  await context.close();

  const direct = await open('/galerija/#atvejis-13');
  await until(direct.page, () => document.querySelector('.case-modal.is-open'));
  assert.match(await direct.page.locator('.case-sheet h2').innerText(), /Hyundai Tucson/);
  assert.equal(at(direct.page), '/galerija/hyundai-tucson-2017/', 'A link from before leads there too');
  await direct.page.keyboard.press('Escape');
  await until(direct.page, () => !document.querySelector('.case-modal.is-open'));
  assert.equal(at(direct.page), '/galerija/');
  await direct.page.goto(`${base}/galerija/#nepirkti`);
  await direct.page.reload();
  await until(direct.page, () => document.querySelector('[data-v=no].is-active'));
  assert.deepEqual([...errors, ...direct.errors], []);
  await direct.context.close();
}

// ---------- Phone ----------
async function onPhone() {
  const { page, errors, context } = await open('/galerija/', phone);
  await ready(page);
  const pills = () =>
    page.$$eval('.gallery-pill', items =>
      items.map(item => ({
        text: item.querySelector('span').textContent.trim(),
        fits: item.getBoundingClientRect().left >= 0 && item.getBoundingClientRect().right <= innerWidth
      }))
    );
  assert.deepEqual(
    await pills(),
    ['Markė', 'Problema', 'Išvada'].map(name => ({ text: name, fits: true })),
    'All three filters are in sight'
  );
  await page.selectOption('#f-v', 'yes');
  assert.equal(await advisedAgainst(page), 0, 'The verdict is a filter like the others');
  assert.match(await title(page), /^\d+ automobil\S+ patarėme pirkti$/);
  await page.selectOption('#f-make', 'Volkswagen');
  assert.ok(
    (await pills()).every(pill => pill.fits),
    'Chosen filters still fit'
  );
  await page.selectOption('#f-make', '');
  await page.selectOption('#f-v', '');
  await page.waitForTimeout(700);
  await press(page, page.locator('.gallery-tile').first(), true);
  await until(page, () => document.querySelector('.case-modal.is-open'));
  await page.waitForTimeout(900);
  const opened = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const book = box('.header-book');
    const sheet = box('.case-sheet');
    const name = box('.case-sheet h2');
    const close = box('.case-sheet-close');
    return {
      underHeader: sheet.top >= box('.site-header').bottom,
      bookingInReach: document.elementFromPoint(book.left + book.width / 2, book.top + book.height / 2)?.className.includes('header-book'),
      nameInFull: name.right <= close.left && document.querySelector('.case-sheet h2').scrollWidth <= Math.ceil(name.width),
      adviceOnce: document.querySelectorAll('.case-sheet .advice').length === 1
    };
  });
  assert.deepEqual(
    opened,
    { underHeader: true, bookingInReach: true, nameInFull: true, adviceOnce: true },
    'A case opens under the header, and says our advice once'
  );
  assert.equal(await page.locator('.case-sheet-count').innerText(), '1 / 4');
  await assertConversation(page, '.case-sheet', '.case-sheet-photos', 'Phone: the conversation stands under the photos');
  await page.locator('.case-sheet-photos').evaluate(row => row.scrollTo({ left: row.scrollWidth, behavior: 'instant' }));
  await until(page, () => document.querySelector('.case-sheet-count').textContent === '4 / 4');
  const top = await still(page, page.locator('.case-sheet header'));
  await swipe(page, [120, top.y + 20], [120, top.y + 300]);
  await until(page, () => !document.querySelector('.case-modal.is-open'));
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- A laptop: every case is read without scrolling, our advice included, and the window keeps its size ----------
async function onLaptop() {
  const { page, errors, context } = await open('/galerija/#atvejis-1', { viewport: { width: 1440, height: 790 } });
  await until(page, () => document.querySelector('.case-modal.is-open'));
  const count = await page.locator('.gallery-tile').count();
  const heights = new Set();
  const hidden = [];
  for (let index = 0; index < count; index++) {
    const seen = await page.evaluate(() => {
      const text = document.querySelector('.case-sheet-text');
      const sheet = document.querySelector('.case-sheet');
      return { car: sheet.querySelector('h2').textContent, height: sheet.offsetHeight, over: text.scrollHeight - text.clientHeight };
    });
    heights.add(seen.height);
    if (seen.over > 1) hidden.push(`${seen.car}: ${seen.over}px`);
    await page.locator('.case-sheet [data-go="1"]').click();
  }
  assert.ok(count > 20);
  assert.deepEqual(hidden, [], 'Nothing to scroll to');
  assert.equal(heights.size, 1, 'The window keeps its height from case to case');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- A case opened from the middle of the list: the header stays, and nothing moves behind the window ----------
async function fromTheMiddle() {
  for (const options of [phone, {}]) {
    const { page, errors, context } = await open('/galerija/', options);
    await ready(page);
    const tile = page.locator('.gallery-tile').nth(11);
    await tile.scrollIntoViewIfNeeded();
    const look = () =>
      page.evaluate(() => {
        const header = document.querySelector('.site-header').getBoundingClientRect();
        const tile = document.querySelectorAll('.gallery-tile')[11].getBoundingClientRect();
        return {
          header: Math.round(header.top),
          width: Math.round(header.width),
          scroll: Math.round(scrollY),
          tile: Math.round(tile.left)
        };
      });
    await still(page, tile);
    const before = await look();
    assert.ok(before.scroll > 300, 'The page is scrolled');
    await press(page, tile, options === phone);
    await until(page, () => document.querySelector('.case-modal.is-open'));
    await still(page, page.locator('.case-sheet'));
    assert.deepEqual(
      await look(),
      before,
      `${options === phone ? 'Phone' : 'Desktop'}: the page behind an open case stands still, its header included`
    );
    if (options === phone) {
      const top = await page.evaluate(() => {
        const book = document.querySelector('.header-book').getBoundingClientRect();
        return {
          booking: document.elementFromPoint(book.left + book.width / 2, book.top + book.height / 2).className.includes('header-book'),
          tint: getComputedStyle(document.querySelector('.case-modal-backdrop')).backgroundColor
        };
      });
      assert.deepEqual(
        top,
        { booking: true, tint: 'rgb(255, 255, 255)' },
        'The booking button is in reach, and no dark line shows under the header'
      );
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
}

// ---------- What the owner may do with data/gallery.json ----------
async function data() {
  // a new case with nothing but the required fields and one collage; one without a photo; one whose photo is missing
  const added = await open('/galerija/', {
    data: gallery => {
      const [first] = gallery.items;
      const plain = ({ id, category, recommended, lt, en }) => ({ id, category, recommended, lt: { ...lt }, en: { ...en } });
      const item = (id, extra) => {
        const copy = Object.assign(plain(first), { id }, extra);
        for (const lang of ['lt', 'en']) delete copy[lang].headline;
        return copy;
      };
      gallery.items.unshift(
        item(901, { image: '/assets/images/honda_1.jpg?new', imageAvailable: true }),
        item(902, { imageAvailable: false }),
        item(903, { image: '/assets/images/none.jpg', imageAvailable: true })
      );
      return gallery;
    }
  });
  await until(added.page, () => document.querySelector('[data-id="901"] .photo-cut img')?.naturalWidth > 0);
  await until(added.page, () => {
    const cut = document.querySelector('[data-id="901"] .photo-cut');
    return cut.style.getPropertyValue('--w') === '1920.0';
  });
  assert.ok((await added.page.locator('[data-id="901"] .tile-text b').innerText()).length > 8, 'A title is made from the finding');
  assert.equal(await added.page.locator('[data-id="902"] .photo-missing').first().innerText(), 'Nuotrauka nepasiekiama');
  await press(added.page, added.page.locator('[data-id="902"]'));
  await until(added.page, () => document.querySelector('.case-modal.is-open') && location.hash === '#atvejis-902');
  await added.page.keyboard.press('Escape');
  await until(added.page, () => document.querySelector('[data-id="903"] .photo-missing'));
  assert.deepEqual(
    added.errors.filter(error => !error.includes('none.jpg')),
    []
  );
  await added.context.close();

  const lost = await open('/galerija/', { before: page => page.route('**/data/gallery.json*', route => route.abort()) });
  await lost.page.locator('[data-id="13"]').click();
  await lost.page.waitForURL('**/galerija/hyundai-tucson-2017/');
  assert.match(await lost.page.locator('h1').innerText(), /Hyundai Tucson/, 'Without the data the cards still lead to their pages');
  assert.deepEqual(lost.errors, []);
  await lost.context.close();
}

// ---------- A remembered language is there from the first moment, and a failed translation leaves Lithuanian ----------
async function remembered() {
  const { page, errors, context } = await open('/apie/');
  await setLanguage(page, 'en');
  for (const [url, words] of [
    ['/paslaugos/', 'What we check'],
    ['/galerija/', 'Of \\d+ inspected cars'],
    ['/apie/', 'We advised not to buy']
  ]) {
    await page.goto(base + url);
    await until(page, () => document.documentElement.lang === 'en' && !document.documentElement.classList.contains('i18n-loading'));
    await until(page, source => new RegExp(source).test(document.querySelector('main').textContent), words);
    await until(
      page,
      () =>
        ![...document.querySelectorAll('main a, main button, main h1, main h2, main p')].some(element =>
          /[ąčęėįšųūž]/i.test(element.textContent.replace(/Klaipėda|Šiauliai|Panevėžys|Marijampolė/g, ''))
        )
    );
  }
  await page.route('**/lang/en/gallery.json*', route => route.abort());
  await page.goto(`${base}/galerija/`);
  await until(
    page,
    () => /patarėme nepirkti/.test(document.querySelector('h1').textContent) && document.querySelectorAll('.gallery-tile').length > 0
  );
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Every size: nothing sticks out, no title is cut off ----------
async function sizes() {
  const { page, errors, context } = await open('/galerija/');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [2560, 1440]
  ]) {
    await page.setViewportSize({ width, height });
    for (const lang of ['lt', 'en']) {
      await setLanguage(page, lang);
      await page.waitForTimeout(250);
      const layout = await page.evaluate(() => ({
        sideways: document.documentElement.scrollWidth - innerWidth,
        filtersOut:
          innerWidth < 700 && [...document.querySelectorAll('.gallery-pill')].some(pill => pill.getBoundingClientRect().right > innerWidth),
        cut: [...document.querySelectorAll('.tile-text b')]
          .filter(title => title.scrollHeight > title.clientHeight + 2)
          .map(title => title.textContent),
        overlap: [...document.querySelectorAll('.gallery-tile')].some(
          (tile, i, all) => i && tile.getBoundingClientRect().top < all[0].getBoundingClientRect().top - 1
        )
      }));
      assert.deepEqual(layout, { sideways: 0, filtersOut: false, cut: [], overlap: false }, `${width}x${height} ${lang}`);
    }
  }
  assert.deepEqual(errors, []);
  await context.close();
}

await Promise.all([filters(), caseWindow(), onPhone(), onLaptop(), fromTheMiddle(), data(), remembered(), sizes()]);
await finish(
  'Passed: gallery filters in both languages, case window with its own address and back button, phone, new and missing photos, 320–2560px.'
);
