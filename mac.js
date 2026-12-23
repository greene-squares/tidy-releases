/* Tidy for Mac, showing itself: an app's window over the corner of the
 * keyboard, and the app's pill between them (mac.css draws them).
 *
 * Nothing waits for the visitor. Each .mac does one thing, its data-show,
 * whenever show.js asks it to:
 *   tidy   A beat of the message as it was typed, with a slip or two. It's
 *          selected and fn is tapped. The pill says "Tidying", each slip
 *          straightens, its new letters red for a moment, and the tidied line
 *          stays. It starts tidied, so that is what's on screen most.
 *   speak  fn is held. The pill says "Listening", its squiggle moving with the
 *          voice, and the note comes in word by word, grey, ums and likes
 *          included. fn comes up: the fillers are struck out and fall away,
 *          and the note lands tidied.
 * Each hangs show.play() on its box, which plays the thing once from the
 * start and resolves when it has landed. While show.js holds the section (the
 * pointer on it, or focus in it), time stands still for it.
 */
(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A wait that counts only the time its section isn't held: show.js holds it
  // while the pointer is on it or focus is in it, so nothing changes under
  // the visitor's eye.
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

  // The line to fix, as it was typed: each piece is [words, kind]. A
  // misspelling has the squiggle (err); "Ill" is a word, so it has none, but
  // Tidy fixes it all the same (fix). The iPhone's keyboard tidies the same
  // line (iphone.js), so the two tell one story.
  const SAMPLE = [['Thanks, '], ['Ill', 'fix'], [' send the slides '], ['tomorow', 'err'], [' morning.']];
  const FIXES = { Ill: 'I\u2019ll', tomorow: 'tomorrow' };
  const SAMPLE_FIXED = 'Thanks, I\u2019ll send the slides tomorrow morning.';
  // A slip, put right: what the right word shares with the wrong one, and the
  // letters Tidy changed, red for now (fixed now).
  function mended(wrong, right) {
    let a = 0, b = 0;
    while (a < wrong.length && wrong[a] === right[a]) a++;
    while (b < wrong.length - a && b < right.length - a && wrong.at(-1 - b) === right.at(-1 - b)) b++;
    return [[right.slice(0, a)], [right.slice(a, right.length - b), 'fixed now'], [right.slice(right.length - b)]];
  }
  // The voice note, as it's said: [words, is it a filler]. It lands as the
  // same line the iPhone's keyboard writes (iphone.js, DEMO.said).
  const NOTE = [['so', 1], ['um', 1], ['I'], ['think'], ['we'], ['should'], ['like', 1], ['move'], ['the'], ['launch'], ['to'],
    ['you know', 1], ['Thursday']];
  const NOTE_TIDIED = 'I think we should move the launch to Thursday.';

  // ---- The pill --------------------------------------------------------------------
  // As the app draws it (HUD.swift), in points. Under the words runs a line:
  // a squiggle moving left while Tidy works, and while it listens, the voice,
  // each sound entering at the right and travelling left (voice.js). The line
  // runs PAST the words at each end, out of sight. In every state the pill is
  // as tall, and it only changes width, from its middle.
  function pillOf(root) {
    const box = root.querySelector('.hud'), pill = box.querySelector('.pill'), title = box.querySelector('.title');
    const svg = box.querySelector('svg'), path = box.querySelector('path');
    const PAST = 12, MIDDLE = 5;
    const voice = tidyVoice({ length: 84, entry: 20, speed: 75, wavelength: 13, waits: true, still: reduce });
    let on = false, listening = false, raf = 0, last = 0, heard = 0, w = 0;
    function squiggle(now) {
      const shift = reduce ? 0 : (now / 300) * 16;
      return (x) => -2.4 * Math.sin(((x + shift) / 16) * 2 * Math.PI);
    }
    function spoken(now) {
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
    return {
      show(t, { listen = false } = {}) {
        title.textContent = t;
        if (listen) { voice.settle(); last = 0; }
        listening = listen;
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
        if (!raf) raf = requestAnimationFrame(frame);
      },
      hear(db, seconds) { heard = performance.now(); voice.hear(db, seconds); },
      hide() { on = false; box.classList.remove('on'); },
    };
  }

  function macShow(root) {
    const sleep = sleeper(root);
    const line = root.querySelector('.line'), text = line.querySelector('.text');
    const fn = root.querySelector('.k[data-code="Fn"]');
    const hud = pillOf(root);
    const trick = root.dataset.show;

    // The field's words, as pieces [words, kind], in one highlight so a
    // selection is drawn as macOS draws it.
    function set(pieces) {
      line.classList.remove('sel');
      const hl = document.createElement('span');
      hl.className = 'hl';
      hl.append(...pieces.map(([t, kind]) => (kind ? Object.assign(document.createElement('span'), { className: kind, textContent: t }) : document.createTextNode(t))));
      text.replaceChildren(hl);
    }
    async function swap(pieces) {
      if (reduce) return set(pieces);
      line.classList.add('out');
      await sleep(200);
      line.classList.remove('out');
      set(pieces);
      await sleep(220);
    }

    // fn, tapped: down and straight back up.
    async function tap() {
      fn.classList.add('down');
      await sleep(170);
      fn.classList.remove('down');
    }

    // A beat of the message as it was typed; it's selected, fn is tapped, and
    // the slips straighten, their new letters red a moment before they settle.
    async function tidy() {
      await swap(SAMPLE);
      await sleep(reduce ? 900 : 550);
      line.classList.add('sel');
      await sleep(400);
      await tap();
      hud.show('Tidying');
      await sleep(360);
      line.classList.remove('sel');
      for (const el of line.querySelectorAll('.err, .fix')) {
        el.classList.add('mend');
        await sleep(reduce ? 0 : 140);
        const wrong = el.textContent;
        el.className = '';
        el.replaceChildren(...mended(wrong, FIXES[wrong] ?? wrong).map(([t, kind]) =>
          (kind ? Object.assign(document.createElement('span'), { className: kind, textContent: t }) : document.createTextNode(t))));
        await sleep(reduce ? 0 : 200);
      }
      hud.hide();
      await sleep(1600);
      line.querySelectorAll('.now').forEach((el) => el.classList.remove('now'));
    }

    // fn is held, and the note is said. Each word is one sound, about 10 dB
    // louder than the gap after it, in a quiet room: a brisk talker, about
    // four seconds for the note. "Listening" goes up once the hold is a hold,
    // a quarter of a second in, as in the app.
    async function speak() {
      set([]);
      await sleep(900);
      fn.classList.add('down');
      await sleep(250);
      const heard = [];
      const show = (struck) => set(heard.flatMap(([w, filler], i) => [...(i ? [[' ']] : []), [w, filler && struck ? 'filler' : 'heard']]));
      hud.show('Listening', { listen: true });
      let next = performance.now() + 380, then = next - 380, loud = -54, until = 0;
      const end = () => heard.length === NOTE.length && performance.now() > next + 700;
      while (!end()) {
        const now = performance.now();
        if (heard.length < NOTE.length && now >= next) {
          heard.push(NOTE[heard.length]);
          show(false);
          next = now + 150 + Math.random() * 90;
          loud = -20 - Math.random() * 9;
          until = now + 90 + Math.random() * 60;
        }
        hud.hear(now < until ? loud : heard.length && now < next ? loud - 10 : -54, Math.min(now - then, 50) / 1000);
        then = now;
        await sleep(20);
      }
      fn.classList.remove('down');
      hud.hide();
      show(true);
      await sleep(reduce ? 300 : 750);
      await swap([[NOTE_TIDIED]]);
    }

    // Before it first plays: the message, tidied, or an empty note.
    set(trick === 'speak' ? [] : [[SAMPLE_FIXED]]);
    let playing = null;
    root.show = { play: () => (playing ??= (trick === 'speak' ? speak() : tidy()).finally(() => { playing = null; })) };
  }

  document.querySelectorAll('.mac[data-show]').forEach(macShow);
})();
