// The services page: the choice of service, the car scene that follows the scroll, the map of towns and the example report.
(function () {
  'use strict';
  const {
    $,
    $$,
    prefersReducedMotion,
    isEnglish,
    t,
    onLanguage,
    clamp,
    lerp,
    smoothstep,
    keepTogether,
    formatMoney,
    escapeHtml,
    onEachFrame,
    onceVisible,
    loadCases,
    photoHtml,
    cutPhotos,
    visitPrice,
    onPriceChange,
    localizeAddress,
    reportSample,
    sheet,
    deck
  } = checkautoPage;
  const page = $('main');
  const stage = $('.car-stage');
  const carView = $('.car-view');
  const intro = $('.car-intro');
  const stepsPanel = $('.car-steps');
  const SERVICES = [
    { code: 'full_inspection', book: ['services.s1.cta', 'Rezervuoti išsamią patikrą'] },
    { code: 'computer_diagnostics', book: ['services.s2.cta', 'Rezervuoti diagnostiką'] }
  ];
  const bookingAddress = serviceCode => localizeAddress(`/kontaktai/?service=${serviceCode}#booking-form`);
  const bookingLabel = index => t(...SERVICES[index].book);
  // What the car shows at each step; the texts are written in the page. Positions are in the illustration's pixels.
  // view: what the camera looks at (x, y), how close (k), the lens (centre lx, ly, radius lr) and the effects;
  // pin: the place on the car; card: where its finding hangs from there; tag: a reading and its place;
  // spot: which published finding belongs here.
  const spotPosition = checkautoCarDrawing.spotPosition;
  const STEPS = [
    [
      { view: { heat: 1, lr: 96, lx: 727, ly: 306, skin: 1 }, pin: [795, 374], card: [6, 74], tag: ['0,40 mm', 729.6, 207], spot: 'paint' },
      { view: { x: 505, y: 372, k: 1.2, lr: 84, dim: 0.62 }, pin: [549, 498], card: [150, -8], spot: 'brakes' },
      { view: { scan: 1, y: 286 }, pin: spotPosition('dash'), card: [-222, -58], spot: 'mileage' },
      { view: { drive: 1, k: 0.94 } }
    ],
    [
      { view: { scan: 1, y: 286 }, pin: spotPosition('dash'), card: [-222, -58], spot: 'dash' },
      { view: { scan: 1, x: 500, y: 350, k: 1.12 }, pin: spotPosition('radar'), card: [92, 92], spot: 'radar' },
      { view: { scan: 1, x: 505, y: 280, k: 1.08 }, pin: spotPosition('bat'), card: [-110, -166], spot: 'battery' },
      { view: { k: 0.94 } }
    ]
  ];
  // If no case is marked for a place, the first one that speaks of it is used.
  const MATCHES_SPOT = {
    paint: item => !item.yes && /glaist/i.test(item.said),
    brakes: item => /stabdžių disk/i.test(item.said),
    mileage: item => item.odo && item.odo.gap,
    dash: item => item.cat === 'electrical' && !item.yes,
    radar: item => /radar|kamer/i.test(item.said),
    battery: item => /akumuliator/i.test(item.said)
  };
  const STEP_COUNT = STEPS[0].length;
  const stepLists = $$('.step-list');
  const stepRows = stepLists.map(list => $$(':scope>li', list));

  // ---------- Choice of service ----------
  // One choice, shown on the first screen and again above the steps.
  let chosenService = 0;
  const serviceOptions = $('.service-options');
  const switcher = $('.service-switch');
  // "nuo 100 €" until the town is known, then the price with the way there.
  const drawPrices = town =>
    $$('[data-price]').forEach(element => {
      const price = checkautoPricing.visit(element.dataset.price, town || '');
      const prefix = { from: t('services.town.from', 'nuo'), about: t('services.town.about', 'apie'), exact: '' }[price.kind];
      element.innerHTML = (prefix ? `<small>${prefix}</small> ` : '') + formatMoney(Math.round(price.amount));
    });
  function chooseService(index, boxToFocus) {
    const previousService = chosenService;
    chosenService = index;
    switcher.dataset.on = index;
    for (const box of [serviceOptions, switcher])
      $$('[role=radio]', box).forEach((option, i) => {
        option.setAttribute('aria-checked', i === index);
        option.tabIndex = i === index ? 0 : -1;
        if (boxToFocus === box && i === index) option.focus({ preventScroll: true });
      });
    const bookingLink = $('[data-book]', intro);
    bookingLink.textContent = bookingLabel(index);
    bookingLink.href = bookingAddress(SERVICES[index].code);
    $('.steps-note').classList.toggle('is-idle', index !== 1);
    stepLists.forEach((list, i) => {
      list.hidden = i !== index;
      if (i === index && previousService !== index && !prefersReducedMotion)
        list.animate(
          [
            { opacity: 0, transform: `translateX(${index ? 14 : -14}px)` },
            { opacity: 1, transform: 'none' }
          ],
          { duration: 380, easing: 'cubic-bezier(.16,.84,.24,1)' }
        );
    });
    if (previousService !== index || !pocketDeck) drawPocketSteps();
    if (framing && !isFlat()) measure(); // the texts of the other service differ in size
    activeStep = -9;
    readScroll();
  }
  // On a phone the steps do not hold the page: they move on by themselves, one text at a time, and follow a finger.
  let pocketDeck = null;
  let pocketStep = 0;
  const pocket = $('.pocket-steps');
  function drawPocketSteps() {
    const steps = stepRows[chosenService].map(row => ({
      title: $('button', row).textContent,
      items: $$('ul li', row).map(item => item.textContent)
    }));
    pocket.innerHTML = `<div class="pocket-numbers" role="group" aria-label="${escapeHtml(t('services.steps.list', 'Žingsniai'))}">${steps.map((step, i) => `<button type="button" class="deck-mark" aria-label="${escapeHtml(t('services.steps.one', '{n} žingsnis: {title}', { n: i + 1, title: step.title }))}"><b>${i + 1}</b></button>`).join('')}</div><div class="deck-track">${steps.map((step, i) => `<div class="pocket-step"><h3>${escapeHtml(step.title)}</h3><ul>${step.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>${chosenService && i === STEP_COUNT - 1 ? `<p class="pocket-note">${escapeHtml($('.steps-note').textContent)}</p>` : ''}</div>`).join('')}</div>`;
    if (pocketDeck) pocketDeck.destroy();
    pocketStep = 0;
    pocketDeck = deck({
      root: pocket,
      track: $('.deck-track', pocket),
      touch: $('.deck-track', pocket),
      marks: [$$('.pocket-numbers button', pocket)],
      change: i => {
        pocketStep = i;
        if (!isWide()) readScroll();
      }
    });
    STEPS[chosenService].forEach((step, i) => {
      if (step.mark) $$('.pocket-step', pocket)[i].append(step.mark.row);
    });
    pocketDeck.set(0);
    pocketDeck.sleep(activeStep < 0);
  }
  for (const box of [serviceOptions, switcher]) {
    // From the steps, the other service starts at its own first step.
    const switchTo = (index, boxToFocus) => {
      if (box === switcher && index !== chosenService && progress > 1.45 && isWide()) scrollToStep(1);
      chooseService(index, boxToFocus);
    };
    box.onclick = event => {
      const option = event.target.closest('[role=radio]');
      if (option) switchTo($$('[role=radio]', box).indexOf(option));
    };
    box.onkeydown = event => {
      if (event.key.startsWith('Arrow')) {
        event.preventDefault();
        switchTo(1 - chosenService, box);
      }
    };
  }

  // ---------- Scene ----------
  const isWide = () => innerWidth >= 900 || innerWidth / innerHeight > 1.35;
  const findingLine = $('.finding-line');
  const reading = $('.car-reading');
  const [firstLine, secondLine] = $$('line', findingLine);
  let scene = null;
  let stopPainting = null;
  let progress = 0;
  let activeStep = -9;
  let clock = 0;
  let lensRadius = 0;
  let isShown = true;
  let framing = null;
  const SCAN_RANGE = [-0.52, 1.78];
  const RESTING_VIEW = { x: 517, y: 306, k: 1, lr: 0, scan: 0, heat: 0, drive: 0, dim: 0, lx: 477, ly: 455, skin: 0 };
  // Every value has its own weight: effects leave quickly, the camera glides, the laser takes its time.
  const STIFFNESS = { x: 40, y: 40, z: 40, ox: 40, oy: 40, lr: 60, dim: 60, heat: 60, drive: 42, scan: 13, lx: 40, ly: 40, skin: 60 };
  const camera = Object.fromEntries(Object.keys(STIFFNESS).map(name => [name, { x: 0, v: 0, to: 0 }]));
  // Fits the car into the room the text leaves, on the first screen and beside the steps.
  function measure() {
    const w = carView.clientWidth;
    const h = carView.clientHeight;
    const isBig = isWide();
    const bounds = carView.getBoundingClientRect();
    const stepsBody = $('.car-steps .car-steps-body');
    if (!isBig) return measurePocket(w, h, bounds);
    const foldHeight = Math.max(...$$('.step-fold>div').map(element => element.scrollHeight));
    const rowHeight = Math.max(...stepLists.map(list => (list.hidden ? 0 : $('button', list).offsetHeight)));
    const listsTop = $('.step-lists').getBoundingClientRect().top - stepsBody.getBoundingClientRect().top;
    const neededHeight = listsTop + rowHeight * STEP_COUNT + foldHeight + $('.steps-note').offsetHeight + 20;
    carView.style.setProperty('--need', `${neededHeight}px`);
    carView.classList.toggle('is-low', h < 720);
    const textRight = stepsBody.getBoundingClientRect().right - bounds.left + 8;
    carView.style.setProperty('--tx', `${textRight}px`);
    const heroLeft = $('.service-options').getBoundingClientRect().right - bounds.left + 22;
    const heroZoom = Math.min((w + 60 - heroLeft) / 1160, h / 720, 1.2);
    const left = textRight + 44;
    const right = Math.min(w - 20, left + 1040);
    const zoom = Math.min((right - left) / 700, (h - 70) / 520, 1.5);
    framing = {
      hero: { x: 610, y: 372, z: heroZoom, ox: (heroLeft + 580 * heroZoom) / w, oy: 0.52 },
      z: zoom,
      ox: (left + right) / 2 / w,
      oy: h < 720 ? 0.5 : 0.47
    };
    placeStill(w, h);
  }
  // The text sits right under the car. What is left stays free at the bottom, where a browser may put its own bar.
  function measurePocket(w, h, bounds) {
    const neededHeight = $('.car-steps .car-steps-body').offsetHeight;
    const freeHeight = h - neededHeight;
    const carHeight = clamp(freeHeight * 0.9, 150, w * 0.7 + 30);
    const carTop = Math.max(6, (freeHeight - carHeight) * 0.38);
    const carBottom = carTop + carHeight;
    carView.style.setProperty('--room', `${carBottom}px`);
    carView.style.setProperty('--need', `${h - carBottom}px`);
    const headingBottom = $('h1', intro).getBoundingClientRect().bottom - bounds.top;
    const actionsTop = $('.car-intro-actions').getBoundingClientRect().top - bounds.top;
    framing = {
      hero: {
        x: 600,
        y: 366,
        z: Math.min((w * 1.12) / 1200, ((actionsTop - headingBottom) * 0.98) / 690),
        ox: 0.5,
        oy: (headingBottom + actionsTop) / 2 / h
      },
      z: Math.min((w - 20) / 700, (carHeight - 10) / 440),
      ox: 0.5,
      oy: (carTop + carHeight / 2) / h
    };
    placeStill(w, h);
    if (pocketDeck) pocketDeck.place();
  }
  // Until the scene is ready, the illustration stands exactly where the scene will draw it.
  function placeStill(w, h) {
    const hero = framing.hero;
    const style = $('.car-still', carView).style;
    style.left = `${hero.ox * w - hero.x * hero.z}px`;
    style.top = `${hero.oy * h - hero.y * hero.z}px`;
    style.width = `${1200 * hero.z}px`;
  }
  function targetView() {
    const step = activeStep < 0 ? null : STEPS[chosenService][activeStep];
    const target = { ...RESTING_VIEW, ...(step ? step.view : { scan: chosenService }) };
    if (!framing) return target;
    if (step) {
      const zoom = isWide() ? target.k : 1 + (target.k - 1) * 0.4;
      if (!isWide()) {
        if (step.tag) target.lr = 112;
        target.x = lerp(RESTING_VIEW.x, target.x, 0.5);
        target.y = RESTING_VIEW.y + (target.lr ? 16 : 0);
      }
      Object.assign(target, { z: framing.z * zoom, ox: framing.ox, oy: framing.oy });
    } else Object.assign(target, framing.hero);
    delete target.k;
    return target;
  }
  function startPainting() {
    if (scene && !stopPainting) stopPainting = onEachFrame(paintFrame);
  }
  // Puts the pin, its line and the finding where the camera now shows that place.
  function placeFinding() {
    const step = activeStep < 0 ? null : STEPS[chosenService][activeStep];
    const mark = step && step.mark;
    const w = carView.clientWidth;
    const h = carView.clientHeight;
    const zoom = camera.z.x;
    const placeAt = (x, y) =>
      `translate(${(camera.ox.x * w + (x - camera.x.x) * zoom).toFixed(1)}px,${(camera.oy.x * h + (y - camera.y.x) * zoom).toFixed(1)}px)`;
    if (step && step.tag) {
      reading.textContent = step.tag[0].replace(',', decimalMark());
      reading.style.transform = placeAt(step.tag[1], step.tag[2]) + (isWide() ? ' translate(-50%,-50%)' : ' translate(-50%,-78%)');
      if (lensRadius > 58)
        for (const element of [reading, findingLine, mark && mark.pin, mark && mark.card]) if (element) element.classList.add('is-shown');
    }
    if (!mark) return;
    const pinX = camera.ox.x * w + (step.pin[0] - camera.x.x) * zoom;
    const pinY = camera.oy.x * h + (step.pin[1] - camera.y.x) * zoom;
    mark.pin.style.transform = placeAt(...step.pin);
    mark.pin.style.display = step.view.lr && !isWide() ? 'none' : '';
    // On a phone the finding stands with the text of its step, so no line leads to it.
    if (!isWide()) return;
    const cardWidth = mark.w || (mark.w = mark.card.offsetWidth);
    const cardHeight = mark.h || (mark.h = mark.card.offsetHeight);
    const isAbove = step.card[1] < 0 && step.card[0] < 0;
    const textRight = parseFloat(carView.style.getPropertyValue('--tx'));
    const cardX = clamp(pinX + step.card[0] * zoom - cardWidth / 2, textRight + 8, Math.max(textRight + 8, w - cardWidth - 24));
    const preferredY = clamp(pinY + step.card[1] * zoom - (isAbove ? cardHeight : 0), 20, h - cardHeight - 26);
    const hidesPin = pinX > cardX - 14 && pinX < cardX + cardWidth + 14 && pinY > preferredY - 14 && pinY < preferredY + cardHeight + 14;
    const cardY = hidesPin ? Math.min(pinY + 30, h - cardHeight - 12) : preferredY;
    mark.card.style.transform = `translate(${cardX.toFixed(1)}px,${cardY.toFixed(1)}px)`;
    const endX = clamp(pinX, cardX + 26, cardX + cardWidth - 26);
    const endY = clamp(pinY, cardY + 26, cardY + cardHeight - 26);
    const distance = Math.hypot(endX - pinX, endY - pinY) || 1;
    for (const line of [firstLine, secondLine])
      for (const [name, value] of Object.entries({
        x1: pinX + ((endX - pinX) / distance) * 9,
        y1: pinY + ((endY - pinY) / distance) * 9,
        x2: endX,
        y2: endY
      }))
        line.setAttribute(name, value.toFixed(1));
  }
  function paintFrame(seconds) {
    if (!scene || !framing) {
      stopPainting = null;
      return false;
    }
    clock += seconds;
    let movingCount = 0;
    const substeps = Math.ceil(seconds / 0.008);
    const substep = seconds / substeps;
    for (const name in camera) {
      const spring = camera[name];
      const stiffness = name === 'heat' && spring.to > spring.x ? 9 : STIFFNESS[name];
      const scale = /^(x|y|lr|lx|ly)$/.test(name) ? 400 : 1;
      for (let i = 0; i < substeps; i++) {
        spring.v += (stiffness * (spring.to - spring.x) - 2 * Math.sqrt(stiffness) * spring.v) * substep;
        spring.x += spring.v * substep;
      }
      if (Math.abs(spring.to - spring.x) < 4e-4 * scale && Math.abs(spring.v) < 2e-3 * scale) {
        spring.x = spring.to;
        spring.v = 0;
      } else movingCount++;
    }
    const current = name => camera[name].x;
    const scan = lerp(...SCAN_RANGE, clamp(current('scan')));
    const radius = current('lr') * (1 - clamp(current('skin')) * (1 - smoothstep(0.7, 0.95, current('heat'))));
    const beam = clamp((scan - SCAN_RANGE[0]) * 9) * clamp((SCAN_RANGE[1] - scan) * 9);
    lensRadius = radius;
    scene.draw(
      {
        x: current('x'),
        y: current('y'),
        z: current('z'),
        ox: current('ox'),
        oy: current('oy'),
        lx: current('lx'),
        ly: current('ly'),
        lr: radius,
        la: smoothstep(3, 40, radius),
        skin: clamp(current('skin')),
        heat: clamp(current('heat')),
        drive: clamp(current('drive')),
        dim: clamp(current('dim')),
        a: 1,
        b: 0,
        scan,
        beam
      },
      clock
    );
    placeFinding();
    // Nothing is drawn while a case covers the page or when nothing moves.
    if (!isShown || (sheet.now && !movingCount) || !(movingCount || scan > SCAN_RANGE[0] + 0.01 || current('drive') > 0.01)) {
      stopPainting = null;
      return false;
    }
  }
  new IntersectionObserver(entries => {
    isShown = entries[0].isIntersecting;
    if (isShown) startPainting();
  }).observe(carView);
  window.addEventListener('checkauto:caseclosed', startPainting);

  // ---------- Scroll ----------
  // Scrolling only chooses the step; the picture then moves there by itself and always rests on a finished view.
  const isFlat = () => stage.classList.contains('is-flat');
  // Scroll lengths in screen heights: for each step on a wide screen, in all on a phone.
  const STEP_LENGTH = 0.36;
  const POCKET_LENGTH = 0.55;
  const headerOffset = () => parseFloat(getComputedStyle(carView).top) || 0;
  const stepDistance = () => (carView.clientHeight + headerOffset()) * STEP_LENGTH;
  function layout() {
    if (isFlat() || !stage.offsetParent) return;
    stage.style.height = `calc(${100 + (isWide() ? STEP_LENGTH * 100 * STEP_COUNT + 12 : POCKET_LENGTH * 100)}svh - var(--header-height))`;
    measure();
    if (scene) {
      scene.size();
      scene.sharp(framing.z * 1.2);
    }
    for (const list of STEPS) for (const step of list) if (step.mark) step.mark.w = step.mark.h = 0;
    activeStep = -9;
    readScroll(true);
  }
  function readScroll(isInstant) {
    if (isFlat() || !stage.offsetParent) return;
    const scrolled = headerOffset() - stage.getBoundingClientRect().top;
    progress = isWide() ? clamp(scrolled / stepDistance(), 0, STEP_COUNT) : scrolled / carView.clientHeight < 0.22 ? 0 : pocketStep + 1;
    const index = progress < 0.5 ? -1 : clamp(Math.round(progress) - 1, 0, STEP_COUNT - 1);
    stepRows[chosenService].forEach((row, i) => row.style.setProperty('--g', clamp(progress - 1 - i + 0.5)));
    if (index === activeStep) return;
    activeStep = index;
    const isIntro = index < 0;
    if (pocketDeck) pocketDeck.sleep(isIntro || isWide());
    intro.classList.toggle('is-away', !isIntro);
    intro.inert = !isIntro;
    stepsPanel.classList.toggle('is-away', isIntro);
    stepsPanel.inert = isIntro;
    carView.classList.toggle('has-steps', !isIntro);
    stepRows[chosenService].forEach((row, i) => {
      row.classList.toggle('is-now', i === index);
      row.classList.toggle('is-past', i < index);
      $('button', row).setAttribute('aria-expanded', i === index);
    });
    STEPS.forEach((list, service) =>
      list.forEach((step, i) => {
        if (!step.mark) return;
        clearTimeout(step.mark.t);
        const isCurrent = service === chosenService && i === index;
        const toggleFinding = () => [step.mark.pin, step.mark.card].forEach(element => element.classList.toggle('is-shown', isCurrent));
        if (!isCurrent) toggleFinding();
        else if (!step.tag)
          step.mark.t = setTimeout(
            () => {
              toggleFinding();
              findingLine.classList.add('is-shown');
            },
            prefersReducedMotion ? 0 : 520
          );
      })
    );
    findingLine.classList.remove('is-shown');
    reading.classList.remove('is-shown');
    const target = targetView();
    const lensValues = ['lx', 'ly', 'skin'];
    if (!target.lr) for (const name of lensValues) target[name] = camera[name].to;
    else if (camera.lr.x < 3)
      for (const name of lensValues) {
        camera[name].x = target[name];
        camera[name].v = 0;
      }
    for (const name in camera) {
      camera[name].to = target[name];
      if (isInstant === true) {
        camera[name].x = target[name];
        camera[name].v = 0;
      }
    }
    startPainting();
  }
  const scrollTopOf = position => stage.getBoundingClientRect().top + scrollY - headerOffset() + position * stepDistance();
  const scrollToStep = (position, behavior = 'instant') => {
    scrollTo({ top: scrollTopOf(position), behavior });
    if (behavior === 'instant') progress = position;
  };
  stepRows.forEach(list =>
    list.forEach(
      (row, i) =>
        ($('button', row).onclick = () => {
          if (!isFlat()) scrollToStep(i + 1, 'smooth');
        })
    )
  );
  window.addEventListener('scroll', () => readScroll(), { passive: true });
  let lastWidth = 0;
  let lastHeight = 0;
  window.addEventListener('resize', () => {
    const height = carView.clientHeight;
    if (innerWidth !== lastWidth || height !== lastHeight || !framing) {
      lastWidth = innerWidth;
      lastHeight = height;
      layout();
    }
  });

  // ---------- Price in the visitor's town ----------
  const MAP = checkautoMap;
  const HOME_TOWN = 'Kaunas';
  const LABEL_SIDES = {
    Kaunas: 'is-top',
    Vilnius: 'is-top',
    Klaipėda: 'is-bottom',
    Šiauliai: 'is-top',
    Panevėžys: 'is-right',
    Alytus: 'is-right',
    Marijampolė: 'is-left'
  };
  // Lithuanian needs the accusative after "į".
  const TOWNS_ACCUSATIVE = {
    Vilnius: 'Vilnių',
    Klaipėda: 'Klaipėdą',
    Šiauliai: 'Šiaulius',
    Panevėžys: 'Panevėžį',
    Alytus: 'Alytų',
    Marijampolė: 'Marijampolę'
  };
  const TOWNS = checkautoPricing.towns();
  const PINNED_TOWNS = TOWNS.filter(town => MAP.towns[town]);
  // The map is seen at an angle, so its height is reduced.
  const FLATTENING = 0.84;
  const onMap = ([x, y]) => [20 + x, 14 + y * FLATTENING];
  const [homeX, homeY] = onMap(MAP.towns[HOME_TOWN]);
  const plate = (y, fill, attributes = '') =>
    `<path d="${MAP.d}" transform="translate(20 ${14 + y}) scale(1 ${FLATTENING})" fill="${fill}" stroke="${fill}" stroke-width="7" stroke-linejoin="round" ${attributes}/>`;
  const roads = Object.fromEntries(
    PINNED_TOWNS.filter(town => MAP.roads[town]).map(town => [
      town,
      `M${MAP.roads[town]
        .map(point =>
          onMap(point)
            .map(value => value.toFixed(1))
            .join(' ')
        )
        .join('L')}`
    ])
  );
  $('#map').innerHTML =
    `<svg viewBox="0 0 680 500" aria-hidden="true"><defs><linearGradient id="top" x2=".6" y2="1"><stop stop-color="#fafafb"/><stop offset="1" stop-color="#ebebef"/></linearGradient><filter id="soft" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="15"/></filter><clipPath id="land"><path d="${MAP.d}" transform="translate(20 14) scale(1 ${FLATTENING})"/></clipPath></defs>
  ${plate(40, '#1d1d1f', 'opacity=".17" filter="url(#soft)"')}${[21, 18, 15, 12, 9, 6, 3].map((y, i) => plate(y, ['#c9c9d0', '#cfcfd5', '#d4d4da', '#d9d9de', '#dedee3', '#e3e3e7', '#e8e8ec'][i])).join('')}${plate(0, '#fff')}${plate(0, 'url(#top)', 'style="stroke:none"')}
  <g clip-path="url(#land)"><ellipse cx="${homeX}" cy="${homeY}" rx="${MAP.r30}" ry="${MAP.r30 * FLATTENING}" fill="#d9ecff"/></g>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">${Object.values(roads)
    .map(path => `<path d="${path}" stroke="#d3d3d9" stroke-width="3"/>`)
    .join('')}<path id="way" stroke="#0071e3" stroke-width="5"/></g>
  <g id="cab"><rect x="-26" y="-11" width="56" height="28" rx="11" fill="#0b2a4a" opacity=".2"/><path d="M-27-7Q-27-13-20-13H16Q28-12 28 0T16 13H-20Q-27 13-27 7Z" fill="#fff" stroke="#8d96a0"/><path d="M4-10Q14-8 14 0T4 10L-1 8V-8ZM-20-9L-14-8V8L-20 9Q-22 0-20-9Z" fill="#2b3239"/><path d="M-11-11H0L-3-9H-12ZM-11 11H0L-3 9H-12Z" fill="#4d565e"/><path d="M-27-8v5M-27 8v-5" stroke="#d9372c" stroke-width="2.6"/></g></svg>${PINNED_TOWNS.map(
    town => {
      const [x, y] = onMap(MAP.towns[town]);
      return `<button type="button" class="town-pin ${LABEL_SIDES[town] || 'is-right'}${town === HOME_TOWN ? ' is-home' : ''}" data-town="${town}" aria-pressed="false" style="left:${x / 6.8}%;top:${y / 5}%"><span>${town}</span></button>`;
    }
  ).join('')}`;
  const route = $('#way');
  const car = $('#cab');
  const fares = $$('.town-service p');
  const spokenPrices = $('.town-fare [aria-live]');
  let chosenTown = '';
  let stopDrive = null;
  const showFares = (travelCost, prefix) =>
    fares.forEach(
      (fare, i) =>
        (fare.innerHTML =
          (prefix ? `<small>${prefix}</small> ` : '') + formatMoney(Math.round(checkautoPricing.base(SERVICES[i].code) + travelCost)))
    );
  const parkCar = () => {
    route.setAttribute('d', '');
    car.style.opacity = 1;
    car.setAttribute('transform', `translate(${homeX + 27} ${homeY + 4}) rotate(8) scale(.6)`);
  };
  // The car follows the real road. Nothing is added inside the free ring; from its edge both prices grow with the way.
  function driveTo(town, isInstant) {
    chosenTown = town;
    drawPrices(town);
    if (stopDrive) stopDrive();
    stopDrive = null;
    spokenPrices.removeAttribute('aria-busy');
    $('#town').value = town;
    $$('.town-pin').forEach(button => button.setAttribute('aria-pressed', button.dataset.town === town));
    const price = visitPrice(SERVICES[0].code, town);
    const travelCost = price.amount - checkautoPricing.base(SERVICES[0].code);
    const rate = formatMoney(checkautoPricing.perKm(), 2);
    const prefix = { from: t('services.town.from', 'nuo'), about: t('services.town.about', 'apie'), exact: '' }[price.kind];
    $('.town-note').textContent = keepTogether(
      !town
        ? t('services.town.free', 'Kaune ir iki 20 km nuo miesto kelionė nemokama. Toliau – {rate}/km į abi puses.', { rate })
        : price.kind === 'from'
          ? t('services.town.agree', 'Tikslią kainą su kelione suderinsime prieš vizitą.')
          : travelCost
            ? t('services.town.included', 'Su kelione į {town} (apie {sum}). Tikslią kainą suderinsime prieš vizitą.', {
                town: isEnglish() ? town : TOWNS_ACCUSATIVE[town] || town,
                sum: formatMoney(Math.round(travelCost))
              })
            : t('services.town.home', 'Kelionė Kaune nemokama.')
    );
    if (!roads[town]) {
      parkCar();
      return showFares(0, prefix);
    }
    route.setAttribute('d', roads[town]);
    const routeLength = route.getTotalLength();
    const end = routeLength - 20;
    let freeLength = 0;
    while (freeLength < routeLength) {
      const point = route.getPointAtLength(freeLength);
      if (Math.hypot(point.x - homeX, (point.y - homeY) / FLATTENING) > MAP.r30) break;
      freeLength += 2;
    }
    let previousAngle = null;
    let previousCost = -1;
    const placeCar = distance => {
      const point = route.getPointAtLength(distance);
      const behind = route.getPointAtLength(Math.max(0, distance - 7));
      const ahead = route.getPointAtLength(Math.min(routeLength, distance + 7));
      let angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
      if (previousAngle !== null) {
        while (angle - previousAngle > 180) angle -= 360;
        while (angle - previousAngle < -180) angle += 360;
        angle = lerp(previousAngle, angle, 0.28);
      }
      previousAngle = angle;
      car.setAttribute('transform', `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${angle.toFixed(2)}) scale(.6)`);
      route.style.strokeDasharray = `${distance} ${routeLength}`;
      const cost = Math.round(travelCost * clamp((distance - freeLength) / (end - freeLength)));
      if (cost !== previousCost) showFares((previousCost = cost), prefix);
    };
    if (isInstant || prefersReducedMotion) {
      placeCar(end);
      return showFares(travelCost, prefix);
    }
    // A screen reader hears the final price, not every number on the way.
    spokenPrices.setAttribute('aria-busy', 'true');
    let travelled = 0;
    let speed = 0;
    const topSpeed = Math.max(300, routeLength / 0.6);
    stopDrive = onEachFrame(seconds => {
      speed = Math.min(speed + seconds * topSpeed * 5, topSpeed, Math.sqrt(Math.max(0, 2 * topSpeed * 3.6 * (end - travelled))) + 4);
      travelled = Math.min(end, travelled + speed * seconds);
      placeCar(travelled);
      if (end - travelled < 0.05) {
        placeCar(end);
        showFares(travelCost, prefix);
        spokenPrices.removeAttribute('aria-busy');
        stopDrive = null;
        return false;
      }
    });
  }
  // The town goes along to the booking form and to the homepage.
  const visit = window.checkautoVisit;
  const chooseTown = town => {
    if (visit) visit.set('town', TOWNS.includes(town) ? town : '');
    driveTo(town);
  };
  if (visit && TOWNS.includes(visit.get('town'))) chosenTown = visit.get('town');
  $$('.town-pin').forEach(button => (button.onclick = () => chooseTown(button.dataset.town)));
  $('#town').onchange = event => chooseTown(event.target.value);

  // ---------- Findings and the example report, from the published cases ----------
  const decimalMark = () => (isEnglish() ? '.' : ',');
  const sceneWords = () => ({
    comma: decimalMark(),
    paint: t('services.layers.paint', 'Dažai'),
    filler: t('services.layers.filler', 'Glaistas'),
    metal: t('services.layers.metal', 'Metalas')
  });
  function drawFindings(items) {
    STEPS.forEach(list =>
      list.forEach(step => {
        if (step.mark) {
          clearTimeout(step.mark.t);
          for (const element of [step.mark.pin, step.mark.card, step.mark.row]) element.remove();
          step.mark = null;
        }
        if (!step.spot) return;
        const item = items.find(candidate => candidate.spot && candidate.spot.at === step.spot) || items.find(MATCHES_SPOT[step.spot]);
        if (!item) return;
        const isMarked = item.spot && item.spot.at === step.spot;
        const part = isMarked ? item.spot.photo : item.key;
        const text = escapeHtml(keepTogether(isMarked ? item.spot.text : item.headline));
        const photoFrame = `<span class="photo-frame">${photoHtml(item, part)}</span>`;
        const label = `<small>${escapeHtml(t('services.steps.found', 'Radome patikros metu'))}</small>`;
        const pin = document.createElement('span');
        const card = document.createElement('button');
        const row = document.createElement('button');
        pin.className = 'finding-pin car-marker';
        pin.setAttribute('aria-hidden', 'true');
        card.type = row.type = 'button';
        card.className = 'finding-card car-marker';
        row.className = 'finding-row';
        card.innerHTML = `<span>${photoFrame}${label}<b>${text}</b></span>`;
        row.innerHTML = `${photoFrame}<span>${label}<b>${text}</b></span>`;
        for (const button of [card, row]) button.onclick = () => sheet.open(item, { part, from: () => $('.photo-frame', button) });
        carView.append(pin, card);
        step.mark = { pin, card, row };
      })
    );
  }
  // The example is written in the page; it is drawn anew only in the other language or when its case has changed.
  function drawSample(items) {
    const box = $('.report-sheet');
    const template = document.createElement('template');
    template.innerHTML = reportSample(items);
    if (template.innerHTML !== box.innerHTML) box.innerHTML = template.innerHTML;
  }

  // ---------- Start ----------
  let hasLoaded = false;
  onLanguage(() => {
    drawPrices();
    if (scene) scene.say(sceneWords());
    chooseService(chosenService);
    if (hasLoaded) drawPocketSteps();
    driveTo(chosenTown, true);
    layout();
    loadCases()
      .then(items => {
        drawFindings(items);
        drawSample(items);
        drawPocketSteps();
        cutPhotos(page);
        if (!hasLoaded) onceVisible($('.report-sheet'), () => $('.report-sheet').classList.add('is-shown'), 0.2);
        hasLoaded = true;
        layout();
      })
      .catch(() => {
        const reportSheet = $('.report-sheet');
        if (reportSheet) reportSheet.remove();
      });
  });
  onPriceChange(() => {
    drawPrices();
    driveTo(chosenTown, true);
  });
  // Without the scene (reduced motion or no graphics) the page stands still, with the illustration in it.
  const showFlat = () => {
    stage.classList.add('is-flat');
    stage.style.height = '';
    $('.car-still', carView).removeAttribute('style');
    for (const panel of [intro, stepsPanel]) {
      panel.inert = false;
      panel.classList.remove('is-away');
    }
  };
  if (prefersReducedMotion) showFlat();
  else {
    const canvas = $('.car-view canvas');
    const startScene = () =>
      checkautoCarScene(canvas, sceneWords()).then(loadedScene => {
        scene = loadedScene;
        scene.say(sceneWords());
        carView.classList.add('is-ready');
        layout();
      });
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      scene = null;
      carView.classList.remove('is-ready');
    });
    canvas.addEventListener('webglcontextrestored', () => startScene().catch(showFlat));
    startScene().catch(error => {
      console.info('Car scene without graphics:', error.message);
      showFlat();
    });
  }
})();
