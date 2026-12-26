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
    const filename = path.resolve(root, `.${pathname}`);
    if (!filename.startsWith(root)) throw new Error('Outside root');
    const data = await fs.readFile(filename);
    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.svg': 'image/svg+xml'
    };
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
const slot = (id, start, service) => ({
  slot_id: `${service}-${id}`,
  service_code: service,
  start_at: start,
  end_at: new Date(Date.parse(start) + 7200000).toISOString()
});
const freeTimes = service => [
  slot('c', '2027-01-07T12:30:00Z', service),
  slot('b', '2027-01-05T10:00:00Z', service),
  slot('a', '2027-01-05T08:00:00Z', service),
  slot('a-twin', '2027-01-05T08:00:00Z', service)
];
const accepted = (reference, extra) => ({ status: 200, body: { ok: true, reference, requestedStartAt: '2027-01-05T08:00:00Z', ...extra } });

// Opens the page with a fake booking system; nothing ever reaches the real one.
async function open({
  query = '',
  lang = 'lt',
  replies = [],
  slots = freeTimes,
  recovered,
  storage,
  visit,
  now = NOW,
  before,
  ...options
} = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  // The fake clock also hides how the page was opened (a link, a reload, Back), and the page needs to know that. This
  // early Safari knows it only by the older name.
  await context.addInitScript(() => {
    window.openedBy = [{ type: ['navigate', 'reload', 'back_forward'][performance.navigation.type] }];
  });
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(() => {
    performance.getEntriesByType = () => window.openedBy;
  });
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
    if (url.searchParams.has('operationId')) {
      const found = typeof recovered === 'function' ? recovered(url.searchParams.get('operationId')) : recovered;
      return found ? json(200, { booking: found }) : json(404, {});
    }
    const result = typeof slots === 'function' ? slots(url.searchParams.get('service'), requests.length) : slots;
    return result === 'error' ? json(500, {}) : result === 'offline' ? route.abort() : json(200, { slots: result });
  });
  if (storage)
    await page.addInitScript(value => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('checkauto-booking-operation', value);
        sessionStorage.setItem('seeded', '1');
      }
    }, storage);
  if (visit)
    await page.addInitScript(value => {
      if (!sessionStorage.getItem('checkauto-visit')) sessionStorage.setItem('checkauto-visit', value);
    }, JSON.stringify(visit));
  if (before) await page.addInitScript(before);
  // The test tool scrolls to what it is about to click. With the site's smooth scrolling Safari's engine glides there
  // and the click lands beside it, which never happens to a finger; the page's own moves stay smooth.
  await page.addInitScript(() =>
    window.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.scrollBehavior = 'auto';
    })
  );
  await page.goto(`${base}/kontaktai/${query}`);
  if (lang !== 'lt') await page.evaluate(lang => window.checkautoI18n.setLanguage(lang), lang);
  const step = async number => {
    await page.locator(`[data-step="${number}"].is-settled`).waitFor();
    return page.locator(`[data-step="${number}"]`);
  };
  const flow = {
    chooseService: async (code, town = 'Kaunas') => {
      const card = page.locator(`[data-service-option][data-value="${code}"]`);
      const isTown = (await page.inputValue('#contact-town')) === town;
      // Once there is a service, the town leads on by itself.
      if (!isTown && (await page.locator('[data-service-option][aria-pressed="true"]').count())) {
        await card.click();
        await page.selectOption('#contact-town', town);
      } else {
        if (!isTown) await page.selectOption('#contact-town', town);
        await card.click();
      }
      await step(2);
    },
    chooseTime: async (day, index = 0) => {
      await step(2);
      await page.locator('.booking-day.has-times').nth(day).click();
      await page.locator('[data-booking-slot-options] [data-slot-id]').nth(index).click();
    },
    describeCar: async ({ car = 'Audi A4', address = 'Savanorių pr. 5' } = {}) => {
      await step(3);
      await page.fill('#contact-vehicle', car);
      await page.fill('#contact-address', address);
      await page.locator('[data-step-next]').click();
    },
    introduce: async ({ name = 'A B', phone = '860000000', email = 'a@example.com' } = {}) => {
      await step(4);
      await page.fill('#contact-name', name);
      await page.fill('#contact-phone', phone);
      await page.fill('#contact-email', email);
      await page.locator('[data-terms-consent]').check();
      await page.locator('[data-early-service-consent]').check();
    },
    send: () => page.locator('[data-contact-form-submit]').click()
  };
  const fill = async ({ town, ...car } = {}, person) => {
    await flow.chooseService('full_inspection', town);
    await flow.chooseTime(0);
    await flow.describeCar(car);
    await flow.introduce(person);
  };
  const close = async () => {
    assert.deepEqual(errors, []);
    await context.close();
  };
  return { page, requests, step, fill, close, ...flow };
}

// Waits until the steps have stopped folding and the page has stopped scrolling, counted in drawn frames.
const rest = page =>
  page.evaluate(
    () =>
      new Promise(resolve => {
        let previous = '';
        let still = 0;
        const watch = () => {
          const now = [
            scrollY,
            ...[...document.querySelectorAll('[data-step], .booking-bar')].map(element => element.getBoundingClientRect().top)
          ].join();
          still = now === previous ? still + 1 : 0;
          previous = now;
          if (still >= 40 && document.getAnimations().every(animation => animation.playState !== 'running' || animation.animationName))
            resolve();
          else requestAnimationFrame(watch);
        };
        watch();
      })
  );

// As a phone or a computer pastes: the whole text at once.
const paste = (page, selector, value) =>
  page.evaluate(
    ([selector, value]) => {
      const field = document.querySelector(selector);
      field.focus();
      field.value = value;
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
    },
    [selector, value]
  );

// The visitor leaves the tab open and looks at it again at another time.
const comeBack = async (page, time) => {
  const look = hidden =>
    page.evaluate(hidden => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await look(true);
  await page.clock.setFixedTime(new Date(time));
  await look(false);
};

const stored = (page, name) => page.evaluate(name => window.checkautoVisit.get(name), name);
const operation = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('checkauto-booking-operation') || 'null'));
const posts = requests => requests.filter(request => request.method === 'POST').map(request => request.body);
const summary = async (page, view = 'booking-summary') => text((await page.locator(`[data-${view}]`).innerText()).replace(/\n+/g, ' | '));

const tests = {
  async 'sends the whole booking and shows the receipt'() {
    const { page, requests, chooseService, chooseTime, step, introduce, send, close } = await open({
      replies: [accepted('REF-1', { pendingExpiresAt: '2026-12-28T10:30:00Z', emailDelivery: { warning: 'x' } })]
    });
    await chooseService('full_inspection', 'Vilnius');
    await chooseTime(0);
    await step(3);
    await paste(page, '#contact-vehicle', 'example.com/a?b=1');
    await page.fill('#contact-vehicle', ' Volkswagen Passat, 2016 ');
    await page.fill('#contact-address', ' Ukmergės g. 1 ');
    await page.locator('[data-note-toggle]').click();
    await page.fill('#contact-message', 'Pastaba');
    await page.locator('[data-step-next]').click();
    await introduce({ name: ' Vardas Pavardė ', phone: '+370 600 00000' });
    await page.locator('[data-marketing-consent]').check();
    await send();
    await page.locator('[data-booking-done]').waitFor();

    const [body] = posts(requests);
    const { operationId, ...rest } = body;
    assert.match(operationId, /^[0-9a-f-]{36}$/);
    assert.deepEqual(rest, {
      slotId: 'full_inspection-a',
      serviceCode: 'full_inspection',
      name: 'Vardas Pavardė',
      email: 'a@example.com',
      phone: '+370 600 00000',
      vehicle: 'Volkswagen Passat, 2016',
      vehicleLocation: 'Vilnius, Ukmergės g. 1',
      listingUrl: 'https://example.com/a?b=1',
      message: 'Pastaba',
      website: '',
      pageUrl: `${base}/kontaktai/`,
      language: 'lt',
      termsAccepted: true,
      termsTextVersion: 'terms-2026-12-26',
      privacyAccepted: true,
      privacyTextVersion: 'privacy-2026-12-25',
      earlyServiceConsent: true,
      earlyServiceConsentTextVersion: 'early-service-consent-2026-10-19',
      marketingConsent: true,
      marketingConsentTextVersion: 'booking-form-2026-07-02'
    });
    assert.equal(await operation(page), null, 'A finished booking leaves nothing to recover');
    assert.equal(await stored(page, 'booking'), undefined, 'and no unfinished form');
    assert.equal(await page.locator('[data-done-intro]').innerText(), 'Atsakysime el. paštu šiandien iki 12:30.');
    assert.equal(
      await summary(page, 'booking-done-summary'),
      'Patikros tipas | Išsami patikra prieš pirkimą | Laikas | Sausio 5 d., antradienis, 10:00 | Automobilis | Volkswagen Passat, 2016 | Vieta | Vilnius, Ukmergės g. 1 | Kaina | apie 195 € | Su kelione. Tikslią kainą suderinsime prieš vizitą. | Užklausos numeris | REF-1'
    );
    assert.equal(await page.locator('[data-booking-done-warning]').isVisible(), true, 'A failed confirmation email is mentioned');
    assert.equal(await page.locator('[data-booking-form-view]').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'booking-done-title');
    await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.match(
      await summary(page, 'booking-done-summary'),
      /^Inspection type \| Full pre-purchase car inspection \| Time \| Tuesday, 5 January, 10:00 \|.*about €195 .* Request reference \| REF-1$/
    );
    assert.equal(await page.locator('[data-done-intro]').innerText(), 'We’ll email our answer by 12:30 today.');
    await close();
  },

  async 'a town and a car are enough about the place and the car'() {
    const { page, requests, chooseService, chooseTime, describeCar, introduce, send, close } = await open({ replies: [accepted('REF-7')] });
    await chooseService('full_inspection', 'Klaipėda');
    await chooseTime(0);
    await describeCar({ car: 'VW', address: '' });
    await introduce();
    await send();
    await page.locator('[data-booking-done]').waitFor();
    const [body] = posts(requests);
    assert.deepEqual([body.vehicle, body.vehicleLocation, body.listingUrl], ['VW', 'Klaipėda', '']);
    await close();
  },

  async 'a service in the link is chosen already, and a remembered town skips the first question'() {
    const first = await open({ query: '?service=computer_diagnostics#booking-form' });
    await first.step(1);
    assert.equal(await first.page.locator('[data-value="computer_diagnostics"]').getAttribute('aria-pressed'), 'true');
    assert.ok((await first.page.evaluate(() => scrollY)) < 40, 'The page opens at its title');
    assert.match(await summary(first.page), /Kompiuterinė diagnostika \| Kaina \| nuo 20 €/);
    await first.page.selectOption('#contact-town', 'Vilnius');
    await first.step(2);
    await first.page.locator('.has-times').first().waitFor();
    assert.deepEqual(
      first.requests.map(request => request.query),
      ['?service=computer_diagnostics'],
      'Free times are asked for once'
    );
    assert.match(await summary(first.page), /apie 115 €/);
    await first.close();

    const second = await open({ query: '?service=full_inspection', visit: { town: 'Klaipėda' } });
    await second.step(2);
    assert.match(await summary(second.page), /apie 305 €/);
    await second.close();
  },

  async 'a card without a town asks for the town and leads on once it is chosen'() {
    const { page, step, close } = await open();
    await page.locator('[data-value="full_inspection"]').click();
    assert.deepEqual(await page.locator('.booking-field-error:visible').allInnerTexts(), ['Pasirinkite miestą.']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'contact-town');
    await page.selectOption('#contact-town', 'Klaipėda');
    assert.deepEqual((await page.locator('[data-service-price]').allTextContents()).map(text), [
      'apie 305 € su kelione',
      'apie 225 € su kelione'
    ]);
    await step(2);
    await close();
  },

  async 'a taken time leads back to the calendar and keeps the answers'() {
    const { page, requests, fill, chooseTime, step, send, close } = await open({
      replies: [{ status: 409, body: { code: 'slot_unavailable' } }, accepted('REF-2')]
    });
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
      [
        { status: 500 },
        'Rezervacijos užklausos nepavyko išsiųsti dėl techninės klaidos. Bandykite dar kartą arba rašykite info@checkauto.lt.',
        true
      ],
      ['offline', 'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.', true],
      [
        { status: 200, body: { ok: true } },
        'Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.',
        true
      ],
      [{ status: 429 }, 'Išsiųsta per daug užklausų. Bandykite dar kartą vėliau.', true],
      [
        { status: 409, body: { code: 'duplicate_booking_request' } },
        'Šiam laikui rezervacijos užklausa jau pateikta. Patikrinkite el. paštą dėl jos numerio.',
        true
      ],
      [{ status: 422 }, 'Rezervacijos duomenų nepavyko priimti. Patikrinkite laukus ir bandykite dar kartą.', false]
    ];
    const { page, requests, fill, send, close } = await open({ replies: [...cases.map(([reply]) => reply), accepted('REF-3')] });
    await fill();
    for (const [, message, isRecoverable] of cases) {
      await send();
      await page.locator('[data-contact-form-status]').getByText(message, { exact: true }).waitFor();
      assert.equal(Boolean(await operation(page)), isRecoverable, message);
      assert.equal(await page.locator('[data-contact-form-submit]').innerText(), 'Rezervuoti ir mokėti po patikros');
      await page.locator('[data-contact-form-submit]:enabled').waitFor();
    }
    await send();
    await page.locator('[data-booking-done]').waitFor();
    const ids = posts(requests).map(body => body.operationId);
    assert.equal(new Set(ids.slice(0, 6)).size, 1, 'Unchanged data keeps its operation, so it can never be booked twice');
    assert.notEqual(ids[6], ids[5], 'Rejected data starts a new operation');
    await close();
  },

  async 'a reply that is lost never leads to a second booking'() {
    // The booking system has saved the request and holds its time, but the visitor never hears of it.
    let isSaved = false;
    let isFound = false;
    const { page, requests, fill, step, send, close } = await open({
      replies: ['offline', accepted('REF-10')],
      slots: service => freeTimes(service).filter(item => !isSaved || !item.start_at.startsWith('2027-01-05T08')),
      recovered: () => (isFound ? { reference: 'REF-10', requestedStartAt: '2027-01-05T08:00:00Z' } : null)
    });
    await fill();
    await send();
    await page.locator('[data-contact-form-status]').getByText('Nepavyko susisiekti', { exact: false }).waitFor();
    isSaved = true;
    const pending = await operation(page);
    await comeBack(page, '2026-12-28T10:00:00Z');
    await page.waitForTimeout(400);
    await step(4);
    assert.match(await summary(page), /Sausio 5 d\., antradienis, 10:00/, 'Its own time does not look taken');
    await send();
    await page.locator('[data-booking-done]').waitFor();
    const ids = posts(requests).map(body => body.operationId);
    assert.deepEqual([ids[0], ids[1]], [pending.id, pending.id], 'Sent again, it is recognised as the same request');
    await close();

    isSaved = false;
    const later = await open({
      replies: ['offline'],
      slots: service => freeTimes(service).filter(item => !isSaved || !item.start_at.startsWith('2027-01-05T08')),
      recovered: () => (isFound ? { reference: 'REF-11', requestedStartAt: '2027-01-05T08:00:00Z' } : null)
    });
    await later.fill();
    await later.send();
    await later.page.locator('[data-contact-form-status]').getByText('Nepavyko susisiekti', { exact: false }).waitFor();
    isSaved = true;
    await later.page.reload();
    await later.step(4);
    await later.page.waitForTimeout(400);
    assert.match(await summary(later.page), /Sausio 5 d\., antradienis, 10:00/, 'Nor after a reload');
    isFound = true;
    await comeBack(later.page, '2026-12-28T10:00:00Z');
    await later.page.locator('[data-booking-done]').waitFor();
    assert.match(await summary(later.page, 'booking-done-summary'), /REF-11/, 'The request is found once the connection is back');
    assert.equal(await operation(later.page), null);
    await later.close();
  },

  async 'a town changed at the last moment asks for the place again'() {
    const { page, requests, fill, step, send, close } = await open({ replies: [accepted('REF-12')] });
    await fill({ town: 'Vilnius', address: 'Gedimino pr. 5' });
    const change = async town => {
      await page.locator('[data-step="1"] [data-step-edit]').click();
      await step(1);
      await page.selectOption('#contact-town', town);
    };
    await change('other');
    await step(3);
    assert.equal(await page.inputValue('#contact-address'), '', 'An address belongs to its town');
    await page.fill('#contact-address', 'Jonava, Kauno g. 5');
    await page.locator('[data-step-next]').click();
    await step(4);
    await change('Kaunas');
    await step(4);
    await send();
    await page.locator('[data-booking-done]').waitFor();
    assert.equal(posts(requests)[0].vehicleLocation, 'Kaunas');
    await close();
  },

  async 'a request sent before a reload is recovered'() {
    const { page, requests, close } = await open({
      storage: JSON.stringify({ id: 'op-1', fingerprint: 'x' }),
      recovered: { reference: 'REF-4', requestedStartAt: '2027-01-05T08:00:00Z' }
    });
    await page.locator('[data-booking-done]').waitFor();
    assert.deepEqual(
      requests.map(request => request.query),
      ['?operationId=op-1']
    );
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

  async 'the calendar shows one month, turns to the next one from its paler days, and busy days offer the nearest time'() {
    const { page, chooseService, step, close } = await open();
    await chooseService('full_inspection');
    const times = async () => text((await page.locator('.booking-times').innerText()).replace(/\n+/g, ' | '));
    const month = async () => text(await page.locator('[data-month-title]').innerText());
    const days = selector => page.locator(selector).evaluateAll(items => items.map(item => item.dataset.day.slice(5)));
    assert.equal(await month(), 'Sausis 2027', 'Opens on the first free day');
    assert.equal(await times(), 'Antradienis | Sausio 5 d. | 10:00 | 12:00', 'Repeated times are shown once');
    assert.deepEqual(await days('.has-times'), ['01-05', '01-07']);
    assert.deepEqual(
      await days('.is-other-month'),
      ['12-28', '12-29', '12-30', '12-31'],
      'Days of the other month complete the first week'
    );
    assert.deepEqual(await days('.is-today'), ['12-28']);

    await page.locator('[data-day="2027-01-06"]').click();
    assert.equal(
      await times(),
      'Šią dieną esame užimti | Sausio 6 d., trečiadienis | Artimiausias laikas | Sausio 7 d., 14:30 | +370 609 45 238'
    );
    await page.locator('[data-day="2026-12-30"]').click();
    assert.equal(await month(), 'Gruodis 2026', 'A paler day turns to its own month');
    assert.equal(await page.locator('[data-day="2026-12-30"]').getAttribute('aria-pressed'), 'true');
    assert.equal(
      await times(),
      'Šią dieną esame užimti | Gruodžio 30 d., trečiadienis | Artimiausias laikas | Sausio 5 d., 10:00 | +370 609 45 238'
    );
    assert.deepEqual(
      [(await days('.booking-day')).at(0), (await days('.booking-day')).at(-1)],
      ['12-28', '01-10'],
      'Weeks that are over are left out, and at least two are shown'
    );
    assert.equal(await page.locator('[data-month-previous]').isDisabled(), true);
    await page.locator('[data-day="2027-01-07"]').click();
    assert.equal(await month(), 'Sausis 2027');
    assert.equal(await times(), 'Ketvirtadienis | Sausio 7 d. | 14:30');

    await page.locator('[data-month-previous]').click();
    await page.locator('.is-today').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day), '2027-01-04', 'Arrow keys cross into the next month');
    assert.equal(await month(), 'Sausis 2027');
    await page.locator('[data-nearest]').click();
    await step(3);
    assert.match(await summary(page), /Laikas \| Sausio 5 d\., antradienis, 10:00/, 'The nearest time is booked with one tap');
    await close();

    const midweek = await open({ now: '2026-12-30T09:00:00Z' });
    await midweek.chooseService('full_inspection');
    await midweek.page.locator('[data-day="2026-12-31"]').click();
    assert.deepEqual(
      await midweek.page.locator('.booking-day:disabled').evaluateAll(items => items.map(item => item.dataset.day)),
      ['2026-12-28', '2026-12-29'],
      'Past days cannot be chosen'
    );
    await midweek.close();
  },

  async 'no free times, and times that fail to load'() {
    const none = await open({ slots: [] });
    await none.chooseService('full_inspection');
    assert.equal(
      text((await none.page.locator('.booking-calendar').innerText()).replace(/\n+/g, ' | ')),
      'Suderinkime laiką tiesiogiai | Paskambinkite arba parašykite, rasime jums tinkamą laiką. | +370 609 45 238 | info@checkauto.lt',
      'Without times there is no calendar either'
    );
    assert.equal(await none.page.locator('[data-step="3"]').isVisible(), false, 'and no steps that cannot be reached');
    await none.page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.equal(await none.page.locator('[data-times-title]').innerText(), 'Let’s arrange a time directly');
    await none.close();

    const failing = await open({ slots: (service, count) => (count === 1 ? 'error' : count === 2 ? 'offline' : freeTimes(service)) });
    await failing.chooseService('full_inspection');
    await failing.page.getByText('Laisvų laikų nepavyko įkelti dėl techninės klaidos. Bandykite dar kartą.').waitFor();
    await failing.page.locator('[data-booking-slot-retry]').click();
    await failing.page
      .getByText('Nepavyko susisiekti su rezervacijos sistema. Patikrinkite interneto ryšį ir bandykite dar kartą.')
      .waitFor();
    await failing.page.locator('[data-booking-slot-retry]').click();
    await failing.page.locator('.has-times').first().waitFor();
    assert.equal(await failing.page.locator('[data-booking-slot-retry]').isVisible(), false);
    await failing.close();
  },

  async 'times are Lithuanian wherever the visitor is, and tell repeated hours apart'() {
    const { page, chooseService, chooseTime, close } = await open({
      timezoneId: 'America/Los_Angeles',
      slots: service => [
        slot('late', '2027-01-05T22:30:00Z', service),
        slot('x', '2027-10-31T00:30:00Z', service),
        slot('y', '2027-10-31T01:30:00Z', service)
      ]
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
    await chooseService('full_inspection', 'other');
    assert.match(await summary(page), /nuo 100 € \| Tikslią kainą su kelione suderinsime prieš vizitą\./);
    await chooseTime(0);
    await step(3);
    await page.locator('[data-step-next]').click();
    assert.deepEqual(await errors(), ['Įrašykite, kokį automobilį tikrinsime.', 'Įrašykite, kur stovi automobilis.']);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'contact-vehicle');
    assert.equal(text(await page.locator('label[for="contact-address"]').innerText()), 'Miestas ir adresas *');
    await page.fill('#contact-vehicle', 'Audi A4');
    await page.fill('#contact-address', 'Y'.repeat(300));
    await page.keyboard.press('Enter');
    await step(4);
    await send();
    assert.deepEqual(await errors(), [
      'Įveskite vardą ir pavardę.',
      'Įveskite telefono numerį.',
      'Įveskite el. pašto adresą.',
      'Sutikite su taisyklėmis ir privatumo politika.',
      'Pažymėkite, kad prašote paslaugos pasirinktu laiku.'
    ]);
    assert.equal(posts(requests).length, 0);
    for (const [phone, isValid] of [
      ['1234567', false],
      ['abcdefgh', false],
      ['a@example.com', false],
      ['+370 600 00000', true],
      ['(8-600) 00 000', true],
      ['860000000', true]
    ]) {
      await page.fill('#contact-phone', phone);
      assert.equal((await errors()).includes('Įveskite tinkamą telefono numerį.'), !isValid, phone);
    }
    await introduce();
    await page.locator('[data-early-service-consent]').uncheck();
    await send();
    assert.deepEqual(
      await errors(),
      ['Pažymėkite, kad prašote paslaugos pasirinktu laiku.'],
      'The request to begin within 14 days cannot be passed over'
    );
    assert.equal(posts(requests).length, 0);
    await page.locator('[data-early-service-consent]').check();
    assert.deepEqual(await errors(), []);
    await send();
    await page.locator('[data-booking-done]').waitFor();
    assert.equal(posts(requests)[0].vehicleLocation, 'Y'.repeat(148), 'Anywhere else the visitor writes the place');
    await close();

    const prices = await open();
    await prices.chooseService('computer_diagnostics', 'Kaunas');
    assert.match(await summary(prices.page), /Kaina \| 20 € \| Kelionė Kaune nemokama\./);
    await prices.page.evaluate(() => window.checkautoPricing.update({ computer_diagnostics: 25, full_inspection: 'abc', travelPerKm: 1 }));
    await prices.page.locator('[data-step="1"] [data-step-edit]').click();
    await prices.step(1);
    await prices.page.selectOption('#contact-town', 'Alytus');
    assert.match(await summary(prices.page), /apie 155 €/, 'New prices reach the summary');
    await prices.page.selectOption('#contact-town', 'other');
    assert.deepEqual(
      (await prices.page.locator('[data-service-price]').allTextContents()).map(text),
      ['nuo 100 €', 'nuo 25 €'],
      'A broken price leaves the current one'
    );
    await prices.close();
  },

  async 'the town list works with arrow keys'() {
    const { page, step, close } = await open({ query: '?service=full_inspection', reducedMotion: 'reduce' });
    await page.focus('#contact-town');
    for (let press = 0; press < 2; press++) await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(600);
    assert.equal(await page.inputValue('#contact-town'), 'Vilnius', 'Every town can be reached');
    await step(1);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await step(2);
    await close();
  },

  async 'copied phone numbers and older iPhones'() {
    const { page, requests, fill, send, close } = await open({
      replies: [accepted('REF-13')],
      before: () => {
        delete Crypto.prototype.randomUUID;
      }
    });
    await fill();
    await paste(page, '#contact-phone', '\u202A+370\u00A0600\u201100000\u202C');
    assert.equal(await page.inputValue('#contact-phone'), '+370 600-00000');
    await send();
    await page.locator('[data-booking-done]').waitFor();
    assert.match(
      posts(requests)[0].operationId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      'as the booking system demands'
    );
    await close();
  },

  async 'nothing is said twice'() {
    // On a computer the card beside the steps holds the answers, on a phone the steps do; the line at the bottom has
    // only the price.
    const seen = page =>
      page.evaluate(() => {
        const words = document.querySelector('.booking-page').innerText.replace(/\u00a0/g, ' ');
        return Object.fromEntries(
          ['Išsami patikra', 'Sausio 5 d.', 'Audi A4', 'Vilnius', 'Savanorių pr. 5', '195 €'].map(word => [
            word,
            words.split(word).length - 1
          ])
        );
      });
    const once = { 'Išsami patikra': 1, 'Sausio 5 d.': 1, 'Audi A4': 1, Vilnius: 1, 'Savanorių pr. 5': 1, '195 €': 1 };
    for (const options of [{}, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
      const { page, chooseService, chooseTime, describeCar, step, close } = await open(options);
      await chooseService('full_inspection', 'Vilnius');
      await chooseTime(0);
      await describeCar();
      await step(4);
      assert.deepEqual(await seen(page), once, options.isMobile ? 'phone' : 'computer');
      if (!options.isMobile) {
        await page.setViewportSize({ width: 800, height: 900 });
        await page.waitForFunction(
          () =>
            getComputedStyle(document.querySelector('.booking-side')).display === 'none' &&
            document.querySelector('[data-step="1"] [data-step-answer]').offsetParent
        );
        assert.deepEqual(await seen(page), once, 'a narrower window');
      }
      await close();
    }
  },

  async 'a listing link names the car'() {
    const { page, chooseService, chooseTime, step, close } = await open();
    await chooseService('full_inspection');
    await chooseTime(0);
    await step(3);
    const read = () =>
      page.evaluate(() => [
        document.getElementById('contact-vehicle').value,
        document.getElementById('contact-listing-url').value,
        document.querySelector('[data-link]').hidden ? '' : document.querySelector('[data-link-text]').textContent
      ]);
    const autoplius = 'https://autoplius.lt/skelbimai/volkswagen-passat-2-0-l-universalas-2015-dyzelinas-8210507.html';
    for (const [pasted, car, link, line] of [
      [autoplius, 'Volkswagen Passat 2.0 l, 2015 m.', autoplius, 'Skelbimas iš autoplius.lt'],
      [
        'https://autogidas.lt/skelbimas/mercedes-benz-e220-2017-m-sedanas-0139573574.html',
        'Mercedes-Benz E220, 2017 m.',
        'https://autogidas.lt/skelbimas/mercedes-benz-e220-2017-m-sedanas-0139573574.html',
        'Skelbimas iš autogidas.lt'
      ],
      [
        'm.autoplius.lt/skelbimai/mazda-cx-5-2-2-l-visureigis-2018-dyzelinas-1.html',
        'Mazda CX-5 2.2 l, 2018 m.',
        'https://m.autoplius.lt/skelbimai/mazda-cx-5-2-2-l-visureigis-2018-dyzelinas-1.html',
        'Skelbimas iš autoplius.lt'
      ],
      [
        'Audi A6 quattro https://www.facebook.com/marketplace/item/123456789/',
        'Audi A6 quattro',
        'https://www.facebook.com/marketplace/item/123456789/',
        'Skelbimas iš facebook.com'
      ],
      [
        'https://www.facebook.com/marketplace/item/123456789/',
        '',
        'https://www.facebook.com/marketplace/item/123456789/',
        'Skelbimas iš facebook.com'
      ],
      ['VW Passat 2.0 TDI/DSG, 2015 m.', 'VW Passat 2.0 TDI/DSG, 2015 m.', '', '']
    ]) {
      if (await page.locator('[data-link-remove]').isVisible()) await page.locator('[data-link-remove]').click();
      await paste(page, '#contact-vehicle', pasted);
      assert.deepEqual(await read(), [car, link, line], pasted);
    }
    // A phone keyboard's clipboard inserts text as if it was typed.
    await page.fill('#contact-vehicle', '');
    await page.keyboard.insertText(autoplius);
    assert.deepEqual(await read(), ['Volkswagen Passat 2.0 l, 2015 m.', autoplius, 'Skelbimas iš autoplius.lt']);
    // Written by hand, and "Next" pressed at once.
    await page.locator('[data-link-remove]').click();
    await page.fill('#contact-vehicle', '');
    await page.keyboard.type(autoplius.slice(8));
    assert.equal(await page.locator('[data-link]').isVisible(), false, 'Half an address is not taken');
    const next = await page.locator('[data-step-next]').boundingBox();
    await page.mouse.click(next.x + next.width / 2, next.y + 8);
    await step(4);
    assert.deepEqual((await read()).slice(0, 2), ['Volkswagen Passat 2.0 l, 2015 m.', autoplius]);
    await close();
  },

  async 'a slip in the e-mail address is offered for correction without stealing the next tap'() {
    const { page, fill, close } = await open();
    await fill({}, { email: 'a@example.com' });
    const suggestion = page.locator('[data-email-suggest]');
    for (const [typed, right] of [
      ['jonas@gmial.com', 'jonas@gmail.com'],
      ['jonas@gmail', 'jonas@gmail.com'],
      ['jonas@gmail.con', 'jonas@gmail.com'],
      ['jonas@inbox.lt', ''],
      ['jonas@imone.lt', '']
    ]) {
      await page.fill('#contact-email', typed);
      await page.locator('#contact-name').focus();
      await page.waitForTimeout(400);
      assert.equal((await suggestion.isVisible()) ? await suggestion.innerText() : '', right && `Ar turėjote omenyje ${right}?`, typed);
    }
    await page.fill('#contact-email', 'jonas@gmial.com');
    const box = await page.locator('[data-marketing-consent]').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await page.locator('[data-marketing-consent]').isChecked(), true);
    await suggestion.waitFor();
    await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.equal(await suggestion.innerText(), 'Did you mean jonas@gmail.com?');
    await suggestion.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#contact-email'), 'jonas@gmail.com');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'contact-email', 'The keyboard goes on from the field');
    await close();
  },

  async 'an unfinished booking survives a reload and a visit to the rules'() {
    const { page, fill, step, close } = await open();
    await fill({ town: 'Vilnius' });
    const answers = () =>
      page.evaluate(() =>
        ['contact-town', 'contact-vehicle', 'contact-address', 'contact-name', 'contact-phone', 'contact-email'].map(
          id => document.getElementById(id).value
        )
      );
    const before = await answers();
    const inSummary = await summary(page);
    await page.reload();
    await step(4);
    assert.deepEqual(await answers(), before);
    assert.equal(await summary(page), inSummary);
    for (const consent of ['terms', 'early-service'])
      assert.equal(await page.locator(`[data-${consent}-consent]`).isChecked(), false, 'Consents are given anew');
    await page
      .locator('a[href="/taisykles-ir-salygos/"]')
      .first()
      .evaluate(link => {
        link.removeAttribute('target');
        link.click();
      });
    await page.waitForURL('**/taisykles-ir-salygos/');
    await page.goBack();
    await step(4);
    assert.deepEqual(await answers(), before);
    await close();
  },

  async "after a reload the visitor's own choices count, not the link the page was opened with"() {
    const { page, chooseService, chooseTime, step, close } = await open({ query: '?service=full_inspection' });
    await chooseService('computer_diagnostics', 'Vilnius');
    await chooseTime(0);
    await step(3);
    await page.reload();
    await step(3);
    assert.match(await summary(page), /Kompiuterinė diagnostika \| Laikas \| Sausio 5 d\., antradienis, 10:00 .* apie 115 €/);
    await page.goBack();
    await step(2);
    await page.goBack();
    await step(1);
    await page.reload();
    await step(1);
    await close();
  },

  async 'a list of times that failed to load keeps the chosen one when it is asked for again'() {
    let isFailing = true;
    const visit = {
      town: 'Kaunas',
      booking: {
        service: 'full_inspection',
        slot: slot('a', '2027-01-05T08:00:00Z', 'full_inspection'),
        vehicle: 'Audi A4',
        town: 'Kaunas',
        step: 4
      }
    };
    const { page, step, close } = await open({ visit, slots: service => (isFailing ? 'error' : freeTimes(service)) });
    await step(4);
    await page.locator('[data-step="2"] [data-step-edit]').click();
    await step(2);
    isFailing = false;
    await page.locator('[data-booking-slot-retry]').click();
    await page.locator('.booking-time[aria-pressed="true"]').waitFor();
    assert.equal(await page.locator('.booking-time[aria-pressed="true"]').innerText(), '10:00');
    await close();
  },

  async 'a saved time that is taken meanwhile leads to the calendar'() {
    const visit = {
      town: 'Kaunas',
      booking: {
        service: 'full_inspection',
        slot: slot('gone', '2027-01-05T14:00:00Z', 'full_inspection'),
        vehicle: 'Audi A4',
        town: 'Kaunas',
        name: 'A B',
        step: 4
      }
    };
    const { page, step, close } = await open({ visit });
    await step(2);
    await page.getByText('Pasirinktas laikas nebėra prieinamas. Pasirinkite kitą laiką.').waitFor();
    assert.equal(await page.inputValue('#contact-vehicle'), 'Audi A4');
    assert.equal(await page.inputValue('#contact-name'), 'A B');
    await close();
  },

  async 'Back goes one step back, and leaves the page from the first step and from the receipt'() {
    const { page, fill, step, send, close } = await open({ replies: [accepted('REF-8')] });
    await page.goto(`${base}/duk/`);
    await page.goto(`${base}/kontaktai/`);
    await fill();
    for (const number of [3, 2, 1]) {
      await page.goBack();
      await step(number);
      assert.equal(await page.inputValue('#contact-name'), 'A B', 'Nothing is lost on the way');
    }
    await page.goForward();
    await page.goForward();
    await page.goForward();
    await step(4);
    await page.locator('[data-terms-consent]').check();
    await send();
    await page.locator('[data-booking-done]').waitFor();
    await page.waitForFunction(() => history.state.depth === 0);
    await page.goBack();
    await page.waitForURL('**/duk/');
    await close();
  },

  async 'the receipt says by when we answer, in any language and on any later day'() {
    const { page, fill, send, close } = await open({
      replies: [accepted('REF-9', { pendingExpiresAt: '2026-12-29T10:00:00Z', emailDelivery: { status: 'queued' } })]
    });
    await fill();
    await send();
    await page.locator('[data-booking-done]').waitFor();
    const intro = page.locator('[data-done-intro]');
    const review = page.locator('[data-done-review]');
    assert.equal(await intro.innerText(), 'Atsakysime el. paštu iki rytojaus 12:00.');
    assert.equal(await review.innerText(), 'Kol peržiūrime užklausą, laikas rezervuotas jums. Kai patvirtinsime, rezervacija galios.');
    await comeBack(page, '2026-12-29T07:00:00Z');
    assert.equal(await intro.innerText(), 'Atsakysime el. paštu šiandien iki 12:00.');
    await page.reload();
    await page.locator('[data-booking-done]').waitFor();
    assert.equal(await intro.innerText(), 'Atsakysime el. paštu šiandien iki 12:00.', 'The receipt stays after a reload');
    await comeBack(page, '2026-12-29T10:00:00Z');
    assert.equal(await intro.innerText(), 'Atsakymą rasite savo el. pašte.');

    for (const [by, now, lt, en] of [
      [
        '2027-01-04T10:00:00Z',
        '2026-12-31T15:30:00Z',
        'Atsakysime el. paštu iki pirmadienio 12:00.',
        'We’ll email our answer by Monday, 12:00.'
      ],
      [
        '2027-01-07T09:20:00Z',
        '2026-12-31T15:30:00Z',
        'Atsakysime el. paštu iki sausio 7 d. 11:20.',
        'We’ll email our answer by 7 January, 11:20.'
      ],
      [
        '2027-03-29T09:00:00Z',
        '2027-03-27T20:00:00Z',
        'Atsakysime el. paštu iki pirmadienio 12:00.',
        'We’ll email our answer by Monday, 12:00.'
      ],
      [undefined, '2026-12-31T15:30:00Z', 'Pasirinktą laiką laikinai užrezervavome jums.', 'We’re holding your chosen time for you.']
    ]) {
      await page.evaluate(by => {
        const booked = window.checkautoVisit.get('booked');
        booked.data.pendingExpiresAt = by;
        window.checkautoVisit.set('booked', booked);
      }, by);
      await page.clock.setFixedTime(new Date(now));
      await page.reload();
      await page.locator('[data-booking-done]').waitFor();
      assert.equal(await intro.innerText(), lt);
      await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
      assert.equal(await intro.innerText(), en);
      await page.evaluate(() => window.checkautoI18n.setLanguage('lt'));
    }

    await page.goto(`${base}/duk/`);
    await page.goto(`${base}/kontaktai/`);
    assert.equal(await page.locator('[data-booking-done]').isVisible(), false, 'The next booking starts from the beginning');
    assert.deepEqual(
      [await page.inputValue('#contact-vehicle'), await page.inputValue('#contact-name'), await page.inputValue('#contact-town')],
      ['', '', 'Kaunas'],
      'with an empty form and the same town'
    );
    await close();
  },

  async 'coming back to an open tab shows the times that are free now'() {
    let free = freeTimes;
    const { page, requests, chooseService, chooseTime, step, close } = await open({
      slots: service => (typeof free === 'function' ? free(service) : free)
    });
    await chooseService('full_inspection');
    await chooseTime(0);
    await step(3);
    await page.fill('#contact-vehicle', 'Audi A4');
    const scrolled = await page.evaluate(() => scrollY);
    await comeBack(page, '2026-12-28T09:02:00Z');
    assert.equal(requests.length, 1, 'A short look elsewhere asks for nothing');
    await comeBack(page, '2026-12-28T10:00:00Z');
    await page.waitForTimeout(300);
    assert.equal(requests.length, 2);
    assert.deepEqual(
      await page.evaluate(() => [document.querySelector('.is-open').dataset.step, document.activeElement.id, scrollY]),
      ['3', 'contact-vehicle', scrolled],
      'The visitor stays where they were'
    );
    free = 'offline';
    await comeBack(page, '2026-12-28T11:00:00Z');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('.is-open').dataset.step), '3', 'Without a connection nothing changes');
    free = service => freeTimes(service).filter(item => !item.start_at.startsWith('2027-01-05T08'));
    await comeBack(page, '2026-12-28T12:00:00Z');
    await step(2);
    assert.equal(await page.locator('[data-booking-notice]').innerText(), 'Pasirinktas laikas nebėra prieinamas. Pasirinkite kitą laiką.');
    assert.equal(await page.inputValue('#contact-vehicle'), 'Audi A4');
    await chooseTime(0);
    await step(4);
    free = [];
    await comeBack(page, '2026-12-28T13:00:00Z');
    await step(2);
    assert.equal(
      await page.locator('[data-booking-notice]').innerText(),
      'Pasirinktas laikas nebėra prieinamas.',
      'With nothing left, nothing else is asked'
    );
    await close();
  },

  async 'labels rest inside empty fields and float on focus or with a value'() {
    const { page, chooseService, chooseTime, step, close } = await open();
    const look = id =>
      page.evaluate(async id => {
        const control = document.getElementById(id);
        const label = document.querySelector(`label[for="${id}"]`);
        await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})));
        const field = control.getBoundingClientRect();
        const box = label.getBoundingClientRect();
        return {
          place: (box.top + box.bottom) / 2 < field.top + field.height * 0.4 ? 'floated' : 'resting',
          example:
            control.tagName === 'SELECT'
              ? getComputedStyle(control).color !== 'rgba(0, 0, 0, 0)'
              : getComputedStyle(control, '::placeholder').opacity === '1'
        };
      }, id);
    assert.deepEqual(await look('contact-town'), { place: 'resting', example: false }, 'contact-town: only the label while empty');
    await page.focus('#contact-town');
    assert.deepEqual(await look('contact-town'), { place: 'floated', example: true }, 'contact-town: the example on focus');
    await chooseService('full_inspection');
    await chooseTime(0);
    await step(3);
    for (const id of ['contact-vehicle', 'contact-address']) {
      assert.deepEqual(await look(id), { place: 'resting', example: false }, `${id}: only the label while empty`);
      await page.focus(`#${id}`);
      assert.deepEqual(await look(id), { place: 'floated', example: true }, `${id}: the example on focus`);
    }
    await page.fill('#contact-vehicle', 'Audi A4');
    await page.focus('#contact-address');
    assert.equal((await look('contact-vehicle')).place, 'floated', 'The label stays up with a value');
    assert.equal((await look('contact-town')).place, 'floated');
    await page.fill('#contact-vehicle', '');
    await page.focus('#contact-address');
    assert.equal((await look('contact-vehicle')).place, 'resting', 'The label returns to an emptied field');
    assert.deepEqual(
      await page.$$eval('.booking-input :is(input, textarea)', items =>
        items.filter(item => !item.placeholder.trim()).map(item => item.id)
      ),
      [],
      'Every field has an example, which the label relies on'
    );
    await close();
  },

  async 'every text has a translation and switching language keeps the answers'() {
    const html = await fs.readFile(path.join(root, 'kontaktai/index.html'), 'utf8');
    const english = Object.assign(
      {},
      ...(await Promise.all(
        ['common', 'contact'].map(async chunk => JSON.parse(await fs.readFile(path.join(root, `lang/en/${chunk}.json`), 'utf8')))
      ))
    );
    const keys = [...new Set([...html.matchAll(/data-i18n(?:-aria|-placeholder)?="([^"]+)"/g)].map(match => match[1]))];
    assert.deepEqual(
      keys.filter(key => typeof key.split('.').reduce((value, part) => value?.[part], english) !== 'string'),
      []
    );

    const { page, fill, close } = await open();
    await fill({ town: 'Vilnius' });
    await page.evaluate(() => window.checkautoI18n.setLanguage('en'));
    assert.match(
      await summary(page),
      /^Inspection type \| Full pre-purchase car inspection \| Time \| Tuesday, 5 January, 10:00 \| Car \| Audi A4 \| Place \| Vilnius, Savanorių pr\. 5 \| Price \| about €195 \| Includes travel/
    );
    assert.equal(await page.locator('[data-booking-slot-id]').inputValue(), 'full_inspection-a');
    assert.doesNotMatch(
      await page.locator('main').innerText(),
      /[ąčęėįšųūž](?!.*(pr\.|Klaip|Šiaul|Panev|Marij))/i,
      'No Lithuanian is left in the English page'
    );
    await page.evaluate(() => window.checkautoI18n.setLanguage('lt'));
    assert.match(await summary(page), /^Patikros tipas \| Išsami patikra prieš pirkimą \| Laikas \| Sausio 5 d\., antradienis, 10:00/);
    await close();
  },

  async 'layout on every size, in both languages, with very long answers'() {
    const long = {
      car: 'Volkswagen Passat Variant Alltrack 2.0 TDI 4Motion Highline Business Edition, 2016 m., automatinė pavarų dėžė, sidabrinė, kablys, panoraminis stogas',
      town: 'Marijampolė',
      address: 'Savanorių prospektas 178A, automobilių aikštelė už prekybos centro, trečia eilė nuo įvažiavimo, klausti pardavėjo'
    };
    await Promise.all(
      [
        [320, 640],
        [390, 844],
        [600, 900],
        [768, 1024],
        [1000, 760],
        [1440, 900]
      ].map(async ([width, height], index) => {
        const lang = index % 2 ? 'en' : 'lt';
        const { page, chooseService, chooseTime, describeCar, introduce, step, send, close } = await open({
          viewport: { width, height },
          lang,
          replies: [accepted('REF-6')]
        });
        const check = async name => {
          const problems = await page.evaluate(async () => {
            const found = [];
            if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
            document
              .querySelectorAll(
                '.booking-step, .booking-service, .booking-calendar, .booking-times, .booking-nearest, .booking-field, .booking-summary, .booking-next'
              )
              .forEach(element => {
                if (element.offsetParent && element.scrollWidth > element.clientWidth + 1) found.push(`${element.className} is cut off`);
              });
            document.querySelectorAll('.booking-input label').forEach(label => {
              if (label.offsetParent && label.scrollWidth > label.clientWidth + 1)
                found.push(`the label "${label.textContent.trim()}" is cut off`);
            });
            // No letter may lie behind a visible pixel of the illustration.
            for (const order of document.querySelectorAll('.booking-order')) {
              const art = order.querySelector('.booking-order-art');
              if (!order.offsetParent) continue;
              await art.decode();
              const canvas = Object.assign(document.createElement('canvas'), { width: 544, height: 453 });
              const context = canvas.getContext('2d');
              context.drawImage(art, 0, 0, 544, 453);
              const alpha = context.getImageData(0, 0, 544, 453).data;
              const box = art.getBoundingClientRect();
              for (const element of document.querySelectorAll(
                '.booking-summary dt, .booking-summary dd, .booking-summary strong, .booking-summary small, .booking-summary b, .booking-summary-empty, .booking-order-title, .booking-done h1, .booking-done .booking-intro'
              )) {
                if (!element.offsetParent) continue;
                const range = document.createRange();
                range.selectNodeContents(element);
                const isCovered = [...range.getClientRects()].some(rect => {
                  for (let y = rect.top; y < rect.bottom; y += 2)
                    for (let x = rect.left; x < rect.right; x += 2) {
                      const column = Math.round(((x - box.left) / box.width) * 544);
                      const row = Math.round(((y - box.top) / box.height) * 453);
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
          // On a phone the calendar may move further up to keep its times in sight, but never past the month's name.
          const first = number === 2 && width < 560 ? '[data-month-title]' : `[data-step="${number}"]`;
          const [top, header] = await page.evaluate(
            first => [
              document.querySelector(first).getBoundingClientRect().top,
              document.querySelector('.site-header').getBoundingClientRect().bottom
            ],
            first
          );
          assert.ok(top >= header - 1 && top < height * 0.6, `${width}px/${lang}: step ${number} starts at ${Math.round(top)}px`);
        };
        await check('start');
        await chooseService('full_inspection', long.town);
        await page.locator('.has-times').first().waitFor();
        await openStepShows(2);
        await check('calendar');
        if (width === 390) {
          await rest(page);
          const [last, bar] = await page.evaluate(() => [
            document.querySelector('.booking-time:last-child').getBoundingClientRect().bottom,
            document.querySelector('.booking-bar').getBoundingClientRect().top
          ]);
          assert.ok(last <= bar, `The times show above the bar on a phone (${Math.round(last)} / ${Math.round(bar)})`);
        }
        await page.locator('[data-day="2027-01-06"]').click();
        await check('busy day');
        await page.locator('[data-day="2026-12-30"]').click();
        await check('busy day in the other month');
        await chooseTime(0);
        await openStepShows(3);
        await paste(
          page,
          '#contact-vehicle',
          'https://autoplius.lt/skelbimai/volkswagen-passat-2-0-l-universalas-2015-dyzelinas-8210507.html'
        );
        await check('a listing link');
        await describeCar(long);
        await openStepShows(4);
        await check('contact details');
        await send();
        await rest(page);
        await check('errors');
        await introduce();
        await rest(page);
        await check('filled in');
        await send();
        await page.locator('[data-booking-done]').waitFor();
        await check('receipt');
        await rest(page);
        assert.equal(await page.evaluate(() => scrollY), 0, `${width}px/${lang}: the receipt opens at the top`);
        await close();
      })
    );
  },

  async 'the calendar ends up in the same place however fast the times arrive, also on a busy phone'() {
    const places = [];
    for (const [delay, isBusy] of [[0], [0, true], [60, true], [250], [700]]) {
      const { page, chooseService, close } = await open({ viewport: { width: 360, height: 624 } });
      await page.route('**/*.supabase.co/**', async route => {
        await new Promise(resolve => setTimeout(resolve, route.request().method() === 'GET' ? delay : 0));
        await route.fallback();
      });
      // The folding cannot be drawn while the page is busy. An event's time is real, unlike the fake clock's.
      if (isBusy)
        await page.evaluate(() =>
          document.querySelector('[data-value="full_inspection"]').addEventListener('click', () =>
            setTimeout(() => {
              const now = () => new Event('time').timeStamp;
              for (const end = now() + 700; now() < end;);
            })
          )
        );
      await chooseService('full_inspection');
      await page.locator('.has-times').first().waitFor();
      await rest(page);
      places.push(await page.evaluate(() => Math.round(document.querySelector('[data-month-title]').getBoundingClientRect().top)));
      await close();
    }
    assert.equal(new Set(places).size, 1, `The month's name stands at ${places.join(', ')} px`);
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
  }
};

try {
  // A few at a time, so that every page gets enough of the computer to keep its pace.
  const [only] = process.argv.slice(2);
  const queue = Object.entries(tests).filter(([name]) => !only || name.includes(only));
  const results = [];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        const [name, run] = entry;
        try {
          await run();
          results.push({ status: 'fulfilled' });
        } catch (error) {
          error.message = `${name}: ${error.message}`;
          results.push({ status: 'rejected', reason: error });
        }
      }
    })
  );
  const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
  failures.forEach(error => console.error(`${error.stack.split('\n').slice(0, 24).join('\n')}\n`));
  assert.equal(failures.length, 0, `${failures.length} booking tests failed`);
  console.log(
    `Passed: ${results.length} booking tests: request contents, errors and recovery, unfinished bookings, Back, calendar, listing links, answer time, prices, LT/EN, 320–1440px, keyboard and reduced motion.`
  );
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
