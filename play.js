/* Tidy for Mac, played by the visitor: the home page's Mac keyboard.
 *
 * Nothing plays by itself. A short game teaches what Tidy does, one step at
 * a time:
 *   1. The messy line is there, already selected: tap fn to fix it. The
 *      squiggled words straighten one at a time.
 *   2. The fixed line stays up to be read, then the field empties, ready:
 *      hold fn (or the space bar) and say something. Where the browser can
 *      hear on the device (ondevice.js), it's the visitor's own words: they
 *      come in as they're heard, and land tidied. Elsewhere a sample note
 *      comes in word by word, ums and likes included; let go and the fillers
 *      are struck out and fall away, and the note lands crisp.
 *   3. Your turn: type anything and tidy it.
 * fn works as in the app: a tap tidies, a hold dictates. The space bar stands
 * in for a hold, where the browser doesn't see fn; a tap of it does nothing.
 * ⌃⌥⌘T tidies too, as in the app, but nothing here says so: fn is Tidy's key.
 * The key to press next breathes red, and a tip sits where the app's pill
 * appears. On a touchscreen the drawn keys work: ⌃, ⌥ and ⌘ stay down once
 * tapped, so one finger can play a chord, and letters type into the field.
 *
 * The page shares the stage with the iPhone's keyboard, so this looks only
 * inside its own box, .mac. The visitor's own keyboard plays this one unless
 * they last touched the iPhone's (data-keys="off", set by home.js), and the
 * first thing they do here tells the page (a 'tidy:takeover' event), which
 * stops the iPhone's show.
 */
(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer: coarse)').matches;
  const root = document.querySelector('.mac');
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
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
  // As the app draws it (HUD.swift), in points. Under the words runs a line:
  // a squiggle moving left while Tidy works, and while it listens, the voice,
  // each sound entering at the right and travelling left (voice.js). The line
  // runs PAST the words at each end, out of sight. In every state the pill is
  // as tall, and it only changes width, from its middle.
  const hud = (() => {
    const box = $('.hud'), pill = $('.hud .pill'), title = $('.hud .title'), svg = $('.hud svg'), path = $('.hud path');
    const PAST = 12, MIDDLE = 5;
    const voice = tidyVoice({ length: 84, entry: 20, speed: 75, wavelength: 13, waits: true, still: reduce });
    let on = false, listening = false, raf = 0, last = 0, heard = 0, w = 0, timer = 0;
    // How far above flat the line is, x points from its left end.
    function squiggle(now) {
      const shift = reduce ? 0 : (now / 300) * 16;
      return (x) => -2.4 * Math.sin(((x + shift) / 16) * 2 * Math.PI);
    }
    function spoken(now) {
      // A microphone that has gone away leaves the line flat, not stuck.
      if (now - heard > 200) voice.hush();
      voice.advance(last ? Math.min(0.1, (now - last) / 1000) : 1 / 60);
      last = now;
      const swells = reduce ? [] : voice.swells();
      return (x) => 4 * (reduce ? voice.calm : swells[w - x] ?? 0) * voice.ripple(w - x);
    }
    function frame(now) {
      const rise = (listening ? spoken : squiggle)(now);
      let d = '';
      for (let x = 0; x <= w; x++) d += (x ? 'L' : 'M') + x + ' ' + (MIDDLE - rise(x)).toFixed(2);
      path.setAttribute('d', d);
      raf = on ? requestAnimationFrame(frame) : 0;
    }
    const api = {
      show(t, { listen = false, note = false } = {}) {
        clearTimeout(timer);
        title.textContent = t;
        if (listen) { voice.settle(); last = 0; }
        listening = listen;
        box.classList.toggle('note', note);
        // An even number of points wide, so that centred it never sits half
        // a pixel off.
        title.style.width = '';
        const wide = Math.ceil(parseFloat(getComputedStyle(title).width) / 2) * 2;
        title.style.width = `${wide}px`;
        pill.style.width = `${wide + 32}px`;
        // Coming up, it's already as wide as these words: only one that's up
        // is seen to change width.
        if (!box.classList.contains('on')) void pill.offsetWidth;
        box.classList.add('on');
        w = wide + 2 * PAST;
        svg.setAttribute('viewBox', `${PAST} 0 ${wide} 10`);
        svg.style.width = `${wide}px`;
        on = true;
        if (!raf && !note) raf = requestAnimationFrame(frame);
      },
      note(t) { api.show(t, { note: true }); timer = setTimeout(api.hide, 2200); },
      hear(db, seconds) { heard = performance.now(); voice.hear(db, seconds); },
      hide() { clearTimeout(timer); on = false; box.classList.remove('on'); },
    };
    return api;
  })();

  // ---- The game ------------------------------------------------------------------
  const k = (s) => `<kbd>${s}</kbd>`;
  const STEPS = [
    { hints: ['Fn'], tip: `Tap ${k('fn')} to fix` },
    { hints: ['Fn'], tip: `Hold ${k('fn')} to dictate`, clear: true },
    { hints: [], clear: true, focus: true,
      tip: (touch ? 'Your turn: tap out something messy, then tidy it.' : `Your turn: type something messy, then ${k('&#8984;')}${k('A')} and tap ${k('fn')}.`)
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
    // An empty field, ready: for the note, or for the visitor's own words.
    if (s.clear && !keep) {
      ++ticket;
      set([]);
      if (s.focus && !touch) { text.focus(); caretToEnd(); }
    }
  }
  // The messy line, already selected, ready for fn.
  function begin() {
    set(SAMPLE);
    line.classList.add('sel');
    go(0);
  }
  function restart() {
    ++ticket;
    hud.hide();
    text.blur();
    begin();
  }
  // The fixed line, and then the tidied note, stay up a moment to be read
  // before the field clears for the next step. If the visitor has moved on
  // meanwhile, what they did stays.
  const next = async (from) => {
    if (step > from) return;
    const my = ticket;
    await sleep(2200);
    if (step <= from) go(from + 1, { keep: my !== ticket });
  };
  const fixed = () => { if (step === 0) next(0); };
  const spoke = () => { if (step === 1) next(1); };

  let ticket = 0;
  let mine = false;
  const takeOver = () => {
    if (!mine) root.dispatchEvent(new CustomEvent('tidy:takeover', { bubbles: true }));
    mine = true;
  };
  const keysHere = () => root.dataset.keys !== 'off';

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
  }

  // A tap of fn, or ⌃⌥⌘T: the pill says "Tidying", the squiggled words
  // straighten one at a time, and the tidied line lands.
  let tidying = 0;
  async function tidy() {
    if (!picked() || !fieldText()) { ++ticket; hud.note('Select some text first'); return; }
    tidying++;
    try { await straighten(); } finally { tidying--; }
  }
  async function straighten() {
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

  // fn, as in the app: up within 250 ms, with no other key, it's a tap, and
  // tidies what's selected (one tidy at a time: a tap while one runs does
  // nothing). Held longer, it's a voice note, and "Listening" goes up then, so
  // a tap never flashes it. The space bar only holds: its tap does nothing.
  // Hold to talk. Where the browser can hear on the device (ondevice.js), it's
  // the visitor's own voice: the microphone starts once the hold passes 250 ms,
  // as in the app, so no tap ever opens it (or asks for it), "Listening" goes
  // up once it's really live, their words come in grey as they're heard, and
  // when they let go the pill says "Tidying" and the note lands tidied.
  // Elsewhere, or if the microphone can't start, a sample note plays: its
  // words come in as they're "said", grey; let go and the fillers are struck
  // out, then the note lands tidied.
  const TAP = 250;
  let listening = null, canListen = false;
  window.tidyLocal?.canListen().then((v) => { canListen = v; });
  async function listen({ space = false } = {}) {
    if (listening) return;
    window.tidyLocal?.prepare();
    const fn = key('Fn');
    fn.classList.add('down');
    let up, heldBy = 0;
    const run = { stop: false, chord: false };
    const letGo = new Promise((r) => { up = r; });
    run.release = () => { run.stop = true; up(); };
    listening = run;
    const t0 = performance.now();
    const until = (ms) => Promise.race([letGo, sleep(ms - (performance.now() - t0))]);
    let mic = null;
    await until(TAP);
    if (canListen && !run.stop && !run.chord) {
      mic = tidyLocal.listen({
        onLevel: (v, db, seconds) => { if (heldBy && heldBy === ticket) hud.hear(db, seconds); },
        onWords: (t) => { if (heldBy && heldBy === ticket && !run.stop && t) set([[t, 'heard']]); },
      });
    }
    if (run.stop || run.chord) {
      mic?.cancel();
      listening = null;
      fn.classList.remove('down');
      if (!run.chord && !space && !tidying) tidy();
      return;
    }
    const my = heldBy = ++ticket;
    hud.hide();
    set([]);
    if (mic) {
      const live = await Promise.race([mic.started, letGo.then(() => false)]);
      if (live || run.stop) return heard(my, run, mic, letGo, fn);
      // The microphone can't start (refused, or none): the sample note instead.
      mic.cancel();
    }
    await sample(my, run, fn);
  }

  // The visitor's own words, heard on their device.
  async function heard(my, run, mic, letGo, fn) {
    if (my === ticket && !run.stop) hud.show('Listening', { listen: true });
    await Promise.race([letGo, mic.done]);
    fn.classList.remove('down');
    listening = null;
    if (my !== ticket) return mic.cancel();
    const said = await mic.stop();
    if (my !== ticket) return;
    if (!said) return hud.hide();
    set([[said, 'heard']]);
    hud.show('Tidying');
    const out = (await tidyLocal.tidy(said, 'dictation')) ?? tidyText(tidyLocal.removeFillers(said));
    if (my !== ticket) return;
    hud.hide();
    await swap([[out]]);
    if (my === ticket) spoke();
  }

  // The sample note.
  async function sample(my, run, fn) {
    const heard = [];
    const show = (struck) => set(heard.flatMap(([w, filler], i) => [...(i ? [[' ']] : []), [w, filler && struck ? 'filler' : 'heard']]));
    if (my === ticket && !run.stop) hud.show('Listening', { listen: true });
    // A brisk talker: the whole note takes about four seconds to say. Once
    // it's said, the pill keeps listening until fn comes up.
    // Each word is one sound, about 10 dB louder than the gap after it, in a
    // quiet room.
    let next = performance.now() + 380, then = next - 380, loud = -54, until = 0;
    while (my === ticket && !run.stop) {
      const now = performance.now();
      if (heard.length < NOTE.length && now >= next) {
        heard.push(NOTE[heard.length]);
        show(false);
        next = now + 150 + Math.random() * 90;
        loud = -20 - Math.random() * 9;
        until = now + 90 + Math.random() * 60;
      }
      hud.hear(now < until ? loud : heard.length && now < next ? loud - 10 : -54, (now - then) / 1000);
      then = now;
      await sleep(20);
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
  const stopListening = () => listening?.release();
  // Another key while fn is down: fn was a modifier, so that's no tap.
  const fnChord = () => { if (listening) listening.chord = true; };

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
      takeOver();
      if (code === 'Fn') {
        try { el.setPointerCapture(e.pointerId); } catch {}
        listen();
        // ⌃, ⌥ or ⌘ already down make it a chord, played and let up.
        if (latched.size) {
          latched.forEach((c) => key(c).classList.remove('down'));
          latched.clear();
          fnChord();
        }
        return;
      }
      fnChord();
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
  line.addEventListener('pointerdown', (e) => { takeOver(); if (e.target === line) { e.preventDefault(); text.focus(); caretToEnd(); } });

  // ---- The visitor's own keyboard -------------------------------------------------
  const holdKey = (e) => e.key === 'Fn' || (e.code === 'Space' && !focused() && !e.metaKey && !e.ctrlKey && !e.altKey);
  addEventListener('keydown', (e) => {
    if (!keysHere()) return;
    if (e.target.closest?.('a, button') && (e.key === 'Enter' || e.key === ' ')) return;
    takeOver();
    key(e.code)?.classList.add('down');
    if (holdKey(e)) {
      e.preventDefault();
      if (e.repeat) return;
      listen({ space: e.code === 'Space' });
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) fnChord();
      return;
    }
    fnChord();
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

  // ---- Start ----------------------------------------------------------------------
  begin();
})();
