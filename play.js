/* Play Tidy: the visitor plays the keyboard.
 *
 * The home page's keyboard, pill and waves, but nothing plays by itself. A
 * short game teaches what Tidy does, one step at a time:
 *   1. Select the messy line (⌘A), then tidy it (⌃⌥⌘T). The squiggled words
 *      straighten one at a time.
 *   2. Hold fn, or the space bar. A sample voice note comes in word by word,
 *      ums and likes included; let go and the fillers are struck out and fall
 *      away, and the note lands crisp.
 *   3. Your turn: type anything and tidy it.
 * The keys to press next breathe red, and a tip sits where the app's pill
 * appears. On a touchscreen the drawn keys work: ⌃, ⌥ and ⌘ stay down once
 * tapped, so one finger can play a chord, and letters type into the field.
 *
 * The pill, the waves and the stand-in fixer are copied from keyboard.js. If
 * this page replaces the home page, fold the two together.
 */
(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer: coarse)').matches;
  const red = () => getComputedStyle(document.documentElement).getPropertyValue('--red').trim() || '#e5372b';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (code) => $(`.k[data-code="${code}"]`);
  const line = $('.line'), text = $('.line .text'), caret = $('.line .caret'), tip = $('.tip');

  // The line to fix: each piece is [words, kind]; kind marks a typo.
  const SAMPLE = [['thanks, '], ['realy', 'err'], [' '], ['apreciated', 'err'], ['. can you '], ['chek', 'err'], [' the deploy '], ['befor', 'err'], [' 5pm']];
  const SAMPLE_FIXED = 'Thanks, really appreciated. Can you check the deploy before 5pm?';
  // The voice note, as it's said: [words, is it a filler]. A doubled word
  // counts as one. Note the "isn't": Tidy never drops a negation.
  const NOTE = [['so', 1], ['um', 1], ['I'], ['think'], ['we'], ['should'], ['like', 1], ['move'], ['the'], ['launch'], ['to'],
    ['Thursday'], ['you know', 1], ['because'], ['the'], ['the', 1], ['build'], ["isn't"], ['ready']];

  // ---- A stand-in for the app ------------------------------------------------------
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

  // ---- The field ---------------------------------------------------------------------
  const focused = () => document.activeElement === text;
  const fieldText = () => text.textContent.replace(/\s+/g, ' ').trim();
  function set(pieces) {
    line.classList.remove('sel');
    const hl = document.createElement('span');
    hl.className = 'hl';
    hl.append(...pieces.map(([t, kind]) => {
      if (!kind) return document.createTextNode(t);
      const s = document.createElement('span');
      s.className = kind;
      s.textContent = t;
      return s;
    }));
    text.replaceChildren(hl, caret);
    if (focused()) caretToEnd();
  }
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
  const picked = () => {
    const s = getSelection();
    return line.classList.contains('sel') || (focused() && !s.isCollapsed && text.contains(s.anchorNode));
  };

  // ---- The pill --------------------------------------------------------------------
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

  // ---- The game ------------------------------------------------------------------
  const k = (s) => `<kbd>${s}</kbd>`;
  const CHORD = k('&#8963;') + k('&#8997;') + k('&#8984;');
  const STEPS = [
    { hints: ['MetaLeft', 'KeyA'],
      tip: touch ? `Select the line: tap ${k('&#8984;')}, then ${k('A')}` : `Select the line: ${k('&#8984;')}${k('A')}` },
    { hints: ['ControlLeft', 'AltLeft', 'MetaLeft', 'KeyT'],
      tip: touch ? `Now tidy it: tap ${CHORD}, then ${k('T')}` : `Now tidy it: ${CHORD}${k('T')}` },
    { hints: touch ? ['Fn'] : ['Fn', 'Space'],
      tip: touch ? `Hold ${k('fn')} to dictate. A sample note plays while you hold it.`
        : `Hold ${k('fn')} or the space bar to dictate. A sample note plays while you hold it.` },
    { hints: [],
      tip: (touch ? 'Your turn: tap out something messy, then tidy it.' : `Your turn: type something messy, then ${k('&#8984;')}${k('A')} and ${CHORD}${k('T')}.`)
        + ' <button type="button" class="again">Start over</button>' },
  ];
  let step = 0;
  function go(n, { keep = false } = {}) {
    step = n;
    const s = STEPS[n];
    $$('.k.hint').forEach((el) => el.classList.remove('hint'));
    s.hints.forEach((c) => key(c)?.classList.add('hint'));
    tip.innerHTML = s.tip;
    tip.querySelector('.again')?.addEventListener('click', restart);
    if (n === 3 && !keep) {
      ++ticket;
      set([]);
      if (!touch) { text.focus(); caretToEnd(); }
    }
  }
  function restart() {
    ++ticket;
    hud.hide();
    text.blur();
    set(SAMPLE);
    go(0);
  }
  const selected = () => { if (step === 0) go(1); };
  const fixed = () => { if (step <= 1) go(2); };
  // The tidied note stays up a moment to be read before the field clears.
  const spoke = async () => {
    if (step !== 2) return;
    const my = ticket;
    await sleep(2200);
    if (step === 2) go(3, { keep: my !== ticket });
  };

  let ticket = 0;

  // ⌘A: everything in the field, whether you're in it or not.
  function selectAll() {
    if (!fieldText()) return;
    if (focused()) {
      const r = document.createRange();
      r.selectNodeContents(text);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    } else {
      ++ticket;
      hud.hide();
      line.classList.add('sel');
    }
    selected();
  }

  // ⌃⌥⌘T: the pill says "Tidying", the squiggled words straighten one at a
  // time, and the tidied line lands.
  async function tidy() {
    if (!picked() || !fieldText()) { ++ticket; hud.note('Select some text first'); return; }
    const my = ++ticket;
    const source = fieldText();
    const out = source === plainSample ? SAMPLE_FIXED : tidyText(source);
    line.classList.add('sel');
    hud.show('Tidying');
    await sleep(420);
    if (my !== ticket) return;
    if (focused()) getSelection().removeAllRanges();
    line.classList.remove('sel');
    for (const el of $$('.line .err')) {
      if (my !== ticket) return;
      el.classList.add('mend');
      await sleep(reduce ? 0 : 140);
      el.textContent = TYPOS[el.textContent.toLowerCase()] || el.textContent;
      el.className = 'mended';
      await sleep(reduce ? 0 : 230);
    }
    await sleep(240);
    if (my !== ticket) return;
    await swap([[out]]);
    if (my !== ticket) return;
    hud.hide();
    fixed();
  }
  const plainSample = SAMPLE.map(([t]) => t).join('').replace(/\s+/g, ' ').trim();

  // Hold to talk: the words come in as they're "said", grey; let go and the
  // fillers are struck out, then the note lands tidied.
  let listening = null;
  async function listen() {
    if (listening) return;
    const my = ++ticket, run = { stop: false };
    listening = run;
    hud.hide();
    const fn = key('Fn');
    fn.classList.add('down');
    set([]);
    const heard = [];
    const show = (struck) => set(heard.flatMap(([w, filler], i) => [...(i ? [[' ']] : []), [w, filler && struck ? 'filler' : 'heard']]));
    // "Listening" goes up once the microphone is live, a moment after fn.
    await sleep(210);
    if (my === ticket && !run.stop) hud.show('Listening', { voice: true });
    // A brisk talker: the whole note takes about four seconds to say. Once
    // it's said, the pill keeps listening until fn comes up.
    let next = performance.now() + 380, beat = 0;
    while (my === ticket && !run.stop) {
      const now = performance.now();
      if (now >= beat) {
        if (Math.random() > 0.18 && heard.length < NOTE.length) { hud.voice(0.4 + Math.random() * 0.6); voice = 1; }
        beat = now + 120 + Math.random() * 90;
      }
      if (heard.length < NOTE.length && now >= next) {
        heard.push(NOTE[heard.length]);
        show(false);
        next = now + 150 + Math.random() * 90;
      }
      await sleep(40);
    }
    fn.classList.remove('down');
    listening = null;
    if (my !== ticket) return;
    hud.hide();
    if (!heard.length) return;
    show(true);
    await sleep(reduce ? 300 : 750);
    if (my !== ticket) return;
    const words = heard.filter(([, filler]) => !filler).map(([w]) => w).join(' ');
    await swap([[words ? tidyText(words) : '']]);
    if (my === ticket) spoke();
  }
  const stopListening = () => { if (listening) listening.stop = true; };

  // ---- The drawn keys ------------------------------------------------------------
  // ⌃, ⌥ and ⌘ stay down once tapped; the next key plays the chord, and lets
  // them up. Letters type into the field, the way a keyboard does.
  const MODS = { ControlLeft: 'ctrl', AltLeft: 'alt', MetaLeft: 'meta', AltRight: 'alt', MetaRight: 'meta' };
  const latched = new Set();
  const CHARS = { Space: ' ', Comma: ',', Period: '.', Quote: "'", Slash: '/', Semicolon: ';', Minus: '-', Equal: '=', Backquote: '`' };
  function typeKey(code) {
    let t = fieldText();
    if (line.classList.contains('sel')) t = '';
    if (code === 'Backspace') t = t.slice(0, -1);
    else {
      const ch = /^Key/.test(code) ? code.slice(3).toLowerCase() : /^Digit/.test(code) ? code.slice(5) : CHARS[code];
      if (ch == null) return;
      t += ch;
    }
    ++ticket;
    hud.hide();
    set([[t]]);
  }
  function play(code, mods) {
    if (mods.meta && !mods.ctrl && !mods.alt && code === 'KeyA') selectAll();
    else if (mods.ctrl && mods.alt && mods.meta && code === 'KeyT') tidy();
    else if (!mods.ctrl && !mods.alt && !mods.meta) typeKey(code);
  }
  $$('.k').forEach((el) => {
    const code = el.dataset.code;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (code === 'Fn') { try { el.setPointerCapture(e.pointerId); } catch {} listen(); return; }
      if (MODS[code]) {
        if (latched.delete(code)) el.classList.remove('down');
        else { latched.add(code); el.classList.add('down'); }
        return;
      }
      el.classList.add('down');
      const mods = {};
      latched.forEach((c) => { mods[MODS[c]] = true; });
      play(code, mods);
      const chord = [...latched];
      latched.clear();
      setTimeout(() => chord.forEach((c) => { if (!latched.has(c)) key(c).classList.remove('down'); }), 260);
    });
    const up = () => {
      if (code === 'Fn') { stopListening(); return; }
      if (!MODS[code]) el.classList.remove('down');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  });

  // The field.
  text.addEventListener('focus', () => { line.classList.remove('sel'); if (!listening) hud.hide(); });
  text.addEventListener('blur', () => text.append(caret));
  line.addEventListener('pointerdown', (e) => { if (e.target === line) { e.preventDefault(); text.focus(); caretToEnd(); } });
  // Selecting the line with the mouse counts as selecting it.
  document.addEventListener('selectionchange', () => {
    const s = getSelection();
    if (focused() && !s.isCollapsed && text.contains(s.anchorNode)) selected();
  });

  // ---- The visitor's own keyboard -------------------------------------------------
  const holdKey = (e) => e.key === 'Fn' || (e.code === 'Space' && !focused() && !e.metaKey && !e.ctrlKey && !e.altKey);
  addEventListener('keydown', (e) => {
    key(e.code)?.classList.add('down');
    if (holdKey(e)) { e.preventDefault(); if (!e.repeat) listen(); return; }
    if (e.metaKey && !e.ctrlKey && !e.altKey && e.code === 'KeyA') { e.preventDefault(); selectAll(); return; }
    if (e.ctrlKey && e.altKey && e.metaKey && e.code === 'KeyT') { e.preventDefault(); tidy(); return; }
    // Typing anywhere types into the field.
    if (!focused() && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      line.classList.remove('sel');
      text.focus();
      caretToEnd();
    }
  });
  const clear = () => $$('.k.down').forEach((el) => {
    if (latched.has(el.dataset.code) || (el.dataset.code === 'Fn' && listening)) return;
    el.classList.remove('down');
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.key === 'Fn') stopListening();
    if (!latched.has(e.code)) key(e.code)?.classList.remove('down');
    // A Mac sends no keyup for keys released while ⌘ is held.
    if (e.key === 'Meta') clear();
  });
  addEventListener('blur', () => { stopListening(); clear(); });

  // ---- Waves under the keyboard ----------------------------------------------------------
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
  set(SAMPLE);
  go(0);
})();
