/* Your voice as a line: what both keyboards draw while you dictate, as the
 * app works it out (VoiceSwell.swift and VoiceRipple.swift).
 *
 * Each sound enters at the line's right end and travels left, so the line is
 * the last moments of the voice, newest on the right, and flat when nobody
 * speaks. Everything is measured in from that end, in points.
 *
 *   length      how long the line is
 *   entry       where sounds enter: just clear of the fade at the end, and
 *               all of the line before it is the present moment
 *   speed       how fast they travel, in points a second
 *   wavelength  how long one ripple is
 *   room, clear, fall   the scale: how loud the room is taken to be, in
 *               decibels, until it's heard; how far above it the line starts
 *               to move; and how fast it drops after a sound, in seconds
 *   waits       flat, the ripples stop where a crest is the first thing the
 *               next sound shows
 *   still       for reduced motion: nothing travels, and the whole line swells
 *               where it is
 */
(() => {
  'use strict';

  window.tidyVoice = ({ length, entry, speed, wavelength, room = -46, clear = 6, fall = 0.03, waits = false, still = false }) => {
    const start = waits ? entry - 1 - wavelength / 4 : 0;
    // How loud this voice's syllables are, a guess until they're heard. It and
    // the room are kept from note to note.
    let voice = -26;
    // The latest moment, and the loudest since the line was last drawn.
    let latest = 0, peak = 0;
    // How far the line swells now, 0 to 1, and the same but gentler, not with
    // every syllable, for reduced motion.
    let level = 0, calm = 0;
    // What it swelled to lately, newest first, with how far in each has got.
    let trail = [], travelled = start;

    return {
      get level() { return level; },
      get calm() { return calm; },

      // A moment of the voice: how loud, in decibels, and how long it lasted.
      // The line is up with every syllable and down in the gap after it, so
      // the scale is narrow: its top follows how loud the speaker is, and its
      // bottom stays above the sound of the room.
      hear(db, seconds) {
        const heard = Math.min(0, Math.max(-70, db));
        // The room is the quietest sound lately: gaps between words reach it.
        room = Math.min(-40, heard < room ? Math.max(-56, heard) : room + 3 * seconds);
        const floor = room + clear;
        if (heard > voice) voice += (heard - voice) * Math.min(1, seconds / 0.03);
        // Quiet speech brings the scale all the way down to it, and a pause
        // only part of the way, ready for whatever comes next.
        else voice = Math.max(Math.min(voice, heard > Math.max(floor, -42) ? -38 : -28), voice - 13 * seconds);
        // A quiet voice gets most of the height, and a loud one all of it.
        const top = -24 + (voice + 24) * 0.75 + 1, bottom = Math.max(floor, top - 18);
        latest = Math.pow(Math.min(1, Math.max(0, (heard - bottom) / Math.max(8, top - bottom))), 1.4);
        peak = Math.max(peak, latest);
      },

      // Nothing more to hear: what's on its way across carries on.
      hush() { latest = peak = 0; },

      // Flat, for a new note.
      settle() { latest = peak = level = calm = 0; trail = []; travelled = start; },

      // Some seconds later: what the line swelled to moves left, and its right
      // end is the voice now.
      advance(seconds) {
        const target = peak;
        peak = latest;
        level += (target - level) * (1 - Math.exp(-seconds / (target > level ? 0.012 : fall)));
        calm += (level - calm) * (1 - Math.exp(-seconds / (level > calm ? 0.08 : 0.35)));
        if (still) return;
        const step = speed * seconds;
        travelled = waits && trail.every((s) => s.level < 0.03) ? start : (travelled + step) % wavelength;
        for (const s of trail) s.along += step;
        trail.unshift({ along: entry, level });
        while (trail.length > 2 && trail[trail.length - 2].along > length) trail.pop();
      },

      // How far the line swells, 0 to 1, at each point in from its right end.
      swells() {
        const sharp = [];
        for (let point = 0, next = 1; point <= length; point++) {
          if (point <= entry) { sharp.push(trail[0]?.level ?? 0); continue; }
          while (next < trail.length && trail[next].along < point) next++;
          const newer = trail[next - 1], older = trail[next];
          // Beyond the first sound of the note, nothing yet.
          sharp.push(!older ? 0 : newer.level + (older.level - newer.level) * (point - newer.along) / (older.along - newer.along));
        }
        // Each sound's edge is rounded off over half a ripple, or a sudden one
        // would put a corner in the line.
        const round = Math.round(wavelength / 4.5);
        return sharp.map((_, point) => {
          let sum = 0, n = 0;
          for (let i = Math.max(0, point - round); i <= Math.min(length, point + round); i++, n++) sum += sharp[i];
          return sum / n;
        });
      },

      // The ripple at a point in from the right end, -1 to 1.
      ripple(point) { return Math.sin(((point - travelled) / wavelength) * 2 * Math.PI); },
    };
  };
})();
