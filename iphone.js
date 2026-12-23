/* Tidy for iPhone: the keyboard, drawn, showing itself.
 *
 * A text field over the iPhone keyboard, as the app draws it, with nothing for
 * the visitor to press. Each .phone does one thing, its data-show, whenever
 * show.js asks it to:
 *   tidy   The Tidy key is tapped with nothing selected, so it tidies the
 *          whole field: it says "Tidying…" while it works, easing wider to
 *          fit, then eases back to "Tidy", and Undo shows beside the mic.
 *   speak  The mic is tapped, and while it listens the bar is only about
 *          that: the Tidy key steps aside, the mic turns once in place and
 *          comes round as a stop, and Tidy's red squiggle runs out of the key,
 *          lets go of it and settles in the middle of the bar, faded at both
 *          ends. Each sound of the voice enters at its right and travels left
 *          (voice.js); with nobody speaking it lies flat. Tapped again, the key
 *          turns back as the line flattens and fades where it is, and a short
 *          arc runs round the key's edge while the bar says "Writing it up…";
 *          then the words land and the Tidy key comes back.
 * Each hangs show.play() on its box, which plays the thing once from the start
 * and resolves when it has landed.
 */
(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  // A wait that counts only the time its section isn't held: show.js holds it
  // while the pointer is on it or focus is in it, so nothing changes under
  // the visitor's eye. (mac.js has the same.)
  const sleeper = (root) => {
    const section = root.closest('.use');
    return (ms) => new Promise((done) => {
      let left = ms, at = performance.now();
      (function tick() {
        const now = performance.now();
        if (!section?.hasAttribute('data-held')) left -= now - at;
        at = now;
        if (left <= 0) done(); else setTimeout(tick, Math.min(left, 50));
      })();
    });
  };

  // The Mac's sentences (mac.js), so the two tell one story. Tidied, the
  // letters Tidy changed are marked, to show red a moment.
  const DEMO = {
    before: [['Thanks, Ill send the slides '], ['tomorow', 'err'], [' morning.']],
    after: [['Thanks, I'], ['\u2019', 'fixed'], ['ll send the slides tomor'], ['r', 'fixed'], ['ow morning.']],
    said: 'I think we should move the launch to Thursday.',
  };
  const tidied = (lit) => DEMO.after.map(([t, kind]) => [t, kind && lit ? 'fixed now' : kind]);

  function phoneShow(root) {
    const sleep = sleeper(root);
    const $ = (s) => root.querySelector(s);
    const kb = $('.kb'), line = $('.line'), text = $('.line .text');
    const mic = $('.mic');
    const trick = root.dataset.show;

    // ---- The field ---------------------------------------------------------------------
    // The words are pieces: [text, kind], where kind marks a typo or words that
    // just landed. The caret sits at the end, where you're typing.
    let pieces = [];
    const plain = (p = pieces) => p.map(([t]) => t).join('');
    const caret = document.createElement('span');
    caret.className = 'caret';
    function render() {
      const words = pieces.map(([t, kind]) => {
        if (!kind) return document.createTextNode(t);
        return Object.assign(document.createElement('span'), { className: kind, textContent: t });
      });
      text.replaceChildren(...words, caret);
      autoShift();
    }
    function setText(p) { pieces = p; render(); }
    async function swap(p) {
      if (reduce) return setText(p);
      line.classList.add('out');
      await sleep(200);
      line.classList.remove('out');
      setText(p);
      await sleep(220);
    }

    // iOS shifts by itself at the start of the field and of a sentence; so do
    // the drawn letters, whose legends are lowercase otherwise.
    const shiftKey = $('.shift');
    function autoShift() {
      const on = !plain().trim() || /[.!?]\s+$/.test(plain());
      shiftKey.classList.toggle('on', on);
      kb.classList.toggle('caps', on);
    }

    // ---- The bar ------------------------------------------------------------------------
    // '' (suggestions), 'busy' (the pill says Tidying…), 'done' (Undo), 'live'
    // (listening), 'writing' (Writing it up…).
    let state = '';
    const bar = (s) => { state = s; kb.dataset.state = s; };

    // The voice: Tidy's red squiggle, the one the Mac draws while you dictate,
    // a little larger for the bar, in points of the drawn keyboard. As listening
    // starts it runs out of the mic key as the key turns, quick to start and
    // long to settle; then it lets go of the key, its end drawing away into the
    // middle, so it is never joined to the stop key, and it settles there, faded
    // out at both ends. Each sound enters at its right, on the mic's side, and
    // travels left (voice.js), so the line is the last second or so of the
    // voice, and flat when nobody speaks. As listening stops it
    // flattens and fades where it is. With reduced motion it shows in its
    // place, fades in and out (iphone.css), and nothing travels: the whole line
    // swells at once.
    const wave = (() => {
      const cv = $('.wave'), ctx = cv.getContext('2d');
      // Points and seconds, as in the app. The canvas reaches the key's edge;
      // settled, the line stops CLEAR short of it, and SOFT is how much of it
      // each end's fade takes.
      const CLEAR = 29, SOFT = 0.2;
      const WAIT = 0.1, RUN_OUT = 0.6, LET_GO_AT = 0.45, LET_GO = 0.55, FADE_OUT = 0.35;
      let raf = 0, last = 0, colour = '';
      // The voice, on the line as it settles: made the first time it's drawn,
      // since it's as long as the bar leaves it.
      let voice = null;
      // When it began running out of the key (null once it has settled), and
      // when it began fading, with where it was then.
      let launched = null, leaving = null;
      const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
      const now = () => performance.now() / 1000;
      const scale = () => kb.getBoundingClientRect().width / 402 || 1;
      const width = () => cv.getBoundingClientRect().width / scale();
      // How far the line is from flat at x. It swells most in its middle and
      // lies flat at its ends. Out by the key, as it lets go, it's the voice now.
      function rise(x, s, swells, W) {
        const taper = Math.sqrt(Math.max(0, Math.sin((Math.PI * (x - s.from)) / (s.to - s.from))));
        const along = W - CLEAR - x, at = Math.min(swells.length - 1, Math.max(0, along)), whole = Math.floor(at);
        const v = swells[whole] + ((swells[whole + 1] ?? swells[whole]) - swells[whole]) * (at - whole);
        return (0.4 + 7.6 * v + s.lift) * taper * s.height * voice.ripple(along);
      }
      // Where the line is: its ends, how far in from each it fades, how much it
      // swells beyond the voice, and how much of it is left as it goes.
      function shape(t, W) {
        const rest = Math.max(0, W - CLEAR), soft = rest * SOFT;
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
        voice.advance(dt);
        const s = shape(t, W);
        ctx.setTransform(dpr * p, 0, 0, dpr * p, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const length = Math.max(0, s.to - s.from);
        if (length > 0.5 && s.opacity > 0) {
          const swells = reduce ? [voice.level] : voice.swells();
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
            last = 0;
            const rest = Math.max(1, Math.ceil(width() - CLEAR));
            voice ??= tidyVoice({ length: rest, entry: Math.round(rest * SOFT), speed: 150, wavelength: 18, room: -52, clear: 8, fall: 0.04, still: reduce });
            voice.settle();
            launched = reduce ? null : now() + WAIT;
          }
          leaving = null;
          colour = css('--accent', '#c4453a');
          if (!raf) raf = requestAnimationFrame(frame);
        },
        // A moment of the voice: how loud, in decibels, and how long it lasted.
        hear(db, seconds) { voice?.hear(db, seconds); },
        // Flattens and fades where it is.
        stop() {
          if (!raf || leaving) return;
          const t = now();
          leaving = { t0: t, shape: shape(t, width()) };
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
    // A tap, as the demo makes it: the key goes down and comes back up.
    async function tap(el, ms = 170) {
      el.classList.add('down');
      await sleep(ms);
      el.classList.remove('down');
    }

    // Tidy, with nothing selected: the whole field. A beat of the message as
    // it was typed, then the tidied one, its new letters red a moment.
    async function tidy() {
      bar('');
      await swap(DEMO.before);
      await sleep(reduce ? 900 : 550);
      tap($('.pill'));
      bar('busy');
      await sleep(950);
      await swap(tidied(true));
      bar('done');
      await sleep(1600);
      pieces = tidied(false);
      text.querySelectorAll('.now').forEach((el) => el.classList.remove('now'));
    }

    // The mic: tap once to talk, again to finish. A voice, in a quiet room: a
    // few words, a pause, a few more. Each syllable is about 10 dB louder than
    // the gap after it, as in speech.
    async function speak() {
      bar('');
      await swap([]);
      await sleep(1100);
      tap(mic);
      turn('turn');
      bar('live');
      wave.start();
      // The voice's own clock: a held section stops it, so it says no less.
      let said = 0;
      const sound = async (db, ms) => {
        for (let t = performance.now(), end = said + ms; said < end;) {
          await sleep(20);
          const now = performance.now(), dt = Math.min(now - t, 50);
          wave.hear(db, dt / 1000);
          said += dt;
          t = now;
        }
      };
      await sound(-54, 300);
      while (said < 3500) {
        for (let n = 3 + Math.floor(Math.random() * 4); n > 0 && said < 3500; n--) {
          const loud = -20 - Math.random() * 9;
          await sound(loud, 130 + Math.random() * 90);
          await sound(loud - 10, 80 + Math.random() * 40);
        }
        await sound(-54, 250 + Math.random() * 350);
      }
      tap(mic);
      turn('back');
      wave.stop();
      bar('writing');
      await sleep(1400);
      bar('');
      setText([[DEMO.said, 'new']]);
    }

    // Before it first plays: the message, tidied, or an empty field.
    bar('');
    setText(trick === 'speak' ? [] : tidied(false));
    let playing = null;
    root.show = { play: () => (playing ??= (trick === 'speak' ? speak() : tidy()).finally(() => { playing = null; })) };
  }

  document.querySelectorAll('.phone[data-show]').forEach(phoneShow);
})();
