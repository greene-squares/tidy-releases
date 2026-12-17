/* Tidy for iPhone: the keyboard, drawn.
 *
 * A text field over the iPhone keyboard. Tidy's keys in the bar work as they
 * do in the app. The Tidy key tidies the selected text, or with nothing
 * selected everything in the field: it says "Tidying…" while it works, easing
 * wider to fit, then eases back to "Tidy", and an Undo key shows until you
 * type again. The mic dictates, and while it does the bar is only about that:
 * the Tidy key steps aside, the mic turns once in place and comes round as a
 * stop, and Tidy's red squiggle runs out of the key, lets go of it and
 * settles in the middle of the bar, faded at both ends. Each sound of the
 * voice starts in its middle and travels out to both ends; with nobody
 * speaking it lies flat. Press again and the key turns back as the line flattens and fades
 * where it is, and a short arc runs round the key's edge while the bar says
 * "Writing it up…"; then the words land and the Tidy key comes back.
 * The drawn letter keys type, and so does the visitor's own keyboard.
 *
 * Where the visitor's browser can do it on the device (ondevice.js), their own
 * presses are real: the mic listens to their microphone, the line swelling
 * with their voice, and what they said is written up by the browser's built-in
 * model; the pill tidies their own words with it, and Undo takes that back.
 * Elsewhere, and whenever the show plays itself, it's the scripted demo.
 *
 * Left alone, it plays the two in turn: Tidy, then the mic, until the
 * visitor plays it, or the Mac's keyboard beside it (home.js stops it then).
 * It shares the home page with the Mac's keyboard, so it looks only inside
 * its own box, .phone, and the visitor's own keyboard types here only once
 * they've touched this one (home.js sets data-keys).
 */
(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const root = document.querySelector('.phone');
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const kb = $('.kb'), line = $('.line'), text = $('.line .text');
  const pill = $('.pill'), mic = $('.mic'), undoKey = $('.undo');
  const slots = $$('.sugg .s'), dividers = $$('.sugg i');

  // The home page's sentences, so the two pages tell one story.
  const DEMO = {
    before: [['thanks, '], ['realy', 'err'], [' '], ['apreciated', 'err'], ['. can you '], ['chek', 'err'], [' the deploy '], ['befor', 'err'], [' 5pm']],
    after: 'Thanks, really appreciated. Can you check the deploy before 5pm?',
    said: 'I think we should move the launch to Thursday.',
  };

  // ---- A stand-in for the app (the home page's) ---------------------------------------
  // The real Tidy runs Apple Intelligence on the iPhone. The page can't, so text
  // a visitor types gets a small stand-in: common typos, capitals, spacing and
  // the closing stop. A selection gets only its words fixed.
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
  const fixWord = (w) => {
    const fix = TYPOS[w.toLowerCase()];
    if (!fix) return w;
    return w[0] !== w[0].toLowerCase() ? fix[0].toUpperCase() + fix.slice(1) : fix;
  };
  function tidyWords(s) {
    return s.replace(/[A-Za-z']+/g, fixWord).replace(/\bi\b/g, 'I');
  }
  // What was said, without the model: the hesitations go, and it's tidied.
  const heardTidied = (s) => tidyText(window.tidyLocal ? tidyLocal.removeFillers(s) : s);
  function tidyText(s) {
    let out = tidyWords(s.replace(/[ \t]+/g, ' ').trim())
      .replace(/\s+([,.!?;:])/g, '$1')
      .replace(/([,.!?;:])(?=[A-Za-z])/g, '$1 ')
      .replace(/(^|[.!?]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase());
    if (/[A-Za-z0-9)]$/.test(out)) out += ASKS.test(out.split(/(?<=[.!?])\s+/).pop()) ? '?' : '.';
    return out;
  }

  // ---- The field ---------------------------------------------------------------------
  // The words are pieces: [text, kind], where kind marks a typo or words that
  // just landed. The caret sits at the end, where you're typing. Text can be
  // selected as in any page (drag, double-click, long-press, ⌘A), and Tidy
  // works on the selection.
  let pieces = [], undo = null;
  // Whether the field holds the visitor's own words yet, or only the show's.
  let theirs = false;
  const plain = (p = pieces) => p.map(([t]) => t).join('');
  const caret = document.createElement('span');
  caret.className = 'caret';
  function render() {
    const words = pieces.map(([t, kind]) => {
      if (!kind) return document.createTextNode(t);
      return Object.assign(document.createElement('span'), { className: kind, textContent: t });
    });
    text.replaceChildren(...words, caret);
    line.classList.remove('sel');
    autoShift();
    suggest();
  }
  function setText(p) { pieces = p; render(); }
  // The selection inside the field, as [start, end] in its text, or null.
  function selection() {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return null;
    // Only the part inside the field counts.
    const r = s.getRangeAt(0).cloneRange(), all = document.createRange();
    all.selectNodeContents(text);
    if (!r.intersectsNode(text)) return null;
    if (r.compareBoundaryPoints(Range.START_TO_START, all) < 0) r.setStart(all.startContainer, all.startOffset);
    if (r.compareBoundaryPoints(Range.END_TO_END, all) > 0) r.setEnd(all.endContainer, all.endOffset);
    const pre = document.createRange();
    pre.selectNodeContents(text);
    pre.setEnd(r.startContainer, r.startOffset);
    const a = pre.toString().length, b = a + r.toString().length;
    return b > a ? [a, b] : null;
  }
  document.addEventListener('selectionchange', () => line.classList.toggle('sel', !!selection()));
  // Selecting in the field takes over from the demo.
  line.addEventListener('pointerdown', () => takeOver());
  function selectAll() {
    const r = document.createRange();
    r.setStartBefore(text.firstChild);
    r.setEndBefore(caret);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  }
  // A swap belongs to the run that started it.
  async function swap(p) {
    const my = ticket;
    if (reduce) return setText(p);
    line.classList.add('out');
    await sleep(200);
    line.classList.remove('out');
    if (my !== ticket) return;
    setText(p);
    await sleep(220);
  }
  // Typing replaces a selection, as it does on the phone; otherwise it adds at
  // the end. `add` is the text to type, or null to delete a character.
  function edit(add) {
    const all = plain(), r = selection();
    if (r) {
      getSelection().removeAllRanges();
      pieces = [[all.slice(0, r[0]) + (add || '') + all.slice(r[1])]];
    } else if (add) {
      pieces.push([add]);
    } else {
      const last = pieces.filter(([t]) => t).pop();
      if (last) last[0] = [...last[0]].slice(0, -1).join('');
    }
    pieces = pieces.filter(([t]) => t).map(([t, k]) => [t, k === 'new' ? '' : k]);
    undo = null;
    theirs = true;
    if (state === 'done') bar('');
    render();
  }
  const type = (s) => edit(s);
  const backspace = () => edit(null);

  // iOS shifts by itself at the start of the field and of a sentence; so do
  // the drawn letters, whose legends are lowercase otherwise.
  const shiftKey = $('.shift');
  let shifted = false, held = false;
  function setShift(on, byHand = false) {
    shifted = on; held = on && byHand;
    shiftKey.classList.toggle('on', on);
    kb.classList.toggle('caps', on);
  }
  function autoShift() { if (!held) setShift(!plain().trim() || /[.!?]\s+$/.test(plain())); }

  // The suggestions: faint, like everything that isn't Tidy's. When the word
  // being typed is a known typo, the middle offers the fix in bold, as iOS does.
  function suggest() {
    const w = state === '' && plain().match(/([A-Za-z']+)$/)?.[1];
    const fix = w && TYPOS[w.toLowerCase()] ? fixWord(w) : '';
    slots[0].textContent = fix ? `“${w}”` : '';
    slots[1].textContent = fix;
    slots[2].textContent = '';
    // A line only between two words, as in the app.
    dividers.forEach((d, i) => d.classList.toggle('on', !!(slots[i].textContent && slots[i + 1].textContent)));
  }

  // ---- The bar ------------------------------------------------------------------------
  // '' (suggestions), 'busy' (the pill says Tidying…), 'done' (Undo, until
  // you type), 'live' (listening), 'writing' (Writing it up…).
  let state = '';
  const bar = (s) => { state = s; kb.dataset.state = s; suggest(); };

  // The voice: Tidy's red squiggle, the one the Mac draws while you dictate,
  // as the app draws it (TopBar.swift's VoiceWave), in points of the drawn
  // keyboard. As listening starts it runs out of the mic key as the key turns,
  // quick to start and long to settle; then it lets go of the key, its end
  // drawing away into the middle, so it is never joined to the stop key, and
  // it settles there, faded out at both ends. Each sound starts in its middle
  // and runs out to the ends in about a second, so the line is the last
  // second of the voice, and flat when nobody speaks. As listening stops it
  // flattens and fades where it is. With reduced motion it shows in its
  // place, fades in and out (iphone.css), and nothing travels: the whole line
  // swells at once.
  const wave = (() => {
    const cv = $('.wave'), ctx = cv.getContext('2d');
    // Points and seconds, as in the app. The canvas reaches the key's edge;
    // settled, the line stops CLEAR short of it.
    const LAMBDA = 18, SPEED = 150, CLEAR = 29;
    const WAIT = 0.1, RUN_OUT = 0.6, LET_GO_AT = 0.45, LET_GO = 0.55, FADE_OUT = 0.35;
    let raf = 0, last = 0, travelled = 0, colour = '';
    // How far the line swelled lately, newest first, with how far from the
    // middle each has travelled.
    let trail = [];
    // When it began running out of the key (null once it has settled), and
    // when it began fading, with where it was then.
    let launched = null, leaving = null;
    const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
    const now = () => performance.now() / 1000;
    const scale = () => kb.getBoundingClientRect().width / 402 || 1;
    // How far the line swells, 0 to 1, from how loud each moment is:
    // up with every syllable, down in the gap after it. The app's own scale
    // (VoiceSwell.swift): its top follows how loud the speaker is, its bottom
    // stays above the sound of the room.
    const swell = (() => {
      // How loud this voice's syllables are, and the room, in decibels:
      // guesses until they're heard, and kept from note to note.
      let voice = -26, room = -52;
      // The latest moment, and the loudest since the line was last drawn.
      let latest = 0, peak = 0;
      return {
        level: 0,
        hear(db, seconds) {
          const heard = Math.min(0, Math.max(-70, db));
          // The room is the quietest sound lately: gaps between words reach it.
          room = Math.min(-40, heard < room ? Math.max(-56, heard) : room + 3 * seconds);
          const floor = room + 8;
          if (heard > voice) voice += (heard - voice) * Math.min(1, seconds / 0.03);
          // Quiet speech brings the scale all the way down to it, and a pause
          // only part of the way, ready for whatever comes next.
          else voice = Math.max(Math.min(voice, heard > Math.max(floor, -42) ? -38 : -28), voice - 13 * seconds);
          // A quiet voice gets most of the height, and a loud one all of it.
          const top = -24 + (voice + 24) * 0.75 + 1, bottom = Math.max(floor, top - 18);
          latest = Math.pow(Math.min(1, Math.max(0, (heard - bottom) / Math.max(8, top - bottom))), 1.4);
          peak = Math.max(peak, latest);
        },
        // There within a frame or two of a sound, and most of the way down
        // again in 80 ms.
        advance(seconds) {
          const target = peak;
          peak = latest;
          this.level += (target - this.level) * (1 - Math.exp(-seconds / (target > this.level ? 0.012 : 0.04)));
        },
        settle() { this.level = latest = peak = 0; },
      };
    })();
    // Where the line's middle settles, even while it runs out of the key.
    const middle = (W) => Math.max(0, W - CLEAR) / 2;
    // What the line swelled to moves out, and its middle is the voice now.
    function travel(step, W) {
      travelled += step;
      for (const s of trail) s.out += step;
      trail.unshift({ out: 0, level: swell.level });
      while (trail.length > 2 && trail[trail.length - 2].out > W - middle(W)) trail.pop();
    }
    // How far the line swells at each point out from its middle, as far as
    // the mic key.
    function spread(W) {
      const reach = Math.floor(W - middle(W));
      if (reduce || !trail.length) return Array(reach + 2).fill(swell.level);
      const sharp = [];
      let near = trail[0], next = 1;
      for (let out = 0; out <= reach + 1; out++) {
        while (next < trail.length && trail[next].out < out) near = trail[next++];
        const far = trail[next];
        // Beyond the first sound of the note, nothing yet.
        sharp.push(!far ? 0 : near.level + (far.level - near.level) * (far.out > near.out ? (out - near.out) / (far.out - near.out) : 0));
      }
      // Each sound's edge is rounded off over half a ripple, or a sudden one
      // would put a corner in the line. Less so near the middle, where that
      // would hold the sound back.
      return sharp.map((_, out) => {
        const round = Math.min(4, out >> 1);
        let sum = 0;
        for (let i = out - round; i <= out + round; i++) sum += sharp[Math.min(Math.abs(i), sharp.length - 1)];
        return sum / (2 * round + 1);
      });
    }
    // How far the line is from flat at x. It swells most in its middle and
    // lies flat at its ends.
    function rise(x, s, swells, W) {
      const taper = Math.sqrt(Math.max(0, Math.sin((Math.PI * (x - s.from)) / (s.to - s.from))));
      const out = Math.abs(x - middle(W)), whole = Math.floor(out);
      const v = swells[whole] + (swells[whole + 1] - swells[whole]) * (out - whole);
      // Rounded in the middle, where the two halves meet.
      const ripple = Math.sqrt(out * out + 36) - travelled;
      return (0.4 + 7.6 * v + s.lift) * taper * s.height * Math.sin((ripple / LAMBDA) * 2 * Math.PI);
    }
    // Where the line is: its ends, how far in from each it fades, how much it
    // swells beyond the voice, and how much of it is left as it goes.
    function shape(t, W) {
      const rest = Math.max(0, W - CLEAR), soft = rest * 0.2;
      const s = { from: 0, to: rest, fadeFrom: soft, fadeTo: soft, lift: 0, height: 1, opacity: 1 };
      if (leaving && !reduce) {
        // Flattening and fading together, where it was.
        const k = 1 - smooth((t - leaving.t0) / FADE_OUT);
        return { ...leaving.shape, height: leaving.shape.height * k, opacity: leaving.shape.opacity * k };
      }
      if (launched == null || reduce) return s;
      const since = t - launched;
      if (since <= 0) return { ...s, from: W, to: W, opacity: 0 };
      // Out of the key, its far end fading as it runs.
      s.from = W * Math.pow(1 - Math.min(1, since / RUN_OUT), 3);
      // Letting go: the end at the key draws away into the middle, fading
      // more as it goes, and the swell it came out with settles.
      const go = smooth((since - LET_GO_AT) / LET_GO);
      s.to = W + (rest - W) * go;
      s.fadeTo = soft * go;
      s.lift = 2.5 * (1 - go);
      return s;
    }
    function done() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      raf = 0;
      launched = leaving = null;
    }
    function frame(ms) {
      const t = ms / 1000;
      const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      // From here on, in points of the drawn keyboard.
      const p = scale(), W = r.width / p, H = r.height / p;
      const dt = last ? Math.min(0.1, t - last) : 1 / 60;
      last = t;
      // iphone.css fades it out with reduced motion; once it has, it goes.
      if (leaving && t - leaving.t0 >= (reduce ? 0.25 : FADE_OUT)) return done();
      if (launched != null && t - launched >= Math.max(RUN_OUT, LET_GO_AT + LET_GO)) launched = null;
      swell.advance(dt);
      if (!reduce) travel(SPEED * dt, W);
      const s = shape(t, W);
      ctx.setTransform(dpr * p, 0, 0, dpr * p, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const length = Math.max(0, s.to - s.from);
      if (length > 0.5 && s.opacity > 0) {
        const swells = spread(W);
        ctx.beginPath();
        for (let x = s.from; ; x = Math.min(s.to, x + 1)) {
          const y = H / 2 + rise(x, s, swells, W);
          x === s.from ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          if (x >= s.to) break;
        }
        ctx.globalAlpha = reduce ? 1 : s.opacity;
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.globalAlpha = 1;
        // Each end fades out over its own distance; on a line too short for
        // both, they share it.
        let ff = s.fadeFrom, ft = s.fadeTo;
        if (ff + ft > length) { const k = length / (ff + ft); ff *= k; ft *= k; }
        const fade = ctx.createLinearGradient(s.from, 0, s.to, 0);
        fade.addColorStop(0, 'rgba(0,0,0,0)');
        fade.addColorStop(Math.min(1, ff / length), '#000');
        fade.addColorStop(Math.max(0, 1 - ft / length), '#000');
        fade.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
      }
      raf = requestAnimationFrame(frame);
    }
    return {
      // Runs out of the key, once the Tidy key and the words are on their
      // way. Coming back while it was fading, it carries on from there.
      start() {
        if (!raf) {
          travelled = last = 0;
          trail = [];
          swell.settle();
          launched = reduce ? null : now() + WAIT;
        }
        leaving = null;
        colour = css('--accent', '#c4453a');
        if (!raf) raf = requestAnimationFrame(frame);
      },
      // A moment of the voice: how loud, in decibels, and how long it lasted.
      hear: swell.hear,
      // Flattens and fades where it is.
      stop() {
        if (!raf || leaving) return;
        const t = now();
        leaving = { t0: t, shape: shape(t, cv.getBoundingClientRect().width / scale()) };
      },
    };
  })();

  // The mic key turns once in place, as in the app: clockwise into listening,
  // back the other way out of it; slow to start, quick through the middle,
  // long to settle (iphone.css). With reduced motion its faces crossfade
  // instead.
  function turn(way) {
    if (reduce) return;
    mic.classList.remove('turn', 'back');
    void mic.offsetWidth;
    mic.classList.add(way);
  }
  mic.addEventListener('animationend', (e) => { if (e.animationName === 'turn' || e.animationName === 'turn-back') mic.classList.remove('turn', 'back'); });

  // ---- What the keys do --------------------------------------------------------------
  let ticket = 0;
  let autoplay = !reduce;
  const takeOver = () => {
    if (autoplay) root.dispatchEvent(new CustomEvent('tidy:takeover', { bubbles: true }));
    autoplay = false;
    window.tidyLocal?.prepare();
  };
  // Whether this browser can really listen, on the device.
  let canListen = false;
  window.tidyLocal?.canListen().then((v) => { canListen = v; });

  // Tidy: the selection, or with nothing selected everything in the field.
  // The visitor's own words (`real`) go to the model in their browser, where
  // there is one; the show, and a browser without one, get the stand-in.
  async function tidy({ real = false } = {}) {
    const my = ++ticket;
    const all = plain(), r = selection();
    const [a, b] = r || [0, all.length];
    const target = all.slice(a, b);
    if (!target.trim()) return;
    const before = pieces.map((p) => [...p]);
    if (real) theirs = true;
    bar('busy');
    const t0 = performance.now();
    const model = real && window.tidyLocal ? await tidyLocal.tidy(target.trim(), 'tidy', { before: all.slice(0, a), after: all.slice(b) }) : null;
    await sleep(Math.max(0, (model == null ? 1500 : 600) - (performance.now() - t0)));
    if (my !== ticket) return;
    // Whole sentences to the end get the full stand-in; a piece of one, its words.
    const whole = !all.slice(0, a).trim() || /[.!?\n]\s*$/.test(all.slice(0, a));
    const toEnd = whole && !all.slice(b).trim(), lead = target.match(/^\s*/)[0];
    const fixed = model != null ? lead + model + (toEnd ? '' : target.match(/\s*$/)[0])
      : target.trim() === plain(DEMO.before).trim() ? DEMO.after
      : toEnd ? lead + tidyText(target) : tidyWords(target);
    await swap([[all.slice(0, a)], [fixed], [all.slice(b)]].filter(([t]) => t));
    if (my !== ticket) return;
    undo = before;
    bar('done');
  }

  // Dictation: press to start; press again, it's written up, and the words
  // land where you're typing. The visitor's own press (`real`) listens to
  // their microphone, where the browser hears it on the device: the line
  // swells with their voice from the moment the speech model is hearing it.
  // Without a microphone (or their yes), the key turns back. The show's voice
  // is made up.
  let rec = null;
  async function listen({ real = false } = {}) {
    const my = ++ticket;
    getSelection().removeAllRanges();
    // The key starts turning before the bar changes, so its faces never fade
    // on their own (iphone.css).
    turn('turn');
    bar('live');
    wave.start();
    if (real) {
      const r = rec = tidyLocal.listen({ onLevel: (v, db, seconds) => { if (my === ticket) wave.hear(db, seconds); } });
      if (!(await r.started)) {
        if (my === ticket && rec === r) { rec = null; turn('back'); wave.stop(); bar(''); }
        return;
      }
      // The speech model stopping by itself finishes the note.
      r.done.then(() => { if (my === ticket && rec === r && state === 'live') finish(); });
      return;
    }
    // A voice, in a quiet room: a few words, a pause, a few more. Each
    // syllable is about 10 dB louder than the gap after it, as in speech.
    const going = () => state === 'live' && my === ticket;
    const sound = async (db, ms) => {
      for (let t0 = performance.now(), t = t0; going() && t - t0 < ms;) {
        await sleep(20);
        const now = performance.now();
        wave.hear(db, (now - t) / 1000);
        t = now;
      }
    };
    await sound(-54, 300);
    while (going()) {
      for (let n = 3 + Math.floor(Math.random() * 4); n > 0 && going(); n--) {
        const loud = -20 - Math.random() * 9;
        await sound(loud, 130 + Math.random() * 90);
        await sound(loud - 10, 80 + Math.random() * 40);
      }
      await sound(-54, 250 + Math.random() * 350);
    }
  }
  async function finish() {
    const my = ++ticket;
    turn('back');
    wave.stop();
    bar('writing');
    const r = rec;
    rec = null;
    let said = DEMO.said;
    if (r) {
      // What was heard, written up by the model, while the arc spins round the key.
      const t0 = performance.now(), heard = await r.stop();
      said = heard && ((await tidyLocal.tidy(heard, 'dictation')) ?? heardTidied(heard));
      await sleep(Math.max(0, 1000 - (performance.now() - t0)));
    } else {
      await sleep(1400);
    }
    if (my !== ticket) return;
    bar('');
    if (!said) return;
    // The visitor's first words replace what the show left in the field.
    if (r && !theirs) pieces = [];
    if (r) theirs = true;
    const sep = plain() && !/\s$/.test(plain()) ? ' ' : '';
    pieces = pieces.filter(([t]) => t).map(([t, k]) => [t, k === 'new' ? '' : k]);
    pieces.push([sep + said, 'new']);
    undo = null;
    render();
  }
  function stopAll() {
    ++ticket;
    rec?.cancel();
    rec = null;
    wave.stop();
    bar('');
  }

  // A tap, as the demo makes it: the key goes down and comes back up.
  async function tap(el, ms = 170) {
    el.classList.add('down');
    await sleep(ms);
    el.classList.remove('down');
  }

  // The visitor's presses: real where the browser can do it on the device.
  const onPill = () => { if (state !== 'live' && state !== 'writing') tidy({ real: true }); };
  const onMic = () => (state === 'live' ? finish() : state === 'writing' ? null : (stopAll(), listen({ real: canListen })));
  function onUndo() {
    if (!undo || state !== 'done') return;
    ++ticket;
    setText(undo);
    undo = null;
    bar('');
  }

  // ---- Pressing ---------------------------------------------------------------------
  // Keys act on the press, and keep the selection: a touch on the drawing
  // never clears it or scrolls the page.
  kb.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  kb.addEventListener('mousedown', (e) => e.preventDefault());
  function bind(el, fn, sink = true) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      takeOver();
      if (sink) el.classList.add('down');
      fn();
    });
    const up = () => el.classList.remove('down');
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
    // Keyboard users: Enter or Space on the focused button.
    el.addEventListener('click', (e) => { if (e.detail === 0) { takeOver(); fn(); } });
  }
  bind(pill, onPill);
  bind(mic, onMic);
  bind(undoKey, onUndo, false);

  // The drawn keys type.
  function keyPress(code, ch) {
    if (state === 'live' || state === 'writing') return;
    if (code === 'ShiftLeft') return setShift(!shifted, true);
    if (state === 'busy') { ++ticket; bar(''); }
    if (code === 'Backspace') return backspace();
    if (code === 'Enter') return type('\n');
    if (code === 'Space') return type(' ');
    if (code === 'Digits') return;
    if (ch) { const was = shifted; held = false; type(was ? ch.toUpperCase() : ch.toLowerCase()); }
  }
  $$('.k').forEach((k) => {
    k.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      takeOver();
      k.classList.add('down');
      keyPress(k.dataset.code, k.textContent.trim().length === 1 ? k.textContent.trim() : '');
    });
    const up = () => k.classList.remove('down');
    k.addEventListener('pointerup', up);
    k.addEventListener('pointerleave', up);
    k.addEventListener('pointercancel', up);
  });

  // The visitor's own keyboard types too, and its keys go down on the drawing.
  const drawn = (code) => $(`.k[data-code="${code === 'ShiftRight' ? 'ShiftLeft' : code}"]`);
  addEventListener('keydown', (e) => {
    if (root.dataset.keys === 'off') return;
    if (e.target.closest?.('a, button') && (e.key === 'Enter' || e.key === ' ')) return;
    if (e.metaKey && e.code === 'KeyA') { e.preventDefault(); takeOver(); if (plain()) selectAll(); return; }
    if (e.metaKey && e.code === 'KeyZ') { e.preventDefault(); takeOver(); onUndo(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = drawn(e.code);
    const typing = e.key.length === 1 || e.code === 'Backspace' || e.code === 'Enter';
    if (!k && !typing) return;
    e.preventDefault();
    takeOver();
    if (k && !k.classList.contains('down')) { k.classList.add('down'); }
    if (state === 'live' || state === 'writing' || e.code.startsWith('Shift')) return;
    if (state === 'busy') { ++ticket; bar(''); }
    held = false;
    if (e.code === 'Backspace') backspace();
    else if (e.code === 'Enter') type('\n');
    else if (e.key.length === 1) type(e.key);
  });
  addEventListener('keyup', (e) => drawn(e.code)?.classList.remove('down'));
  addEventListener('blur', () => $$('.k.down').forEach((k) => k.classList.remove('down')));

  // ---- Left alone, it plays ------------------------------------------------------------
  // Tidy, with nothing selected: the whole field.
  async function playTidy() {
    bar('');
    setText(DEMO.before.map((p) => [...p]));
    await sleep(1900);
    if (!autoplay) return;
    tap(pill);
    await tidy();
  }
  // The mic: tap once to talk, again to finish.
  async function playMic() {
    bar('');
    await swap([]);
    await sleep(1100);
    if (!autoplay) return;
    tap(mic);
    listen();
    await sleep(3200);
    if (!autoplay) return;
    tap(mic);
    await finish();
  }
  async function loop() {
    while (autoplay) {
      await playTidy();
      await sleep(2800);
      if (!autoplay) return;
      await playMic();
      await sleep(3400);
    }
  }
  // The home page (home.js) stops it when the visitor plays the Mac's keyboard.
  root.tidy = {
    async play(trick) { if (autoplay) await (trick === 'speak' ? playMic() : playTidy()); },
    stop() { autoplay = false; stopAll(); },
    get idle() { return autoplay; },
  };

  bar('');
  setText(DEMO.before.map((p) => [...p]));
  if (autoplay && !root.hasAttribute('data-driven')) setTimeout(loop, 700);
})();
