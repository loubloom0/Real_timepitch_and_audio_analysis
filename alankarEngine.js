/*
  ╔══════════════════════════════════════════════════════════╗
  ║          RAGA ALANKAR TRAINER — alankarEngine.js         ║
  ║                                                          ║
  ║  Purpose: Store all alankar patterns, render note chips  ║
  ║  in the UI, and manage Flow / Random pattern selection.  ║
  ║                                                          ║
  ║  Exposes globals:                                        ║
  ║    window.currentAlankarDegrees — active pattern array   ║
  ║    window.currentNoteIndex      — which note is active   ║
  ║    window.currentMode           — 'flow' | 'random'      ║
  ║    window.currentDifficulty     — 'beginner'|'intermediate'
  ║    window.renderAlankarNotes(degrees, idx) — re-render   ║
  ║                                                          ║
  ║  Calls (once comparisonEngine has loaded):               ║
  ║    window.setActiveAlankar(degrees, name)                ║
  ║    window.resetComparison()                              ║
  ║                                                          ║
  ║  Does NOT: detect pitch, compute cents, score, advance   ║
  ╚══════════════════════════════════════════════════════════╝
*/

/*
  DEGREE KEY (index into window.scaleFrequencies)
  ─────────────────────────────────────────────────
  0 = Sa   1 = Re   2 = Ga   3 = Ma
  4 = Pa   5 = Dha  6 = Ni   7 = Sa̍ (upper)

  Patterns are written as degree arrays.
  comparisonEngine converts degrees → Hz using scaleFrequencies.
  Notation used in comments: s r g m p d n S (S = upper Sa)
*/

(function AlankarEngine() {

  // ── PATTERN LIBRARY ─────────────────────────────────────

  var PATTERNS = {

    // ════════════════════════════════════════════════════
    // BEGINNER — simple ascending / stepwise, max till Dha
    // ════════════════════════════════════════════════════
    beginner: [
      // 1) sa
      { name: 'Sa', degrees: [0] },

      // 2) sa re
      { name: 'Sa Re', degrees: [0, 1] },

      // 3) s r g
      { name: 'Sa Re Ga', degrees: [0, 1, 2] },

      // 4) s r g m
      { name: 'Sa Re Ga Ma', degrees: [0, 1, 2, 3] },

      // 5) s r g m p
      { name: 'Sa Re Ga Ma Pa', degrees: [0, 1, 2, 3, 4] },

      // 6) s r g m p d
      { name: 'Sa Re Ga Ma Pa Dha', degrees: [0, 1, 2, 3, 4, 5] },

      // 7) ss rr sss  (held note repeats)
      { name: 'ss rr sss', degrees: [0, 0, 1, 1, 0, 0, 0] },

      // 8) ss rr gg mm
      { name: 'ss rr gg mm', degrees: [0, 0, 1, 1, 2, 2, 3, 3] },

      // 9) ss rr gg mm pp
      { name: 'ss rr gg mm pp', degrees: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4] },

      // 10) s r s
      { name: 's r s', degrees: [0, 1, 0] },

      // 11) s r g r s
      { name: 's r g r s', degrees: [0, 1, 2, 1, 0] },

      // 12) s r g m g r s
      { name: 's r g m g r s', degrees: [0, 1, 2, 3, 2, 1, 0] },

      // 13) s r g m p m g r s
      { name: 's r g m p m g r s', degrees: [0, 1, 2, 3, 4, 3, 2, 1, 0] }
    ],

    // ════════════════════════════════════════════════════
    // INTERMEDIATE — full octave, complex movement
    // ════════════════════════════════════════════════════
    intermediate: [

      // 0) ss rr gg mm pp dd nn SS then back
      { name: 'Full Aroha-Avaroha (double)',
        degrees: [0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,
                  7,7,6,6,5,5,4,4,3,3,2,2,1,1,0,0] },

      // 1) sr rg gm mp pd dn ns  then back
      { name: 'Pairs: sr rg gm…',
        degrees: [0,1,1,2,2,3,3,4,4,5,5,6,6,7,
                  7,6,6,5,5,4,4,3,3,2,2,1,1,0] },

      // 2) srg rgm gmp mpd pdn dns  then back
      { name: 'Triplets: srg rgm…',
        degrees: [0,1,2,1,2,3,2,3,4,3,4,5,4,5,6,5,6,7,
                  7,6,5,6,5,4,5,4,3,4,3,2,3,2,1,2,1,0] },

      // 3) srrs rggr gmmg mppm pddp dnnd nssn  then back
      { name: 'Palindrome 4s: srrs rggr…',
        degrees: [0,1,1,0,1,2,2,1,2,3,3,2,3,4,4,3,
                  4,5,5,4,5,6,6,5,6,7,7,6,
                  6,7,7,6,5,6,6,5,4,5,5,4,3,4,4,3,
                  2,3,3,2,1,2,2,1,0,1,1,0] },

      // 4) srgm rgmp gmpd mpdn pdns  then back
      { name: 'Quads: srgm rgmp…',
        degrees: [0,1,2,3,1,2,3,4,2,3,4,5,3,4,5,6,4,5,6,7,
                  7,6,5,4,6,5,4,3,5,4,3,2,4,3,2,1,3,2,1,0] },

      // 5) sg rm gp md pn ds  then back
      { name: 'Thirds: sg rm gp…',
        degrees: [0,2,1,3,2,4,3,5,4,6,5,7,
                  5,7,4,6,3,5,2,4,1,3,0,2] },

      // 6) ssgg rrmm ggpp mmdd ppnn ddss  then back
      { name: 'Double skip: ssgg rrmm…',
        degrees: [0,0,2,2,1,1,3,3,2,2,4,4,3,3,5,5,4,4,6,6,5,5,7,7,
                  5,5,7,7,4,4,6,6,3,3,5,5,2,2,4,4,1,1,3,3,0,0,2,2] },

      // 7) srgmp rgmpd gmpdn mpdns  then back
      { name: 'Quints: srgmp rgmpd…',
        degrees: [0,1,2,3,4,1,2,3,4,5,2,3,4,5,6,3,4,5,6,7,
                  3,4,5,6,7,2,3,4,5,6,1,2,3,4,5,0,1,2,3,4] },

      // 8) ssgg rrmm ggpp mmdd ppnn ddss  then back (variant slot)
      { name: 'Double Pairs (variant)',
        degrees: [0,0,2,2,1,1,3,3,2,2,4,4,3,3,5,5,4,4,6,6,5,5,7,7,
                  5,5,7,7,4,4,6,6,3,3,5,5,2,2,4,4,1,1,3,3,0,0,2,2] },

      // 9) sm rp gd ms  then back
      { name: 'Fifths: sm rp gd ms',
        degrees: [0,3,1,4,2,5,3,7,3,7,2,5,1,4,0,3] }
    ]
  };

  // ── Internal state (private to this IIFE) ────────────────
  var difficulty     = 'beginner';
  var mode           = 'flow';
  var flowIndex      = 0;
  var currentDegrees = null;   // degrees of currently loaded pattern

  // Publish for external reads
  window.currentAlankarDegrees = null;
  window.currentNoteIndex      = 0;
  window.currentMode           = 'flow';
  window.currentDifficulty     = 'beginner';

  // ── Return active pattern list based on current difficulty ──
  function getPatterns() {
    return PATTERNS[difficulty];
  }

  // ── Convert scale degree to note-name label e.g. "G3" ────
  function degreeToNoteName(deg) {
    if (!window.scaleFrequencies) return '';
    var freq = window.scaleFrequencies[deg];
    if (!freq) return '';
    var semis = Math.round(12 * Math.log2(freq / 440) + 9 + 4 * 12);
    var oct   = Math.floor(semis / 12);
    var note  = window.NOTE_NAMES[((semis % 12) + 12) % 12];
    return note + oct;
  }

  // ── Render note chips into #note-row ─────────────────────
  function renderNotes(degrees, currentIdx) {
    var row = document.getElementById('note-row');
    row.innerHTML = '';
    for (var i = 0; i < degrees.length; i++) {
      var deg   = degrees[i];
      var chip  = document.createElement('div');
      chip.className = 'note-chip';
      chip.id = 'note-' + i;

      var sargam = (window.sargamNames && window.sargamNames[deg % 8])
                   ? window.sargamNames[deg % 8] : String(deg);

      chip.innerHTML =
        '<div class="stability-ring" id="ring-' + i + '"></div>' +
        '<div class="sargam">'     + sargam              + '</div>' +
        '<div class="note-label">' + degreeToNoteName(deg) + '</div>';

      if (i === currentIdx) chip.classList.add('state-target');
      row.appendChild(chip);
    }
  }

  // ── Load a pattern: update state, render, tell comparison ──
  function loadPattern(pattern) {
    currentDegrees               = pattern.degrees;
    window.currentAlankarDegrees = pattern.degrees;
    window.currentNoteIndex      = 0;

    document.getElementById('pattern-info').textContent =
      pattern.name + ' \u00b7 ' + pattern.degrees.length + ' notes';

    document.getElementById('score-panel').classList.remove('visible');
    document.getElementById('status-line').textContent = 'Sing to begin\u2026';

    renderNotes(pattern.degrees, 0);

    document.getElementById('next-btn').disabled   = false;
    document.getElementById('repeat-btn').disabled = false;

    // comparisonEngine.js (loaded after this) defines window.setActiveAlankar
    if (typeof window.setActiveAlankar === 'function') {
      window.setActiveAlankar(pattern.degrees, pattern.name);
    }
  }

  // ── Difficulty buttons (event delegation on parent) ──────
  document.getElementById('diff-seg').addEventListener('click', function(e) {
    var btn = e.target.closest('.seg-btn');
    if (!btn || !btn.dataset.diff) return;
    document.querySelectorAll('#diff-seg .seg-btn').forEach(function(b) {
      b.classList.remove('active');
    });
    btn.classList.add('active');
    difficulty               = btn.dataset.diff;
    window.currentDifficulty = difficulty;
    flowIndex = 0;
  });

  // ── Mode buttons (Flow / Random) ─────────────────────────
  document.getElementById('mode-seg').addEventListener('click', function(e) {
    var btn = e.target.closest('.seg-btn');
    if (!btn || !btn.dataset.mode) return;
    document.querySelectorAll('#mode-seg .seg-btn').forEach(function(b) {
      b.classList.remove('active');
    });
    btn.classList.add('active');
    mode               = btn.dataset.mode;
    window.currentMode = mode;
  });

  // ── Generate button ───────────────────────────────────────
  document.getElementById('gen-btn').addEventListener('click', function() {
    var patterns = getPatterns();
    var p;
    if (mode === 'flow') {
      p = patterns[flowIndex % patterns.length];
      flowIndex++;
    } else {
      p = patterns[Math.floor(Math.random() * patterns.length)];
    }
    loadPattern(p);
  });

  // ── Next button ───────────────────────────────────────────
  document.getElementById('next-btn').addEventListener('click', function() {
    var patterns = getPatterns();
    var p;
    if (mode === 'flow') {
      p = patterns[flowIndex % patterns.length];
      flowIndex++;
    } else {
      p = patterns[Math.floor(Math.random() * patterns.length)];
    }
    loadPattern(p);
  });

  // ── Repeat button: restart same pattern from note 0 ───────
  document.getElementById('repeat-btn').addEventListener('click', function() {
    if (!currentDegrees) return;
    document.getElementById('score-panel').classList.remove('visible');
    document.getElementById('status-line').textContent = 'Sing to begin\u2026';
    renderNotes(currentDegrees, 0);
    window.currentNoteIndex = 0;
    if (typeof window.resetComparison === 'function') {
      window.resetComparison();
    }
  });

  // ── Re-render note labels when tonic/octave changes ───────
  // Use event delegation instead of wrapping window.generateScale
  // (avoids breaking scaleEngine's internal call chain)
  document.getElementById('tonic-grid').addEventListener('click', function() {
    // scaleEngine's onclick fires first and updates scaleFrequencies,
    // then we wait one tick before re-rendering so the new values are ready
    setTimeout(function() {
      if (currentDegrees) renderNotes(currentDegrees, window.currentNoteIndex || 0);
    }, 0);
  });

  document.getElementById('octave-seg').addEventListener('click', function() {
    setTimeout(function() {
      if (currentDegrees) renderNotes(currentDegrees, window.currentNoteIndex || 0);
    }, 0);
  });

  // Expose render globally so comparisonEngine can call it if needed
  window.renderAlankarNotes = renderNotes;

})();
