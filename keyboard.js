/* Tidy's home page: the website is a keyboard.
 *
 * A text field over a keyboard. The drawn keyboard mirrors the visitor's own:
 * any key they press goes down here too, its legend lit red from beneath.
 * The field is a real one: click in, type, ⌘A selects. Tidy works on
 * selected text, so ⌃⌥⌘T (or ⌃⌥⌘S) fixes what's selected while the app's own
 * pill says "Tidying" (or "De-slopping"); with nothing selected it says
 * "Select some text first", as the app does. Holding fn (click and hold the
 * drawn key) shows "Listening", its squiggle moving to the voice; let go and
 * the tidied words land in the field. Left alone, the page plays the three
 * shortcuts in turn.
 *
 * Under the keyboard run Tidy's waves, the rows from the app's background. A
 * press lights them from below: they swell and flow out past the keyboard's
 * edges, then settle flat and fade.
 */
(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The waves are Tidy red, the red of the squiggles under the typos.
  const red = () => getComputedStyle(document.documentElement).getPropertyValue('--red').trim() || '#e5372b';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (code) => $(`.k[data-code="${code}"]`);
  const line = $('.line'), text = $('.line .text'), caret = $('.line .caret');

  // Each piece is [words, kind]; kind marks a typo.
  const DEMOS = {
    fix: {
      before: [['thanks, '], ['realy', 'err'], [' '], ['apreciated', 'err'], ['. can you '], ['chek', 'err'], [' the deploy '], ['befor', 'err'], [' 5pm']],
      after: 'Thanks, really appreciated. Can you check the deploy before 5pm?',
      keys: ['ControlLeft', 'AltLeft', 'MetaLeft', 'KeyT'],
      title: 'Tidying',
    },
    speak: { after: 'I think we should move the launch to Thursday.' },
    slop: {
      before: [["Just circling back to touch base! At the end of the day, the Q3 numbers are due Friday."]],
      after: 'The Q3 numbers are due Friday.',
      keys: ['ControlLeft', 'AltLeft', 'MetaLeft', 'KeyS'],
      title: 'De-slopping',
    },
  };

  // ---- A stand-in for the app ------------------------------------------------------
  // The real Tidy runs Apple Intelligence on the Mac. The page can't, so text
  // a visitor types gets a small stand-in: common typos, capitals, spacing and
  // the closing stop; for slop, the stock phrases go first.
  const TYPOS = Object.fromEntries(`realy really|apreciated appreciated|chek check|befor before|teh the|adn and|recieve receive|
    recieved received|definately definitely|seperate separate|occured occurred|untill until|wich which|thier their|alot a lot|
    dont don't|cant can't|wont won't|didnt didn't|doesnt doesn't|isnt isn't|arent aren't|wasnt wasn't|thats that's|whats what's|
    im I'm|ive I've|youre you're|theyre they're|tommorow tomorrow|tomorow tomorrow|accomodate accommodate|adress address|
    beleive believe|wierd weird|freind friend|becuase because|beacuse because|acheive achieve|calender calendar|
    enviroment environment|existance existence|foward forward|happend happened|independant independent|knowlege knowledge|
    neccessary necessary|ocassion occasion|recomend recommend|refered referred|succesful successful|suprise surprise|
    truely truly|writting writing|goverment government|agian again|thnaks thanks|thanx thanks|pls please|plz please|
    shoudl should|woudl would|coudl could|jsut just|waht what|taht that|hte the|nad and|yuo you`
    .split('|').map((p) => p.trim().split(' ')));
  const ASKS = /^(can|could|would|will|do|does|did|is|are|was|were|what|why|how|when|where|who|should|shall|may)\b/i;
  function tidyText(s) {
    let out = s.replace(/\s+/g, ' ').trim();
    out = out.replace(/[A-Za-z']+/g, (w) => {
      const fix = TYPOS[w.toLowerCase()];
      if (!fix) return w;
      return w[0] !== w[0].toLowerCase() ? fix[0].toUpperCase() + fix.slice(1) : fix;
    });
    out = out.replace(/\bi\b/g, 'I')
      .replace(/\s+([,.!?;:])/g, '$1')
      .replace(/([,.!?;:])(?=[A-Za-z])/g, '$1 ')
      .replace(/(^|[.!?]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase());
    if (/[A-Za-z0-9)]$/.test(out)) out += ASKS.test(out.split(/(?<=[.!?])\s+/).pop()) ? '?' : '.';
    return out;
  }
  const SLOP = [
    /\b(just )?circling back( to touch base)?[!.,]*\s*/gi, /\b(just )?(wanted to )?touch(ing)? base[!.,]*\s*/gi,
    /\bat the end of the day,?\s*/gi, /\bi hope (this|my) (email|message|note) finds you well[!.,]*\s*/gi,
    /\bi (just )?wanted to (reach out|follow up)[!.,]*\s*/gi, /\b(it'?s )?(worth noting|important to note) that\s*/gi,
    /\bin today'?s fast-paced world,?\s*/gi, /\bplease (don'?t|do not) hesitate to reach out[^.!?]*[.!?]?\s*/gi,
    /\b(great question|absolutely|certainly)[!.,]\s*/gi, /\blet'?s dive in[!.]*\s*/gi, /\bneedless to say,?\s*/gi,
  ];
  function deslopText(s) {
    let out = s;
    for (const re of SLOP) out = out.replace(re, '');
    out = out.replace(/\bdelve into\b/gi, 'look at').replace(/\b(leverage|utilize)\b/gi, 'use');
    return tidyText(out || s);
  }
  const plain = (pieces) => pieces.map(([t]) => t).join('');
  function result(name, source) {
    const d = DEMOS[name];
    if (source.trim() === plain(d.before).trim()) return d.after;
    return name === 'slop' ? deslopText(source) : tidyText(source);
  }

  // ---- The field ---------------------------------------------------------------------
  const focused = () => document.activeElement === text;
  const fieldText = () => text.textContent.replace(/\s+/g, ' ').trim();
  function set(pieces) {
    line.classList.remove('sel');
    // One inline span holds the words, so a selection hugs them line by line.
    const hl = document.createElement('span');
    hl.className = 'hl';
    hl.append(...pieces.map(([t, kind]) => {
      if (!kind) return document.createTextNode(t);
      const s = document.createElement('span');
      s.className = kind;
      s.textContent = t;
      return s;
    }));
    // The drawn caret rides at the end of the words, even when they wrap.
    text.replaceChildren(hl, caret);
    if (focused()) caretToEnd();
  }
  // A swap belongs to the run that started it: if the visitor has taken over
  // in the meantime, it leaves the field alone.
  async function swap(pieces) {
    const my = ticket;
    if (reduce) return set(pieces);
    line.classList.add('out');
    await sleep(200);
    line.classList.remove('out');
    if (my !== ticket) return;
    set(pieces);
    await sleep(220);
  }
  function caretToEnd() {
    const r = document.createRange();
    r.selectNodeContents(text);
    r.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  }
  function mode(name) {
    $$('.modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === name)));
  }
  // ⌘A selects everything at once.
  const select = () => line.classList.add('sel');

  // ---- The pill --------------------------------------------------------------------
  // The app's HUD as it is: a dark pill whose title sits over the brand's red
  // squiggle, travelling as Tidy works. While listening, the squiggle's height
  // follows the voice: it rises at once and falls away gently. A note is the
  // title alone.
  const hud = (() => {
    const box = $('.hud'), title = $('.hud .title'), svg = $('.hud svg'), path = $('.hud path');
    let on = false, level = 0, target = 0, listening = false, raf = 0, w = 0, timer = 0;
    function frame(now) {
      level = target > level ? target : level * 0.92 + target * 0.08;
      target *= 0.9;
      const amp = listening ? 0.5 + 3.5 * level : 2.4;
      const shift = reduce ? 0 : (now / 300) * 16;
      let d = '';
      for (let x = 0; x <= w; x += 1) d += (x ? 'L' : 'M') + x + ' ' + (5 + amp * Math.sin(((x + shift) / 16) * 2 * Math.PI)).toFixed(2);
      path.setAttribute('d', d);
      raf = on ? requestAnimationFrame(frame) : 0;
    }
    const api = {
      show(t, { voice = false, note = false } = {}) {
        clearTimeout(timer);
        title.textContent = t;
        listening = voice;
        level = target = 0;
        box.classList.toggle('note', note);
        box.classList.add('on');
        w = Math.ceil(title.getBoundingClientRect().width + 24);
        svg.setAttribute('viewBox', `0 0 ${w} 10`);
        svg.style.width = `${w}px`;
        on = true;
        if (!raf && !note) raf = requestAnimationFrame(frame);
      },
      note(t) { api.show(t, { note: true }); timer = setTimeout(api.hide, 2200); },
      voice(v) { target = Math.max(target, v); },
      hide() { clearTimeout(timer); on = false; box.classList.remove('on'); },
    };
    return api;
  })();

  // ---- Runs ---------------------------------------------------------------------
  // Each run takes a ticket; starting another run voids the old one, so a
  // click always wins over whatever was playing.
  let ticket = 0;
  let autoplay = !reduce;

  // Keys go down one at a time and come up together, as hands press a chord.
  // `then` runs once the whole chord is down: that's when the Mac acts.
  async function press(codes, my, then) {
    const up = () => codes.forEach((c) => key(c).classList.remove('down'));
    for (const c of codes) {
      if (my !== ticket) return up();
      key(c).classList.add('down');
      await sleep(170);
    }
    then?.();
    await sleep(520);
    up();
  }

  // Tidy fixes what's selected. The demo selects the line, then presses the
  // shortcut; the visitor's own ⌃⌥⌘T arrives with the keys already down.
  async function fix(name, { byUser, keysDown } = {}) {
    const my = ++ticket, d = DEMOS[name];
    hud.hide();
    mode(name);
    if (!keysDown) {
      await swap(d.before);
      await sleep(byUser ? 350 : 1700);
      if (my !== ticket) return;
      await press(['MetaLeft', 'KeyA'], my, select);
      await sleep(450);
      if (my !== ticket) return;
      await press(d.keys, my, () => hud.show(d.title));
    } else {
      select();
      hud.show(d.title);
    }
    const out = result(name, fieldText());
    await sleep(700);
    if (my !== ticket) return;
    await swap([[out]]);
    if (my === ticket) hud.hide();
  }

  // Hold fn: the pill listens; let go and the tidied words land in the field.
  let release = null;
  async function speak({ hold } = {}) {
    const my = ++ticket, d = DEMOS.speak;
    $$('.k.down').forEach((k) => k.classList.remove('down'));
    hud.hide();
    mode('speak');
    const fn = key('Fn');
    let letGo = !hold;
    if (hold) release = () => { letGo = true; };
    await swap([]);
    fn.classList.add('down');
    // "Listening" goes up once the microphone is live, a moment after fn.
    await sleep(210);
    if (my !== ticket) { fn.classList.remove('down'); return; }
    hud.show('Listening', { voice: true });
    // A voice: syllables come and go, with the odd pause.
    const t0 = performance.now();
    while (my === ticket && (!letGo || performance.now() - t0 < 2600)) {
      if (Math.random() > 0.18) { hud.voice(0.4 + Math.random() * 0.6); voice = 1; }
      await sleep(reduce ? 400 : 140 + Math.random() * 120);
      if (hold && letGo) break;
    }
    fn.classList.remove('down');
    release = null;
    if (my !== ticket) return;
    hud.hide();
    await sleep(240);
    await swap([[d.after]]);
  }

  async function loop() {
    const order = ['fix', 'speak', 'slop'];
    for (let i = 0; autoplay; i++) {
      const name = order[i % 3];
      await (name === 'speak' ? speak() : fix(name));
      await sleep(3200);
    }
  }
  function takeOver() { autoplay = false; }

  // ---- Clicking -----------------------------------------------------------------
  $$('.modes button').forEach((b) => b.addEventListener('click', () => {
    takeOver();
    const m = b.dataset.mode;
    m === 'speak' ? speak() : fix(m, { byUser: true });
  }));

  const FIXERS = { KeyT: 'fix', KeyS: 'slop', ControlLeft: 'fix', AltLeft: 'fix', MetaLeft: 'fix' };
  $$('.k').forEach((k) => {
    k.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const code = k.dataset.code;
      if (code === 'Fn') { takeOver(); k.setPointerCapture?.(e.pointerId); speak({ hold: true }); return; }
      if (FIXERS[code]) { takeOver(); fix(FIXERS[code], { byUser: true }); return; }
      if (code === 'KeyA') { takeOver(); ++ticket; hud.hide(); select(); }
      k.classList.add('down');
    });
    const up = () => {
      if (k.dataset.code === 'Fn') { release?.(); return; }
      if (!FIXERS[k.dataset.code]) k.classList.remove('down');
    };
    k.addEventListener('pointerup', up);
    k.addEventListener('pointerleave', up);
    k.addEventListener('pointercancel', up);
  });

  // The field: clicking in stops the show and hands it over.
  text.addEventListener('focus', () => {
    takeOver();
    ++ticket;
    hud.hide();
    line.classList.remove('sel');
  });
  text.addEventListener('blur', () => text.append(caret));
  line.addEventListener('pointerdown', (e) => { if (e.target === line) { e.preventDefault(); text.focus(); caretToEnd(); } });

  // ---- The visitor's own keyboard -------------------------------------------------
  addEventListener('keydown', (e) => {
    key(e.code)?.classList.add('down');
    const inField = focused();
    if (e.metaKey && !e.ctrlKey && !e.altKey && e.code === 'KeyA') {
      // ⌘A selects the field's text, whether you're in it or not.
      e.preventDefault();
      if (inField) {
        const r = document.createRange();
        r.selectNodeContents(text);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        return;
      }
      takeOver();
      ++ticket;
      hud.hide();
      select();
      return;
    }
    if (e.ctrlKey && e.altKey && e.metaKey && (e.code === 'KeyT' || e.code === 'KeyS')) {
      e.preventDefault();
      takeOver();
      const name = e.code === 'KeyT' ? 'fix' : 'slop';
      const s = getSelection();
      const picked = inField ? !s.isCollapsed && text.contains(s.anchorNode) : line.classList.contains('sel');
      if (!picked || !fieldText()) { ++ticket; hud.note('Select some text first'); return; }
      fix(name, { byUser: true, keysDown: true });
      return;
    }
    // Typing anywhere types into the field.
    if (!inField && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      text.focus();
      caretToEnd();
    }
  });
  const clear = () => $$('.k.down').forEach((k) => k.classList.remove('down'));
  addEventListener('keyup', (e) => {
    key(e.code)?.classList.remove('down');
    // A Mac sends no keyup for keys released while ⌘ is held.
    if (e.key === 'Meta') clear();
  });
  addEventListener('blur', clear);

  // ---- Waves under the keyboard ----------------------------------------------------------
  // A canvas behind the keyboard, larger than it, so the deck hides whatever
  // is beneath and light shows only where it escapes past the edges. The rows
  // are the app's background waves: 13px apart, wavelength 26, height 2.4,
  // flowing slowly outward from under the middle of the keyboard. Each row is
  // drawn whole, as one line, then a soft mask shows it only where there is
  // light, near a held key or where a ripple is passing, so lines fade in and
  // out smoothly and run on into each other. Light also swells them (and the
  // voice, while listening); as it goes they settle flat.
  const kbEl = $('.kb'), under = $('.under'), uctx = under.getContext('2d');
  const ROWS = 13, LAMBDA = 26, S = 6, SPEED = 520;
  let M = 0, W = 0, H = 0, CX = 0, udpr = 1, deck = null, R = 18, caps = new Map();
  // How far the light reaches scales with the keyboard, so a phone's stays close.
  let reach = 1;
  const maskEl = document.createElement('canvas'), mctx = maskEl.getContext('2d');
  let mw = 0, mh = 0, mimg = null, lightAt = null;
  let voice = 0;

  function size() {
    const b = kbEl.getBoundingClientRect();
    M = Math.round(Math.max(90, Math.min(190, b.width * 0.22)));
    reach = Math.max(0.5, Math.min(1, b.width / 700));
    udpr = Math.min(devicePixelRatio || 1, 2);
    W = b.width + 2 * M; H = b.height + 2 * M; CX = W / 2;
    Object.assign(under.style, { left: `${-M}px`, top: `${-M}px`, width: `${W}px`, height: `${H}px` });
    under.width = Math.round(W * udpr); under.height = Math.round(H * udpr);
    deck = { x0: M, y0: M, x1: M + b.width, y1: M + b.height };
    R = parseFloat(getComputedStyle(kbEl).borderTopLeftRadius) || 18;
    caps = new Map($$('.k').map((k) => {
      const r = k.getBoundingClientRect();
      return [k, { x: r.left - b.left + M + r.width / 2, y: r.top - b.top + M + r.height / 2 }];
    }));
    mw = Math.ceil(W / S) + 1; mh = Math.ceil(H / S) + 1;
    maskEl.width = mw; maskEl.height = mh;
    mimg = mctx.createImageData(mw, mh);
    lightAt = new Float32Array(mw * mh);
  }
  size();
  addEventListener('resize', size);

  // How far a point lies outside the keyboard (0 underneath it).
  const outside = (x, y) => Math.hypot(Math.max(deck.x0 - x, 0, x - deck.x1), Math.max(deck.y0 - y, 0, y - deck.y1));
  const phase = (x, now) => (2 * Math.PI * Math.hypot(x - CX, 20)) / LAMBDA - (reduce ? 0 : (now / 1000) * 7);

  const pulses = [];
  let running = false;
  function pulse(k) {
    const c = caps.get(k);
    if (!c) return;
    const p = { cx: c.x, cy: c.y, t0: performance.now(), held: true, up: 0 };
    pulses.push(p);
    k._pulse = p;
    if (!running) { running = true; requestAnimationFrame(draw); }
  }
  function unpulse(k) {
    const p = k._pulse;
    if (p?.held) Object.assign(p, { held: false, up: performance.now() });
    k._pulse = null;
  }
  new MutationObserver((records) => {
    for (const r of records) {
      const k = r.target, now = k.classList.contains('down'), was = /\bdown\b/.test(r.oldValue || '');
      if (now && !was) pulse(k);
      else if (!now && was) unpulse(k);
    }
  }).observe(kbEl, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

  // The light under a held key: wide and soft, so it reaches past the edge.
  function glow(p, x, y, now) {
    const fade = p.held ? 1 : Math.max(0, 1 - (now - p.up) / 700);
    if (!fade) return 0;
    const d = Math.hypot(x - p.cx, y - p.cy) / (105 * reach);
    return fade * Math.min(1, (now - p.t0) / 180) * Math.exp(-d * d);
  }
  // The ripple: a ring running out from under the key.
  function ripple(p, x, y, now) {
    if (reduce) return 0;
    const t = (now - p.t0) / 1000, band = (Math.hypot(x - p.cx, y - p.cy) - t * SPEED) / 50;
    return Math.exp(-band * band) * Math.exp(-t * 1.8) * 0.5;
  }
  // Light at a point, read smoothly from the grid.
  function lightNear(x, y) {
    const gx = Math.min(mw - 1.001, Math.max(0, x / S)), gy = Math.min(mh - 1.001, Math.max(0, y / S));
    const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, o = j * mw + i;
    return (lightAt[o] * (1 - fx) + lightAt[o + 1] * fx) * (1 - fy) + (lightAt[o + mw] * (1 - fx) + lightAt[o + mw + 1] * fx) * fy;
  }
  function draw(now) {
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i], t = (now - p.t0) / 1000;
      if (!p.held && now - p.up > 700 && (reduce || t * SPEED - 150 > Math.hypot(W, H))) pulses.splice(i, 1);
    }
    voice *= 0.94;
    uctx.setTransform(udpr, 0, 0, udpr, 0, 0);
    uctx.clearRect(0, 0, W, H);

    // 1. The light, on a coarse grid: its strength, and how much shows.
    const d = mimg.data;
    let any = false;
    for (let j = 0; j < mh; j++) {
      for (let i = 0; i < mw; i++) {
        const x = i * S, y = j * S;
        let a = 0;
        for (const p of pulses) a = Math.max(a, glow(p, x, y, now), ripple(p, x, y, now));
        lightAt[j * mw + i] = a;
        const v = a * Math.exp(-outside(x, y) / (34 * reach));
        d[(j * mw + i) * 4 + 3] = Math.min(255, v * 140);
        if (v > 0.02) any = true;
      }
    }
    if (any) {
      mctx.putImageData(mimg, 0, 0);
      // 2. The rows, whole, swelling where the light is.
      uctx.strokeStyle = red();
      uctx.lineWidth = 1.1;
      uctx.lineCap = 'round';
      uctx.lineJoin = 'round';
      const swell = 2.5 + 2 * voice;
      for (let row = ROWS / 2; row < H; row += ROWS) {
        uctx.beginPath();
        for (let x = 0; x <= W; x += 3) {
          const y = row + (2.4 + lightNear(x, row) * swell) * Math.sin(phase(x, now));
          x === 0 ? uctx.moveTo(x, y) : uctx.lineTo(x, y);
        }
        uctx.stroke();
      }
      // 3. The mask: keep the rows only where the light shows.
      uctx.globalCompositeOperation = 'destination-in';
      uctx.imageSmoothingEnabled = true;
      uctx.drawImage(maskEl, 0, 0, mw, mh, -S / 2, -S / 2, mw * S, mh * S);
      uctx.globalCompositeOperation = 'source-over';
    }
    if (pulses.length) requestAnimationFrame(draw);
    else { uctx.clearRect(0, 0, W, H); running = false; }
  }

  // ---- Start ----------------------------------------------------------------------
  set(DEMOS.fix.before);
  mode('fix');
  if (autoplay) setTimeout(loop, 600);
})();
