/* Tidy's home page: its uses, each shown working, with nothing to press.
 *
 * Each section that shows something (Tidy, Dictation) plays its Mac and then
 * its iPhone, in turn, over and over, while it's on screen; off screen it
 * finishes what it's doing and waits. mac.js and iphone.js draw the two, and
 * each hangs show.play() on its box. Wider than a phone the two share one
 * place, and the section's data-turn says which is in it (home.css): before
 * each turn it's set, and the changeover has time to finish. Come by the
 * iPhone's link (#iphone), and that section starts with the iPhone.
 *
 * A section is held, and stands still, while the pointer moves over its
 * drawings or focus is in it, so what's on screen stays put for as long as
 * the visitor is reading it; it carries on once they move on. Nothing shows
 * that it's held. mac.js and iphone.js read the hold (data-held) in their
 * own waits, so a demo stops where it is, not only between turns.
 */
(() => {
  'use strict';

  // A wait that counts only the time the section isn't held (as mac.js's).
  const wait = (section, ms) => new Promise((done) => {
    let left = ms, at = performance.now();
    (function tick() {
      const now = performance.now();
      if (!section.hasAttribute('data-held')) left -= now - at;
      at = now;
      if (left <= 0) done(); else setTimeout(tick, Math.min(left, 50));
    })();
  });

  const sharing = matchMedia('(min-width: 601px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  for (const section of document.querySelectorAll('.use[data-show]')) {
    const turns = [section.querySelector('.mac'), section.querySelector('.phone')].filter((el) => el?.show);
    const name = (el) => (el.classList.contains('phone') ? 'phone' : 'mac');
    let first = turns.findIndex((el) => el.id && location.hash === '#' + el.id);
    if (first < 0) first = 0;
    section.dataset.turn = name(turns[first]);

    // Held by a pointer that moves over the drawings (not one the page
    // scrolls under), or by focus anywhere in the section.
    const why = new Set();
    const hold = (reason, on) => {
      if (on) why.add(reason); else why.delete(reason);
      section.toggleAttribute('data-held', why.size > 0);
    };
    const pair = section.querySelector('.pair') ?? section;
    pair.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && (e.movementX || e.movementY)) hold('pointer', true); });
    pair.addEventListener('pointerleave', () => hold('pointer', false));
    section.addEventListener('focusin', () => hold('focus', true));
    section.addEventListener('focusout', (e) => { if (!section.contains(e.relatedTarget)) hold('focus', false); });

    let seen = false, running = false;
    async function run() {
      if (running) return;
      running = true;
      await wait(section, 400);
      for (let i = first; seen; i = (i + 1) % turns.length) {
        // Its turn: in its place, once the other has faded out and it has faded in.
        if (section.dataset.turn !== name(turns[i])) {
          section.dataset.turn = name(turns[i]);
          if (sharing.matches && !reduce.matches) await wait(section, 900);
        }
        first = 0;
        await turns[i].show.play();
        // Long enough to read what landed.
        await wait(section, i === turns.length - 1 ? 2600 : 1600);
      }
      running = false;
    }
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }, { threshold: 0.2 }).observe(section);
  }
})();
