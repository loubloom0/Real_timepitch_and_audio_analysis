/*
  ╔══════════════════════════════════════════════════════════╗
  ║        RAGA ALANKAR TRAINER — comparisonEngine.js        ║
  ║                                                          ║
  ║  Purpose: The brain of the app. Runs every 100 ms and    ║
  ║  compares the detected pitch against the current target  ║
  ║  note. Manages stability, grace windows, weighted        ║
  ║  scoring, note advancement, and final result display.    ║
  ║                                                          ║
  ║  Exposes globals:                                        ║
  ║    window.setActiveAlankar(degrees, name)                ║
  ║        — called by alankarEngine when a pattern loads    ║
  ║    window.resetComparison()                              ║
  ║        — called by Repeat button handler                 ║
  ║                                                          ║
  ║  Reads globals:                                          ║
  ║    window.currentDetectedFrequency  (tunerEngine)        ║
  ║    window.scaleFrequencies          (scaleEngine)        ║
  ║    window.sargamNames               (scaleEngine)        ║
  ║                                                          ║
  ║  Writes globals:                                         ║
  ║    window.currentTargetFreq  — used by tunerEngine for   ║
  ║                                the cents needle display  ║
  ║    window.currentNoteIndex   — shared with alankarEngine ║
  ║                                                          ║
  ║  Does NOT: detect pitch, generate scale, render alankar  ║
  ╚══════════════════════════════════════════════════════════╝
*/

(function ComparisonEngine() {

  // ── Internal state ───────────────────────────────────────
  let activePatternDegrees = null;  // current pattern from alankarEngine
  let patternName          = '';

  let currentTargetIndex = 0;    // which note in the pattern we're on
  let stabilityCounter   = 0;    // consecutive 100ms intervals within ±35¢
  let graceCounter       = 0;    // countdown of grace intervals after note change

  let totalWeightedScore = 0;    // sum of per-interval weights
  let totalIntervals     = 0;    // denominator for accuracy calculation

  let intervalId = null;         // handle for setInterval
  let completed  = false;        // true once all notes have been accepted

  // ── Timing constants ────────────────────────────────────
  const INTERVAL_MS       = 100; // comparison fires every 100 ms
  const STABILITY_NEEDED  = 5;   // 5 × 100ms = 500ms continuous stability to accept
  const GRACE_INTERVALS   = 3;   // 3 × 100ms = 300ms grace after each note advance

  // ── Tolerance zone weights ───────────────────────────────
  // See spec: 4 zones (perfect / good / acceptable / weak / wrong)
  function getWeight(absCents) {
    if (absCents <=  7) return 1.0;  // Perfect   0–7¢
    if (absCents <= 12) return 0.9;  // Good       7–12¢
    if (absCents <= 20) return 0.7;  // Acceptable 12–20¢
    if (absCents <= 35) return 0.4;  // Weak       20–35¢
    return 0.0;                      // Wrong      >35¢
  }

  // Map absCents to a CSS state class for the note chip colour
  function getZone(absCents) {
    if (absCents <= 12) return 'green';   // 0–12¢   → green highlight
    if (absCents <= 20) return 'orange';  // 12–20¢  → orange highlight
    return 'target';                      // >20¢    → stays red
  }

  // ── Frequency helpers ────────────────────────────────────

  // Get the Hz value for the current target degree
  function getTargetFreq(degreeIndex) {
    if (!activePatternDegrees || !window.scaleFrequencies) return null;
    const deg = activePatternDegrees[degreeIndex];
    return window.scaleFrequencies[deg];
  }

  // Find the octave of targetFreq that is closest to userFreq
  // Allows the user to sing the correct note in a different octave
  function closestOctaveMatch(userFreq, targetFreq) {
    let best = targetFreq, bestDiff = Infinity;
    for (let oct = -2; oct <= 2; oct++) {
      const f    = targetFreq * Math.pow(2, oct);
      const diff = Math.abs(userFreq - f);
      if (diff < bestDiff) { bestDiff = diff; best = f; }
    }
    return best;
  }

  // ── DOM helpers ──────────────────────────────────────────

  // Flash the accepted chip green, then mark it as done
  function flashNote(idx) {
    const chip = document.getElementById('note-' + idx);
    if (!chip) return;
    chip.classList.remove('state-target', 'state-green', 'state-orange', 'state-done');
    chip.classList.add('state-flash');
    setTimeout(() => {
      chip.classList.remove('state-flash');
      chip.classList.add('state-done');
    }, 400);
  }

  // Set current chip to given zone; mark all previous chips as done
  function highlightNote(idx, zone) {
    if (!activePatternDegrees) return;
    activePatternDegrees.forEach((_, i) => {
      const chip = document.getElementById('note-' + i);
      if (!chip) return;
      if (i === idx) {
        chip.classList.remove('state-target', 'state-green', 'state-orange', 'state-done');
        chip.classList.add('state-' + zone);
      } else if (i < idx) {
        chip.classList.remove('state-target', 'state-green', 'state-orange');
        if (!chip.classList.contains('state-done')) chip.classList.add('state-done');
      }
    });
  }

  // Update the stability progress bar (0 = empty, 1 = full)
  function updateStabilityBar(progress) {
    document.getElementById('stability-fill').style.width = (progress * 100) + '%';
    // Colour shifts orange as progress nears 50%, green when approaching full
    document.getElementById('stability-fill').style.background =
      progress >= 1 ? '#4a9' : progress > 0.5 ? '#e07b39' : '#4a9';
  }

  // Write a message to the one-line status bar
  function setStatus(msg) {
    document.getElementById('status-line').textContent = msg;
  }

  // ── Show final accuracy result ───────────────────────────
  function showResult() {
    const acc     = totalIntervals > 0 ? (totalWeightedScore / totalIntervals) * 100 : 0;
    const rounded = Math.round(acc * 10) / 10;

    // Grade thresholds from spec
    let grade = 'Needs Practice';
    if      (rounded >= 95) grade = 'Exceptional';
    else if (rounded >= 85) grade = 'Proficient';
    else if (rounded >= 75) grade = 'Intermediate';
    else if (rounded >= 60) grade = 'Developing';

    document.getElementById('score-number').textContent = rounded.toFixed(1) + '%';
    document.getElementById('score-grade').textContent  = grade;
    document.getElementById('score-panel').classList.add('visible');

    // Animate score bar fill with a short delay so CSS transition fires
    setTimeout(() => {
      document.getElementById('score-bar').style.width = rounded + '%';
    }, 100);

    setStatus('Complete · ' + rounded.toFixed(1) + '%');
    updateStabilityBar(0);
    window.currentTargetFreq = null; // stop tuner cents needle
  }

  // ── Main 100ms comparison tick ───────────────────────────
  function tick() {
    if (!activePatternDegrees || completed) return;

    const freq = window.currentDetectedFrequency;

    // Silence — do not score, penalise, or accumulate stability
    if (freq <= 0) {
      setStatus('Listening…');
      return;
    }

    const targetFreq = getTargetFreq(currentTargetIndex);
    if (!targetFreq) return;

    // Expose target to tunerEngine for the cents needle
    window.currentTargetFreq = targetFreq;

    // Adaptive octave: compare against whichever octave of the target is closest
    const matchedTarget = closestOctaveMatch(freq, targetFreq);
    const cents         = 1200 * Math.log2(freq / matchedTarget);
    const absCents      = Math.abs(cents);

    // ── Grace window after note advance — no penalty, no stability ──
    if (graceCounter > 0) {
      graceCounter--;
      setStatus('Grace…');
      highlightNote(currentTargetIndex, 'target'); // keep red during grace
      return;
    }

    // ── Normal scoring interval ──────────────────────────────
    const zone   = getZone(absCents);
    const weight = getWeight(absCents);

    highlightNote(currentTargetIndex, zone);

    // Accumulate weighted score
    totalWeightedScore += weight;
    totalIntervals++;

    // ── Stability accumulation ───────────────────────────────
    if (absCents <= 35) {
      // Within tolerance — increment stability counter
      stabilityCounter++;
      updateStabilityBar(stabilityCounter / STABILITY_NEEDED);

      const sargam = window.sargamNames
        ? window.sargamNames[activePatternDegrees[currentTargetIndex] % 8]
        : '';
      setStatus(`${sargam} · ${cents > 0 ? '+' : ''}${cents.toFixed(0)}¢ · ${zone}`);

      // ── Note accepted ──────────────────────────────────────
      if (stabilityCounter >= STABILITY_NEEDED) {
        flashNote(currentTargetIndex);
        stabilityCounter = 0;
        updateStabilityBar(0);
        currentTargetIndex++;
        window.currentNoteIndex = currentTargetIndex;
        graceCounter = GRACE_INTERVALS; // give user time to adjust to next note

        // ── All notes completed — show result ─────────────────
        if (currentTargetIndex >= activePatternDegrees.length) {
          completed = true;
          clearInterval(intervalId);
          intervalId = null;
          setTimeout(showResult, 200); // brief pause before result pops in
        }
      }

    } else {
      // Outside tolerance — decay stability counter slowly
      if (stabilityCounter > 0) stabilityCounter--;
      updateStabilityBar(stabilityCounter / STABILITY_NEEDED);

      const sargam = window.sargamNames
        ? window.sargamNames[activePatternDegrees[currentTargetIndex] % 8]
        : '';
      setStatus(`${sargam} · ${Math.round(absCents)}¢ off`);
    }
  }

  // ── Start / stop the 100ms interval ─────────────────────
  function startInterval() {
    if (intervalId) clearInterval(intervalId);
    intervalId = setInterval(tick, INTERVAL_MS);
  }

  // ── Full state reset (used on new pattern load or Repeat) ──
  function reset() {
    clearInterval(intervalId);
    intervalId         = null;
    currentTargetIndex = 0;
    stabilityCounter   = 0;
    graceCounter       = 0;
    totalWeightedScore = 0;
    totalIntervals     = 0;
    completed          = false;
    updateStabilityBar(0);
    window.currentNoteIndex  = 0;
    window.currentTargetFreq = null;
  }

  // ── Public API ───────────────────────────────────────────

  // Called by alankarEngine.loadPattern() when a new pattern is loaded
  window.setActiveAlankar = function(degrees, name) {
    reset();
    activePatternDegrees = degrees;
    patternName          = name || '';
    startInterval();
  };

  // Called by the Repeat button handler in alankarEngine
  window.resetComparison = function() {
    if (!activePatternDegrees) return;
    reset();
    startInterval();
  };

})();
