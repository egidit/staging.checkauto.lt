import assert from 'node:assert/strict';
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
    const filename = path.resolve(root, '.' + pathname);
    if (!filename.startsWith(root)) throw new Error('Outside root');
    const data = await fs.readFile(filename);
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
const base = `http://127.0.0.1:${server.address().port}`;

const text = value => value.replace(/\s+/g, ' ').trim();
const NOW = '2026-12-28T09:00:00Z';
const slot = (id, start, service) => ({ slot_id: `${service}-${id}`, service_code: service, start_at: start, end_at: new Date(Date.parse(start) + 7200000).toISOString() });
const freeTimes = service => [
  slot('c', '2027-01-07T12:30:00Z', service),
  slot('b', '2027-01-05T10:00:00Z', service),
  slot('a', '2027-01-05T08:00:00Z', service),
  slot('a-twin', '2027-01-05T08:00:00Z', service),
];
const accepted = (reference, extra) => ({ status: 200, body: { ok: true, reference, requestedStartAt: '2027-01-05T08:00:00Z', ...extra } });

/* Opens the page with a fake booking system; nothing ever reaches the real one. */
async function open({ query = '', lang = 'lt', replies = [], slots = freeTimes, recovered, storage, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date(NOW));
  await page.route('**/*.supabase.co/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    requests.push({ method: request.method(), query: url.search, body: request.postDataJSON() });
    const json = (status, body) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (request.method() === 'POST') {
      const reply = replies.shift();
      return reply === 'offline' ? route.abort() : json(reply.status, reply.body || {});
    }
    if (url.searchParams.has('operationId')) return recovered ? json(200, { booking: recovered }) : json(404, {});
    const result = typeof slots === 'function' ? slots(url.searchParams.get('service'), requests.length) : slots;
    return result === 'error' ? json(500, {}) : result === 'offline' ? route.abort() : json(200, { slots: result });
  });
  if (storage) await page.addInitScript(value => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('checkauto-booking-operation', value); sessionStorage.setItem('seeded', '1'); } }, storage);
  await page.goto(base + '/kontaktai/' + query);
  await page.locator('[data-consent-reject]').click();
  if (lang !== 'lt') await page.evaluate(lang => window.checkautoI18n.setLanguage(lang), lang);
  const step = async number => {
    await page.locator(`[data-step="${number}"].is-settled`).waitFor();
    return page.locator(`[data-step="${number}"]`);
  };
  const flow = {
    chooseService: async code => { await page.locator(`[data-service-option][data-value="${code}"]`).click(); await step(2); },
    chooseTime: async (day, index = 0) => {
      await step(2);
      await page.locator('.booking-day.has-times').nth(day).click();
      await page.locator('[data-booking-slot-options] [data-slot-id]').nth(index).click();
    },
    describeCar: async ({ car = 'Audi A4', town = 'Kaunas', other, address = 'Savanorių pr. 5', link = '' } = {}) => {
      await step(3);
      await page.fill('#contact-listing-url', link);
      await page.fill('#contact-vehicle', car);
      await page.selectOption('#contact-town', town);
      if (other) await page.fill('#contact-other-town', other);
      await page.fill('#contact-address', address);
      await page.locator('[data-step-next]').click();
    },
    introduce: async ({ name = 'A B', phone = '860000000', email = 'a@example.com' } = {}) => {
      await step(4);
      await page.fill('#contact-name', name);
      await page.fill('#contact-phone', phone);
      await page.fill('#contact-email', email);
      await page.locator('[data-terms-consent]').check();
    },
    send: () => page.locator('[data-contact-form-submit]').click(),
  };
  const fill = async (car, person) => {
    await flow.chooseService('full_inspection');
    await flow.chooseTime(0);
    await flow.describeCar(car);
    await flow.introduce(person);
  };
  const close = async () => { assert.deepEqual(errors, []); await context.close(); };
  return { page, requests, step, fill, close, ...flow };
}

/* Waits until the steps have stopped folding and the page has stopped scrolling, counted in drawn frames. */
const rest = page => page.evaluate(() => new Promise(resolve => {
  let previous = '';
  let still = 0;
  const watch = () => {
    const now = [window.scrollY, ...[...document.querySelectorAll('[data-step], .booking-bar')].map(element => element.getBoundingClientRect().top)].join();
    still = now === previous ? still + 1 : 0;
    previous = now;
    if (still >= 40 && document.getAnimations().every(animation => animation.playState !== 'running' || animation.animationName)) resolve(); else requestAnimationFrame(watch);
  };
  watch();
}));

const operation = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null'));
const posts = requests => requests.filter(request => request.method === 'POST').map(request => request.body);
const summary = async (page, view = 'booking-summary') => text((await page.locator(`[data-${view}]`).innerText()).replace(/\n+/g, ' | '));

const tests = {
  async 'sends the whole booking and shows the receipt'() {
    const { page, requests, chooseService, chooseTime, describeCar, introduce, send, close } = await open({ replies: [accepted('REF-1', { emailDelivery: { warning: 'x' } })] });
    await chooseService('full_inspection');
    await chooseTime(0);
    await describeCar({ car: ' Volkswagen Passat, 2016 ', town: 'Vilnius', address: 'Ukmergės g. 1', link: 'example.com/a?b=1' });
    await introduce({ name: ' Vardas Pavardė ', phone: '+370 600 00000' });
    await page.locator('[data-note-toggle]').click();
    await page.fill('#contact-message', 'Pastaba');
    await page.locator('[data-marketing-consent]').check();
    await send();
    await page.locator('[data-booking-done]').waitFor();

    const [body] = posts(requests);
    const { operationId, ...rest } = body;
    assert.match(operationId, /^[0-9a-f-]{36}$/);
    assert.deepEqual(rest, {
      slotId: 'full_inspection-a', serviceCode: 'full_inspection', name: 'Vardas Pavardė', email: 'a@example.com', phone: '+370 600 00000',
      vehicle: 'Volkswagen Passat, 2016', vehicleLocation: 'Vilnius, Ukmergės g. 1', listingUrl: 'https://example.com/a?b=1', message: 'Pastaba', website: '',
      pageUrl: base + '/kontaktai/', language: 'lt', termsAccepted: true, termsTextVersion: 'terms-2026-10-20.2', privacyAccepted: true, privacyTextVersion: 'privacy-2026-10-20',
      marketingConsent: true, marketingConsentTextVersion: 'booking-form-2026-07-02',
    });
    assert.equal(await operation(page), null, 'A finished booking leaves nothing to recover');
    assert.equal(await summary(page, 'booking-done-summary'), 'Patikros tipas | Išsami patikra prieš pirkimą | Laikas | Sausio 5 d., antradienis, 10:00 | Automobilis | Volkswagen Passat, 2016 | Vieta | Vilnius, Ukmergės g. 1 | Kaina | apie 195 € | Su kelione į Vilnių. Tikslią kainą suderinsime prieš vizitą. | Užklausos numeris | REF-1');
    assert.equal(await page.locator('[data-booking-done-warning]').isVisible(), true, 'A failed confirmation email is mentioned');
    assert.equal(await page.locator('[data-booking-form-view]').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'booking-done-title');
    await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.match(await summary(page, 'booking-done-summary'), /^Inspection type \| Full pre-purchase car inspection \| Time \| Tuesday, 5 January, 10:00 \|.*about €195 .* Request reference \| REF-1$/);
    await close();
  },

  async 'a service in the link skips the first question'() {
    const { page, requests, step, close } = await open({ query: '?service=computer_diagnostics#booking-form' });
    await step(2);
    await page.locator('.has-times').first().waitFor();
    assert.deepEqual(requests.map(request => request.query), ['?service=computer_diagnostics'], 'Free times are asked for once');
    assert.ok(await page.evaluate(() => window.scrollY) < 40, 'The page opens at its title');
    assert.match(await summary(page), /Kompiuterinė diagnostika \| Kaina \| nuo 20 €/);
    await close();
  },

  async 'a taken time leads back to the calendar and keeps the answers'() {
    const { page, requests, fill, chooseTime, step, send, close } = await open({ replies: [{ status: 409, body: { code: 'slot_unavailable' } }, accepted('REF-2')] });
    await fill();
    await send();
    await step(2);
    assert.equal(await page.locator('[data-booking-notice]').innerText(), 'Pasirinktas laikas nebėra prieinamas. Pasirinkite kitą laiką.');
    assert.equal(await page.locator('[data-booking-slot-id]').inputValue(), '');
    await page.locator('.has-times').first().waitFor();
    await chooseTime(1);
    await step(4);
    assert.equal(await page.inputValue('#contact-name'), 'A B');
    await send();
    await page.locator('[data-booking-done]').waitFor();
    const [first, second] = posts(requests);
    assert.equal(second.slotId, 'full_inspection-c');
    assert.notEqual(first.operationId, second.operationId);
    await close();
  },

  async 'errors keep the answers, and the same request can be sent again safely'() {
    const cases = [
      [{ status: 500 }, 'Rezervacijos užklausos nepavyko išsiųsti dėl techninės klaidos. Bandykite dar kartą arba rašykite info@checkauto.lt.', true],
      ['offline', 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.', true],
      [{ status: 200, body: { ok: true } }, 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.', true],
      [{ status: 429 }, 'Išsiųsta per daug užklausų. Bandykite dar kartą vėliau.', true],
      [{ status: 409, body: { code: 'duplicate_booking_request' } }, 'Šiam laikui rezervacijos užklausa jau pateikta. Patikrinkite el. paštą dėl jos numerio.', true],
      [{ status: 422 }, 'Rezervacijos duomenų nepavyko priimti. Patikrinkite laukus ir bandykite dar kartą.', false],
    ];
    const { page, requests, fill, send, close } = await open({ replies: [...cases.map(([reply]) => reply), accepted('REF-3')] });
    await fill();
    for (const [, message, isRecoverable] of cases) {
      await send();
      await page.locator('[data-contact-form-status]').getByText(message, { exact: true }).waitFor();
      assert.equal(Boolean(await operation(page)), isRecoverable, message);
      assert.equal(await page.locator('[data-contact-form-submit]').innerText(), 'Rezervuoti laiką');
      await page.locator('[data-contact-form-submit]:enabled').waitFor();
    }
    await send();
    await page.locator('[data-booking-done]').waitFor();
    const ids = posts(requests).map(body => body.operationId);
    assert.equal(new Set(ids.slice(0, 6)).size, 1, 'Unchanged data keeps its operation, so it can never be booked twice');
    assert.notEqual(ids[6], ids[5], 'Rejected data starts a new operation');
    await close();
  },

  async 'a request sent before a reload is recovered'() {
    const { page, requests, close } = await open({ storage: JSON.stringify({ id: 'op-1', fingerprint: 'x' }), recovered: { reference: 'REF-4', requestedStartAt: '2027-01-05T08:00:00Z' } });
    await page.locator('[data-booking-done]').waitFor();
    assert.deepEqual(requests.map(request => request.query), ['?operationId=op-1']);
    assert.equal(await summary(page, 'booking-done-summary'), 'Laikas | Sausio 5 d., antradienis, 10:00 | Užklausos numeris | REF-4');
    assert.equal(await operation(page), null);
    await close();
  },

  async 'changing the service asks for its times and clears the chosen one'() {
    const { page, requests, chooseService, chooseTime, step, close } = await open();
    await chooseService('full_inspection');
    await chooseTime(0);
    await step(3);
    await page.locator('[data-step="1"] [data-step-edit]').click();
    await step(1);
    await page.locator('[data-service-option][data-value="full_inspection"]').click();
    await step(3);
    assert.equal(requests.length, 1, 'Choosing the same service again keeps the time');
    await page.locator('[data-step="1"] [data-step-edit]').click();
    await step(1);
    await chooseService('computer_diagnostics');
    assert.equal(requests.length, 2);
    assert.equal(await page.locator('[data-booking-slot-id]').inputValue(), '');
    await close();
  },

  async 'the calendar marks today and free days, and busy days offer the nearest time'() {
    const { page, chooseService, close } = await open();
    await chooseService('full_inspection');
    const times = async () => text((await page.locator('.booking-times').innerText()).replace(/\n+/g, ' | '));
    assert.equal(text(await page.locator('[data-month-title]').innerText()), 'Sausis 2027', 'Opens on the first free day');
    assert.equal(await times(), 'Antradienis | Sausio 5 d. | 10:00 | 12:00', 'Repeated times are shown once');
    assert.deepEqual(await page.locator('.has-times').allInnerTexts(), ['5', '7']);
    await page.locator('[data-day="2027-01-06"]').click();
    assert.equal(await times(), 'Šią dieną esame užimti | Sausio 6 d., trečiadienis | Artimiausias laikas | Sausio 7 d., 14:30 | +370 609 45 238');
    await page.locator('[data-nearest]').click();
    assert.equal(await times(), 'Ketvirtadienis | Sausio 7 d. | 14:30');
    await page.locator('[data-month-previous]').click();
    assert.equal(await page.locator('.is-today').innerText(), '28');
    assert.equal(await times(), 'Šiandien esame užimti | Gruodžio 28 d., pirmadienis | Artimiausias laikas | Sausio 5 d., 10:00 | +370 609 45 238');
    assert.equal(await page.locator('[data-month-previous]').isDisabled(), true);
    assert.equal(await page.locator('[data-day="2026-12-27"]').isDisabled(), true, 'Past days cannot be chosen');
    await page.locator('.is-today').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day), '2027-01-04', 'Arrow keys cross into the next month');
    await close();
  },

  async 'no free times, and times that fail to load'() {
    const none = await open({ slots: [] });
    await none.chooseService('full_inspection');
    assert.equal(text((await none.page.locator('.booking-times').innerText()).replace(/\n+/g, ' | ')), 'Šiandien esame užimti | Suderinkime laiką tiesiogiai. | +370 609 45 238 | info@checkauto.lt');
    await none.page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.equal(await none.page.locator('[data-times-title]').innerText(), 'We’re busy today');
    await none.close();

    const failing = await open({ slots: (service, count) => count === 1 ? 'error' : count === 2 ? 'offline' : freeTimes(service) });
    await failing.chooseService('full_inspection');
    await failing.page.getByText('Laisvų laikų nepavyko įkelti dėl techninės klaidos. Bandykite dar kartą.').waitFor();
    await failing.page.locator('[data-booking-slot-retry]').click();
    await failing.page.getByText('Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.').waitFor();
    await failing.page.locator('[data-booking-slot-retry]').click();
    await failing.page.locator('.has-times').first().waitFor();
    assert.equal(await failing.page.locator('[data-booking-slot-retry]').isVisible(), false);
    await failing.close();
  },

  async 'times are Lithuanian wherever the visitor is, and tell repeated hours apart'() {
    const { page, chooseService, chooseTime, close } = await open({
      timezoneId: 'America/Los_Angeles',
      slots: service => [slot('late', '2027-01-05T22:30:00Z', service), slot('x', '2027-10-31T00:30:00Z', service), slot('y', '2027-10-31T01:30:00Z', service)],
    });
    await chooseService('full_inspection');
    assert.equal(await page.locator('[data-times-text]').innerText(), 'Sausio 6 d.');
    await chooseTime(0);
    assert.match(await summary(page), /Sausio 6 d\., trečiadienis, 00:30/);
    await page.locator('[data-step="2"] [data-step-edit]').click();
    for (let month = 0; month < 9; month++) await page.locator('[data-month-next]').click();
    assert.deepEqual(await page.locator('.booking-time').allInnerTexts(), ['03:30 (GMT+3)', '03:30 (GMT+2)']);
    await close();
  },

  async 'required fields, another town and the price'() {
    const { page, requests, chooseService, chooseTime, step, introduce, send, close } = await open({ replies: [accepted('REF-5')] });
    const errors = () => page.locator('.booking-field-error:visible').allInnerTexts();
    await chooseService('full_inspection');
    await chooseTime(0);
    await step(3);
    await page.fill('#contact-listing-url', 'ne nuoroda');
    await page.locator('[data-step-next]').click();
    assert.deepEqual(await errors(), ['Patikrinkite nuorodą, pvz., https://autoplius.lt/…', 'Įrašykite, kokį automobilį tikrinsime.', 'Pasirinkite miestą.', 'Įrašykite, kur stovi automobilis.']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'contact-listing-url');
    await page.selectOption('#contact-town', 'other');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'contact-other-town');
    assert.match(await summary(page), /nuo 100 € \| Tikslią kainą su kelione suderinsime prieš vizitą\./);
    await page.fill('#contact-listing-url', '');
    await page.fill('#contact-vehicle', 'Audi A4');
    await page.fill('#contact-address', 'Y'.repeat(300));
    await page.locator('[data-step-next]').click();
    assert.deepEqual(await errors(), ['Įrašykite miestą arba gyvenvietę.']);
    await page.fill('#contact-other-town', 'X'.repeat(300));
    await page.keyboard.press('Enter');
    await step(4);
    await send();
    assert.deepEqual(await errors(), ['Įveskite vardą ir pavardę.', 'Įveskite telefono numerį.', 'Įveskite el. pašto adresą.', 'Sutikite su taisyklėmis ir privatumo politika.']);
    assert.equal(posts(requests).length, 0);
    await introduce();
    assert.deepEqual(await errors(), []);
    await send();
    await page.locator('[data-booking-done]').waitFor();
    assert.equal(posts(requests)[0].vehicleLocation.length, 200, 'The town and address fit the one location line');
    await close();

    const prices = await open();
    await prices.chooseService('computer_diagnostics');
    await prices.chooseTime(0);
    await prices.step(3);
    await prices.page.selectOption('#contact-town', 'Kaunas');
    assert.match(await summary(prices.page), /Kaina \| 20 € \| Kelionė Kaune nemokama\./);
    await prices.page.evaluate(() => window.checkautoPricing.update({ computer_diagnostics: 25, full_inspection: 'abc', travelPerKm: 1 }));
    await prices.page.selectOption('#contact-town', 'Alytus');
    assert.match(await summary(prices.page), /apie 155 €/, 'New prices reach the summary');
    assert.deepEqual((await prices.page.locator('[data-service-price]').allTextContents()).map(text), ['nuo 100 €', 'nuo 25 €'], 'A broken price leaves the current one');
    await prices.close();
  },

  async 'labels rest inside empty fields and float on focus or with a value'() {
    const { page, chooseService, chooseTime, step, close } = await open();
    const look = id => page.evaluate(async id => {
      const control = document.getElementById(id);
      const label = document.querySelector(`label[for="${id}"]`);
      await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})));
      const field = control.getBoundingClientRect();
      const box = label.getBoundingClientRect();
      return {
        place: (box.top + box.bottom) / 2 < field.top + field.height * 0.4 ? 'floated' : 'resting',
        example: control.tagName === 'SELECT' ? getComputedStyle(control).color !== 'rgba(0, 0, 0, 0)' : getComputedStyle(control, '::placeholder').opacity === '1',
      };
    }, id);
    await chooseService('full_inspection');
    await chooseTime(0);
    await step(3);
    for (const id of ['contact-listing-url', 'contact-vehicle', 'contact-town', 'contact-address']) {
      assert.deepEqual(await look(id), { place: 'resting', example: false }, `${id}: only the label while empty`);
      await page.focus('#' + id);
      assert.deepEqual(await look(id), { place: 'floated', example: true }, `${id}: the example on focus`);
    }
    await page.fill('#contact-vehicle', 'Audi A4');
    await page.selectOption('#contact-town', 'Kaunas');
    await page.focus('#contact-address');
    assert.equal((await look('contact-vehicle')).place, 'floated', 'The label stays up with a value');
    assert.equal((await look('contact-town')).place, 'floated');
    await page.fill('#contact-vehicle', '');
    await page.focus('#contact-address');
    assert.equal((await look('contact-vehicle')).place, 'resting', 'The label returns to an emptied field');
    assert.deepEqual(await page.$$eval('.booking-input :is(input, textarea)', items => items.filter(item => !item.placeholder.trim()).map(item => item.id)), [], 'Every field has an example, which the label relies on');
    await close();
  },

  async 'every text has a translation and switching language keeps the answers'() {
    const html = await fs.readFile(path.join(root, 'kontaktai/index.html'), 'utf8');
    const english = Object.assign({}, ...await Promise.all(['common', 'contact'].map(async chunk => JSON.parse(await fs.readFile(path.join(root, `lang/en/${chunk}.json`), 'utf8')))));
    const keys = [...new Set([...html.matchAll(/data-i18n(?:-aria|-placeholder)?="([^"]+)"/g)].map(match => match[1]))];
    assert.deepEqual(keys.filter(key => typeof key.split('.').reduce((value, part) => value?.[part], english) !== 'string'), []);

    const { page, fill, close } = await open();
    await fill({ town: 'Vilnius' });
    await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.match(await summary(page), /^Inspection type \| Full pre-purchase car inspection \| Time \| Tuesday, 5 January, 10:00 \| Car \| Audi A4 \| Place \| Vilnius, Savanorių pr\. 5 \| Price \| about €195 \| Includes travel to Vilnius/);
    assert.equal(await page.locator('[data-booking-slot-id]').inputValue(), 'full_inspection-a');
    assert.doesNotMatch(await page.locator('main').innerText(), /[ąčęėįšųūž](?!.*(pr\.|Klaip|Šiaul|Panev|Marij))/i, 'No Lithuanian is left in the English page');
    await page.evaluate(() => window.checkautoI18n.setLanguage('lt'));
    assert.match(await summary(page), /^Patikros tipas \| Išsami patikra prieš pirkimą \| Laikas \| Sausio 5 d\., antradienis, 10:00/);
    await close();
  },

  async 'layout on every size, in both languages, with very long answers'() {
    const long = { car: 'Volkswagen Passat Variant Alltrack 2.0 TDI 4Motion Highline Business Edition, 2016 m., automatinė pavarų dėžė, sidabrinė, kablys, panoraminis stogas', town: 'Marijampolė', address: 'Savanorių prospektas 178A, automobilių aikštelė už prekybos centro, trečia eilė nuo įvažiavimo, klausti pardavėjo' };
    await Promise.all([[320, 640], [390, 844], [600, 900], [768, 1024], [1000, 760], [1440, 900]].map(async ([width, height], index) => {
      const lang = index % 2 ? 'en' : 'lt';
      const { page, chooseService, chooseTime, describeCar, introduce, step, send, close } = await open({ viewport: { width, height }, lang, replies: [accepted('REF-6')] });
      const check = async name => {
        const problems = await page.evaluate(async () => {
          const found = [];
          if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
          document.querySelectorAll('.booking-step, .booking-service, .booking-calendar, .booking-times, .booking-nearest, .booking-field, .booking-summary, .booking-next').forEach(element => {
            if (element.offsetParent && element.scrollWidth > element.clientWidth + 1) found.push(`${element.className} is cut off`);
          });
          document.querySelectorAll('.booking-input label').forEach(label => {
            if (label.offsetParent && label.scrollWidth > label.clientWidth + 1) found.push(`the label "${label.textContent.trim()}" is cut off`);
          });
          /* No letter may lie behind a visible pixel of the illustration. */
          for (const order of document.querySelectorAll('.booking-order')) {
            const art = order.querySelector('.booking-order-art');
            if (!order.offsetParent) continue;
            await art.decode();
            const canvas = Object.assign(document.createElement('canvas'), { width: 544, height: 453 });
            const context = canvas.getContext('2d');
            context.drawImage(art, 0, 0, 544, 453);
            const alpha = context.getImageData(0, 0, 544, 453).data;
            const box = art.getBoundingClientRect();
            for (const element of document.querySelectorAll('.booking-summary dt, .booking-summary dd, .booking-summary strong, .booking-summary small, .booking-summary b, .booking-summary-empty, .booking-order-title, .booking-done h1, .booking-done .booking-intro')) {
              if (!element.offsetParent) continue;
              const range = document.createRange();
              range.selectNodeContents(element);
              const isCovered = [...range.getClientRects()].some(rect => {
                for (let y = rect.top; y < rect.bottom; y += 2) for (let x = rect.left; x < rect.right; x += 2) {
                  const column = Math.round((x - box.left) / box.width * 544);
                  const row = Math.round((y - box.top) / box.height * 453);
                  if (column >= 0 && row >= 0 && column < 544 && row < 453 && alpha[(row * 544 + column) * 4 + 3] > 110) return true;
                }
                return false;
              });
              if (isCovered) found.push(`the illustration covers "${element.textContent.slice(0, 30)}"`);
            }
          }
          return found;
        });
        assert.deepEqual(problems, [], `${width}px/${lang}: ${name}`);
      };
      const openStepShows = async number => {
        await step(number);
        await rest(page);
        const [top, header] = await page.evaluate(number => [document.querySelector(`[data-step="${number}"]`).getBoundingClientRect().top, document.querySelector('.site-header').getBoundingClientRect().bottom], number);
        assert.ok(top >= header - 1 && top < height * 0.6, `${width}px/${lang}: step ${number} starts at ${Math.round(top)}px`);
      };
      await check('start');
      await chooseService('full_inspection');
      await page.locator('.has-times').first().waitFor();
      await openStepShows(2);
      await check('calendar');
      if (width === 390) {
        await rest(page);
        const [last, bar] = await page.evaluate(() => [document.querySelector('.booking-time:last-child').getBoundingClientRect().bottom, document.querySelector('.booking-bar').getBoundingClientRect().top]);
        assert.ok(last <= bar, `The times show above the bar on a phone (${Math.round(last)} / ${Math.round(bar)})`);
      }
      await page.locator('[data-day="2027-01-06"]').click();
      await check('busy day');
      await chooseTime(0);
      await openStepShows(3);
      await describeCar(long);
      await openStepShows(4);
      await check('contact details');
      await send();
      await check('errors');
      await introduce();
      await check('filled in');
      await send();
      await page.locator('[data-booking-done]').waitFor();
      await check('receipt');
      await rest(page);
      assert.equal(await page.evaluate(() => window.scrollY), 0, `${width}px/${lang}: the receipt opens at the top`);
      await close();
    }));
  },

  async 'closed steps are out of reach, and reduced motion is respected'() {
    const { page, chooseService, close } = await open({ reducedMotion: 'reduce' });
    assert.deepEqual(await page.$$eval('[data-step-fold]', folds => folds.map(fold => fold.inert)), [false, true, true, true]);
    await chooseService('full_inspection');
    assert.deepEqual(await page.$$eval('[data-step-fold]', folds => folds.map(fold => fold.inert)), [true, false, true, true]);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'booking-step-2-title');
    assert.equal(await page.locator('[data-step="1"] [data-step-edit]').isVisible(), true);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.booking-fold')).transitionDuration), '0s');
    await close();
  },
};

try {
  const results = await Promise.allSettled(Object.entries(tests).map(async ([name, run]) => {
    try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
  }));
  const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
  failures.forEach(error => console.error(error.stack.split('\n').slice(0, 24).join('\n') + '\n'));
  assert.equal(failures.length, 0, `${failures.length} booking tests failed`);
  console.log(`Passed: ${Object.keys(tests).length} booking tests: request contents, errors and recovery, calendar, prices, LT/EN, 320–1440px, keyboard and reduced motion.`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
