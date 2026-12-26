// The about page: a listing next to its inspection, the scale of verdicts and the cases behind them.
(function () {
  'use strict';
  const {
    $,
    $$,
    prefersReducedMotion,
    t,
    plural,
    onLanguage,
    clamp,
    lerp,
    smoothstep,
    keepTogether,
    formatMoney,
    escapeHtml,
    spring,
    onEachFrame,
    onceVisible,
    odometer,
    loadCases,
    photoHtml,
    cutPhotos,
    onPriceChange,
    verdictLabel,
    sellerMessage,
    ourMessage,
    sheet,
    deck
  } = checkautoPage;
  // The parts below are written again when the language changes; the cleanups stop what the old ones left running.
  let cleanups = [];
  const verdictChip = isAdvised => verdictLabel(isAdvised, isAdvised ? t('cases.buy', 'Pirkti') : t('cases.no_buy', 'Nepirkti'));

  // ---------- Listing and inspection: plays once by itself, then follows the visitor ----------
  // The biggest rollback we have published, with the reading on the dashboard known.
  const findBiggestRollback = all => all.filter(item => item.odo && item.odo.gap && item.image).sort((a, b) => b.odo.gap - a.odo.gap)[0];
  function showListing(all, isAgain) {
    const item = findBiggestRollback(all);
    const ad = $('#ad');
    $('.about-listing').hidden = !item;
    if (!item) return;
    const [name, ...rest] = item.title.split(', ');
    const spots = [
      [3, 62, 18.5],
      [2, 62, 42.5],
      [1, 62, 66.5]
    ];
    ad.innerHTML = `<div class="listing-photo"><div class="listing-before">${photoHtml(item, 0)}</div><div class="listing-after">${photoHtml(item, 0)}</div><span class="listing-label is-left">${escapeHtml(t('about.listing.ad', 'Skelbimas'))}</span><span class="listing-label is-right">${escapeHtml(t('about.listing.inspection', 'Patikra'))}</span>${spots.map(([part, x, y]) => `<div class="listing-detail" style="left:${x}%;top:${y}%"><div class="photo-frame photo-natural">${photoHtml(item, part)}</div></div>`).join('')}<span class="listing-edge"></span><input type="range" min="0" max="100" value="100" aria-label="${escapeHtml(t('about.listing.slider', 'Riba tarp skelbimo ir patikros'))}"></div>
  <div class="listing-text"><h3>${escapeHtml(name)} <small>${escapeHtml(rest.join(', '))}</small></h3><div class="case-chat">${sellerMessage(item.seller)}${ourMessage(item.found, `<div class="odo-card"><small>${escapeHtml(t('cases.shown', 'Prietaisų skydelyje'))}</small><span data-was></span><small>${escapeHtml(t('cases.actual_units', 'Tikroji rida valdymo blokuose'))}</small><span data-is></span></div>`, verdictLabel(item.yes, item.verdict))}</div></div>`;
    cutPhotos(ad);
    const picture = $('.listing-photo', ad);
    const slider = $('input', ad);
    const details = $$('.listing-detail', ad);
    const actualOdometer = odometer($('[data-is]', ad), 'km', 6);
    const shownReading = $('[data-was]', ad);
    const labels = $$('.listing-label', ad);
    const REST_POSITION = 34;
    let isTakenOver = false;
    odometer(shownReading, 'km', 6).set(item.odo.shown);
    shownReading.classList.add('is-crossed');
    actualOdometer.say(item.odo.actual);
    const detailSprings = details.map(element =>
      spring(
        0,
        value => {
          const opacity = clamp(value);
          element.style.visibility = opacity > 0.01 ? 'visible' : '';
          element.style.opacity = opacity;
          element.style.transform = `translateY(${(1 - value) * 18}px) scale(${lerp(0.86, 1, value)})`;
        },
        240
      )
    );
    // Until the inspection is uncovered our side of the conversation is only being typed.
    $('.case-said--ours', ad).insertAdjacentHTML(
      'beforeend',
      '<span class="listing-typing" aria-hidden="true"><i></i><i></i><i></i></span>'
    );
    let isKnown = null;
    let timer;
    const reveal = isNowKnown => {
      if (isNowKnown === isKnown) return;
      isKnown = isNowKnown;
      clearTimeout(timer);
      ad.classList.toggle('is-known', isNowKnown);
      shownReading.style.setProperty('--cut', isNowKnown ? 1 : 0);
      if (!isNowKnown) return;
      actualOdometer.set(0);
      timer = setTimeout(() => actualOdometer.roll(item.odo.actual), prefersReducedMotion ? 0 : 450);
    };
    const showEdge = position => {
      picture.style.setProperty('--x', `${position}%`);
      slider.value = position;
      labels[0].style.opacity = position > 24 ? 1 : 0;
      labels[1].style.opacity = position < 74 ? 1 : 0;
      reveal(position < 72);
      detailSprings.forEach((detailSpring, i) => {
        const target = position < [60, 55, 50][i] ? 1 : 0;
        if (detailSpring.to !== target) detailSpring.go(target);
      });
    };
    const edgeSpring = spring(100, showEdge, 60);
    const positionAt = event => {
      const rect = picture.getBoundingClientRect();
      return clamp(((event.clientX - rect.left) / rect.width) * 100, 4, 96);
    };
    let drag = null;
    showEdge(100);
    const startDrag = event => {
      drag.on = isTakenOver = true;
      picture.classList.add('is-held');
      try {
        picture.setPointerCapture(event.pointerId);
      } catch {}
    };
    picture.addEventListener('pointerdown', event => {
      if (event.button) return;
      drag = { x: event.clientX, y: event.clientY, on: false };
      if (event.pointerType === 'mouse') {
        startDrag(event);
        edgeSpring.go(positionAt(event), 420);
      }
    });
    picture.addEventListener('pointermove', event => {
      if (!drag) return;
      const distance = Math.abs(event.clientX - drag.x);
      if (!drag.on && distance > 6 && distance > Math.abs(event.clientY - drag.y)) startDrag(event);
      if (drag.on) edgeSpring.go(positionAt(event), 900);
    });
    for (const eventName of ['pointerup', 'pointercancel'])
      picture.addEventListener(eventName, () => {
        drag = null;
        picture.classList.remove('is-held');
      });
    slider.addEventListener('input', () => {
      isTakenOver = true;
      edgeSpring.go(clamp(+slider.value, 4, 96), 420);
    });
    if (prefersReducedMotion || isAgain) {
      isTakenOver = true;
      edgeSpring.set(REST_POSITION);
    } else {
      // Whichever is reached first, the photo or the conversation under it.
      const play = () => setTimeout(() => isTakenOver || edgeSpring.go(REST_POSITION, 9), 700);
      onceVisible(picture, play, 0.7);
      onceVisible($('.case-said--ours', ad), play, 0.5);
    }
  }

  let updatePrices = () => {};
  onPriceChange(() => updatePrices());

  // ---------- The scale: the inspection costs the same whatever the verdict, so it always comes back to level ----------
  function showScale(all, isAgain) {
    const box = $('#scale');
    const partHtml = (name, [left, top, width, height], className = '') =>
      `<img class="scale-${className || name}" src="/assets/images/scale/${name}.webp" width="${Math.round(width * 150)}" height="${Math.round(height * 150)}" alt="" decoding="async" draggable="false" style="--l:${left};--t:${top};--w:${width}">`;
    const CAR_BOX = [-1.8377 + 2.75, -1.6771 + 1.0087, 3.5812, 2.2478];
    const sideHtml = (className, isAdvised, car) =>
      `<div class="scale-side ${className}"><div class="scale-side-art">${partHtml('empty', [0, 0, 5.5, 3.2])}${partHtml('pan', [0, 0, 5.5, 3.2], 'loaded')}${partHtml(car, CAR_BOX, 'car')}</div><div class="scale-tag"><span>${verdictChip(isAdvised)}<b class="scale-price"></b></span></div></div>`;
    const counts = [all.filter(item => !item.yes).length, all.filter(item => item.yes).length];
    box.innerHTML = `<div class="scale-balance" aria-hidden="true"><div class="scale-stage">${partHtml('stand', [0, 0, 13, 5.2])}${partHtml('link', [3.1533, 3.0933, 6.6933, 0.22])}${partHtml('beam', [3.1, 1.0533, 6.8, 1.6333])}${sideHtml('is-left', false, 'car-a')}${sideHtml('is-right', true, 'car-b')}${partHtml('hub', [6.14, 2.1133, 0.72, 1.26])}</div></div>`;
    [
      ['about.scale.no', { one: '{n} kartą patarėme nepirkti', few: '{n} kartus patarėme nepirkti', other: '{n} kartų patarėme nepirkti' }],
      ['about.scale.yes', { one: '{n} kartą patarėme pirkti', few: '{n} kartus patarėme pirkti', other: '{n} kartų patarėme pirkti' }]
    ].forEach(([key, forms], i) => {
      $$('#says a>span:first-child')[i].textContent = plural(counts[i], key, forms);
    });
    const showPrices = () =>
      $$('.scale-price', box).forEach(price => (price.textContent = formatMoney(checkautoPricing.base('full_inspection'))));
    showPrices();
    updatePrices = showPrices;

    // Measured in the 3D model the pictures come from. FLATTENING: how much the camera's angle shortens a height.
    const ARM_LENGTH = 3.25;
    const FLATTENING = 0.9537;
    const HUB_HEIGHT = 2.409;
    const balance = $('.scale-balance', box);
    const beam = $('.scale-beam', box);
    const link = $('.scale-link', box);
    beam.style.transformOrigin = `50% ${((HUB_HEIGHT - 1.0533) / 1.6333) * 100}%`;
    link.style.transformOrigin = '50% 50%';
    const sides = $$('.scale-side', box).map(element => ({
      element,
      on: $('.scale-loaded', element),
      car: $('.scale-car', element),
      tag: $('.scale-tag', element),
      h: 1,
      squash: 0,
      load: 0,
      push: 0
    }));
    const stage = $('.scale-stage', box);
    let angle = 0;
    let velocity = 0;
    let time = 0;
    let thud = 0;
    let stopLoop = null;
    const draw = () => {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const unit = balance.clientWidth / 11.75;
      const turn = `matrix(${cos},${sin * FLATTENING},${-sin / FLATTENING},${cos},0,0)`;
      beam.style.transform = link.style.transform = turn;
      sides.forEach((side, i) => {
        const direction = i ? 1 : -1;
        side.element.style.transform = `translate3d(${(direction * ARM_LENGTH * (cos - 1) * unit).toFixed(2)}px,${(direction * ARM_LENGTH * sin * FLATTENING * unit).toFixed(2)}px,0)`;
        side.car.style.transform = `translate3d(0,${(-side.h * 2.3 * unit).toFixed(2)}px,0) scale(${1 + side.squash * 0.35},${1 - side.squash})`;
        side.car.style.opacity = smoothstep(1, 0.86, side.h);
        side.on.style.opacity = smoothstep(0.4, 0, side.h);
      });
      stage.style.transform = thud ? `translateY(${(thud * unit).toFixed(2)}px)` : '';
    };
    const settle = () => {
      sides.forEach(side => {
        side.h = 0;
        side.load = 1;
        side.tag.style.opacity = 1;
        side.tag.style.transform = 'translate(-50%,-100%)';
      });
      angle = velocity = 0;
      time = 99;
      draw();
    };
    const sizeObserver = new ResizeObserver(draw);
    cleanups.push(() => {
      sizeObserver.disconnect();
      stopLoop && stopLoop();
    });
    if (prefersReducedMotion) {
      settle();
      return sizeObserver.observe(balance);
    }
    // Each car falls and stops dead on its platform. The blow throws the beam past where the weight alone would hold it;
    // the second one throws it back across the middle, and it swings out on its own.
    const START_SECONDS = [0.08, 0.62];
    const FALL_SECONDS = 0.38;
    const HOLD_ANGLE = 0.135;
    const KICK_SPEED = 1.25;
    const pressAt = seconds => (seconds > 0 ? (seconds / 0.05) * Math.exp(1 - seconds / 0.05) : 0);
    const startLoop = () => {
      if (!stopLoop) stopLoop = onEachFrame(step);
    };
    function step(seconds) {
      time += seconds;
      thud = 0;
      sides.forEach((side, i) => {
        const sideTime = time - START_SECONDS[i];
        side.h = 1 - clamp(sideTime / FALL_SECONDS) ** 2;
        if (sideTime >= FALL_SECONDS && !side.load) {
          side.load = 1;
          velocity += (i ? 1 : -1) * KICK_SPEED;
          side.tag.classList.add('is-shown');
        }
        side.squash = 0.045 * pressAt(sideTime - FALL_SECONDS);
        thud += 0.04 * pressAt(sideTime - FALL_SECONDS);
      });
      const targetAngle = clamp((sides[1].load + sides[1].push - sides[0].load - sides[0].push) * HOLD_ANGLE, -0.15, 0.15);
      const steps = Math.ceil(seconds / 0.004);
      const stepSeconds = seconds / steps;
      for (let j = 0; j < steps; j++) {
        velocity += (88 * (targetAngle - angle) - 6.4 * velocity) * stepSeconds;
        angle += velocity * stepSeconds;
      }
      draw();
      if (
        time > START_SECONDS[1] + FALL_SECONDS + 0.6 &&
        !sides.some(side => side.push) &&
        Math.abs(velocity) < 6e-4 &&
        Math.abs(angle) < 4e-4
      ) {
        angle = velocity = 0;
        draw();
        stopLoop = null;
        return false;
      }
    }
    draw();
    sizeObserver.observe(balance);
    if (isAgain) settle();
    else Promise.all($$('img', balance).map(image => image.decode().catch(() => {}))).then(() => onceVisible(balance, startLoop, 0.55));
    // A platform gives way while it is pressed.
    for (const side of sides) {
      side.element.addEventListener('pointerdown', () => {
        if (time > START_SECONDS[1] + FALL_SECONDS + 0.6) {
          side.push = 0.85;
          startLoop();
        }
      });
    }
    for (const eventName of ['pointerup', 'pointercancel', 'blur']) {
      const release = () => sides.forEach(side => (side.push = 0));
      window.addEventListener(eventName, release);
      cleanups.push(() => window.removeEventListener(eventName, release));
    }
  }

  // ---------- Judgement: photo, finding and verdict change together, in one place ----------
  function showJudgement(all) {
    // The car of the comparison above is not shown twice.
    const others = all.filter(item => item !== findBiggestRollback(all));
    const pickCases = isAdvised => {
      const featured = others.filter(item => item.yes === isAdvised && item.featured);
      return (featured.length ? featured : others.filter(item => item.yes === isAdvised)).slice(0, 3);
    };
    const advised = pickCases(true);
    const notAdvised = pickCases(false);
    const items = [];
    for (let i = 0; i < Math.max(advised.length, notAdvised.length); i++) items.push(...[advised[i], notAdvised[i]].filter(Boolean));
    const root = $('.judge-deck');
    const list = $('#lines');
    const pane = $('.judge-cards');
    const count = items.length;
    const wideScreen = matchMedia('(min-width:960px)');
    const listeners = new AbortController();
    const { signal } = listeners;
    $('.about-judge').hidden = !count;
    if (!count) return;
    list.innerHTML = items
      .map(
        (item, i) =>
          `<button type="button" class="judge-line deck-mark" data-own="1" data-i="${i}"><span><b>${escapeHtml(keepTogether(item.headline))}</b><small>${escapeHtml(item.name)}</small></span>${verdictChip(item.yes)}</button>`
      )
      .join('');
    pane.innerHTML = `<div class="deck-track">${items.map(item => `<button type="button" class="judge-card"><span class="photo-frame">${photoHtml(item, item.key)}</span><span class="judge-caption"><small>${escapeHtml(item.name)}</small><b>${escapeHtml(keepTogether(item.headline))}</b>${verdictChip(item.yes)}<span class="scale-side-art">${escapeHtml(keepTogether(item.found))}</span></span></button>`).join('')}</div><div class="judge-marks">${items.map((item, i) => `<button type="button" class="deck-mark" aria-label="${escapeHtml(t('cases.position', '{i} iš {n}', { i: i + 1, n: count }))}: ${escapeHtml(item.headline)}"></button>`).join('')}</div>`;
    cutPhotos(pane);
    const lines = $$('.judge-line', list);
    const cards = $$('.judge-card', pane);
    const cardDeck = deck({
      root,
      track: $('.deck-track', pane),
      marks: [lines, $$('.judge-marks button', pane)],
      stacked: () => wideScreen.matches
    });
    cleanups.push(() => {
      listeners.abort();
      cardDeck.destroy();
    });
    const openCase = i => {
      cardDeck.go(i);
      sheet.open(items[i], {
        part: items[i].key,
        home: () => (wideScreen.matches ? lines[i] : cards[i]),
        from: () => $('.photo-frame', cards[i])
      });
    };
    cards.forEach((card, i) => card.addEventListener('click', () => openCase(i)));
    list.onclick = event => {
      const line = event.target.closest('.judge-line');
      if (line) openCase(+line.dataset.i);
    };
    // On a wide screen, pointing at a row or reaching it with the keyboard shows it, and the timer waits meanwhile.
    root.addEventListener(
      'pointerover',
      event => {
        if (event.pointerType !== 'mouse' || !wideScreen.matches) return;
        const line = event.target.closest('.judge-line');
        if (line) cardDeck.go(+line.dataset.i);
        cardDeck.hold(!!event.target.closest('.judge-line,.judge-cards'));
      },
      { signal }
    );
    root.addEventListener('pointerleave', () => wideScreen.matches && cardDeck.hold(false), { signal });
    list.addEventListener(
      'focusin',
      event => {
        const line = event.target.closest('.judge-line');
        if (line && line.matches(':focus-visible')) {
          cardDeck.go(+line.dataset.i);
          cardDeck.hold(true);
        }
      },
      { signal }
    );
    list.addEventListener('focusout', () => cardDeck.hold(false), { signal });
    const updateTabStops = () => cards.forEach(card => (card.tabIndex = wideScreen.matches ? -1 : 0));
    wideScreen.addEventListener(
      'change',
      () => {
        updateTabStops();
        cardDeck.set(cardDeck.i);
      },
      { signal }
    );
    updateTabStops();
    cardDeck.set(0);
  }
  let isStarted = false;
  onLanguage(() =>
    loadCases()
      .then(all => {
        cleanups.forEach(cleanup => cleanup());
        cleanups = [];
        showListing(all, isStarted);
        showScale(all, isStarted);
        showJudgement(all);
        isStarted = true;
      })
      .catch(error => {
        console.error(error);
        $$('.about-listing,.about-scale .scale,.about-judge').forEach(section => section.remove());
      })
  );
})();
