// One case in a window above the page; any page can open it. A case's own page (js/case-page.js) has the same contents
// and brings them to life with enliven().
checkautoPage.sheet = (function () {
  const {
    $,
    $$,
    prefersReducedMotion,
    clamp,
    lerp,
    smoothstep,
    escapeHtml,
    spring,
    odometer,
    photoHtml,
    cutPhotos,
    icon,
    caseHeading,
    photoAlbum,
    conversation,
    pageTitle,
    localizeAddress,
    t
  } = checkautoPage;
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div class="case-modal" role="dialog" aria-modal="true" aria-labelledby="ct"><div class="case-modal-backdrop"></div><div class="case-sheet"></div></div><div class="photo-flight" aria-hidden="true"></div>'
  );
  const modal = $('.case-modal');
  const box = $('.case-sheet', modal);
  const backdrop = $('.case-modal-backdrop', modal);
  const flyingPhoto = $('.photo-flight');
  let currentItem = null;
  let options = {};
  let isAddressPushed = false;
  let previousTitle = '';
  const isPhone = () => innerWidth < 760;
  const fade = spring(
    0,
    value => {
      const opacity = clamp(value);
      backdrop.style.opacity = opacity;
      box.style.opacity = isPhone() ? 1 : smoothstep(0.05, 0.7, opacity);
      box.style.transform = isPhone() ? `translateY(${(1 - value) * 100}%)` : `translateY(${(1 - value) * 26}px)`;
    },
    190
  );
  const rectOf = element => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  };
  const isInView = element => {
    if (!element || !element.isConnected || (!element.offsetParent && getComputedStyle(element).position !== 'fixed')) return false;
    const rect = element.getBoundingClientRect();
    return rect.width && rect.bottom > 70 && rect.top < innerHeight - 10;
  };
  // Rolls the control units' reading from what the dashboard claimed to what was really there.
  const rollReadings = (root, item, schedule) => {
    const actualOdometer = odometer($('[data-is]', root), 'km', 6);
    if (item.odo.shown) {
      const shownReading = $('[data-was]', root);
      odometer(shownReading, 'km', 6).set(item.odo.shown).say(item.odo.shown);
      shownReading.classList.add('is-crossed');
    }
    const actualReading = $('[data-is]', root);
    actualOdometer.set(0).say(item.odo.actual);
    if (prefersReducedMotion) return actualOdometer.roll(item.odo.actual);
    actualReading.classList.add('is-unknown');
    schedule(() =>
      setTimeout(() => {
        actualReading.classList.remove('is-unknown');
        actualOdometer.roll(item.odo.actual);
      }, 200)
    );
  };
  // The photo that was touched flies into the sheet, and back to where it came from.
  function flyPhoto(from, to, item, part, onEnd) {
    flyingPhoto.innerHTML = photoHtml(item, part);
    cutPhotos(flyingPhoto);
    flyingPhoto.classList.add('is-flying');
    spring(
      0,
      progress => {
        const between = key => lerp(from[key], to[key], progress);
        flyingPhoto.style.transform = `translate3d(${between('x')}px,${between('y')}px,0)`;
        flyingPhoto.style.width = `${between('w')}px`;
        flyingPhoto.style.height = `${between('h')}px`;
        if (progress === 1) {
          flyingPhoto.classList.remove('is-flying');
          onEnd();
        }
      },
      210
    ).go(1);
  }
  // A detail photo is shown whole; the same photo, blurred, fills what is left.
  const showWhole = button => {
    const isWhole = (isPhone() || button.classList.contains('is-front')) && button.dataset.p !== '0';
    button.classList.toggle('is-whole', isWhole);
    if (isWhole && !$('.photo-backdrop', button)) {
      const background = document.createElement('span');
      background.className = 'photo-backdrop';
      background.append(button.lastElementChild.cloneNode(true));
      delete background.firstChild.dataset.done;
      button.prepend(background);
      cutPhotos(button);
    }
  };
  // The photos of a case: on a phone a row to swipe through, on a wide screen a tap brings one to the front.
  function enliven(root, item) {
    cutPhotos(root);
    if (item.odo) rollReadings(root, item, play => setTimeout(play, 350));
    const photos = $('.case-sheet-photos', root);
    const counter = $('.case-sheet-count', root);
    $$('button', photos).forEach(showWhole);
    photos.onscroll = () => {
      counter.textContent = `${Math.round((photos.scrollLeft / (photos.scrollWidth - photos.clientWidth || 1)) * 3) + 1} / 4`;
    };
    photos.onclick = event => {
      const button = event.target.closest('button');
      const front = $('.is-front', photos);
      if (isPhone() || !button || button === front) return;
      const oldButtonRect = rectOf(button);
      const oldFrontRect = rectOf(front);
      const next = button.nextSibling;
      front.before(button);
      next ? photos.insertBefore(front, next) : photos.append(front);
      button.classList.add('is-front');
      front.classList.remove('is-front');
      showWhole(button);
      showWhole(front);
      if (!prefersReducedMotion)
        for (const [element, from] of [
          [button, oldButtonRect],
          [front, oldFrontRect]
        ]) {
          const to = rectOf(element);
          element.animate(
            [
              {
                transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.w / to.w},${from.h / to.h})`,
                transformOrigin: '0 0',
                zIndex: 2
              },
              { transform: 'none', transformOrigin: '0 0', zIndex: 2 }
            ],
            { duration: 420, easing: 'cubic-bezier(.16,.84,.24,1)' }
          );
        }
    };
  }

  function showCase(item, direction) {
    currentItem = item;
    const items = options.set && options.set.includes(item) ? options.set : [item];
    const i = items.indexOf(item);
    box.innerHTML = `<header><h2 id="ct" tabindex="-1">${caseHeading(item)}</h2></header><button type="button" class="case-sheet-close" aria-label="${escapeHtml(t('cases.close', 'Uždaryti'))}">${icon('<path d="m6 6 12 12M18 6 6 18"/>', 20)}</button>
    <div class="case-sheet-body">${photoAlbum(item, direction ? 0 : options.part || 0)}
    ${conversation(item)}</div>
    <footer>${items.length > 1 ? `<button type="button" data-go="-1">${icon('<path d="m15 5-7 7 7 7"/>', 18)}${escapeHtml(t('cases.previous', 'Ankstesnis'))}</button><p>${escapeHtml(t('cases.position', '{i} iš {n}', { i: i + 1, n: items.length }))}</p><button type="button" data-go="1">${escapeHtml(t('cases.next', 'Kitas'))}${icon('<path d="m9 5 7 7-7 7"/>', 18)}</button>` : `<a class="case-sheet-all" href="${localizeAddress('/galerija/')}">${escapeHtml(t('cases.all', 'Visos patikros'))}${icon('<path d="m9 5 7 7-7 7"/>', 18)}</a>`}</footer>`;
    enliven(box, item);
    $('.case-sheet-close', box).onclick = () => shut();
    $$('[data-go]', box).forEach(button => (button.onclick = () => turn(+button.dataset.go)));
    const allLink = $('.case-sheet-all', box);
    if (allLink)
      allLink.onclick = () => {
        isAddressPushed = false;
        shut(false);
      };
    if (options.pages) document.title = pageTitle(item);
    if (direction && !prefersReducedMotion)
      $('.case-sheet-body', box).animate(
        [
          { opacity: 0, transform: `translateX(${direction * 36}px)` },
          { opacity: 1, transform: 'none' }
        ],
        { duration: 320, easing: 'cubic-bezier(.16,.84,.24,1)' }
      );
  }
  // The case's own page if it has one, so that the open window can be shared; a case added since the pages were last
  // written has only its number.
  const addressOf = item => (options.pages ? localizeAddress(item.page) : location.href.split('#')[0] + location.hash);
  // set: cases to leaf through; from: finds the photo that was touched; part: which photo it is; home: finds the element
  // that gets the focus back; pages: the address and the title of the page follow the open case; push: false keeps the
  // browser history as it is
  function open(item, newOptions = {}) {
    if (newOptions.pages && !currentItem) previousTitle = document.title;
    options = newOptions;
    showCase(item);
    isAddressPushed = false;
    try {
      if (newOptions.push !== false) {
        history.pushState({ sheet: 1 }, '', addressOf(item));
        isAddressPushed = true;
      } else if (options.pages) history.replaceState({ sheet: 1 }, '', addressOf(item));
    } catch {}
    fade.set(prefersReducedMotion ? 1 : 0);
    document.documentElement.style.setProperty('--scrollbar', `${innerWidth - document.documentElement.clientWidth}px`);
    modal.classList.add('is-open');
    document.body.classList.add('case-open');
    box.style.transform = 'none';
    const front = $('.is-front', box);
    const to = rectOf(front);
    $('#ct', box).focus({ preventScroll: true });
    if (prefersReducedMotion) return;
    fade.set(0);
    fade.go(1);
    const source = options.from && options.from(item);
    if (isInView(source)) {
      front.style.visibility = source.style.visibility = 'hidden';
      flyPhoto(rectOf(source), to, item, options.part || 0, () => {
        front.style.visibility = source.style.visibility = '';
      });
    }
  }
  function shut(isAddressRestored = true) {
    if (!currentItem) return;
    const item = currentItem;
    const source = options.from && options.from(item);
    const returnTarget = options.home && options.home(item);
    currentItem = null;
    if (isAddressRestored) {
      if (isAddressPushed) {
        try {
          history.back();
        } catch {}
      } else if (options.pages)
        try {
          history.replaceState({}, '', localizeAddress('/galerija/') + location.search);
        } catch {}
    }
    if (options.pages) document.title = previousTitle;
    isAddressPushed = false;
    const finish = () => {
      modal.classList.remove('is-open');
      document.body.classList.remove('case-open');
      box.innerHTML = '';
      window.dispatchEvent(new Event('checkauto:caseclosed'));
      const focusTarget = returnTarget || (source && source.closest('button,a'));
      if (focusTarget && focusTarget.isConnected) focusTarget.focus({ preventScroll: true });
    };
    if (prefersReducedMotion) return finish();
    const photo = $(`.case-sheet-photos [data-p="${options.part || 0}"]`, box);
    const rect = rectOf(photo);
    const isPhotoVisible = rect.x > -40 && rect.x < innerWidth - 60 && rect.y > 0;
    if (isInView(source) && isPhotoVisible) {
      photo.style.visibility = source.style.visibility = 'hidden';
      flyPhoto(rect, rectOf(source), item, options.part || 0, () => {
        source.style.visibility = '';
      });
    }
    fade.go(0, 260);
    const onChange = fade.on;
    fade.on = value => {
      onChange(value);
      if (value === 0) {
        fade.on = onChange;
        finish();
      }
    };
  }
  function turn(step) {
    if (!currentItem || !options.set || options.set.length < 2) return;
    const next = options.set[(options.set.indexOf(currentItem) + step + options.set.length) % options.set.length];
    options.part = 0;
    showCase(next, step);
    if (options.pages)
      try {
        history.replaceState({ sheet: 1 }, '', addressOf(next));
      } catch {}
    $('#ct', box).focus({ preventScroll: true });
  }
  backdrop.onclick = () => shut();
  // The keyboard belongs to the open window, wherever the focus was left (for example on the cookie notice).
  document.addEventListener('keydown', event => {
    if (!currentItem || (event.target.closest && event.target.closest('.cookie-banner'))) return;
    if (event.key === 'Escape') shut();
    else if (event.key === 'ArrowRight') turn(1);
    else if (event.key === 'ArrowLeft') turn(-1);
    else if (event.key === 'Tab') {
      const focusable = $$('button,a', box).filter(element => element.offsetParent);
      const i = focusable.indexOf(document.activeElement);
      if (event.shiftKey ? i <= 0 : i === focusable.length - 1 || !box.contains(document.activeElement)) {
        event.preventDefault();
        focusable[event.shiftKey ? focusable.length - 1 : 0].focus();
      }
    }
  });
  // On a phone the sheet can be pulled down by its top.
  let drag = null;
  modal.addEventListener('pointerdown', event => {
    if (isPhone() && event.target.closest('.case-sheet header')) drag = { y: event.clientY, distance: 0 };
  });
  modal.addEventListener('pointermove', event => {
    if (!drag) return;
    drag.distance = Math.max(0, event.clientY - drag.y);
    box.style.transform = `translateY(${drag.distance}px)`;
    backdrop.style.opacity = 1 - clamp(drag.distance / 700);
  });
  const endDrag = () => {
    if (!drag) return;
    const distance = drag.distance;
    drag = null;
    fade.x = 1 - distance / box.offsetHeight;
    if (distance > 110) shut();
    else fade.go(1);
  };
  modal.addEventListener('pointerup', endDrag);
  modal.addEventListener('pointercancel', endDrag);
  window.addEventListener('popstate', () => {
    if (currentItem && !(history.state && history.state.sheet) && !location.hash.startsWith('#atvejis')) {
      isAddressPushed = false;
      shut(false);
    }
  });
  return {
    open,
    shut,
    turn,
    rollReadings,
    enliven,
    get now() {
      return currentItem;
    }
  };
})();
