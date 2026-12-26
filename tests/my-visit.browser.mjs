// "Mano vizitas": a customer changes the time of a visit or cancels it. The booking system is played by this file and
// never asked.
import assert from 'node:assert/strict';
import { assertTranslated, finish, open, phone, setLanguage, still, until } from './site.mjs';

const text = value => value.replace(/\s+/g, ' ').trim();
const KEY = '0123456789abcdef0123456789abcdef';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// A moment some days from now, at an hour in Lithuania
const at = (days, hour) => {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vilnius' }).format(Date.now() + days * 864e5);
  const two = String(hour).padStart(2, '0');
  return ['+02:00', '+03:00']
    .map(offset => new Date(`${day}T${two}:00:00${offset}`))
    .find(date => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Vilnius' }).format(date) === two)
    .toISOString();
};
const SLOTS = [
  [3, 12],
  [3, 14],
  [4, 10],
  [6, 16]
].map(([day, hour]) => ({
  slot_id: `00000000-0000-4000-8000-0000000${day}${hour}00`,
  service_code: 'full_inspection',
  start_at: at(day, hour),
  end_at: at(day, hour + 1)
}));
const VISIT = {
  reference: 'CA-261225-1A2B3C',
  status: 'confirmed',
  serviceCode: 'full_inspection',
  startAt: at(5, 10),
  vehicle: 'Audi A4',
  location: 'Ozo g. 25, Vilnius',
  language: 'lt',
  emailHint: 'j•••@example.com',
  answerBy: null,
  canCancel: true,
  canChange: true,
  changeUntil: at(5, 8),
  cancelledAt: null,
  cancelledByCustomer: false,
  paidCents: 0,
  refundBy: null
};

// state.visit is what the booking system knows; state.next answers the next call instead: 'offline', or a code it
// refuses with
async function visit(url, change = {}, options = {}) {
  const state = { visit: { ...VISIT, ...change }, sent: [], next: '', slots: SLOTS };
  const before = page =>
    page.route('https://ddhhhieitupjixynjrry.supabase.co/**', async route => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const answer = (status, body) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
      if (request.url().includes('/public-booking')) return state.slots ? answer(200, { slots: state.slots }) : answer(503, {});
      assert.match(request.url(), /\/manage-booking$/);
      const body = request.postDataJSON();
      state.sent.push(body);
      if (state.wait) await new Promise(resolve => setTimeout(resolve, state.wait));
      if (state.next && body.action !== 'visit') {
        const next = state.next;
        state.next = '';
        return next === 'offline'
          ? route.abort()
          : answer(next === 'too_many' ? 429 : next === 'visit_not_found' ? 404 : 409, { error: '-', code: next });
      }
      if (state.offline) return route.abort();
      if (body.action === 'visit' && body.key !== KEY) return answer(404, { error: '-', code: 'visit_not_found' });
      if (body.action === 'cancel')
        Object.assign(state.visit, {
          status: 'cancelled',
          cancelledByCustomer: true,
          cancelledAt: '2026-12-29T12:32:00Z',
          canCancel: false,
          canChange: false,
          refundBy: state.visit.paidCents ? '2027-01-12' : null
        });
      if (body.action === 'change') Object.assign(state.visit, { startAt: SLOTS.find(slot => slot.slot_id === body.slotId).start_at });
      return answer(200, { visit: state.visit, ...(body.action === 'find' && { key: KEY }) });
    });
  const opened = await open(url, { before, ...options });
  const { page } = opened;
  return {
    ...opened,
    state,
    on: view => page.locator(`[data-view="${view}"]`).waitFor(),
    press: async selector => {
      const button = page.locator(`[data-view]:not([hidden]) ${selector}`);
      await still(page, button);
      await button.click();
    },
    read: async view => text(await page.locator(`[data-view="${view}"]`).innerText())
  };
}
const day = (value, options = { month: 'long', day: 'numeric' }) =>
  new Intl.DateTimeFormat('lt-LT', { ...options, timeZone: 'Europe/Vilnius' }).format(new Date(value));
const spoken = value => `${day(value)}, ${day(value, { weekday: 'long' })}, ${day(value, { hour: '2-digit', minute: '2-digit' })}`;
const capital = value => value[0].toUpperCase() + value.slice(1);

// ---------- From the link in the email to another time ----------
async function move() {
  const { page, errors, context, state, on, press, read } = await visit(`/vizitas/?v=${KEY}`, {}, phone);
  await on('visit');
  assert.equal(
    await read('visit'),
    `Jūsų vizitas Patvirtintas. Atvyksime nurodytu laiku. Laikas ${capital(spoken(VISIT.startAt))} Automobilis Audi A4 Vieta Ozo g. 25, Vilnius Paslauga Išsami patikra Numeris CA-261225-1A2B3C Keisti laiką Atšaukti vizitą Turite klausimų? +370 609 45 238`
  );
  assert.deepEqual(state.sent, [{ action: 'visit', key: KEY }]);

  await press('[data-visit-change]');
  await on('change');
  assert.match(
    await read('change'),
    new RegExp(
      `^Pasirinkite kitą laiką Dabar: ${spoken(VISIT.startAt).replace(/\./g, '\\.')}\\. Šis laikas lieka jūsų, kol nepasirinksite kito\\.`
    )
  );
  assert.equal(await page.locator('[data-visit-move]').isDisabled(), true, 'There is nothing to confirm yet');
  await until(page, () => document.querySelectorAll('.booking-day.has-times').length === 3);
  await page.goBack();
  await on('visit');
  await press('[data-visit-change]');
  await until(page, () => document.querySelectorAll('.booking-time').length === 2);
  await page.locator('.booking-time').nth(1).click();
  assert.equal(text(await page.locator('[data-visit-choice]').innerText()), `Naujas laikas ${capital(spoken(SLOTS[1].start_at))}`);
  await until(page, () => {
    const { bottom } = document.querySelector('[data-visit-move]').getBoundingClientRect();
    return bottom > 0 && bottom <= innerHeight;
  });
  await page.locator('.booking-day.has-times').nth(1).click();
  assert.equal(await page.locator('[data-visit-move]').isDisabled(), true, 'A time belongs to its day');
  await page.locator('.booking-time').first().click();

  state.wait = 300;
  await page.locator('[data-visit-move]').evaluate(button => {
    button.click();
    button.click();
  });
  assert.equal(text(await page.locator('[data-visit-move]').innerText()), 'Perkeliama…');
  await on('visit');
  assert.match(
    await read('visit'),
    new RegExp(
      `^Jūsų vizitas Laikas pakeistas\\. Patvirtinimą siunčiame adresu j•••@example\\.com\\. Patvirtintas\\..* Laikas ${capital(spoken(SLOTS[2].start_at)).replace(/\./g, '\\.')}`
    )
  );
  const changes = state.sent.filter(({ action }) => action === 'change');
  assert.equal(changes.length, 1, 'Two presses are one change');
  assert.match(changes[0].operationId, UUID);
  assert.deepEqual({ ...changes[0], operationId: '' }, { action: 'change', key: KEY, slotId: SLOTS[2].slot_id, operationId: '' });
  await until(page, () => !history.state);
  await setLanguage(page, 'en');
  assert.match(
    await read('visit'),
    /^Your visit The time is changed\. The confirmation is on its way to j•••@example\.com\. Confirmed\. We’ll come at this time\. Time /
  );
  assert.match(page.url(), new RegExp(`/en/visit/\\?v=${KEY}$`), 'The other language keeps the visit');
  assert.ok(
    !(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes(KEY),
    'The key stays in the address only'
  );
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- Cancelling ----------
async function cancel() {
  const { page, errors, context, state, on, press, read } = await visit(`/vizitas/?v=${KEY}`, { paidCents: 10000 }, phone);
  await on('visit');
  await press('[data-visit-cancel]');
  await on('cancel');
  assert.equal(
    await read('cancel'),
    `Atšaukti vizitą? Laikas ${capital(spoken(VISIT.startAt))} Automobilis Audi A4 Priežasties nurodyti nereikia. Atšaukdami vizitą kartu atsisakote ir paslaugų sutarties. Sumokėjote 100 €. Pinigus grąžinsime ne vėliau kaip per 14 dienų. Taip, atšaukti vizitą Palikti kaip yra Reikia tik kito laiko? Keisti laiką`
  );
  await press('[data-visit-back]');
  await on('visit');
  await press('[data-visit-cancel]');
  await press('.my-visit-link');
  await on('change');
  await press('[data-visit-back]');
  await on('visit');
  assert.equal(state.sent.length, 1, 'Nothing was asked for yet');

  // Without an answer nobody knows whether it was cancelled: the same press again is the same request.
  await press('[data-visit-cancel]');
  state.next = 'offline';
  await press('[data-visit-cancel-yes]');
  await page.locator('[data-cancel-error]').waitFor();
  assert.match(await page.locator('[data-cancel-error]').innerText(), /^Nepavyko susisiekti/);
  await press('[data-visit-cancel-yes]');
  await until(page, () => document.querySelector('#visit-title').textContent === 'Vizitas atšauktas');
  const [first, second] = state.sent.filter(({ action }) => action === 'cancel');
  assert.deepEqual(first, second);
  assert.equal(
    await read('visit'),
    `Vizitas atšauktas Atšaukta gruodžio 29 d., 14:32. Patvirtinimą siunčiame adresu j•••@example.com. Sumokėtus 100 € grąžinsime ne vėliau kaip iki sausio 12 d. Laikas ${capital(spoken(VISIT.startAt))} Automobilis Audi A4 Vieta Ozo g. 25, Vilnius Paslauga Išsami patikra Numeris CA-261225-1A2B3C Rezervuoti kitą laiką Turite klausimų? +370 609 45 238`
  );
  assert.equal(await page.locator('[data-visit-again]').getAttribute('href'), '/kontaktai/');
  await page.reload();
  await on('visit');
  assert.match(
    await read('visit'),
    /^Vizitas atšauktas Atšaukta gruodžio 29 d\., 14:32\. Sumokėtus/,
    'Later it no longer speaks of an email on its way'
  );
  assert.deepEqual(errors, []);
  await context.close();
}

// ---------- On a low screen the news is in sight, wherever the button was ----------
async function inSight() {
  const { page, context, on, press } = await visit(`/vizitas/?v=${KEY}`, {}, { ...phone, viewport: { width: 390, height: 520 } });
  const seen = selector =>
    until(
      page,
      selector => {
        const { top, bottom } = document.querySelector(selector).getBoundingClientRect();
        return scrollY === 0 && top >= 0 && bottom <= innerHeight;
      },
      selector
    );
  const scrolled = () => page.evaluate(() => scrollY > 40);
  await on('visit');
  await press('[data-visit-change]');
  await seen('#visit-change-title');
  await page.locator('.booking-time').first().click();
  await press('[data-visit-move]');
  await on('visit');
  await page.waitForTimeout(300);
  await seen('[data-visit-news]');
  await press('[data-visit-cancel]');
  await seen('#visit-cancel-title');
  await page.goBack();
  await seen('#visit-title');
  await press('[data-visit-cancel]');
  await page.locator('[data-visit-cancel-yes]').scrollIntoViewIfNeeded();
  await press('[data-visit-cancel-yes]');
  await until(page, () => document.querySelector('#visit-title').textContent === 'Vizitas atšauktas');
  await page.waitForTimeout(300);
  await seen('#visit-title');
  assert.equal(await scrolled(), false);
  await context.close();
}

// ---------- What can get in the way ----------
async function trouble() {
  const { page, context, state, on, press, read } = await visit(`/vizitas/?v=${KEY}`);
  await on('visit');
  await press('[data-visit-change]');
  await page.locator('.booking-time').first().click();
  state.next = 'slot_taken';
  state.slots = SLOTS.slice(1);
  await press('[data-visit-move]');
  await page.locator('.booking-notice:visible').waitFor();
  assert.match(await read('change'), /Pasirinktas laikas nebėra prieinamas\. Pasirinkite kitą laiką\./);
  assert.equal(await page.locator('.booking-time').count(), 1, 'The times are fresh');
  assert.equal(await page.locator('[data-visit-move]').isDisabled(), true);

  await page.locator('.booking-time').first().click();
  assert.equal(await page.locator('.booking-notice:visible').count(), 0);
  state.next = 'offline';
  await press('[data-visit-move]');
  await page.locator('.booking-notice:visible').waitFor();
  assert.match(await read('change'), /Nepavyko susisiekti su rezervacijos sistema/);
  assert.equal(await page.locator('[data-visit-move]').isDisabled(), false, 'The choice stays');

  // Meanwhile we cancelled the visit ourselves.
  state.next = 'visit_not_active';
  Object.assign(state.visit, { status: 'cancelled', cancelledAt: '2026-12-29T12:32:00Z', canCancel: false, canChange: false });
  await press('[data-visit-move]');
  await on('visit');
  assert.match(
    await read('visit'),
    /^Vizitas atšauktas Vizito būsena pasikeitė\. Štai kaip yra dabar\. Šį vizitą atšaukėme mes\. Daugiau rasite mūsų laiške\./
  );
  await context.close();

  const lost = await visit(`/vizitas/?v=${KEY}`);
  await lost.on('visit');
  lost.state.offline = true;
  await lost.page.reload();
  await lost.on('failed');
  assert.match(await lost.read('failed'), /^Vizito nepavyko įkelti Patikrinkite interneto ryšį/);
  lost.state.offline = false;
  await lost.press('[data-visit-retry]');
  await lost.on('visit');
  lost.state.slots = null;
  await lost.press('[data-visit-change]');
  await lost.page.locator('[data-booking-slot-retry]').waitFor();
  assert.match(await lost.read('change'), /Nepavyko įkelti laikų/);
  lost.state.slots = [];
  await lost.press('[data-booking-slot-retry]');
  await lost.page.locator('[data-direct-phone]').waitFor();
  await lost.context.close();
}

// ---------- Without the link ----------
async function find() {
  const { page, errors, context, state, on, press, read } = await visit('/vizitas/', {}, phone);
  assert.match(await read('find'), /^Mano vizitas Čia galite pakeisti vizito laiką arba jį atšaukti\./);
  await press('[type="submit"]');
  assert.deepEqual(await page.locator('.booking-field-error:visible').allInnerTexts(), [
    'Įveskite rezervacijos numerį.',
    'Įveskite tinkamą el. pašto adresą.'
  ]);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'visit-reference');
  await page.fill('#visit-reference', ' CA-261225-1a2b3c ');
  await page.fill('#visit-email', 'jonas@example.com');
  assert.equal(await page.locator('.booking-field-error:visible').count(), 0);
  for (const [code, words] of [
    ['visit_not_found', /^Tokio vizito neradome\./],
    ['too_many', /^Per daug bandymų\./],
    ['offline', /^Nepavyko susisiekti/]
  ]) {
    state.next = code;
    await press('[type="submit"]');
    await until(page, pattern => new RegExp(pattern).test(document.querySelector('[data-visit-error]').textContent), words.source);
  }
  await setLanguage(page, 'en');
  assert.match(await page.locator('[data-visit-error]').innerText(), /^Could not connect/, 'A message changes its language too');
  await press('[type="submit"]');
  await on('visit');
  assert.deepEqual(state.sent.at(-1), { action: 'find', reference: 'CA-261225-1a2b3c', email: 'jonas@example.com' });
  await page.reload();
  await on('visit');
  assert.deepEqual(state.sent.at(-1), { action: 'visit', key: KEY }, 'A reload brings the visit back');
  assert.deepEqual(
    errors.filter(error => !/^4\d\d .*\/manage-booking$/.test(error)),
    [],
    'Only the refusals from above'
  );
  await context.close();

  const wrong = await visit('/vizitas/?v=123');
  await wrong.page.locator('[data-visit-error]').waitFor();
  assert.match(await wrong.read('find'), /Nuoroda neveikia\. Įveskite numerį ir el\. paštą, ir vizitą rasime\./);
  await wrong.context.close();
}

// ---------- Every state a visit can be in ----------
async function states() {
  const soon = new Date(Date.now() + 36e5).toISOString();
  const gone = new Date(Date.now() - 6e5).toISOString();
  const off = { canCancel: false, canChange: false };
  const { page, context, state, on } = await visit(`/vizitas/?v=${KEY}`);
  for (const [change, words, buttons, closed = ''] of [
    [
      { status: 'pending', answerBy: at(1, 11) },
      'Laukia patvirtinimo. Atsakysime el. paštu iki rytojaus 11:00.',
      ['Keisti laiką', 'Atšaukti vizitą']
    ],
    [
      { startAt: soon, changeUntil: gone, canChange: false },
      'Patvirtintas. Atvyksime nurodytu laiku.',
      ['Atšaukti vizitą'],
      'Iki vizito liko mažiau nei 2 valandos, todėl dėl kito laiko paskambinkite.'
    ],
    [
      { canChange: false },
      'Patvirtintas. Atvyksime nurodytu laiku.',
      ['Atšaukti vizitą'],
      'Laiką jau keitėte kelis kartus. Dėl kito laiko paskambinkite.'
    ],
    [{ startAt: gone, ...off }, 'Vizito laikas jau prasidėjo. Jei kas pasikeitė, paskambinkite.', []],
    [{ status: 'completed', startAt: gone, ...off }, 'Patikra atlikta.', []],
    [{ status: 'rejected', ...off }, 'Šio laiko patvirtinti negalėjome.', ['Rezervuoti kitą laiką']],
    [{ status: 'expired', ...off }, 'Užklausa nebuvo patvirtinta, todėl laikas nebegalioja.', ['Rezervuoti kitą laiką']],
    [{ status: 'cancelled', cancelledAt: gone, ...off }, 'Šį vizitą atšaukėme mes. Daugiau rasite mūsų laiške.', ['Rezervuoti kitą laiką']]
  ]) {
    state.visit = { ...VISIT, ...change };
    await page.reload();
    await on('visit');
    assert.equal(text(await page.locator('[data-visit-status]').innerText()), words);
    assert.deepEqual((await page.locator('[data-view="visit"] .btn:visible').allInnerTexts()).map(text), buttons, words);
    assert.equal(text(await page.locator('[data-visit-closed]').textContent()), closed);
  }
  await context.close();
}

// ---------- Ways to the page, and its layout ----------
async function around() {
  for (const [url, link, words, device] of [
    ['/kontaktai/', 'Keisti ar atšaukti vizitą', '/vizitas/'],
    ['/sutarties-atsisakymas/', 'Pakeiskite jį čia', '/vizitas/'],
    ['/en/booking/', 'Change or cancel the visit', '/en/visit/'],
    ['/kontaktai/', 'Keisti ar atšaukti vizitą', '/vizitas/', phone]
  ]) {
    const { page, context } = await open(url, device);
    await page.getByRole('link', { name: link }).filter({ visible: true }).first().click();
    await page.waitForURL(`**${words}`);
    await context.close();
  }
  await Promise.all(
    [320, 390, 768, 1440].map(async width => {
      for (const path of ['/vizitas/', '/en/visit/']) {
        const { page, context, on, press } = await visit(
          `${path}?v=${KEY}`,
          {
            vehicle: 'Mercedes-Benz GLC 220d 4MATIC AMG Line Night Edition',
            location: 'Savanorių prospektas 321, automobilių turgus „Naujasis“, Kaunas',
            paidCents: 19550
          },
          { viewport: { width, height: 740 } }
        );
        const fits = async view =>
          assert.deepEqual(
            await page.evaluate(() => [
              document.documentElement.scrollWidth <= innerWidth,
              [...document.querySelectorAll('.my-visit .btn, .my-visit .booking-time')]
                .filter(button => button.offsetParent && button.scrollWidth > button.clientWidth + 1)
                .map(button => button.textContent)
            ]),
            [true, []],
            `${path} ${view} at ${width}px`
          );
        await on('visit');
        await fits('visit');
        await press('[data-visit-change]');
        await page.locator('.booking-time').first().click();
        await fits('change');
        await press('[data-visit-back]');
        await on('visit');
        await press('[data-visit-cancel]');
        await on('cancel');
        await fits('cancel');
        await context.close();
      }
    })
  );
}

await assertTranslated('vizitas/index.html', 'my-visit', ['my-visit.js']);
const parts = { move, cancel, inSight, trouble, find, states, around };
const only = process.argv[2];
await Promise.all(
  Object.entries(parts)
    .filter(([name]) => !only || name === only)
    .map(([, part]) => part())
);
await finish(
  'Passed: changing the time and cancelling from the email’s link and with number and address, every state of a visit, lost connections and taken times, LT/EN, 320–1440px.'
);
