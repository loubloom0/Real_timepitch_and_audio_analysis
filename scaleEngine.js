/*
  ╔══════════════════════════════════════════════════════════╗
  ║           RAGA ALANKAR TRAINER — scaleEngine.js          ║
  ║                                                          ║
  ║  Purpose: Convert a selected tonic note into a full      ║
  ║  major scale frequency array used by all other engines.  ║
  ║                                                          ║
  ║  Exposes globals:                                        ║
  ║    window.baseFrequency      — Hz of the tonic (Sa)      ║
  ║    window.scaleFrequencies   — array[8] of Hz values     ║
  ║    window.sargamNames        — display names for degrees ║
  ║    window.generateScale(note, octave) — regenerate scale ║
  ║    window.NOTE_NAMES         — chromatic note name array ║
  ║                                                          ║
  ║  Does NOT: detect pitch, compare notes, score, draw UI  ║
  ╚══════════════════════════════════════════════════════════╝
*/

(function ScaleEngine() {

  // Chromatic note names used for frequency math and display
  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

  // Sargam syllable names for each scale degree (index 7 = upper Sa)
  const SARGAM = ['Sa','Re','Ga','Ma','Pa','Dha','Ni','Sa̍'];

  // Major scale intervals in semitones from tonic
  // 0=Sa 1=Re 2=Ga 3=Ma 4=Pa 5=Dha 6=Ni 7=upper Sa
  const SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12];

  // ── Convert note name + octave number to Hz (A4 = 440 Hz reference) ──
  function noteToFreq(note, octave) {
    const idx = NOTE_NAMES.indexOf(note);
    if (idx === -1) return 261.63; // fallback to middle C
    const semisFromA4 = (idx - 9) + (octave - 4) * 12;
    return 440 * Math.pow(2, semisFromA4 / 12);
  }

  // ── Build the 8-note major scale from a tonic note + octave ──
  function generateScale(note, octave) {
    const base = noteToFreq(note, octave);
    window.baseFrequency    = base;
    // Map each scale degree to its frequency
    window.scaleFrequencies = SEMITONES.map(s => base * Math.pow(2, s / 12));
    window.sargamNames      = [...SARGAM];
  }

  // ── Render the 12 tonic selector buttons into #tonic-grid ──
  const grid = document.getElementById('tonic-grid');
  NOTE_NAMES.forEach(n => {
    const btn = document.createElement('button');
    btn.className   = 'tonic-btn' + (n === 'C' ? ' active' : '');
    btn.textContent = n;
    btn.dataset.note = n;
    btn.onclick = () => {
      // Deactivate all, activate selected
      document.querySelectorAll('.tonic-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      window._tonicNote = n;
      generateScale(n, window._tonicOct || 3);
    };
    grid.appendChild(btn);
  });

  // ── Octave selector (seg buttons 2 / 3 / 4) ──
  document.querySelectorAll('#octave-seg .seg-btn').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#octave-seg .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      window._tonicOct = parseInt(b.dataset.oct);
      generateScale(window._tonicNote || 'C', window._tonicOct);
    };
  });

  // ── Initial defaults: C3 ──
  window._tonicNote = 'C';
  window._tonicOct  = 3;

  // Expose functions and constants for other engines
  window.generateScale = generateScale;
  window.noteToFreq    = noteToFreq;
  window.NOTE_NAMES    = NOTE_NAMES;

  // Boot: generate scale immediately on page load
  generateScale('C', 3);

})();
