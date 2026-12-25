function node(tag, className, parent, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text != null) el.textContent = text;
  parent.append(el);
  return el;
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function painted() {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 120);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    }));
  });
}

// A direct free-walk entry needs only the curtain. The tour adds its controls later.
export function createCoverFrame() {
  const element = node('div', 'wk', document.body);
  const shade = node('div', 'wk-cover', element);
  let visible = false, busy = false;
  const queue = [];
  function display() {
    element.hidden = !visible && !busy;
    element.classList.toggle('wk-closed', !visible);
  }
  display();

  async function drain() {
    busy = true;
    display();
    element.classList.add('wk-transition');
    shade.getBoundingClientRect(); // Commit the transparent starting frame after unhiding.
    while (queue.length) {
      shade.classList.add('wk-dark');
      await delay(200); // The 160 ms fade starts with the next frame, so leave it time to close completely.
      do {
        for (const item of queue.splice(0)) {
          try { item.change(); }
          catch (error) { item.reject(error); }
          waiting.push(item);
        }
        await painted();
      } while (queue.length);
      shade.classList.remove('wk-dark');
      await delay(220);
    }
    element.classList.remove('wk-transition');
    busy = false;
    display();
    for (const item of waiting.splice(0)) item.resolve();
  }
  const waiting = [];
  return {
    element,
    show() { visible = true; display(); },
    hide() { visible = false; display(); },
    async cover(change, { cut = false } = {}) {
      if (cut) { change(); return; }
      return new Promise((resolve, reject) => {
        queue.push({ change, resolve, reject });
        if (!busy) void drain();
      });
    },
    dispose() { element.remove(); },
  };
}

const icons = {
  previous: 'M6 5v14m12-14-9 7 9 7z', next: 'M18 5v14M6 5l9 7-9 7z',
  pause: 'M8 5v14m8-14v14', play: 'm7 4 12 8-12 8z',
  walk: 'M13 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm-7 7 4-1 2-4 3 4 4 1m-7-4-2 7-4 5m5-8 4 3 2 5',
  exit: 'm6 6 12 12M18 6 6 18',
};
function icon(el, name) {
  el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[name] + '"/></svg>';
}
function clock(value) {
  const seconds = Math.floor(value);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function createTourPanel({ stops, duration, on, frame = createCoverFrame() }) {
  const { element } = frame;
  const surface = node('div', 'wk-surface', element);
  const card = node('section', 'wk-card', element);
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'Guided tour');
  const meta = node('div', 'wk-meta', card);
  const counter = node('span', 'wk-counter', meta);
  const time = node('span', 'wk-time', meta);
  time.setAttribute('aria-hidden', 'true');
  const copy = node('div', 'wk-copy', card);
  copy.setAttribute('aria-hidden', 'true');
  const pages = stops.map(stop => {
    const page = node('div', 'wk-page', copy);
    node('h2', '', page, stop.title);
    node('p', '', page, stop.caption);
    return page;
  });
  const live = node('div', 'wk-live', element);
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  const status = node('div', 'wk-status', card);
  status.setAttribute('role', 'status');
  const bar = node('div', 'wk-bar', card);
  function button(name, label, key, action, word) {
    const el = node('button', 'wk-btn wk-' + name, bar);
    el.type = 'button';
    icon(el, name);
    if (word) node('span', '', el, word);
    el.setAttribute('aria-label', label);
    el.title = label + (key ? ' (' + key + ')' : '');
    el.addEventListener('click', action);
    return el;
  }
  button('previous', 'Previous stop', 'Left arrow', on.previous);
  const play = button('play', 'Play the tour', 'Space or K', on.toggle);
  const next = button('next', 'Next stop', 'Right arrow', () => {
    if (index < stops.length - 1) on.next();
  });
  const progress = node('div', 'wk-progress', bar);
  const track = node('div', 'wk-track', progress);
  const fill = node('i', 'wk-fill', track);
  for (const stop of stops) {
    node('i', 'wk-tick', track).style.left = (100 * stop.start / duration) + '%';
  }
  const thumb = node('i', 'wk-thumb', track);
  const slider = node('input', '', progress);
  slider.type = 'range';
  slider.min = 0;
  slider.max = duration;
  slider.step = 0.1;
  slider.setAttribute('aria-label', 'Position in the tour');
  if (on.freeWalk) button('walk', 'Free walk', '', on.freeWalk, 'Free walk');
  button('exit', 'Exit the walkthrough', 'Escape', on.exit, 'Exit');

  let index = -1, t = 0, pointer = null, lift = 0;
  function valueText(i = index) {
    slider.setAttribute('aria-valuetext', clock(t) + ' of ' + clock(duration) +
      ', stop ' + (i + 1) + ' of ' + stops.length + ', ' + stops[i].title);
  }
  function setStop(i) {
    if (!stops[i] || i === index) return;
    if (index >= 0) pages[index].classList.remove('wk-current');
    index = i;
    pages[i].classList.add('wk-current');
    counter.textContent = 'Stop ' + (i + 1) + ' of ' + stops.length;
    live.textContent = counter.textContent + '. ' + stops[i].title + '. ' + stops[i].caption;
    next.setAttribute('aria-disabled', String(i === stops.length - 1));
    valueText();
  }
  function draw(value) {
    t = value;
    const fraction = duration ? t / duration : 0;
    fill.style.transform = 'scaleX(' + fraction + ')';
    thumb.style.left = (fraction * 100) + '%';
    time.textContent = clock(t) + ' / ' + clock(duration);
  }
  function seek() {
    draw(Number(slider.value));
    on.seek(t);
    const nextStop = stops.findIndex(stop => stop.start > t);
    valueText(nextStop < 0 ? stops.length - 1 : Math.max(0, nextStop - 1));
  }
  function release(e) {
    if (pointer === null || (e && e.pointerId !== pointer)) return;
    pointer = null;
    on.scrubEnd();
  }
  slider.addEventListener('pointerdown', e => {
    if (pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    slider.setPointerCapture(pointer);
    on.scrubStart();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) slider.addEventListener(event, release);
  slider.addEventListener('input', seek);
  slider.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1,
      PageDown: -10, PageUp: 10, Home: -duration, End: duration }[e.key];
    if (step == null) return;
    e.preventDefault();
    e.stopPropagation();
    slider.value = Math.max(0, Math.min(duration, Number(slider.value) + step));
    on.scrubStart();
    seek();
    on.scrubEnd();
  });
  function measure() {
    const rect = card.getBoundingClientRect();
    lift = rect.width > innerWidth * 0.6 ? Math.round((innerHeight - rect.top) / 2) : 0;
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
  observer?.observe(card);
  slider.value = 0;
  draw(0);
  return {
    element, surface, setStop, cover: frame.cover,
    setTime(value) { if (pointer === null) { slider.value = value; draw(value); } },
    setState(state) {
      const label = { playing: 'Pause the tour', paused: 'Play the tour', ended: 'Play the tour again' }[state];
      icon(play, state === 'playing' ? 'pause' : 'play');
      play.setAttribute('aria-label', label);
      play.title = label + ' (Space or K)';
    },
    setStatus(text) { status.textContent = text; },
    get lift() { return lift; },
    show() { frame.show(); measure(); window.addEventListener('resize', measure); },
    hide() { release(); frame.hide(); window.removeEventListener('resize', measure); },
    focus() { play.focus({ preventScroll: true }); },
    dispose() { observer?.disconnect(); window.removeEventListener('resize', measure); frame.dispose(); },
  };
}
