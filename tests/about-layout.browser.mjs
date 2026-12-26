import assert from 'node:assert/strict';
import { assertConversation } from './conversation.mjs';
import { assertTranslated, finish, open, phone, press, setLanguage, swipe, until } from './site.mjs';

await assertTranslated('apie/index.html', 'about', ['cases.js', 'case-sheet.js', 'about.js']);
const text = value => value.replace(/\s+/g, ' ').trim();
const to = (page, selector) =>
  page.locator(selector).evaluate(element => scrollTo({ top: element.getBoundingClientRect().top + scrollY - 64, behavior: 'instant' }));
const links = async page => (await page.locator('.scale-links a>span:first-child').allInnerTexts()).map(text);
const current = page =>
  page.evaluate(() => [...document.querySelectorAll('.judge-card')].findIndex(card => card.classList.contains('is-current')));

// ---------- Other cases: the numbers and their Lithuanian forms follow the data, prices follow js/pricing.js ----------
async function numbers() {
  const { page, errors, context } = await open('/apie/', {
    data: gallery => ({
      ...gallery,
      items: [
        ...Array.from({ length: 21 }, (_, i) => ({ ...gallery.items[0], id: 100 + i })),
        ...Array.from({ length: 2 }, (_, i) => ({ ...gallery.items[3], id: 200 + i }))
      ]
    })
  });
  await until(page, () => /21/.test(document.querySelector('.scale-links').textContent));
  assert.deepEqual(await links(page), ['21 kartą patarėme nepirkti', '2 kartus patarėme pirkti']);
  assert.equal(await page.locator('.about-listing').isVisible(), false, 'Without a rolled-back mileage there is nothing to compare');
  await setLanguage(page, 'en');
  await until(page, () => /advised/.test(document.querySelector('.scale-links').textContent));
  assert.deepEqual(await links(page), ['We advised not to buy 21 times', 'We advised to buy 2 times']);
  assert.deepEqual(await page.locator('.scale-price').allTextContents(), ['€100', '€100']);
  await page.evaluate(() => window.checkautoPricing.update({ full_inspection: 120 }));
  assert.deepEqual(await page.locator('.scale-price').allTextContents(), ['€120', '€120']);
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Coming to the conversation from below, with the photo out of view: the answer comes all the same ----------
async function fromBelow() {
  const { page, errors, context } = await open('/apie/', phone);
  await until(page, () => document.querySelector('.listing-photo'));
  await page.evaluate(() =>
    scrollTo({ top: document.querySelector('.listing .case-chat').getBoundingClientRect().top + scrollY - 70, behavior: 'instant' })
  );
  await until(page, () => document.querySelector('.listing').classList.contains('is-known'), undefined, 9000);
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Listing and inspection: the real mileage is not known until the inspection is uncovered ----------
async function listing() {
  const { page, errors, context } = await open('/apie/');
  await until(page, () => document.querySelector('.listing-photo'));
  const known = () => page.locator('.listing').evaluate(element => element.classList.contains('is-known'));
  const answer = () =>
    page.evaluate(() => ({
      typing: getComputedStyle(document.querySelector('.listing-typing')).opacity === '1',
      shown: getComputedStyle(document.querySelector('.listing .case-said--ours .case-bubble')).visibility === 'visible',
      height: document.querySelector('.listing').offsetHeight
    }));
  const before = await answer();
  assert.equal(await known(), false);
  assert.deepEqual([before.typing, before.shown], [true, false], 'Until the inspection is uncovered we are only typing');
  await to(page, '.about-listing');
  await until(page, () => document.querySelector('.listing').classList.contains('is-known'), undefined, 9000);
  await until(page, () => getComputedStyle(document.querySelector('.listing-typing')).opacity === '0');
  assert.deepEqual(await answer(), { typing: false, shown: true, height: before.height }, 'The answer takes the place kept for it');
  assert.match(text(await page.locator('.listing .case-said--ours .case-bubble p').innerText()), /^Rida atsukta 126 000 km/);
  await assertConversation(page, '.listing', '.listing-photo', 'The same conversation as in the case window');
  await page.locator('.listing-photo input').focus();
  await page.keyboard.press('End');
  await until(page, () => !document.querySelector('.listing').classList.contains('is-known'));
  await setLanguage(page, 'en');
  await until(page, () => /rolled back by 126,000 km/.test(document.querySelector('.listing').textContent.replace(/\u00a0/g, ' ')));

  // the car of the comparison is not in the list below it once more
  assert.ok((await page.locator('.judge-line').count()) >= 6);
  assert.deepEqual(
    (await page.locator('.judge-line b').allInnerTexts()).filter(line => /rolled back/.test(line)),
    []
  );
  // the row under the mouse is shown, and opens its case
  await to(page, '.about-judge');
  await page.waitForTimeout(300);
  await page.locator('.judge-line').nth(2).hover();
  assert.equal(await current(page), 2);
  await press(page, page.locator('.judge-line').nth(2));
  await until(page, () => document.querySelector('.case-modal.is-open'));
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('.case-modal.is-open'));
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Phone: the cards move on by themselves, also after a swipe ----------
async function cards() {
  const { page, errors, context } = await open('/apie/', phone);
  await until(page, () => document.querySelector('.judge-card.is-current'));
  await to(page, '.about-judge');
  await page.waitForTimeout(500);
  const start = await current(page);
  const box = await page.locator('.judge-card.is-current').boundingBox();
  await swipe(page, [300, box.y + 120], [215, box.y + 124]);
  await page.waitForTimeout(500);
  const count = await page.locator('.judge-card').count();
  assert.equal(await current(page), (start + 1) % count, 'A swipe shows the next one');
  await until(page, next => document.querySelectorAll('.judge-card')[next].classList.contains('is-current'), (start + 2) % count, 9000);
  await page.waitForTimeout(900);
  const peek = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.judge-card')];
    const i = all.findIndex(card => card.classList.contains('is-current'));
    return all[(i + 1) % all.length].getBoundingClientRect().left;
  });
  assert.ok(peek > 390 * 0.8 && peek < 390, 'The next card peeks in');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- With motion switched off everything stands in its final place ----------
async function calm() {
  const { page, errors, context } = await open('/apie/', { reducedMotion: 'reduce' });
  await until(page, () => document.querySelector('.listing.is-known'));
  assert.equal(
    await page
      .locator('.scale-tag')
      .first()
      .evaluate(tag => getComputedStyle(tag).opacity),
    '1'
  );
  assert.deepEqual(errors, []);
  await context.close();
}

async function sizes() {
  const { page, errors, context } = await open('/apie/');
  await until(page, () => document.querySelector('.judge-card.is-current'));
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [2560, 1440]
  ]) {
    await page.setViewportSize({ width, height });
    for (const lang of ['lt', 'en']) {
      await setLanguage(page, lang);
      await page.waitForTimeout(250);
      const layout = await page.evaluate(() => {
        const tags = [...document.querySelectorAll('.scale-tag>span')].map(tag => tag.getBoundingClientRect());
        const words = document.querySelector('.scale-words').getBoundingClientRect();
        return {
          sideways: document.documentElement.scrollWidth - innerWidth,
          tagsApart: tags[0].right < tags[1].left,
          tagsInside: tags[0].left >= 0 && tags[1].right <= innerWidth,
          tagsClear: innerWidth >= 960 || tags[0].top > words.bottom
        };
      });
      assert.deepEqual(layout, { sideways: 0, tagsApart: true, tagsInside: true, tagsClear: true }, `${width}x${height} ${lang}`);
    }
  }
  assert.deepEqual(errors, []);
  await context.close();
}

await Promise.all([fromBelow(), numbers(), listing(), cards(), calm(), sizes()]);
await finish(
  'Passed: about page numbers, prices and plural forms from live data, listing comparison, swiped cards, calm mode, 320–2560px LT/EN.'
);
