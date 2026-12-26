// Helpers shared by the services, gallery, about and case pages: languages, motion, the odometer, the published cases
// and their photos. tools/pages.mjs runs this file too, to write the cases into the pages.
window.checkautoPage = (function () {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const lerp = (from, to, amount) => from + (to - from) * amount;
  const smoothstep = (from, to, value) => {
    const amount = clamp((value - from) / (to - from));
    return amount * amount * (3 - 2 * amount);
  };

  // ---------- Languages ----------
  // Lithuanian is written next to its key, English comes from /lang/en/.
  const i18n = () => window.checkautoI18n;
  const isEnglish = () => Boolean(i18n()) && i18n().getLanguage() === 'en';
  const locale = () => (isEnglish() ? 'en-GB' : 'lt-LT');
  const localizeAddress = address => (i18n() ? i18n().address(address) : address);
  const t = (key, lithuanian, values) => {
    let text = i18n() ? i18n().translate(key, lithuanian) : lithuanian;
    for (const name in values) text = text.split(`{${name}}`).join(values[name]);
    return text;
  };
  // Lithuanian needs three forms (1 kartą, 2 kartus, 15 kartų), English two; the English ones are kept as key_one and
  // key_other.
  const plural = (count, key, forms, values) => {
    const form = new Intl.PluralRules(locale()).select(count);
    const ending = form === 'one' || form === 'few' ? form : 'other';
    return t(`${key}_${ending}`, forms[ending], { n: count, ...values });
  };
  // Runs the callback once the language is known and again whenever the visitor changes it.
  function onLanguage(callback) {
    let wasEnglish = null;
    const update = () => {
      const isNowEnglish = isEnglish();
      if (isNowEnglish !== wasEnglish) {
        wasEnglish = isNowEnglish;
        callback();
      }
    };
    window.addEventListener('checkauto:languagechange', update);
    if (!i18n() || document.readyState !== 'loading') update();
  }

  // A number never breaks away from its unit at the end of a line.
  const keepTogether = text =>
    String(text)
      .replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, '$1\u00a0')
      .replace(/(\d) (?=(km|µm|mm|V|€)(?![a-zą-ž]))/gi, '$1\u00a0')
      .replace(/ (?=[–—] )/g, '\u00a0');
  const formatNumber = number => new Intl.NumberFormat(locale()).format(number).replace(/\s/g, '\u00a0');
  const formatMoney = (amount, digits = 0) =>
    new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits })
      .format(amount)
      .replace(/\s/g, '\u00a0');
  const escapeHtml = text =>
    String(text).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

  // ---------- Motion ----------
  // One animation loop for everything; it stops when no job is left. A job ends by returning false.
  const frameJobs = new Set();
  let frameRequest = 0;
  let lastTime = 0;
  const runFrame = now => {
    const seconds = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    for (const job of [...frameJobs]) if (job(seconds, now) === false) frameJobs.delete(job);
    frameRequest = frameJobs.size ? requestAnimationFrame(runFrame) : 0;
  };
  const onEachFrame = job => {
    frameJobs.add(job);
    if (!frameRequest) {
      lastTime = performance.now();
      frameRequest = requestAnimationFrame(runFrame);
    }
    return () => frameJobs.delete(job);
  };
  // A spring without overshoot: it can be redirected at any moment and keeps its speed. x: position, v: velocity,
  // to: target, k: stiffness
  function spring(value, onChange, stiffness = 170) {
    const state = {
      x: value,
      v: 0,
      to: value,
      k: stiffness,
      on: onChange,
      busy: false,
      go(to, newStiffness) {
        state.to = to;
        if (newStiffness) state.k = newStiffness;
        if (prefersReducedMotion) return state.set(to);
        if (!state.busy) {
          state.busy = true;
          onEachFrame(state.step);
        }
        return state;
      },
      set(position) {
        state.x = state.to = position;
        state.v = 0;
        state.on(position);
        return state;
      },
      step(seconds) {
        const steps = Math.ceil(seconds / 0.008);
        const stepSeconds = seconds / steps;
        const damping = 2 * Math.sqrt(state.k);
        for (let i = 0; i < steps; i++) {
          state.v += (state.k * (state.to - state.x) - damping * state.v) * stepSeconds;
          state.x += state.v * stepSeconds;
        }
        const tolerance = Math.max(1e-4, Math.abs(state.to) * 1e-5);
        if (Math.abs(state.to - state.x) < tolerance * 8 && Math.abs(state.v) < tolerance * 80) {
          state.x = state.to;
          state.v = 0;
          state.busy = false;
          state.on(state.x);
          return false;
        }
        state.on(state.x);
      }
    };
    return state;
  }
  const onceVisible = (element, callback, threshold = 0.35) => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer.disconnect();
          callback();
        }
      },
      { threshold }
    );
    observer.observe(element);
  };

  // ---------- Odometer ----------
  // set() shows any value, also between two digits; roll() turns every drum to its digit; say() is for screen readers.
  function odometer(element, unit, places = 1) {
    element.classList.add('odo');
    // The drums hold every digit, so they are kept out of search previews.
    element.innerHTML = `<span class="odo-digits" aria-hidden="true" data-nosnippet></span><em aria-hidden="true">${unit}</em><span class="visually-hidden"></span>`;
    const digits = element.firstChild;
    const spokenValue = element.lastChild;
    const drums = [];
    const addDrums = count => {
      while (drums.length < count) {
        const drum = document.createElement('i');
        const strip = document.createElement('b');
        strip.innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(digit => `<span>${digit}</span>`).join('');
        drum.append(strip);
        drums.push(drum);
        digits.prepend(drum);
        if (drums.length % 3 === 0) drum.classList.add('is-group');
      }
    };
    addDrums(places);
    const counter = {
      value: 0,
      set(value) {
        value = Math.max(0, value);
        counter.value = value;
        const length = String(Math.floor(value + 1e-6)).length;
        addDrums(Math.max(places, length));
        const carry = value % 1;
        drums.forEach((drum, i) => {
          const power = 10 ** i;
          const digit = Math.floor(value / power + 1e-9) % 10;
          const turn = i ? (carry >= 0 && (value % power) / power > 1 - 1 / power ? (value % power) - (power - 1) : 0) : carry;
          drum.firstChild.style.transform = `translateY(${-(digit + clamp(turn)) * 1.25}em)`;
          drum.hidden = i >= Math.max(places, length);
        });
        return counter;
      },
      say(value) {
        spokenValue.textContent = `${formatNumber(Math.round(value))} ${unit}`;
        return counter;
      }
    };
    counter.roll = (value, from) => {
      if (from !== undefined) {
        drums.forEach(drum => (drum.firstChild.style.transition = 'none'));
        counter.set(from);
        void element.offsetWidth; // applies the start position before the transition begins
      }
      counter.say(value);
      const reading = String(Math.round(value));
      addDrums(reading.length);
      drums.forEach((drum, i) => {
        const digit = +(reading[reading.length - 1 - i] || 0);
        drum.hidden = i >= Math.max(places, reading.length);
        const strip = drum.firstChild;
        strip.style.transition = prefersReducedMotion ? 'none' : `transform ${0.85 + i * 0.09}s cubic-bezier(.16,.84,.24,1)`;
        strip.style.transform = `translateY(${-digit * 1.25}em)`;
      });
      counter.value = value;
      clearTimeout(counter.t);
      counter.t = setTimeout(() => drums.forEach(drum => (drum.firstChild.style.transition = '')), 1500);
      return counter;
    };
    return counter;
  }

  // ---------- Cases: /data/gallery.json ----------
  // Optional fields: headline (a short title), key (which detail photo shows the finding best), spot (where on the car
  // it belongs), featured and report. Without a headline the title is made from the finding.
  const shorten = text => {
    text = text
      .replace(
        /^(Patikros metu (nustatyt|pastebėt|rast|užfiksuot)\S*|(During (the )?|The )?inspection,?( revealed| uncovered)?|Diagnostics revealed)\s*/i,
        ''
      )
      .replace(/^,?\s*(kad|that)\s+/i, '')
      .split(/[,:;.]\s|\s?[–—]\s?/)[0]
      .trim();
    if (text.length > 62) text = `${text.slice(0, 62).replace(/\s+\S*$/, '')}…`;
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  let cutPhotoUrls = {};
  function readCase(item) {
    const localized = item[isEnglish() ? 'en' : 'lt'] || item.lt;
    const titleParts = localized.title.split(', ');
    const mileage = item.odometer;
    const gap = mileage && mileage.shown ? mileage.actual - mileage.shown : 0;
    const image = item.image && item.imageAvailable !== false ? item.image : '';
    return {
      id: item.id,
      cat: item.category,
      tag: localized.tag,
      yes: item.recommended === true,
      make: titleParts[0].split(' ')[0],
      name: titleParts.length > 1 ? `${titleParts[0]}, ${titleParts[titleParts.length - 1]}` : localized.title,
      title: localized.title,
      seller: localized.seller,
      found: localized.found,
      said: item.lt.found,
      verdict: localized.verdict,
      odo: mileage ? { shown: mileage.shown, actual: mileage.actual, gap } : null,
      headline:
        localized.headline || (gap ? t('cases.rolled_back', 'Rida atsukta {km} km', { km: formatNumber(gap) }) : shorten(localized.found)),
      image,
      photos: (cutPhotoUrls[image] || []).slice(0, 4),
      small: (cutPhotoUrls[image] || [])[4] || '',
      key: item.key || 1,
      featured: item.featured === true,
      report: localized.report || null,
      spot: item.spot ? { at: item.spot.at, photo: item.spot.photo, text: item.spot[isEnglish() ? 'en' : 'lt'] || item.spot.lt } : null,
      captions: localized.photos || [],
      plate: item.plate || '',
      vin: item.vin || '',
      company: item.company || ''
    };
  }
  const earlyRequests = window.checkautoEarly || {}; // the gallery page requests the cases before this script loads
  const fetchJson = url => {
    const request = earlyRequests[url] || fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
    delete earlyRequests[url];
    return request.then(response => {
      if (!response.ok) throw new Error(`${url} ${response.status}`);
      return response.json();
    });
  };
  let itemsRequest;
  const casesByLocale = {};
  function loadCases() {
    if (!itemsRequest) {
      itemsRequest = Promise.all([fetchJson('/data/gallery.json'), fetchJson('/data/gallery-photos.json').catch(() => ({}))]).then(
        ([gallery, photoUrls]) => {
          if (!Array.isArray(gallery.items) || !gallery.items.length) throw new Error('no cases');
          cutPhotoUrls = photoUrls;
          return gallery.items;
        }
      );
      itemsRequest.catch(() => {
        itemsRequest = null;
      });
    }
    return itemsRequest.then(items => casesByLocale[locale()] || (casesByLocale[locale()] = items.map(readCase)));
  }

  // ---------- Photos ----------
  // Every case is published as one collage: the car on the left, three details on the right. /data/gallery-photos.json
  // lists the ready-cut copies: the car, its three details and a small picture of the car. A collage that is not listed
  // there is split here, at the seams found in the picture itself.
  const seamRequests = {};
  function findSeams(url) {
    return (
      seamRequests[url] ||
      (seamRequests[url] = fetch(url)
        .then(response => response.blob())
        .then(createImageBitmap)
        .then(bitmap => {
          const width = 480;
          const height = Math.round((width * bitmap.height) / bitmap.width);
          const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', {
            willReadFrequently: true
          });
          context.drawImage(bitmap, 0, 0, width, height);
          const pixels = context.getImageData(0, 0, width, height).data;
          const offsetAt = (x, y) => (y * width + x) * 4;
          const colorStep = (first, second) =>
            Math.min(
              60,
              Math.abs(pixels[first] - pixels[second]) +
                Math.abs(pixels[first + 1] - pixels[second + 1]) +
                Math.abs(pixels[first + 2] - pixels[second + 2])
            );
          const sharpen = profile =>
            profile.map((value, i) => {
              let sum = 0;
              let count = 0;
              for (let j = Math.max(0, i - 6); j <= Math.min(profile.length - 1, i + 6); j++) {
                sum += profile[j];
                count++;
              }
              return value - sum / count;
            });
          const findPeak = (profile, from, to) => {
            let best = Math.round(profile.length * from);
            for (let i = best; i < profile.length * to; i++) if (profile[i] > profile[best]) best = i;
            return best;
          };
          const columns = sharpen(
            Array.from({ length: width - 1 }, (_, x) => {
              let sum = 0;
              for (let y = 0; y < height; y++) sum += colorStep(offsetAt(x, y), offsetAt(x + 1, y));
              return sum / height;
            })
          );
          const seamX = findPeak(columns, 0.5, 0.86) + 1;
          const rows = sharpen(
            Array.from({ length: height - 1 }, (_, y) => {
              let sum = 0;
              for (let x = seamX + 2; x < width; x++) sum += colorStep(offsetAt(x, y), offsetAt(x, y + 1));
              return sum / (width - seamX);
            })
          );
          const firstSeamY = findPeak(rows, 0.22, 0.8);
          for (let y = Math.max(0, firstSeamY - Math.round(height * 0.15)); y < Math.min(rows.length, firstSeamY + height * 0.15); y++)
            rows[y] = -99;
          const seamsY = [firstSeamY + 1, findPeak(rows, 0.22, 0.8) + 1].sort((a, b) => a - b).map(y => y / height);
          return { w: bitmap.width, h: bitmap.height, x: seamX / width, ys: seamsY };
        }))
    );
  }
  // part: 0 is the car, 1-3 the details
  function photoHtml(item, part, attributes = '', alt = '') {
    if (!item.image) return `<span class="photo-missing">${escapeHtml(t('cases.image_unavailable', 'Nuotrauka nepasiekiama'))}</span>`;
    if (item.photos[part])
      return `<img src="${escapeHtml(item.photos[part])}" alt="${escapeHtml(alt)}" decoding="async" draggable="false" ${attributes}>`;
    return `<span class="photo-cut" data-cut="${escapeHtml(item.image)}" data-part="${part}"><img src="${escapeHtml(item.image)}" alt="" decoding="async" draggable="false" ${attributes}></span>`;
  }
  // For photoHtml(item, 0) where the car is shown small: the browser then takes the lighter picture.
  const lighterPhotoAttributes = (item, sizes) =>
    item.small ? ` srcset="${escapeHtml(item.small)} 640w, ${escapeHtml(item.photos[0])} 1085w" sizes="${sizes}"` : '';
  // A photo that does not load leaves a note instead of an empty box.
  document.addEventListener(
    'error',
    event => {
      const image = event.target;
      if (image.tagName !== 'IMG' || !image.closest('.photo-frame,.case-sheet-photos,.photo-flight')) return;
      const note = document.createElement('span');
      note.className = 'photo-missing';
      note.textContent = t('cases.image_unavailable', 'Nuotrauka nepasiekiama');
      (image.closest('.photo-cut') || image).replaceWith(note);
    },
    true
  );
  // Shows the right part of each collage; call it after adding photoHtml() to the page. The seams are looked for only
  // when the photo comes near.
  function cutPhotos(root) {
    const placePart = (element, seams) => {
      const part = +element.dataset.part;
      const padding = 4 / seams.w;
      const left = part ? seams.x + padding : 0;
      const right = part ? 1 : seams.x - padding;
      const edges = [0, ...seams.ys, 1];
      const top = part ? edges[part - 1] + padding : 0;
      const bottom = part ? edges[part] - padding : 1;
      for (const [name, value] of Object.entries({
        rw: (right - left) * seams.w,
        rh: (bottom - top) * seams.h,
        w: seams.w,
        cx: ((left + right) / 2) * seams.w,
        cy: ((top + bottom) / 2) * seams.h
      }))
        element.style.setProperty(`--${name}`, value.toFixed(1));
    };
    const observer = new IntersectionObserver(
      entries =>
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          observer.unobserve(entry.target);
          findSeams(entry.target.dataset.cut)
            .then(seams => placePart(entry.target, seams))
            .catch(() => {});
        }),
      { rootMargin: '600px' }
    );
    $$('.photo-cut:not([data-done])', root).forEach(element => {
      element.dataset.done = '';
      placePart(element, { w: 1920, h: 1080, x: 0.612, ys: [0.369, 0.686] });
      observer.observe(element);
    });
  }

  // ---------- Deck: cards side by side that move on by themselves and follow a finger ----------
  // marks: lists of buttons or rows, one per card. Their CSS animation "deck-fill" is the timer: when it ends, the next
  // card comes. Holding a card pauses it.
  function deck({ root, track, marks, change: onChange = () => {}, stacked: isStacked = () => false, touch: touchArea = track }) {
    const cards = [...track.children];
    const count = cards.length;
    const listeners = new AbortController();
    const { signal } = listeners;
    let gap = 20;
    let current = -1;
    let isNear = false;
    let isHeld = false;
    let isAsleep = false;
    let drag = null;
    let wasSwiped = false;
    const placeCards = offset => {
      gap = clamp(track.getBoundingClientRect().left + 1, 14, 40);
      cards.forEach((card, i) => {
        const distance = ((((i - offset + count / 2) % count) + count) % count) - count / 2;
        card.style.transform = isStacked() ? '' : `translate3d(${(distance * (card.offsetWidth + gap)).toFixed(1)}px,0,0)`;
        card.style.visibility = isStacked() || Math.abs(distance) < 1.7 ? '' : 'hidden';
      });
    };
    const position = spring(0, value => placeCards(value), 150);
    const updateState = () => root.classList.toggle('is-running', isNear && !isHeld && !isAsleep && !prefersReducedMotion && count > 1);
    const goTo = (target, isInstant) => {
      const index = ((target % count) + count) % count;
      if (isInstant || isStacked()) position.set(target);
      else position.go(target);
      if (index !== current) {
        current = index;
        for (const list of [cards, ...marks])
          list.forEach((element, i) => {
            element.classList.toggle('is-current', i === index);
            element.classList.toggle('is-past', i < index);
            if (list !== cards) element.setAttribute('aria-current', i === index);
          });
        if (!isStacked()) cards.forEach((card, i) => (card.inert = i !== index));
        onChange(index);
      }
    };
    const nearestTurn = index => {
      const turn = Math.round(position.to);
      const distance = (((index - turn) % count) + count) % count;
      return turn + (distance > count / 2 ? distance - count : distance);
    };
    marks.forEach(list =>
      list.forEach((button, i) =>
        button.addEventListener('click', () => {
          if (button.matches('button') && !button.dataset.own) goTo(nearestTurn(i));
        })
      )
    );
    root.addEventListener(
      'animationend',
      event => {
        // Safari also reports an end, after 0 seconds, at the moment a waiting clock starts.
        if (event.animationName === 'deck-fill' && event.elapsedTime) goTo(Math.round(position.to) + 1);
      },
      { signal }
    );
    const observer = new IntersectionObserver(
      entries => {
        isNear = entries[0].isIntersecting;
        updateState();
      },
      { threshold: 0.45 }
    );
    observer.observe(root);
    touchArea.addEventListener(
      'pointerdown',
      event => {
        if (event.button || isStacked() || event.target.closest('[data-noswipe]')) return;
        wasSwiped = false;
        drag = { x: event.clientX, y: event.clientY, p: position.x, t: event.timeStamp, on: false, v: 0 };
        isHeld = true;
        updateState();
      },
      { signal }
    );
    window.addEventListener(
      'pointermove',
      event => {
        if (!drag) return;
        const distance = event.clientX - drag.x;
        if (!drag.on) {
          if (Math.abs(distance) < 7) return;
          if (Math.abs(distance) < Math.abs(event.clientY - drag.y)) {
            drag = null;
            isHeld = false;
            return updateState();
          }
          drag.on = wasSwiped = true;
          try {
            touchArea.setPointerCapture(event.pointerId);
          } catch {}
          root.classList.add('is-held');
        }
        const cardWidth = cards[0].offsetWidth + gap || touchArea.offsetWidth;
        const value = drag.p - distance / cardWidth;
        const milliseconds = Math.max(1, event.timeStamp - drag.t);
        drag.v = lerp(drag.v, ((value - position.x) / milliseconds) * 1000, 0.5);
        drag.t = event.timeStamp;
        position.set(value);
      },
      { signal }
    );
    const endDrag = () => {
      if (!drag) return;
      const ended = drag;
      drag = null;
      isHeld = false;
      root.classList.remove('is-held');
      if (ended.on) {
        // A short push is enough.
        const start = Math.round(ended.p);
        const moved = position.x - start;
        const threshold = Math.min(0.2, 56 / (cards[0].offsetWidth || 300));
        goTo(start + (Math.abs(moved) > threshold || (Math.abs(ended.v) > 0.8 && moved * ended.v > 0) ? Math.sign(moved) : 0));
      }
      updateState();
    };
    window.addEventListener('pointerup', endDrag, { signal });
    window.addEventListener('pointercancel', endDrag, { signal });
    track.addEventListener(
      'click',
      event => {
        if (wasSwiped) {
          wasSwiped = false;
          event.preventDefault();
          event.stopPropagation();
        }
      },
      true
    );
    track.addEventListener('dragstart', event => event.preventDefault());
    window.addEventListener('resize', () => placeCards(position.to), { signal });
    return {
      go: index => goTo(nearestTurn(index)),
      set: index => {
        current = -1;
        goTo(index, true);
      },
      get i() {
        return current;
      },
      hold(value) {
        isHeld = value;
        updateState();
      },
      sleep(value) {
        isAsleep = value;
        updateState();
      },
      place: () => placeCards(position.x),
      destroy() {
        listeners.abort();
        observer.disconnect();
        position.set(position.x);
        root.classList.remove('is-running', 'is-held');
      }
    };
  }

  // ---------- Prices and small parts ----------
  const visitPrice = (service, town) => checkautoPricing.visit(service, town);
  const onPriceChange = callback => window.addEventListener('checkauto:pricechange', callback);

  const verdictMark = isAdvised => (isAdvised ? '<path d="m5.5 12.5 4.3 4.3L18.5 8"/>' : '<path d="m7 7 10 10M17 7 7 17"/>');
  const icon = (drawing, size = 20) =>
    `<svg class="menu-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${typeof drawing === 'string' ? drawing : verdictMark(drawing)}</svg>`;
  const verdictLabel = (isAdvised, text) =>
    `<span class="advice ${isAdvised ? 'advice--yes' : 'advice--no'}"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="${isAdvised ? 'm8.5 12.5 2.5 2.5 4.5-5' : 'm9 9 6 6m0-6-6 6'}"/></svg>${escapeHtml(text)}</span>`;
  // The seller speaks from the left, we from the right. Styled by .case-chat in css/styles.css.
  const chatMessage = (name, picture, body, isOurs) =>
    `<div class="case-said${isOurs ? ' case-said--ours' : ''}"><p class="case-name">${name}</p><span class="case-avatar" aria-hidden="true">${picture}</span><div class="case-bubble">${body}</div></div>`;
  const sellerMessage = text =>
    chatMessage(
      escapeHtml(t('cases.seller', 'Pardavėjas')),
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0"/></svg>',
      `<blockquote><p>${escapeHtml(text)}</p></blockquote>`
    );
  // figures: the odometer card or ''; advice: verdictLabel()
  const ourMessage = (text, figures, advice) =>
    chatMessage('checkauto.lt', '', `${figures}<p>${escapeHtml(keepTogether(text))}</p>${advice}`, true);

  // ---------- A case, as the gallery and its own page show it ----------
  // The readings are written out for pages read without scripts; js/case-sheet.js replaces them with counters.
  const readingText = km => `${formatNumber(km)}\u00a0km`;
  // The title is "make model engine, year"; what follows the comma is shown smaller.
  const caseHeading = item => {
    const [name, ...rest] = item.title.split(', ');
    return `${escapeHtml(name)} <small>${escapeHtml(rest.join(', '))}</small>`;
  };
  // What else the photo of the car shows: the number plate and, in detail, the plate without spaces, the way people type
  // it, and the company name on the car
  const plateText = (item, isDetailed) => {
    const plateInOnePiece = item.plate.replace(/[ -]/g, '');
    return (
      (item.plate &&
        `, ${t('cases.plate', 'valstybinis numeris {plate}', { plate: item.plate + (isDetailed && plateInOnePiece !== item.plate ? ` (${plateInOnePiece})` : '') })}`) +
      (isDetailed && item.company && !item.captions.some(words => words.includes(item.company)) ? `, ${item.company}` : '')
    );
  };
  // One card of the gallery. The first photos are visible at once, so they are not lazy. The card's text already names the
  // car, so the photo is hidden from screen readers and its alt text is for search engines.
  const galleryTile = (item, i) =>
    `<a class="gallery-tile" href="${escapeHtml(item.page)}" data-id="${item.id}"><span class="tile-media"><span class="photo-frame" aria-hidden="true">${photoHtml(item, 0, (i < 2 ? 'fetchpriority="high"' : i < 4 ? '' : 'loading="lazy"') + lighterPhotoAttributes(item, '(max-width: 699px) 50vw, 370px'), t('gallery.photo_alt', 'Patikrintas automobilis: {car}', { car: item.title + plateText(item) }))}</span>${item.odo ? `<span class="tile-odo">${item.odo.shown ? `<span class="tile-odo-shown"><small>${escapeHtml(t('gallery.dashboard', 'Skydelis'))}</small> <span data-was>${readingText(item.odo.shown)}</span></span> ` : ''}<span><small>${escapeHtml(t('cases.actual', 'Tikroji rida'))}</small> <span data-is>${readingText(item.odo.actual)}</span></span></span>` : ''}</span> <span class="tile-text"><small>${escapeHtml(item.name)}</small> <b>${escapeHtml(keepTogether(item.headline))}</b> ${verdictLabel(item.yes, item.yes ? t('cases.buy', 'Pirkti') : t('cases.no_buy', 'Nepirkti'))}</span></a>`;
  // photoLabel is read by screen readers, photoAlt by search engines.
  const caption = (item, part) => item.captions[part - 1] || '';
  const photoLabel = (item, part) =>
    part
      ? t('cases.photo_detail', 'Detalės nuotrauka {n} iš 3', { n: part }) + (caption(item, part) && `: ${caption(item, part)}`)
      : t('cases.photo_car', 'Automobilio nuotrauka') + plateText(item);
  const photoAlt = (item, part) =>
    part ? caption(item, part) && `${item.title}: ${caption(item, part)}` : item.title + plateText(item, true);
  const photoAlbum = (item, firstPart = 0, attributesOf = () => '') =>
    `<div class="case-sheet-count" aria-hidden="true">1 / 4</div><div class="case-sheet-photos" role="group" aria-label="${escapeHtml(t('cases.photos', 'Nuotraukos'))}">${[firstPart, ...[0, 1, 2, 3].filter(part => part !== firstPart)].map((part, i) => `<button type="button" data-p="${part}"${i ? '' : ' class="is-front"'} aria-label="${escapeHtml(photoLabel(item, part))}">${photoHtml(item, part, attributesOf(part), photoAlt(item, part))}</button>`).join('')}</div>`;
  const conversation = item => {
    const { shown, actual } = item.odo || {};
    const figures = item.odo
      ? `<div class="odo-card"><div>${shown ? `<span><small>${escapeHtml(t('cases.shown', 'Prietaisų skydelyje'))}</small> <span data-was>${readingText(shown)}</span></span> ` : ''}<span><small>${escapeHtml(shown ? t('cases.actual', 'Tikroji rida') : t('cases.actual_units', 'Tikroji rida valdymo blokuose'))}</small> <span data-is>${readingText(actual)}</span></span></div></div>`
      : '';
    return `<div class="case-sheet-text case-chat">${sellerMessage(item.seller)}${ourMessage(item.found, figures, verdictLabel(item.yes, item.verdict))}</div>`;
  };
  // The sample report on the services page: the first case with a report, or else the most suitable one
  const reportSample = items => {
    const findBest = (category, isAdvised) =>
      items.find(item => item.cat === category && item.yes === isAdvised && item.featured) ||
      items.find(item => item.cat === category && item.yes === isAdvised) ||
      items.find(item => item.cat === category);
    const lazy = 'loading="lazy"';
    const sample = items.find(item => item.report) || findBest('engine', false) || items[0];
    const rows = sample.report || [[sample.key, sample.tag, sample.found]];
    const [name, ...rest] = sample.title.split(', ');
    return `<header><b>check<span>auto</span>.lt</b> <span>${escapeHtml(t('services.report.sample', 'Ataskaitos pavyzdys'))}</span></header><div class="report-top" style="--i:0"><div><h3>${escapeHtml(name)}</h3><p>${escapeHtml(rest.join(', '))}</p>${verdictLabel(sample.yes, sample.verdict)}</div><div class="photo-frame">${photoHtml(sample, 0, lazy + lighterPhotoAttributes(sample, '220px'), sample.title)}</div></div>${rows.map(([part, title, text], i) => `<div class="report-row" style="--i:${i + 1}"><div class="photo-frame">${photoHtml(sample, part, lazy, photoAlt(sample, part))}</div><div><b>${escapeHtml(title)}</b><p>${escapeHtml(keepTogether(text))}</p></div></div>`).join('')}`;
  };
  // The car and the finding, no longer than search engines show
  const pageTitle = item => {
    const finding = /^.[a-ząčęėįšųūž ]/.test(item.headline)
      ? item.headline.charAt(0).toLowerCase() + item.headline.slice(1)
      : item.headline;
    const titles = [item.title, item.name].map(name => `${name.replace(/,/g, '')}: ${finding}`.replace(/\u00a0/g, ' '));
    const pageName = titles.find(title => title.length < 66) || titles[1];
    return pageName.length < 51 ? `${pageName} | checkauto.lt` : pageName;
  };

  return {
    $,
    $$,
    prefersReducedMotion,
    isEnglish,
    localizeAddress,
    t,
    plural,
    onLanguage,
    verdictLabel,
    sellerMessage,
    ourMessage,
    caseHeading,
    galleryTile,
    photoLabel,
    photoAlt,
    photoAlbum,
    conversation,
    reportSample,
    pageTitle,
    clamp,
    lerp,
    smoothstep,
    keepTogether,
    formatNumber,
    formatMoney,
    escapeHtml,
    onEachFrame,
    spring,
    onceVisible,
    odometer,
    deck,
    loadCases,
    photoHtml,
    lighterPhotoAttributes,
    cutPhotos,
    visitPrice,
    onPriceChange,
    icon
  };
})();
