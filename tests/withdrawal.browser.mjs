// Withdrawing from a contract, as Article 6.228-10 of the Civil Code (parts 11–15) wants it. The booking system is never
// asked.
import assert from 'node:assert/strict';
import { finish, open, phone, setLanguage, until } from './site.mjs';

const text = value => value.replace(/\s+/g, ' ').trim();
const PERSON = { name: 'Vardenis Pavardenis', booking: 'CA-261225-1A2B3C', email: 'vardas@example.com' };
const seen = page => page.locator('[data-view]:not([hidden])').getAttribute('data-view');
const shown = (page, view) => page.locator(`[data-view="${view}"]`).waitFor();
// reply: an answer of the booking system, or 'offline'
async function visit(url, reply, options) {
  const sent = [];
  const before = page =>
    page.route('**/functions/v1/manage-booking', route => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      sent.push(route.request().postDataJSON());
      return reply === 'offline' ? route.abort() : route.fulfill({ headers, contentType: 'application/json', ...reply });
    });
  const opened = await open(url, { before, ...options });
  const fill = async (person = PERSON) => {
    for (const [key, value] of Object.entries(person)) await opened.page.fill(`#withdrawal-${key}`, value);
  };
  const go = () => opened.page.locator('[data-withdrawal-form] [type="submit"]').click();
  return { ...opened, sent, fill, go };
}
const received = { status: 200, body: JSON.stringify({ ok: true, receivedAt: '2026-12-28T14:05:09Z', cancelled: false, startAt: null }) };
const cancelled = {
  status: 200,
  body: JSON.stringify({ ok: true, receivedAt: '2026-12-28T14:05:09Z', cancelled: true, startAt: '2027-01-08T08:00:00Z' })
};

// ---------- Three fields, a look at the statement, a confirmation ----------
async function withdraw() {
  const { page, errors, context, sent, fill, go } = await visit('/sutarties-atsisakymas/?nr=CA-261225-1A2B3C', received, phone);
  assert.equal(text(await page.locator('h1').innerText()), 'Atsisakyti sutarties');
  assert.equal(await page.inputValue('#withdrawal-booking'), PERSON.booking, 'The link in the email brings the number along');
  await go();
  await page.locator('#withdrawal-name-error').waitFor();
  assert.equal(await seen(page), 'form', 'Nothing goes on without a name and an address');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'withdrawal-name');
  assert.deepEqual(await page.locator('.booking-field-error:visible').allInnerTexts(), [
    'Įveskite vardą ir pavardę.',
    'Įveskite tinkamą el. pašto adresą.'
  ]);
  await fill();
  assert.equal(await page.locator('.booking-field-error:visible').count(), 0, 'What is put right stops being an error');
  await go();

  await shown(page, 'check');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Ar viskas teisinga?');
  assert.equal(
    text(await page.locator('[data-statement]').innerText()),
    'Pranešu, kad atsisakau automobilio patikros paslaugų teikimo sutarties. Vardas ir pavardė Vardenis Pavardenis Rezervacijos numeris CA-261225-1A2B3C El. paštas vardas@example.com'
  );
  assert.equal(
    text(await page.locator('[data-withdrawal-confirm]').innerText()),
    'Patvirtinti sutarties atsisakymą',
    'The words of the law'
  );
  assert.equal(sent.length, 0, 'Nothing is sent before it is confirmed');
  await page.locator('[data-withdrawal-change]').click();
  await shown(page, 'form');
  assert.equal(await page.inputValue('#withdrawal-email'), PERSON.email);
  await go();
  await page.locator('[data-withdrawal-confirm]').click();

  await shown(page, 'done');
  assert.equal(
    text(await page.locator('[data-view="done"]').innerText()),
    'Sutarties atsisakėte Pareiškimą gavome 2026 m. gruodžio 28 d. 16:05. Patvirtinimą siunčiame adresu vardas@example.com. Jei jau sumokėjote, pinigus grąžinsime ne vėliau kaip per 14 dienų.'
  );
  const [{ operationId, ...rest }] = sent;
  assert.match(operationId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual(rest, { action: 'withdraw', ...PERSON, website: '', language: 'lt' });
  assert.equal(sent.length, 1);
  await setLanguage(page, 'en');
  assert.match(
    text(await page.locator('[data-view="done"]').innerText()),
    /^You have withdrawn from the contract We received your statement on 28 December 2026 at 16:05\. The acknowledgement is on its way to vardas@example\.com\./
  );
  assert.deepEqual(
    await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage).filter(key => key !== 'checkauto-visit')]),
    [[], []],
    'Nothing of it stays in the browser'
  );
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- The number and the address fit a visit: it is cancelled at once ----------
async function visitCancelled() {
  const { page, context, fill, go } = await visit('/sutarties-atsisakymas/', cancelled, phone);
  await fill();
  await go();
  await page.locator('[data-withdrawal-confirm]').click();
  await shown(page, 'done');
  assert.match(text(await page.locator('[data-view="done"]').innerText()), /Vizitas atšauktas: sausio 8 d\., penktadienis \d\d:\d\d\./);
  await context.close();
}

// ---------- When the booking system does not answer, a ready email takes its place ----------
async function without(reply) {
  const { page, context, fill, go } = await visit('/en/withdrawal/', reply);
  await fill({ ...PERSON, booking: 'Audi A4 & Co, 29 December' });
  await go();
  await page.locator('[data-withdrawal-confirm]').click();
  await shown(page, 'mail');
  const letter = new URL(await page.locator('[data-withdrawal-mail]').getAttribute('href'));
  assert.equal(letter.protocol + letter.pathname, 'mailto:info@checkauto.lt');
  assert.equal(letter.searchParams.get('subject'), 'Withdrawal from contract');
  assert.equal(
    letter.searchParams.get('body'),
    'I hereby give notice that I withdraw from my contract for the provision of car inspection services.\nFull name: Vardenis Pavardenis\nBooking number: Audi A4 & Co, 29 December\nEmail: vardas@example.com'
  );
  assert.match(text(await page.locator('[data-letter]').innerText()), /withdraw from my contract.*Audi A4 & Co, 29 December/);
  assert.doesNotMatch(await page.locator('main').innerText(), /withdrawn/, 'It does not say that it is done');
  await context.close();
}

// ---------- The way there: from every page, all the time ----------
async function found() {
  for (const [url, link, words] of [
    ['/', '/sutarties-atsisakymas/', 'Atsisakyti sutarties'],
    ['/kontaktai/', '/sutarties-atsisakymas/', 'Atsisakyti sutarties'],
    ['/galerija/peugeot-508-2019/', '/sutarties-atsisakymas/', 'Atsisakyti sutarties'],
    ['/en/faq/', '/en/withdrawal/', 'Withdraw from contract']
  ]) {
    const { page, errors, context } = await open(url);
    const way = page.locator('.site-footer').getByRole('link', { name: words, exact: true });
    assert.equal(await way.getAttribute('href'), link, url);
    assert.equal(await way.isVisible(), true, url);
    assert.deepEqual(errors, [], url);
    await context.close();
  }
  const { page, errors, context } = await open('/taisykles-ir-salygos/#atsisakymas');
  await until(page, () => {
    const { top } = document.getElementById('atsisakymas').getBoundingClientRect();
    return top >= 0 && top < 200;
  });
  await page.locator('.legal-document a[href="/sutarties-atsisakymas/"]').click();
  await page.waitForURL('**/sutarties-atsisakymas/');
  await page.locator('.withdrawal-more').click();
  await page.waitForURL('**/taisykles-ir-salygos/#atsisakymas');
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Every screen ----------
async function screens() {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    const { page, context, fill, go } = await visit('/sutarties-atsisakymas/', 'offline', { viewport: { width, height: 740 } });
    const fits = async view =>
      assert.deepEqual(
        await page.evaluate(() => [
          document.documentElement.scrollWidth <= innerWidth,
          [...document.querySelectorAll('.withdrawal .btn, .footer-links a')]
            .filter(x => x.offsetParent && x.scrollWidth > x.clientWidth + 1)
            .map(x => x.textContent)
        ]),
        [true, []],
        `${width} px, ${view}`
      );
    await fits('form');
    await fill();
    await go();
    await shown(page, 'check');
    await fits('check');
    await page.locator('[data-withdrawal-confirm]').click();
    await shown(page, 'mail');
    await fits('mail');
    await context.close();
  }
}

await Promise.all([
  withdraw(),
  visitCancelled(),
  without('offline'),
  without({ status: 503, body: '{"error":"x"}' }),
  without({ status: 404, body: '{"message":"no such function"}' }),
  found(),
  screens()
]);
await finish(
  'Passed: withdrawing from a contract — statement, confirmation, acknowledgement, the email that stands in, both languages, every screen.'
);
