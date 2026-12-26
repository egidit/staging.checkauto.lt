// The homepage: the odometers with their cases, the price as a share of the car's price, the illustration with its dots,
// the road with the little car, and the numbers from the published inspections.
(function () {
  'use strict';

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function locale() {
    return document.documentElement.getAttribute('lang') === 'en' ? 'en-GB' : 'lt-LT';
  }

  function formatNumber(value) {
    return new Intl.NumberFormat(locale()).format(value);
  }

  function formatMoney(value) {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
  }

  function formatPercent(value) {
    return new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 1 }).format(value);
  }

  function translate(key, fallback) {
    return window.checkautoI18n ? window.checkautoI18n.translate(key, fallback) : fallback;
  }

  function currentLanguage() {
    return window.checkautoI18n ? window.checkautoI18n.getLanguage() : 'lt';
  }

  // Odometer drums: one rolling strip of digits per figure, used by the hero card.
  function buildOdometer(element, text) {
    const digits = document.createElement('span');
    digits.className = 'home-odo-digits';
    digits.setAttribute('aria-hidden', 'true');
    digits.setAttribute('data-nosnippet', ''); // the drums hold every digit there is: nothing for a search engine's preview

    [...text].forEach(character => {
      if (/\d/.test(character)) {
        const cell = document.createElement('span');
        const strip = document.createElement('span');
        cell.className = 'home-odo-cell';
        strip.className = 'home-odo-strip';
        for (let digit = 0; digit < 10; digit++) {
          const face = document.createElement('span');
          face.textContent = digit;
          strip.append(face);
        }
        cell.append(strip);
        digits.append(cell);
      } else {
        const separator = document.createElement('span');
        separator.className = 'home-odo-sep';
        separator.textContent = character === ',' ? ',' : '';
        digits.append(separator);
      }
    });

    const unit = document.createElement('span');
    unit.className = 'home-odo-unit';
    unit.setAttribute('aria-hidden', 'true');
    unit.textContent = 'km';

    const spoken = document.createElement('span');
    spoken.className = 'visually-hidden';

    element.textContent = '';
    element.append(digits);
    element.append(unit);
    element.append(spoken);
    element.dataset.layout = text.replace(/\d/g, '0');
  }

  function parkAtZero(element) {
    const strips = element.querySelectorAll('.home-odo-strip');
    strips.forEach(strip => {
      strip.style.transition = 'none';
      strip.style.setProperty('--digit', 0);
    });
    void element.offsetWidth;
    strips.forEach(strip => {
      strip.style.transition = '';
    });
  }

  function setOdometer(element, value, startFromZero) {
    const text = formatNumber(value);
    if (element.dataset.layout !== text.replace(/\d/g, '0')) buildOdometer(element, text);

    const strips = element.querySelectorAll('.home-odo-strip');
    const digits = text.replace(/\D/g, '');
    if (startFromZero) parkAtZero(element);
    strips.forEach((strip, index) => {
      strip.style.setProperty('--digit', digits.charAt(index));
      strip.style.setProperty('--delay', `${index * 0.06}s`);
    });
    element.querySelector('.visually-hidden').textContent = `${text} km`;
  }

  // Lithuanian needs three noun forms (1 patikra, 2 patikros, 16 patikrų); English needs two.
  function pluralForm(count) {
    const form = new Intl.PluralRules(locale()).select(count);
    return form === 'one' || form === 'few' ? form : 'other';
  }

  document.querySelectorAll('[data-case-image] img').forEach(image => {
    function hideUnavailableImage() {
      image.hidden = true;
      image.dataset.unavailable = 'true';
      image.parentElement.querySelector('.home-case-unavailable').hidden = false;
    }

    image.addEventListener('error', hideUnavailableImage);
    if (image.complete && image.naturalWidth === 0) hideUnavailableImage();
  });

  // Cases on phones: arrows and dots for the row that swipes sideways.
  const casesList = document.querySelector('[data-cases-list]');
  const casesNav = document.querySelector('[data-cases-nav]');
  if (casesList && casesNav) {
    const caseCards = [...casesList.children];
    const previousCase = casesNav.querySelector('[data-cases-prev]');
    const nextCase = casesNav.querySelector('[data-cases-next]');
    const caseDots = caseCards.map(() => casesNav.querySelector('[data-cases-dots]').appendChild(document.createElement('i')));
    let currentCase = 0;

    const caseStep = () => caseCards[1].offsetLeft - caseCards[0].offsetLeft;

    const renderCasesNav = () => {
      if (!casesNav.offsetParent) return;
      const last = caseCards.length - 1;
      const atEnd = casesList.scrollLeft + casesList.clientWidth >= casesList.scrollWidth - 4;
      currentCase = atEnd ? last : Math.min(last, Math.round(casesList.scrollLeft / caseStep()));
      caseDots.forEach((dot, index) => {
        dot.classList.toggle('is-current', index === currentCase);
      });
      previousCase.disabled = currentCase === 0;
      nextCase.disabled = currentCase === last;
    };

    const showCase = index => {
      casesList.scrollTo({ left: index * caseStep(), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    };

    previousCase.addEventListener('click', () => {
      showCase(currentCase - 1);
    });
    nextCase.addEventListener('click', () => {
      showCase(currentCase + 1);
    });
    casesList.addEventListener('scroll', renderCasesNav, { passive: true });
    window.addEventListener('resize', renderCasesNav);
    renderCasesNav();
  }

  // Evidence card: odometer drums for the real rollback cases in the gallery.
  const evidence = document.querySelector('[data-evidence]');
  const art = document.querySelector('[data-hero-art]');
  let positionLeader = () => {};
  let useGalleryCases = () => {};

  if (evidence) {
    const buttonGroup = evidence.querySelector('.home-evidence-buttons');
    const switchGroup = evidence.querySelector('.home-evidence-switch');
    let caseButtons = [...buttonGroup.querySelectorAll('[data-case]')];
    let caseDetails = [...evidence.querySelectorAll('[data-evidence-case]')];
    let galleryCases = null;
    let introPending = false;
    let visitorPicked = false;
    const shownOdo = evidence.querySelector('[data-odo="shown"]');
    const actualOdo = evidence.querySelector('[data-odo="actual"]');

    const activeButton = () => caseButtons.find(button => button.getAttribute('aria-pressed') === 'true') || caseButtons[0];

    const renderButtonLabels = () => {
      caseButtons.forEach(button => {
        // The chosen one says what the number is; the others follow from it.
        const hidden = formatNumber(Number(button.dataset.actual) - Number(button.dataset.shown));
        button.textContent =
          button.getAttribute('aria-pressed') === 'true'
            ? translate('home.evidence.rolled_back', 'Atsukta {km}').replace('{km}', hidden)
            : `+${hidden}`;
      });
    };

    const renderCase = (button, animate) => {
      const shown = Number(button.dataset.shown);
      const actual = Number(button.dataset.actual);

      caseButtons.forEach(other => {
        other.setAttribute('aria-pressed', String(other === button));
      });
      renderButtonLabels();
      caseDetails.forEach(detail => {
        detail.hidden = detail.dataset.evidenceCase !== button.dataset.case;
      });

      const rolling = animate && !reduceMotion.matches;
      if (rolling) {
        evidence.classList.add('is-rolling');
        void evidence.offsetWidth;
      }
      setOdometer(shownOdo, shown, rolling);
      setOdometer(actualOdo, actual, rolling);
      if (rolling) {
        requestAnimationFrame(() => {
          evidence.classList.remove('is-rolling');
        });
      }
      positionLeader();
    };

    // Car names, verdicts and spoken labels of the gallery cases in the current language.
    const renderCaseCopy = () => {
      if (!galleryCases) return;
      galleryCases.forEach((entry, index) => {
        const content = entry.item[currentLanguage()] || entry.item.lt;
        caseDetails[index].querySelector('.home-evidence-car').textContent = content.title;
        caseDetails[index].querySelector('.home-evidence-verdict').textContent = content.verdict;
        caseButtons[index].setAttribute(
          'aria-label',
          translate('home.evidence.case_aria', '{car}: rida atsukta {km} km')
            .replace('{car}', content.title)
            .replace('{km}', formatNumber(entry.hidden))
        );
      });
    };

    // Replace the cases written in the HTML with the largest rollbacks from the gallery data.
    useGalleryCases = cases => {
      if (!cases.length) return;
      // Start on the largest rollback unless the visitor already picked a case that is still listed.
      const selected = activeButton().dataset.case;
      const keepSelection = visitorPicked && cases.some(entry => String(entry.item.id) === selected);

      galleryCases = cases;
      caseDetails.forEach(detail => {
        detail.remove();
      });
      buttonGroup.textContent = '';

      caseDetails = cases.map(entry => {
        const detail = document.createElement('div');
        const car = document.createElement('p');
        const verdict = document.createElement('p');
        detail.className = 'home-evidence-case';
        detail.dataset.evidenceCase = entry.item.id;
        car.className = 'home-evidence-car';
        verdict.className = `home-evidence-verdict${entry.item.recommended ? ' home-evidence-verdict--recommended' : ''}`;
        detail.append(car);
        detail.append(verdict);
        switchGroup.before(detail);
        return detail;
      });

      caseButtons = cases.map((entry, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.case = entry.item.id;
        button.dataset.shown = entry.shown;
        button.dataset.actual = entry.actual;
        button.setAttribute('aria-pressed', String(keepSelection ? String(entry.item.id) === selected : index === 0));
        buttonGroup.append(button);
        return button;
      });

      renderCaseCopy();
      renderButtonLabels();
      renderCase(activeButton(), false);
      if (introPending) {
        parkAtZero(shownOdo);
        parkAtZero(actualOdo);
      }
    };

    buttonGroup.addEventListener('click', event => {
      const button = event.target.closest('[data-case]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      visitorPicked = true;
      renderCase(button, true);
    });

    renderButtonLabels();
    renderCase(activeButton(), false);

    if (!reduceMotion.matches) {
      introPending = true;
      evidence.classList.add('is-rolling');
      parkAtZero(shownOdo);
      parkAtZero(actualOdo);
      const introObserver = new IntersectionObserver(
        entries => {
          if (!entries.some(entry => entry.isIntersecting)) return;
          introObserver.disconnect();
          introPending = false;
          renderCase(activeButton(), true);
        },
        { threshold: 0.4 }
      );
      introObserver.observe(evidence);
    }

    window.addEventListener('checkauto:languagechange', () => {
      renderCaseCopy();
      renderButtonLabels();
      renderCase(activeButton(), false);
    });
  }

  // Leader line from the illustration's anchor point to the evidence card.
  if (art && evidence) {
    const leader = art.querySelector('[data-leader]');
    const illustration = art.querySelector('.home-hero-illustration');
    const leaderPath = leader.querySelector('path');
    const leaderDot = leader.querySelector('circle');
    let leaderFrame = 0;

    const drawLeader = () => {
      leaderFrame = 0;
      if (innerWidth < 1000) {
        leader.classList.remove('is-ready');
        return;
      }

      const artBox = art.getBoundingClientRect();
      const imageBox = illustration.getBoundingClientRect();
      const cardBox = evidence.getBoundingClientRect();
      if (!imageBox.height) return;

      const x = imageBox.left - artBox.left + (imageBox.width * Number(illustration.dataset.anchorX)) / 100;
      const y = imageBox.top - artBox.top + (imageBox.height * Number(illustration.dataset.anchorY)) / 100;
      const cardLeft = cardBox.left - artBox.left;
      const cardRight = cardBox.right - artBox.left;
      const cardTop = cardBox.top - artBox.top;
      const dropX = Math.min(Math.max(x, cardLeft + 14), cardRight - 14);

      leaderPath.setAttribute('d', `M${x} ${y}H${dropX}V${cardTop}`);
      leaderDot.setAttribute('cx', x);
      leaderDot.setAttribute('cy', y);
      leader.classList.add('is-ready');
    };

    positionLeader = () => {
      if (!leaderFrame) leaderFrame = requestAnimationFrame(drawLeader);
    };

    illustration.querySelector('img').addEventListener('load', positionLeader);
    window.addEventListener('resize', positionLeader);
    new ResizeObserver(positionLeader).observe(art);
    positionLeader();
  }

  // Price: the town gives the approximate price of a visit (js/pricing.js), then the slider shows it as a share of the
  // car's price.
  const price = document.querySelector('[data-price]');
  if (price) {
    const priceTown = price.querySelector('[data-price-town]');
    const priceInput = price.querySelector('[data-price-input]');

    const renderPrice = () => {
      const chosen = priceTown.value !== '';
      const value = Number(priceInput.value);
      const min = Number(priceInput.min);
      const max = Number(priceInput.max);
      const visit = window.checkautoPricing.visit('full_inspection', priceTown.value);

      price.classList.toggle('has-town', chosen);
      priceInput.disabled = !chosen;
      price.querySelector('[data-price-result]').hidden = !chosen;
      price.querySelector('[data-price-hint]').hidden = chosen;
      price.querySelector('[data-price-value]').textContent = chosen ? formatMoney(value) : '';
      if (!chosen) return;

      price.querySelector('[data-price-fee]').textContent =
        visit.kind === 'about'
          ? translate('home.offer.fee_about', 'apie {price}').replace('{price}', formatMoney(visit.amount))
          : formatMoney(visit.amount);
      price.querySelector('[data-price-share]').textContent = formatPercent(visit.amount / value);
      priceInput.setAttribute('aria-valuetext', formatMoney(value));
      priceInput.style.setProperty('--fill', `${((value - min) / (max - min)) * 100}%`);
    };

    // The town goes along to the booking form and to the services page.
    const visit = window.checkautoVisit;
    if (visit && visit.get('town') && priceTown.querySelector(`option[value="${visit.get('town')}"]`)) priceTown.value = visit.get('town');
    priceTown.addEventListener('change', () => {
      if (visit) visit.set('town', priceTown.value);
      renderPrice();
    });
    priceInput.addEventListener('input', renderPrice);
    window.addEventListener('checkauto:languagechange', renderPrice);
    window.addEventListener('checkauto:pricechange', renderPrice);
    renderPrice();
  }

  // Scope: each numbered hotspot opens a popover about that part of the inspection. A mouse opens it on hover; a click
  // or tap keeps it open until a press and its release both land outside it, so a press that starts inside or a scroll
  // never closes it.
  const scope = document.querySelector('[data-scope]');
  if (scope) {
    const stage = scope.querySelector('.home-scope-stage');
    const header = document.querySelector('.site-header');
    let openSpot = null;
    let pinned = false;
    let closeTimer = 0;
    let pressStartedOutside = false;
    let usingKeyboard = false;
    let lastPointer = '';
    let layoutWidth = document.documentElement.clientWidth;
    const TIP_GAP = 12;
    const TIP_EDGE = 8;
    const SPOT_SELECTOR = 'button[data-spot]';
    const INSIDE_SELECTOR = 'button[data-spot], .home-scope-tip';

    const tipFor = button => document.getElementById(button.getAttribute('aria-controls'));

    const isInside = element => Boolean(element?.closest?.(INSIDE_SELECTOR));

    // The cookie window, when it is switched on, sits fixed over the bottom of the screen.
    const coveredFromBelow = () => {
      const banner = document.querySelector('.cookie-banner:not([hidden])');
      const top = banner && getComputedStyle(banner).position === 'fixed' ? banner.getBoundingClientRect().top : 0;
      return top > 0 ? Math.min(innerHeight, top) : innerHeight;
    };

    const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

    // Try each side of the hotspot and keep the one that fits the screen best.
    const placeTip = (button, tip) => {
      const stageBox = stage.getBoundingClientRect();
      const spotBox = button.getBoundingClientRect();
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      const viewWidth = document.documentElement.clientWidth;
      const topEdge = Math.max(header.getBoundingClientRect().bottom, 0) + TIP_EDGE;
      const bottomEdge = coveredFromBelow() - TIP_EDGE;
      const centerX = spotBox.left + spotBox.width / 2;
      const centerY = spotBox.top + spotBox.height / 2;
      const centredLeft = Math.min(Math.max(centerX - width / 2, TIP_EDGE), viewWidth - TIP_EDGE - width);
      const others = [...scope.querySelectorAll(SPOT_SELECTOR)]
        .filter(other => other !== button)
        .map(other => other.getBoundingClientRect());

      let best = null;
      [
        { side: 'right', left: spotBox.right + TIP_GAP, top: centerY - height / 2 },
        { side: 'left', left: spotBox.left - TIP_GAP - width, top: centerY - height / 2 },
        { side: 'bottom', left: centredLeft, top: spotBox.bottom + TIP_GAP },
        { side: 'top', left: centredLeft, top: spotBox.top - TIP_GAP - height }
      ].forEach((option, order) => {
        const box = { left: option.left, top: option.top, right: option.left + width, bottom: option.top + height };
        if (box.left < TIP_EDGE || box.right > viewWidth - TIP_EDGE) return;
        // First keep the whole popover on screen (clear of the header and the booking bar), then leave as many dots
        // visible as possible, then follow the side order.
        const hidden = Math.max(0, topEdge - box.top) + Math.max(0, box.bottom - bottomEdge);
        const covered = others.filter(other => overlaps(box, other)).length;
        const score = Math.round(hidden) * 1000 + covered * 10 + order;
        if (!best || score < best.score) best = { side: option.side, left: option.left, top: option.top, score };
      });

      if (!best) best = { side: 'bottom', left: Math.max(centredLeft, TIP_EDGE), top: spotBox.bottom + TIP_GAP };
      tip.dataset.side = best.side;
      tip.style.left = `${best.left - stageBox.left}px`;
      tip.style.top = `${best.top - stageBox.top}px`;
      tip.style.setProperty('--arrow', `${best.side === 'left' || best.side === 'right' ? centerY - best.top : centerX - best.left}px`);
    };

    const closeTip = () => {
      clearTimeout(closeTimer);
      if (!openSpot) return;
      const tip = tipFor(openSpot);
      tip.classList.remove('is-open');
      tip.hidden = true;
      openSpot.setAttribute('aria-expanded', 'false');
      openSpot = null;
      pinned = false;
    };

    const openTip = (button, pin) => {
      clearTimeout(closeTimer);
      if (openSpot === button) {
        pinned = pinned || pin;
        tipFor(button).classList.toggle('is-peek', !pinned);
        return;
      }
      closeTip();
      const tip = tipFor(button);
      openSpot = button;
      pinned = pin;
      tip.hidden = false;
      tip.classList.toggle('is-peek', !pin);
      placeTip(button, tip);
      button.setAttribute('aria-expanded', 'true');
      scope.classList.add('is-explored');
      void tip.offsetWidth;
      tip.classList.add('is-open');
    };

    const closeSoon = () => {
      if (pinned) return;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(closeTip, 150);
    };

    scope.addEventListener('pointerover', event => {
      if (event.pointerType !== 'mouse') return;
      const button = event.target.closest(SPOT_SELECTOR);
      if (button) {
        // A popover pinned with a click stays until another dot is clicked.
        if (!(pinned && openSpot && openSpot !== button)) openTip(button, false);
      } else if (event.target.closest('.home-scope-tip')) {
        clearTimeout(closeTimer);
      }
    });

    scope.addEventListener('pointerout', event => {
      if (event.pointerType !== 'mouse' || !openSpot) return;
      const from = event.target.closest(INSIDE_SELECTOR);
      const to = event.relatedTarget?.closest?.(INSIDE_SELECTOR) ?? null;
      if (from && from !== to) closeSoon();
    });

    scope.addEventListener('click', event => {
      const button = event.target.closest(SPOT_SELECTOR);
      if (!button) return;
      // On touch only a press and release outside closes it, so tapping the open dot again keeps it.
      if (openSpot === button && pinned) {
        if (lastPointer !== 'touch') closeTip();
      } else {
        openTip(button, true);
      }
    });

    // Touch keeps the pointer captured on the element first pressed, so read the release point instead.
    document.addEventListener('pointerdown', event => {
      usingKeyboard = false;
      lastPointer = event.pointerType;
      pressStartedOutside = Boolean(openSpot) && !isInside(event.target);
    });
    document.addEventListener('pointerup', event => {
      const released = document.elementFromPoint(event.clientX, event.clientY);
      if (pressStartedOutside && openSpot && !isInside(released)) closeTip();
      pressStartedOutside = false;
    });
    document.addEventListener('pointercancel', () => {
      pressStartedOutside = false;
    });

    document.addEventListener('keydown', event => {
      usingKeyboard = true;
      lastPointer = '';
      if (event.key !== 'Escape' || !openSpot) return;
      const button = openSpot;
      const hadFocus = document.activeElement === button || tipFor(button).contains(document.activeElement);
      closeTip();
      if (hadFocus) button.focus();
    });

    // Tabbing to anything else, another dot included, closes the popover. A press moves focus too (even onto <main>),
    // but presses are handled above.
    scope.addEventListener('focusout', event => {
      const next = event.relatedTarget;
      if (usingKeyboard && openSpot && next && next !== openSpot && !tipFor(openSpot).contains(next)) closeTip();
    });

    const repositionTip = () => {
      if (openSpot) placeTip(openSpot, tipFor(openSpot));
    };
    // Phones resize the viewport height while scrolling (address bar); only a new width moves the popover.
    window.addEventListener('resize', () => {
      const width = document.documentElement.clientWidth;
      if (width === layoutWidth) return;
      layoutWidth = width;
      repositionTip();
    });
    window.addEventListener('checkauto:languagechange', repositionTip);
  }

  // Road: the live wave between island centres, drawn as one path the car follows at a steady speed. With a mouse the
  // car drives to the cursor; on touch screens it follows the scroll. The illustrations sit above the road, so the car
  // passes underneath the middle one.
  const map = document.querySelector('[data-road]');
  if (map) {
    const base = map.querySelector('.home-road-base');
    const line = map.querySelector('.home-road-line');
    const car = map.querySelector('[data-road-car]');
    const pictures = [...map.querySelectorAll('.home-steps img')];
    const mouse = matchMedia('(hover: hover) and (pointer: fine)');
    let wide = true;
    let size = 1;
    let from = 0;
    let to = 0;
    let at = null;
    let target = 0;
    let back = false;
    let turn = 0;
    let last = 0;
    let frame = 0;
    let cursor = null;

    const place = () => {
      const spot = base.getPointAtLength(at);
      const before = base.getPointAtLength(at - 4);
      const after = base.getPointAtLength(at + 4);
      const angle = (Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI + turn;
      car.setAttribute('transform', `translate(${spot.x.toFixed(2)} ${spot.y.toFixed(2)}) rotate(${angle.toFixed(2)}) scale(${size})`);
    };

    // Ease towards the target with a top speed, turning round before a longer trip the other way.
    const drive = now => {
      const time = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      const left = target - at;
      last = now;
      if (Math.abs(left) > (wide ? 36 : 18)) back = left < 0;
      const facing = back ? 180 : 0;
      const toTurn = facing - turn;
      turn += toTurn * (1 - Math.exp(-time * 11));
      const limit = (wide ? 620 : 260) * time * (1 - 0.85 * Math.min(1, Math.abs(toTurn) / 120));
      at += Math.max(-limit, Math.min(limit, left * (1 - Math.exp(-time * 6))));
      if (Math.abs(target - at) < 0.3 && Math.abs(facing - turn) < 0.5) {
        at = target;
        turn = facing;
        frame = 0;
      } else frame = requestAnimationFrame(drive);
      place();
    };

    // Where the car should be: the point on the road below the cursor, or the scroll position.
    const aim = () => {
      if (reduceMotion.matches || at === null) return;
      const box = map.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      if (wide && mouse.matches) {
        if (cursor === null) return;
        let low = from;
        let high = to;
        const x = cursor - box.left;
        for (let i = 0; i < 18; i++) {
          const middle = (low + high) / 2;
          if (base.getPointAtLength(middle).x < x) low = middle;
          else high = middle;
        }
        target = low;
      } else {
        const progress = (innerHeight * 0.82 - box.top - box.height * 0.2) / (innerHeight * 0.45 + box.height * 0.35);
        target = from + (to - from) * Math.min(1, Math.max(0, progress));
      }
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(drive);
      }
    };

    const layout = () => {
      const box = map.getBoundingClientRect();
      let half = 0;
      const share = at === null ? 0 : (at - from) / (to - from);
      wide = innerWidth >= 700;
      const points = pictures.map(picture => {
        const r = picture.getBoundingClientRect();
        half = Math.min(r.width, r.height * 1.2) * (wide ? 0.44 : 0.4);
        return [r.left - box.left + r.width / 2, r.top - box.top + r.height * (wide ? 0.66 : 0.6)];
      });
      let d = `M${points[0]}`;
      points.slice(1).forEach((end, i) => {
        const x = points[i][0];
        const y = points[i][1];
        const w = end[0] - x;
        const h = end[1] - y;
        const spot = (px, py) => `${x + w * px} ${y + py}`;
        if (wide)
          d += `C${spot(0.13, 0)} ${spot(0.21, 32)} ${spot(0.33, 32)}S${spot(0.54, -32)} ${spot(0.67, -32)}S${spot(0.87, 0)} ${end[0]} ${end[1]}`;
        else d += `C${x + 34} ${y + h * 0.17} ${x + 34} ${y + h * 0.33} ${x} ${y + h * 0.5}S${x - 34} ${y + h * 0.83} ${end[0]} ${end[1]}`;
      });
      base.setAttribute('d', d);
      line.setAttribute('d', d);
      base.setAttribute('stroke-width', wide ? 42 : 24);
      line.setAttribute('stroke-dasharray', wide ? '8 18' : '5 12');
      size = wide ? 0.86 : 0.5;
      from = half + 14;
      to = base.getTotalLength() - half - 14;
      if (to <= from) return;
      at = from + (to - from) * share;
      place();
      aim();
    };

    window.addEventListener('scroll', aim, { passive: true });
    window.addEventListener(
      'pointermove',
      event => {
        if (event.pointerType === 'mouse') {
          cursor = event.clientX;
          aim();
        }
      },
      { passive: true }
    );
    new ResizeObserver(layout).observe(map);
    layout();
    pictures.forEach(picture => {
      picture.addEventListener('load', layout);
    });
  }

  // A car has a page of its own, for shared links and search engines. From here it opens in the gallery's window, among
  // the others.
  document.querySelectorAll('.home-case-open').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      location.assign(`${window.checkautoI18n.address('/galerija/')}#atvejis-${link.dataset.caseId}`);
    });
  });

  // Gallery figures: counts and odometer rollbacks computed from the published cases. The numbers written in the HTML
  // are the fallback until /data/gallery.json loads.
  const GALLERY_COPY = {
    totalLabel: {
      figure: 'total',
      key: 'home.tally.total_label',
      lt: { one: 'paskelbta patikra', few: 'paskelbtos patikros', other: 'paskelbtų patikrų' }
    },
    notRecommendedLabel: {
      figure: 'notRecommended',
      key: 'home.tally.not_recommended_label',
      lt: { one: 'kartą patarėme nepirkti', few: 'kartus patarėme nepirkti', other: 'kartų patarėme nepirkti' }
    },
    recommendedLabel: {
      figure: 'recommended',
      key: 'home.tally.recommended_label',
      lt: { one: 'kartą patarėme pirkti', few: 'kartus patarėme pirkti', other: 'kartų patarėme pirkti' }
    },
    rollbacksLabel: {
      figure: 'rollbacks',
      key: 'home.tally.rollback_label',
      lt: { one: 'kartą radome atsuktą ridą', few: 'kartus radome atsuktą ridą', other: 'kartų radome atsuktą ridą' }
    },
    casesLink: {
      figure: 'total',
      key: 'home.cases.more',
      lt: { one: '{count} atvejis galerijoje', few: 'Visi {count} atvejai galerijoje', other: 'Visi {count} atvejų galerijoje' }
    }
  };

  const figureElements = [...document.querySelectorAll('[data-gallery-figure]')];
  const copyElements = [...document.querySelectorAll('[data-gallery-copy]')];
  let figures = {};
  figureElements.forEach(element => {
    figures[element.dataset.galleryFigure] = Number(element.textContent.replace(/\D/g, ''));
  });

  // Odometer readings are whole kilometres; tolerate "202 000" typed as text.
  function readKilometres(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = typeof value === 'number' ? value : Number(String(value).replace(/\D/g, ''));
    return number > 0 ? Math.round(number) : null;
  }

  function galleryFigures(items) {
    const rollbacks = items.filter(item => item.category === 'mileage' || Boolean(item.odometer));
    // Only cases with both readings show how much was hidden; a missing dashboard reading is left out.
    const measured = rollbacks
      .map(item => {
        const odometer = item.odometer || {};
        const shown = readKilometres(odometer.shown);
        const actual = readKilometres(odometer.actual);
        return { item, shown, actual, hidden: shown && actual ? actual - shown : 0 };
      })
      .filter(entry => entry.hidden > 0)
      .sort((a, b) => b.hidden - a.hidden || a.item.id - b.item.id);

    return {
      total: items.length,
      notRecommended: items.filter(item => item.recommended === false).length,
      recommended: items.filter(item => item.recommended === true).length,
      rollbacks: rollbacks.length,
      cases: measured.slice(0, 3)
    };
  }

  function renderGalleryFigures() {
    figureElements.forEach(element => {
      element.textContent = formatNumber(figures[element.dataset.galleryFigure]);
    });
    copyElements.forEach(element => {
      const copy = GALLERY_COPY[element.dataset.galleryCopy];
      const count = figures[copy.figure];
      const form = pluralForm(count);
      element.textContent = translate(`${copy.key}_${form}`, copy.lt[form]).replace('{count}', formatNumber(count));
    });
  }

  if (figureElements.length || copyElements.length || evidence) {
    renderGalleryFigures();
    window.addEventListener('checkauto:languagechange', renderGalleryFigures);
    fetch('/data/gallery.json', { cache: 'no-cache', credentials: 'same-origin' })
      .then(response => {
        if (!response.ok) throw new Error(`Gallery request failed: ${response.status}`);
        return response.json();
      })
      .then(data => {
        if (!data.items.length) return;
        const { cases, ...counts } = galleryFigures(data.items);
        figures = counts;
        renderGalleryFigures();
        useGalleryCases(cases);
      })
      .catch(() => {
        // Keep the figures written in the HTML.
      });
  }
})();
