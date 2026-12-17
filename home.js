/* Tidy's home page: the Mac's keyboard and the iPhone's, on one stage.
 *
 * The Mac's waits for the visitor (play.js), its tip saying what to press.
 * The iPhone's plays its show by itself (iphone.js): Tidy, then the mic. Once
 * the visitor plays either, the show stops, and both are theirs. Their own
 * keyboard types into whichever drawing they last touched, the Mac's to begin
 * with.
 *
 * Each keyboard's script hangs a small handle on its box, and sends a
 * 'tidy:takeover' event from it when the visitor first plays it; the
 * iPhone's handle is stop().
 */
(() => {
  'use strict';

  const mac = document.querySelector('.duo > .mac'), phone = document.querySelector('.duo > .phone');
  const boxes = [mac, phone].filter(Boolean);

  // ---- The visitor's keyboard: one drawing at a time ------------------------------
  function keysTo(box) {
    for (const b of boxes) b.dataset.keys = b === box ? 'on' : 'off';
    // Out of the Mac's field, or it would take the typing too.
    if (box !== mac && mac?.contains(document.activeElement)) document.activeElement.blur();
  }
  keysTo(mac);
  for (const b of boxes) {
    b.addEventListener('pointerdown', () => keysTo(b), true);
    b.addEventListener('focusin', () => keysTo(b));
  }

  // ---- Playing the Mac's stops the iPhone's show ------------------------------------
  mac?.addEventListener('tidy:takeover', () => phone?.tidy?.stop());
})();
