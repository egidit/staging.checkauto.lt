(function () {
  'use strict';
  const {
    $,
    $$,
    calm,
    english,
    t,
    speak,
    clamp,
    mix,
    smooth,
    nb,
    num,
    money,
    esc,
    tick,
    spring,
    seen,
    cases,
    photo,
    lighter,
    cutPhotos,
    price,
    onPrice,
    icon,
    verdict,
    sheet,
    deck
  } = checkautoPage;
  const page = $('main'),
    wrap = $('.car-stage'),
    bay = $('.car-view'),
    intro = $('.car-intro'),
    steps = $('.car-steps');
  const SERVICES = [
    { code: 'full_inspection', book: ['services.s1.cta', 'Rezervuoti išsamią patikrą'] },
    { code: 'computer_diagnostics', book: ['services.s2.cta', 'Rezervuoti diagnostiką'] }
  ];
  const BOOK = code => `/kontaktai/?service=${code}#booking-form`,
    book = i => t(...SERVICES[i].book);
  /* The steps of each service are written in the page. This says what the car shows meanwhile. pin: the place on the car, in the
   illustration's pixels; card: where its finding hangs from there; view: what the camera looks at and how close; tag: a reading;
   spot: which published finding belongs to it. */
  const spotOf = checkautoCarDrawing.spot;
  const LISTS = [
    [
      { view: { heat: 1, lr: 96, lx: 727, ly: 306, skin: 1 }, pin: [795, 374], card: [6, 74], tag: ['0,40 mm', 729.6, 207], spot: 'paint' },
      { view: { x: 505, y: 372, k: 1.2, lr: 84, dim: 0.62 }, pin: [549, 498], card: [150, -8], spot: 'brakes' },
      { view: { scan: 1, y: 286 }, pin: spotOf('dash'), card: [-222, -58], spot: 'mileage' },
      { view: { drive: 1, k: 0.94 } }
    ],
    [
      { view: { scan: 1, y: 286 }, pin: spotOf('dash'), card: [-222, -58], spot: 'dash' },
      { view: { scan: 1, x: 500, y: 350, k: 1.12 }, pin: spotOf('radar'), card: [92, 92], spot: 'radar' },
      { view: { scan: 1, x: 505, y: 280, k: 1.08 }, pin: spotOf('bat'), card: [-110, -166], spot: 'battery' },
      { view: { k: 0.94 } }
    ]
  ];
  /* If no case is marked for a place, the first one that speaks of it is used. */
  const SPEAKS = {
    paint: c => !c.yes && /glaist/i.test(c.said),
    brakes: c => /stabdžių disk/i.test(c.said),
    mileage: c => c.odo && c.odo.gap,
    dash: c => c.cat === 'electrical' && !c.yes,
    radar: c => /radar|kamer/i.test(c.said),
    battery: c => /akumuliator/i.test(c.said)
  };
  const N = LISTS[0].length;
  const lists = $$('.step-list'),
    rows = lists.map(l => $$(':scope>li', l));

  /* ---------- The choice of service. It is one choice, shown on the first screen and again above the steps ---------- */
  let pickd = 0;
  const opts = $('.service-options'),
    sw = $('.service-switch');
  /* "nuo 100 €" until the town is known, then the price with the way there. */
  const drawPrices = n =>
    $$('[data-price]').forEach(p => {
      const v = checkautoPricing.visit(p.dataset.price, n || ''),
        word = { from: t('services.town.from', 'nuo'), about: t('services.town.about', 'apie'), exact: '' }[v.kind];
      p.innerHTML = (word ? `<small>${word}</small> ` : '') + money(Math.round(v.amount));
    });
  function choose(i, focus) {
    const was = pickd;
    pickd = i;
    sw.dataset.on = i;
    for (const box of [opts, sw])
      $$('[role=radio]', box).forEach((o, k) => {
        o.setAttribute('aria-checked', k === i);
        o.tabIndex = k === i ? 0 : -1;
        if (focus === box && k === i) o.focus({ preventScroll: true });
      });
    const a = $('[data-book]', intro);
    a.textContent = book(i);
    a.href = BOOK(SERVICES[i].code);
    $('.steps-note').classList.toggle('is-idle', i !== 1);
    lists.forEach((l, k) => {
      l.hidden = k !== i;
      if (k === i && was !== i && !calm)
        l.animate(
          [
            { opacity: 0, transform: `translateX(${i ? 14 : -14}px)` },
            { opacity: 1, transform: 'none' }
          ],
          { duration: 380, easing: 'cubic-bezier(.16,.84,.24,1)' }
        );
    });
    if (was !== i || !dk) pocket();
    if (F && !flat()) measure(); /* the other service's texts have another width */
    active = -9;
    read();
  }
  /* On a phone the steps do not hold the page: they move on by themselves, one text at a time, and follow a finger. */
  let dk = null,
    turn = 0;
  const pk = $('.pocket-steps');
  function pocket() {
    const steps = rows[pickd].map(li => ({ title: $('button', li).textContent, items: $$('ul li', li).map(e => e.textContent) }));
    pk.innerHTML = `<div class="pocket-numbers" role="group" aria-label="${esc(t('services.steps.list', 'Žingsniai'))}">${steps.map((s, i) => `<button type="button" class="deck-mark" aria-label="${esc(t('services.steps.one', '{n} žingsnis: {title}', { n: i + 1, title: s.title }))}"><b>${i + 1}</b></button>`).join('')}</div><div class="deck-track">${steps.map((s, i) => `<div class="pocket-step"><h3>${esc(s.title)}</h3><ul>${s.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${pickd && i === N - 1 ? `<p class="pocket-note">${esc($('.steps-note').textContent)}</p>` : ''}</div>`).join('')}</div>`;
    if (dk) dk.destroy();
    turn = 0;
    dk = deck({
      root: pk,
      track: $('.deck-track', pk),
      touch: $('.deck-track', pk),
      marks: [$$('.pocket-numbers button', pk)],
      change: i => {
        turn = i;
        if (!wide()) read();
      }
    });
    LISTS[pickd].forEach((s, i) => {
      if (s.mark) $$('.pocket-step', pk)[i].append(s.mark.row);
    });
    dk.set(0);
    dk.sleep(active < 0);
  }
  for (const box of [opts, sw]) {
    /* From the steps, the other service starts at its own first step. */
    const go = (i, focus) => {
      if (box === sw && i !== pickd && P > 1.45 && wide()) jump(1);
      choose(i, focus);
    };
    box.onclick = e => {
      const o = e.target.closest('[role=radio]');
      if (o) go($$('[role=radio]', box).indexOf(o));
    };
    box.onkeydown = e => {
      if (/^Arrow/.test(e.key)) {
        e.preventDefault();
        go(1 - pickd, box);
      }
    };
  }

  /* ---------- Scene ---------- */
  const wide = () => innerWidth >= 900 || innerWidth / innerHeight > 1.35,
    tie = $('.finding-line'),
    tag = $('.car-reading'),
    [ln0, ln1] = $$('line', tie);
  let view = null,
    raf = null,
    P = 0,
    active = -9,
    clock = 0,
    open = 0,
    shown = true,
    F = null;
  const SCAN = [-0.52, 1.78],
    REST = { x: 517, y: 306, k: 1, lr: 0, scan: 0, heat: 0, drive: 0, dim: 0, lx: 477, ly: 455, skin: 0 };
  /* Every value has its own weight: effects leave quickly, the camera glides, the laser takes its time. */
  const STIFF = { x: 40, y: 40, z: 40, ox: 40, oy: 40, lr: 60, dim: 60, heat: 60, drive: 42, scan: 13, lx: 40, ly: 40, skin: 60 },
    cam = Object.fromEntries(Object.keys(STIFF).map(k => [k, { x: 0, v: 0, to: 0 }]));
  const BOX = { l: 178, r: 857, t: 96, b: 521 }; /* the car alone */
  /* How much room the text leaves for the car, on the first screen and beside the steps. */
  function measure() {
    const w = bay.clientWidth,
      h = bay.clientHeight,
      big = wide(),
      b = bay.getBoundingClientRect(),
      body = $('.car-steps .car-steps-body');
    if (!big) return pocketSize(w, h, b);
    const fold = Math.max(...$$('.step-fold>div').map(e => e.scrollHeight)),
      row = Math.max(...lists.map(l => (l.hidden ? 0 : $('button', l).offsetHeight))),
      top0 = $('.step-lists').getBoundingClientRect().top - body.getBoundingClientRect().top;
    const need = top0 + row * N + fold + $('.steps-note').offsetHeight + 20;
    bay.style.setProperty('--need', need + 'px');
    bay.classList.toggle('is-low', h < 720);
    const tx = body.getBoundingClientRect().right - b.left + 8;
    bay.style.setProperty('--tx', tx + 'px');
    const hl = $('.service-options').getBoundingClientRect().right - b.left + 22,
      z0 = Math.min((w + 60 - hl) / 1160, h / 720, 1.2),
      L = tx + 44,
      R = Math.min(w - 20, L + 1040),
      z = Math.min((R - L) / 700, (h - 70) / 520, 1.5);
    F = { hero: { x: 610, y: 372, z: z0, ox: (hl + 580 * z0) / w, oy: 0.52 }, z, ox: (L + R) / 2 / w, oy: h < 720 ? 0.5 : 0.47 };
    stay(w, h);
  }
  /* The text sits right under the car. What is left stays free at the bottom, where a browser may put its own bar. */
  function pocketSize(w, h, b) {
    const need = $('.car-steps .car-steps-body').offsetHeight,
      free = h - need,
      car = clamp(free * 0.9, 150, w * 0.7 + 30),
      up = Math.max(6, (free - car) * 0.38),
      room = up + car;
    bay.style.setProperty('--room', room + 'px');
    bay.style.setProperty('--need', h - room + 'px');
    const top = $('h1', intro).getBoundingClientRect().bottom - b.top,
      low = $('.car-intro-actions').getBoundingClientRect().top - b.top;
    F = {
      hero: { x: 600, y: 366, z: Math.min((w * 1.12) / 1200, ((low - top) * 0.98) / 690), ox: 0.5, oy: (top + low) / 2 / h },
      z: Math.min((w - 20) / 700, (car - 10) / 440),
      ox: 0.5,
      oy: (up + car / 2) / h
    };
    stay(w, h);
    if (dk) dk.place();
  }
  /* Until the scene is ready, the illustration stands exactly where the scene will draw it. */
  function stay(w, h) {
    const c = F.hero,
      i = $('.car-still', bay).style;
    i.left = c.ox * w - c.x * c.z + 'px';
    i.top = c.oy * h - c.y * c.z + 'px';
    i.width = 1200 * c.z + 'px';
  }
  function aim() {
    const s = active < 0 ? null : LISTS[pickd][active],
      v = { ...REST, ...(s ? s.view : { scan: pickd }) };
    if (!F) return v;
    if (s) {
      const k = wide() ? v.k : 1 + (v.k - 1) * 0.4;
      if (!wide()) {
        if (s.tag) v.lr = 112;
        v.x = mix(REST.x, v.x, 0.5);
        v.y = REST.y + (v.lr ? 16 : 0);
      }
      Object.assign(v, { z: F.z * k, ox: F.ox, oy: F.oy });
    } else Object.assign(v, F.hero);
    delete v.k;
    return v;
  }
  function wake() {
    if (view && !raf) raf = tick(paint);
  }
  /* Puts the pin, its line and the finding where the camera now shows that place. */
  function hang() {
    const s = active < 0 ? null : LISTS[pickd][active],
      m = s && s.mark,
      w = bay.clientWidth,
      h = bay.clientHeight,
      z = cam.z.x,
      to = (x, y) => `translate(${(cam.ox.x * w + (x - cam.x.x) * z).toFixed(1)}px,${(cam.oy.x * h + (y - cam.y.x) * z).toFixed(1)}px)`;
    if (s && s.tag) {
      tag.textContent = s.tag[0].replace(',', comma());
      tag.style.transform = to(s.tag[1], s.tag[2]) + (wide() ? ' translate(-50%,-50%)' : ' translate(-50%,-78%)');
      if (open > 58) for (const e of [tag, tie, m && m.pin, m && m.card]) if (e) e.classList.add('is-shown');
    }
    if (!m) return;
    const X = cam.ox.x * w + (s.pin[0] - cam.x.x) * z,
      Y = cam.oy.x * h + (s.pin[1] - cam.y.x) * z;
    m.pin.style.transform = to(...s.pin);
    m.pin.style.display = s.view.lr && !wide() ? 'none' : '';
    /* no line leads away from the lens on a phone */ if (!wide()) return;
    const W = m.w || (m.w = m.card.offsetWidth),
      H = m.h || (m.h = m.card.offsetHeight),
      up = s.card[1] < 0 && s.card[0] < 0,
      tx = parseFloat(bay.style.getPropertyValue('--tx'));
    const cx = clamp(X + s.card[0] * z - W / 2, tx + 8, Math.max(tx + 8, w - W - 24)),
      y0 = clamp(Y + s.card[1] * z - (up ? H : 0), 20, h - H - 26),
      hides = X > cx - 14 && X < cx + W + 14 && Y > y0 - 14 && Y < y0 + H + 14,
      cy = hides ? Math.min(Y + 30, h - H - 12) : y0;
    m.card.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`;
    const ex = clamp(X, cx + 26, cx + W - 26),
      ey = clamp(Y, cy + 26, cy + H - 26),
      d = Math.hypot(ex - X, ey - Y) || 1;
    for (const l of [ln0, ln1])
      for (const [k, v] of Object.entries({ x1: X + ((ex - X) / d) * 9, y1: Y + ((ey - Y) / d) * 9, x2: ex, y2: ey }))
        l.setAttribute(k, v.toFixed(1));
  }
  function paint(dt) {
    if (!view || !F) {
      raf = null;
      return false;
    }
    clock += dt;
    let left = 0;
    const n = Math.ceil(dt / 0.008),
      q = dt / n;
    for (const k in cam) {
      const c = cam[k],
        f = k === 'heat' && c.to > c.x ? 9 : STIFF[k],
        unit = /^(x|y|lr|lx|ly)$/.test(k) ? 400 : 1;
      for (let i = 0; i < n; i++) {
        c.v += (f * (c.to - c.x) - 2 * Math.sqrt(f) * c.v) * q;
        c.x += c.v * q;
      }
      if (Math.abs(c.to - c.x) < 4e-4 * unit && Math.abs(c.v) < 2e-3 * unit) {
        c.x = c.to;
        c.v = 0;
      } else left++;
    }
    const g = k => cam[k].x,
      scan = mix(...SCAN, clamp(g('scan'))),
      lr = g('lr') * (1 - clamp(g('skin')) * (1 - smooth(0.7, 0.95, g('heat')))),
      beam = clamp((scan - SCAN[0]) * 9) * clamp((SCAN[1] - scan) * 9);
    open = lr;
    view.draw(
      {
        x: g('x'),
        y: g('y'),
        z: g('z'),
        ox: g('ox'),
        oy: g('oy'),
        lx: g('lx'),
        ly: g('ly'),
        lr,
        la: smooth(3, 40, lr),
        skin: clamp(g('skin')),
        heat: clamp(g('heat')),
        drive: clamp(g('drive')),
        dim: clamp(g('dim')),
        a: 1,
        b: 0,
        scan,
        beam
      },
      clock
    );
    hang();
    /* nothing is drawn while a case covers the page, or when nothing moves */
    if (!shown || (sheet.now && !left) || !(left || scan > SCAN[0] + 0.01 || g('drive') > 0.01)) {
      raf = null;
      return false;
    }
  }
  new IntersectionObserver(e => {
    shown = e[0].isIntersecting;
    if (shown) wake();
  }).observe(bay);
  addEventListener('checkauto:caseclosed', wake);

  /* ---------- Scroll chooses the step; the picture then moves there by itself and always comes to rest on a finished view ---------- */
  const flat = () => wrap.classList.contains('is-flat'),
    LEN = 0.36,
    HOLD = 0.55,
    head = () => parseFloat(getComputedStyle(bay).top) || 0,
    unit = () => (bay.clientHeight + head()) * LEN;
  function layout() {
    if (flat() || !wrap.offsetParent) return;
    wrap.style.height = `calc(${100 + (wide() ? LEN * 100 * N + 12 : HOLD * 100)}svh - var(--header-height))`;
    measure();
    if (view) {
      view.size();
      view.sharp(F.z * 1.2);
    }
    for (const l of LISTS) for (const s of l) if (s.mark) s.mark.w = s.mark.h = 0;
    active = -9;
    read(true);
  }
  function read(still) {
    if (flat() || !wrap.offsetParent) return;
    const gone = head() - wrap.getBoundingClientRect().top;
    P = wide() ? clamp(gone / unit(), 0, N) : gone / bay.clientHeight < 0.22 ? 0 : turn + 1;
    const i = P < 0.5 ? -1 : clamp(Math.round(P) - 1, 0, N - 1);
    rows[pickd].forEach((r, k) => r.style.setProperty('--g', clamp(P - 1 - k + 0.5)));
    if (i === active) return;
    active = i;
    const hero = i < 0;
    if (dk) dk.sleep(hero || wide());
    intro.classList.toggle('is-away', !hero);
    intro.inert = !hero;
    steps.classList.toggle('is-away', hero);
    steps.inert = hero;
    bay.classList.toggle('has-steps', !hero);
    rows[pickd].forEach((r, k) => {
      r.classList.toggle('is-now', k === i);
      r.classList.toggle('is-past', k < i);
      $('button', r).setAttribute('aria-expanded', k === i);
    });
    LISTS.forEach((l, a) =>
      l.forEach((s, k) => {
        if (!s.mark) return;
        clearTimeout(s.mark.t);
        const on = a === pickd && k === i,
          put = () => [s.mark.pin, s.mark.card].forEach(e => e.classList.toggle('is-shown', on));
        if (!on) put();
        else if (!s.tag)
          s.mark.t = setTimeout(
            () => {
              put();
              tie.classList.add('is-shown');
            },
            calm ? 0 : 520
          );
      })
    );
    tie.classList.remove('is-shown');
    tag.classList.remove('is-shown');
    const v = aim(),
      lens = ['lx', 'ly', 'skin'];
    if (!v.lr) for (const k of lens) v[k] = cam[k].to;
    else if (cam.lr.x < 3)
      for (const k of lens) {
        cam[k].x = v[k];
        cam[k].v = 0;
      }
    for (const k in cam) {
      cam[k].to = v[k];
      if (still === true) {
        cam[k].x = v[k];
        cam[k].v = 0;
      }
    }
    wake();
  }
  const at = i => wrap.getBoundingClientRect().top + scrollY - head() + i * unit(),
    jump = (i, behavior = 'instant') => {
      scrollTo({ top: at(i), behavior });
      if (behavior === 'instant') P = i;
    };
  rows.forEach(l =>
    l.forEach(
      (r, i) =>
        ($('button', r).onclick = () => {
          if (!flat()) jump(i + 1, 'smooth');
        })
    )
  );
  addEventListener('scroll', () => read(), { passive: true });
  let width = 0,
    height = 0;
  addEventListener('resize', () => {
    const h = bay.clientHeight;
    if (innerWidth !== width || h !== height || !F) {
      width = innerWidth;
      height = h;
      layout();
    }
  });

  /* ---------- The price in your town: both services, side by side ---------- */
  const MAP = checkautoMap,
    K = 'Kaunas',
    SIDE = { Kaunas: 'is-top', Vilnius: 'is-top', Klaipėda: 'is-bottom', Šiauliai: 'is-top', Panevėžys: 'is-right', Alytus: 'is-right', Marijampolė: 'is-left' },
    TO = {
      Vilnius: 'Vilnių',
      Klaipėda: 'Klaipėdą',
      Šiauliai: 'Šiaulius',
      Panevėžys: 'Panevėžį',
      Alytus: 'Alytų',
      Marijampolė: 'Marijampolę'
    };
  const TOWNS = checkautoPricing.towns(),
    PINS = TOWNS.filter(n => MAP.towns[n]),
    FL = 0.84,
    onMap = ([x, y]) => [20 + x, 14 + y * FL],
    [kx, ky] = onMap(MAP.towns[K]);
  const plate = (y, fill, more = '') =>
    `<path d="${MAP.d}" transform="translate(20 ${14 + y}) scale(1 ${FL})" fill="${fill}" stroke="${fill}" stroke-width="7" stroke-linejoin="round" ${more}/>`;
  const roads = Object.fromEntries(
    PINS.filter(n => MAP.roads[n]).map(n => [
      n,
      'M' +
        MAP.roads[n]
          .map(p =>
            onMap(p)
              .map(v => v.toFixed(1))
              .join(' ')
          )
          .join('L')
    ])
  );
  $('#map').innerHTML =
    `<svg viewBox="0 0 680 500" aria-hidden="true"><defs><linearGradient id="top" x2=".6" y2="1"><stop stop-color="#fafafb"/><stop offset="1" stop-color="#ebebef"/></linearGradient><filter id="soft" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="15"/></filter><clipPath id="land"><path d="${MAP.d}" transform="translate(20 14) scale(1 ${FL})"/></clipPath></defs>
  ${plate(40, '#1d1d1f', 'opacity=".17" filter="url(#soft)"')}${[21, 18, 15, 12, 9, 6, 3].map((y, i) => plate(y, ['#c9c9d0', '#cfcfd5', '#d4d4da', '#d9d9de', '#dedee3', '#e3e3e7', '#e8e8ec'][i])).join('')}${plate(0, '#fff')}${plate(0, 'url(#top)', 'style="stroke:none"')}
  <g clip-path="url(#land)"><ellipse cx="${kx}" cy="${ky}" rx="${MAP.r30}" ry="${MAP.r30 * FL}" fill="#d9ecff"/></g>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">${Object.values(roads)
    .map(d => `<path d="${d}" stroke="#d3d3d9" stroke-width="3"/>`)
    .join('')}<path id="way" stroke="#0071e3" stroke-width="5"/></g>
  <g id="cab"><rect x="-26" y="-11" width="56" height="28" rx="11" fill="#0b2a4a" opacity=".2"/><path d="M-27-7Q-27-13-20-13H16Q28-12 28 0T16 13H-20Q-27 13-27 7Z" fill="#fff" stroke="#8d96a0"/><path d="M4-10Q14-8 14 0T4 10L-1 8V-8ZM-20-9L-14-8V8L-20 9Q-22 0-20-9Z" fill="#2b3239"/><path d="M-11-11H0L-3-9H-12ZM-11 11H0L-3 9H-12Z" fill="#4d565e"/><path d="M-27-8v5M-27 8v-5" stroke="#d9372c" stroke-width="2.6"/></g></svg>` +
    PINS.map(n => {
      const [x, y] = onMap(MAP.towns[n]);
      return `<button type="button" class="town-pin ${SIDE[n] || 'is-right'}${n === K ? ' is-home' : ''}" data-town="${n}" aria-pressed="false" style="left:${x / 6.8}%;top:${y / 5}%"><span>${n}</span></button>`;
    }).join('');
  const way = $('#way'),
    cab = $('#cab'),
    sums = $$('.town-service p'),
    spokenPrices = $('.town-fare [aria-live]');
  $('#town option[value=other]').insertAdjacentHTML('beforebegin', TOWNS.map(n => `<option>${n}</option>`).join(''));
  let town = '',
    trip = null;
  const show = (extra, word) =>
    sums.forEach(
      (p, i) => (p.innerHTML = (word ? `<small>${word}</small> ` : '') + money(Math.round(checkautoPricing.base(SERVICES[i].code) + extra)))
    );
  const park = () => {
    way.setAttribute('d', '');
    cab.style.opacity = 1;
    cab.setAttribute('transform', `translate(${kx + 27} ${ky + 4}) rotate(8) scale(.6)`);
  };
  /* The car follows the real road. Nothing is added inside the free ring; from its edge both prices grow with the way. */
  function ride(n, still) {
    town = n;
    drawPrices(n);
    if (trip) trip();
    trip = null;
    spokenPrices.removeAttribute('aria-busy');
    $('#town').value = n;
    $$('.town-pin').forEach(b => b.setAttribute('aria-pressed', b.dataset.town === n));
    const v = price(SERVICES[0].code, n),
      extra = v.amount - checkautoPricing.base(SERVICES[0].code),
      rate = money(checkautoPricing.perKm(), 2);
    const word = { from: t('services.town.from', 'nuo'), about: t('services.town.about', 'apie'), exact: '' }[v.kind];
    $('.town-note').textContent = nb(
      !n
        ? t('services.town.free', 'Kaune ir iki 20 km nuo miesto kelionė nemokama. Toliau – {rate}/km į abi puses.', { rate })
        : v.kind === 'from'
          ? t('services.town.agree', 'Tikslią kainą su kelione suderinsime prieš vizitą.')
          : extra
            ? t('services.town.included', 'Su kelione į {town} (apie {sum}). Tikslią kainą suderinsime prieš vizitą.', {
                town: english() ? n : TO[n] || n,
                sum: money(Math.round(extra))
              })
            : t('services.town.home', 'Kelionė Kaune nemokama.')
    );
    if (!roads[n]) {
      park();
      return show(0, word);
    }
    way.setAttribute('d', roads[n]);
    const L = way.getTotalLength(),
      end = L - 20;
    let free = 0;
    while (free < L) {
      const p = way.getPointAtLength(free);
      if (Math.hypot(p.x - kx, (p.y - ky) / FL) > MAP.r30) break;
      free += 2;
    }
    let a0 = null,
      old = -1;
    const put = d => {
      const p = way.getPointAtLength(d),
        a = way.getPointAtLength(Math.max(0, d - 7)),
        b = way.getPointAtLength(Math.min(L, d + 7));
      let g = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      if (a0 !== null) {
        while (g - a0 > 180) g -= 360;
        while (g - a0 < -180) g += 360;
        g = mix(a0, g, 0.28);
      }
      a0 = g;
      cab.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${g.toFixed(2)}) scale(.6)`);
      way.style.strokeDasharray = `${d} ${L}`;
      const e = Math.round(extra * clamp((d - free) / (end - free)));
      if (e !== old) show((old = e), word);
    };
    if (still || calm) {
      put(end);
      return show(extra, word);
    }
    /* a screen reader hears the final price, not every number on the way */
    spokenPrices.setAttribute('aria-busy', 'true');
    let d = 0,
      sp = 0;
    const top = Math.max(300, L / 0.6);
    trip = tick(dt => {
      sp = Math.min(sp + dt * top * 5, top, Math.sqrt(Math.max(0, 2 * top * 3.6 * (end - d))) + 4);
      d = Math.min(end, d + sp * dt);
      put(d);
      if (end - d < 0.05) {
        put(end);
        show(extra, word);
        spokenPrices.removeAttribute('aria-busy');
        trip = null;
        return false;
      }
    });
  }
  /* The town goes along to the booking form and to the homepage. */
  const visit = window.checkautoVisit,
    pick = n => {
      if (visit) visit.set('town', TOWNS.includes(n) ? n : '');
      ride(n);
    };
  if (visit && TOWNS.includes(visit.get('town'))) town = visit.get('town');
  $$('.town-pin').forEach(b => (b.onclick = () => pick(b.dataset.town)));
  $('#town').onchange = e => pick(e.target.value);

  /* ---------- Findings and the report, from the published cases ---------- */
  const comma = () => (english() ? '.' : ','),
    words = () => ({
      comma: comma(),
      paint: t('services.layers.paint', 'Dažai'),
      filler: t('services.layers.filler', 'Glaistas'),
      metal: t('services.layers.metal', 'Metalas')
    });
  function findings(list) {
    LISTS.forEach(l =>
      l.forEach(s => {
        if (s.mark) {
          clearTimeout(s.mark.t);
          for (const e of [s.mark.pin, s.mark.card, s.mark.row]) e.remove();
          s.mark = null;
        }
        if (!s.spot) return;
        const c = list.find(c => c.spot && c.spot.at === s.spot) || list.find(SPEAKS[s.spot]);
        if (!c) return;
        const mine = c.spot && c.spot.at === s.spot,
          part = mine ? c.spot.photo : c.key,
          text = esc(nb(mine ? c.spot.text : c.headline)),
          inner = `<span class="photo-frame">${photo(c, part)}</span>`,
          say = `<small>${esc(t('services.steps.found', 'Radome patikros metu'))}</small>`;
        const pin = document.createElement('span'),
          card = document.createElement('button'),
          row = document.createElement('button');
        pin.className = 'finding-pin car-marker';
        pin.setAttribute('aria-hidden', 'true');
        card.type = row.type = 'button';
        card.className = 'finding-card car-marker';
        row.className = 'finding-row';
        card.innerHTML = `<span>${inner}${say}<b>${text}</b></span>`;
        row.innerHTML = `${inner}<span>${say}<b>${text}</b></span>`;
        for (const b of [card, row]) b.onclick = () => sheet.open(c, { part, from: () => $('.photo-frame', b) });
        bay.append(pin, card);
        s.mark = { pin, card, row };
      })
    );
  }
  function sample(list) {
    const best = (cat, yes) =>
        list.find(c => c.cat === cat && c.yes === yes && c.featured) ||
        list.find(c => c.cat === cat && c.yes === yes) ||
        list.find(c => c.cat === cat),
      box = $('.report-sheet');
    const c = list.find(x => x.report) || best('engine', false) || list[0],
      rs = c.report || [[c.key, c.tag, c.found]],
      [name, ...rest] = c.title.split(', ');
    box.innerHTML = `<header><b>check<span>auto</span>.lt</b><span>${esc(t('services.report.sample', 'Ataskaitos pavyzdys'))}</span></header><div class="report-top" style="--i:0"><div><h3>${esc(name)}</h3><p>${esc(rest.join(', '))}</p>${verdict(c.yes, c.verdict)}</div><div class="photo-frame">${photo(c, 0, lighter(c, '220px'))}</div></div>${rs.map(([i, h, x], k) => `<div class="report-row" style="--i:${k + 1}"><div class="photo-frame">${photo(c, i)}</div><div><b>${esc(h)}</b><p>${esc(nb(x))}</p></div></div>`).join('')}`;
  }

  /* ---------- Everything that is said ---------- */
  let spoken = false;
  speak(() => {
    drawPrices();
    if (view) view.say(words());
    choose(pickd);
    if (spoken) pocket();
    ride(town, true);
    layout();
    cases()
      .then(list => {
        findings(list);
        sample(list);
        pocket();
        cutPhotos(page);
        if (!spoken) seen($('.report-sheet'), () => $('.report-sheet').classList.add('is-shown'), 0.2);
        spoken = true;
        layout();
      })
      .catch(() => {
        const e = $('.report-sheet');
        if (e) e.remove();
      });
  });
  onPrice(() => {
    drawPrices();
    ride(town, true);
  });
  const stand = () => {
    wrap.classList.add('is-flat');
    wrap.style.height = '';
    $('.car-still', bay).removeAttribute('style');
    for (const p of [intro, steps]) {
      p.inert = false;
      p.classList.remove('is-away');
    }
  };
  if (calm) stand();
  else {
    const cv = $('.car-view canvas'),
      start = () =>
        checkautoCarScene(cv, words()).then(v => {
          view = v;
          view.say(words());
          bay.classList.add('is-ready');
          layout();
        });
    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      view = null;
      bay.classList.remove('is-ready');
    });
    cv.addEventListener('webglcontextrestored', () => start().catch(stand));
    start().catch(e => {
      console.info('Car scene without graphics:', e.message);
      stand();
    });
  }
})();
