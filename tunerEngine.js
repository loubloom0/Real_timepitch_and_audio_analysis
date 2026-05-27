/*
  ╔══════════════════════════════════════════════════════════╗
  ║           RAGA ALANKAR TRAINER — tunerEngine.js          ║
  ║                                                          ║
  ║  Purpose: Capture microphone audio and continuously      ║
  ║  detect the fundamental pitch frequency using the        ║
  ║  auto-correlation method.                                ║
  ║                                                          ║
  ║  Visual displays (new):                                  ║
  ║    #waveform-canvas  — live oscilloscope of mic signal   ║
  ║    #deviation-canvas — scrolling pitch-vs-target strip   ║
  ║                                                          ║
  ║  Exposes globals:                                        ║
  ║    window.currentDetectedFrequency  — Hz, or -1          ║
  ╚══════════════════════════════════════════════════════════╝
*/

(function TunerEngine() {

  let audioCtx = null, analyser = null, buf = null, stream = null;
  let running  = false;
  let lastValidFreq = -1;

  const G2 = 98.0;
  const C5 = 523.25;
  const RMS_THRESHOLD = 0.01;
  const SMOOTH_JUMP   = 25;

  window.currentDetectedFrequency = -1;

  // ── Canvas handles (resolved once DOM is ready) ───────────
  let waveCanvas = null, waveCtx  = null;
  let devCanvas  = null, devCtx   = null;

  // Scrolling deviation history: array of {cents, hasTarget}
  // One entry per animation frame that has a valid pitch.
  const DEV_HISTORY = [];

  // ── Resolve canvas elements ───────────────────────────────
  function initCanvases() {
    waveCanvas = document.getElementById('waveform-canvas');
    waveCtx    = waveCanvas  ? waveCanvas.getContext('2d')  : null;
    devCanvas  = document.getElementById('deviation-canvas');
    devCtx     = devCanvas   ? devCanvas.getContext('2d')   : null;
    resizeCanvases();
  }

  function resizeCanvases() {
    if (waveCanvas) {
      waveCanvas.width  = waveCanvas.offsetWidth  || waveCanvas.clientWidth  || 600;
    }
    if (devCanvas) {
      devCanvas.width   = devCanvas.offsetWidth   || devCanvas.clientWidth   || 600;
    }
  }

  window.addEventListener('resize', resizeCanvases);

  // ── Auto-correlation pitch detection ─────────────────────
  function autoCorrelate(buf, sampleRate) {
    const SIZE = buf.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / SIZE);
    if (rms < RMS_THRESHOLD) return -1;

    let r1 = 0, r2 = SIZE - 1;
    for (let i = 0; i < SIZE / 2; i++) { if (buf[i] < 0) { r1 = i; break; } }
    for (let i = 1; i < SIZE / 2; i++) { if (buf[SIZE - i] < 0) { r2 = SIZE - i; break; } }

    const slice = buf.slice(r1, r2);
    const len   = slice.length;

    const c = new Float32Array(len).fill(0);
    for (let i = 0; i < len; i++)
      for (let j = 0; j < len - i; j++)
        c[i] += slice[j] * slice[j + i];

    let d = 0;
    while (d < len && c[d] > c[d + 1]) d++;
    let maxVal = -1, maxPos = -1;
    for (let i = d; i < len; i++) {
      if (c[i] > maxVal) { maxVal = c[i]; maxPos = i; }
    }
    if (maxPos === -1) return -1;

    let T0 = maxPos;
    if (T0 > 0 && T0 < len - 1) {
      const x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1];
      T0 = T0 + (x3 - x1) / (2 * (2 * x2 - x3 - x1));
    }

    const freq = sampleRate / T0;
    if (freq < G2 || freq > C5) return -1;
    return freq;
  }

  function freqToNoteName(freq) {
    if (freq <= 0) return '—';
    const semis = Math.round(12 * Math.log2(freq / 440) + 9 + 4 * 12);
    const oct   = Math.floor(semis / 12);
    const note  = window.NOTE_NAMES[((semis % 12) + 12) % 12];
    return note + oct;
  }

  // ══════════════════════════════════════════════════════════
  // WAVEFORM CANVAS
  // Draws the raw mic time-domain signal as an oscilloscope.
  // Centre line = silence. Amplitude = loudness.
  // Colour shifts from muted gold (quiet) → bright saffron (loud).
  // ══════════════════════════════════════════════════════════
  function drawWaveform(timeDomainData) {
    if (!waveCtx || !waveCanvas) return;
    const W = waveCanvas.width;
    const H = waveCanvas.height;

    // Clear with transparent (panel bg shows through)
    waveCtx.clearRect(0, 0, W, H);

    // Background
    waveCtx.fillStyle = 'rgba(18,18,26,0.85)';
    waveCtx.fillRect(0, 0, W, H);

    // Centre guide line
    waveCtx.strokeStyle = 'rgba(42,42,64,0.8)';
    waveCtx.lineWidth   = 1;
    waveCtx.beginPath();
    waveCtx.moveTo(0, H / 2);
    waveCtx.lineTo(W, H / 2);
    waveCtx.stroke();

    // Compute RMS for colour
    let rms = 0;
    const SIZE = timeDomainData.length;
    for (let i = 0; i < SIZE; i++) rms += timeDomainData[i] * timeDomainData[i];
    rms = Math.sqrt(rms / SIZE);
    const intensity = Math.min(1, rms / 0.15); // 0 = quiet, 1 = loud

    // Colour: quiet = dim gold, loud = saffron
    const r = Math.round(122 + 102 * intensity);  // 122→224
    const g = Math.round( 80 +  43 * intensity);  // 80→123
    const b = Math.round( 20 +  37 * intensity);  // 20→57
    waveCtx.strokeStyle = `rgba(${r},${g},${b},0.9)`;
    waveCtx.lineWidth   = 1.5;

    // Draw waveform
    const step = W / SIZE;
    waveCtx.beginPath();
    for (let i = 0; i < SIZE; i++) {
      const x = i * step;
      const y = (1 - (timeDomainData[i] + 1) / 2) * H;
      i === 0 ? waveCtx.moveTo(x, y) : waveCtx.lineTo(x, y);
    }
    waveCtx.stroke();

    // Detected frequency text overlay
    const freq = window.currentDetectedFrequency;
    if (freq > 0) {
      waveCtx.fillStyle = 'rgba(201,168,76,0.55)';
      waveCtx.font      = '10px JetBrains Mono, monospace';
      waveCtx.fillText(freq.toFixed(1) + ' Hz', 8, H - 6);
    }
  }

  // ══════════════════════════════════════════════════════════
  // DEVIATION CANVAS
  // Scrolling history strip: each column = one frame.
  // Y position = cents deviation from target (centre = 0¢).
  // Colour = zone: green / orange / red / grey (no target).
  //
  // Zones (matching comparisonEngine):
  //   0–12¢  → green  #4a9
  //   12–35¢ → orange #e07b39
  //   >35¢   → red    #c44
  //   no target → grey #3a3848
  //
  // A bright horizontal centre line = the target pitch.
  // Tolerance bands (±12¢, ±35¢) are drawn as faint guides.
  // ══════════════════════════════════════════════════════════
  function pushDeviation(cents, hasTarget) {
    DEV_HISTORY.push({ cents, hasTarget });
    // Keep only as many samples as pixels wide the canvas is
    const maxLen = devCanvas ? devCanvas.width : 600;
    if (DEV_HISTORY.length > maxLen) DEV_HISTORY.shift();
  }

  function drawDeviation() {
    if (!devCtx || !devCanvas) return;
    const W = devCanvas.width;
    const H = devCanvas.height;

    devCtx.clearRect(0, 0, W, H);

    // Background
    devCtx.fillStyle = 'rgba(18,18,26,0.85)';
    devCtx.fillRect(0, 0, W, H);

    // Convert cents value → Y pixel (centre = 0¢, ±100¢ = edges)
    const CENTS_RANGE = 100; // ±100¢ displayed
    function centsToY(c) {
      const clamped = Math.max(-CENTS_RANGE, Math.min(CENTS_RANGE, c));
      return H / 2 - (clamped / CENTS_RANGE) * (H / 2 - 4);
    }

    // ── Guide lines ────────────────────────────────────────
    // ±35¢ outer tolerance (red zone boundary)
    devCtx.strokeStyle = 'rgba(180,40,40,0.18)';
    devCtx.lineWidth   = 1;
    devCtx.setLineDash([4, 4]);
    for (const c of [-35, 35]) {
      devCtx.beginPath();
      devCtx.moveTo(0, centsToY(c));
      devCtx.lineTo(W, centsToY(c));
      devCtx.stroke();
    }

    // ±12¢ inner tolerance (green zone boundary)
    devCtx.strokeStyle = 'rgba(68,170,100,0.25)';
    for (const c of [-12, 12]) {
      devCtx.beginPath();
      devCtx.moveTo(0, centsToY(c));
      devCtx.lineTo(W, centsToY(c));
      devCtx.stroke();
    }
    devCtx.setLineDash([]);

    // Centre line = target pitch (0¢ deviation)
    devCtx.strokeStyle = 'rgba(201,168,76,0.55)';
    devCtx.lineWidth   = 1;
    devCtx.beginPath();
    devCtx.moveTo(0, H / 2);
    devCtx.lineTo(W, H / 2);
    devCtx.stroke();

    // ── History dots ────────────────────────────────────────
    // Draw from right (newest) to left so newest = rightmost
    const startX = W - DEV_HISTORY.length;

    for (let i = 0; i < DEV_HISTORY.length; i++) {
      const entry = DEV_HISTORY[i];
      const x     = startX + i;
      if (x < 0) continue;

      if (!entry.hasTarget) {
        // No target active — draw a faint grey tick at centre
        devCtx.fillStyle = 'rgba(80,80,100,0.4)';
        devCtx.fillRect(x, H / 2 - 1, 1, 2);
        continue;
      }

      const y        = centsToY(entry.cents);
      const absCents = Math.abs(entry.cents);

      // Pick colour by zone
      let color;
      if      (absCents <= 12) color = 'rgba(68,170,100,0.85)';   // green
      else if (absCents <= 35) color = 'rgba(224,123,57,0.85)';   // orange
      else                     color = 'rgba(204,68,68,0.85)';    // red

      // Column fill from centre → dot for visual area fill
      const yCenter = H / 2;
      const yTop    = Math.min(y, yCenter);
      const yBot    = Math.max(y, yCenter);
      devCtx.fillStyle = color.replace('0.85', '0.18');
      devCtx.fillRect(x, yTop, 1, yBot - yTop);

      // Dot at actual position
      devCtx.fillStyle = color;
      devCtx.fillRect(x, y - 1, 1, 3);
    }

    // ── Current cents value text ───────────────────────────
    if (DEV_HISTORY.length > 0) {
      const latest = DEV_HISTORY[DEV_HISTORY.length - 1];
      if (latest.hasTarget) {
        const absCents = Math.abs(latest.cents);
        let labelColor = absCents <= 12 ? '#6de0a0' : absCents <= 35 ? '#ffaa70' : '#ff8080';
        devCtx.fillStyle = labelColor;
        devCtx.font      = '11px JetBrains Mono, monospace';
        const label = (latest.cents >= 0 ? '+' : '') + Math.round(latest.cents) + '¢';
        devCtx.fillText(label, W - 42, 13);
      }
    }

    // ── Axis labels (¢ marks on right edge) ───────────────
    devCtx.fillStyle = 'rgba(90,85,80,0.7)';
    devCtx.font      = '9px JetBrains Mono, monospace';
    devCtx.fillText('0¢',    W - 22, H / 2 - 3);
    devCtx.fillText('+50¢',  4,      centsToY(50) + 4);
    devCtx.fillText('-50¢',  4,      centsToY(-50) + 4);
  }

  // ── Main animation frame loop ─────────────────────────────
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    if (!buf) return;

    analyser.getFloatTimeDomainData(buf);

    const freq = autoCorrelate(buf, audioCtx.sampleRate);

    // ── Waveform: always draw when mic is on ────────────────
    drawWaveform(buf);

    if (freq === -1) {
      window.currentDetectedFrequency = -1;
      document.getElementById('freq-display').textContent      = '— Hz';
      document.getElementById('note-name-display').textContent = '—';
      document.getElementById('cents-needle').style.left       = '50%';

      // Push silence marker — no target reading this frame
      pushDeviation(0, false);
    } else {
      // Smoothing: ignore implausibly large jumps
      if (lastValidFreq > 0
          && Math.abs(freq - lastValidFreq) > SMOOTH_JUMP
          && Math.abs(freq - lastValidFreq) / lastValidFreq > 0.15) {
        // hold — do nothing this frame
        pushDeviation(0, false);
      } else {
        lastValidFreq = freq;
        window.currentDetectedFrequency = freq;

        document.getElementById('freq-display').textContent      = freq.toFixed(1) + ' Hz';
        document.getElementById('note-name-display').textContent = freqToNoteName(freq);

        // ── Cents needle + deviation history ─────────────────
        if (window.currentTargetFreq) {
          // Closest-octave match (same as comparisonEngine)
          let best = window.currentTargetFreq, bestDiff = Infinity;
          for (let oct = -2; oct <= 2; oct++) {
            const f    = window.currentTargetFreq * Math.pow(2, oct);
            const diff = Math.abs(freq - f);
            if (diff < bestDiff) { bestDiff = diff; best = f; }
          }
          const cents   = 1200 * Math.log2(freq / best);
          const clamped = Math.max(-100, Math.min(100, cents));
          const pct     = 50 + (clamped / 100) * 50;
          document.getElementById('cents-needle').style.left = pct + '%';

          pushDeviation(cents, true);
        } else {
          // Mic running but no active target note
          pushDeviation(0, false);
        }
      }
    }

    // ── Deviation canvas: draw every frame ─────────────────
    drawDeviation();
  }

  // ── Mic start / stop ─────────────────────────────────────
  document.getElementById('mic-btn').onclick = async function () {
    if (running) {
      running = false;
      this.textContent = '⬤ Start Mic';
      this.classList.remove('active');
      if (stream) stream.getTracks().forEach(t => t.stop());
      window.currentDetectedFrequency = -1;

      // Clear canvases on stop
      if (waveCtx && waveCanvas) waveCtx.clearRect(0, 0, waveCanvas.width, waveCanvas.height);
      if (devCtx  && devCanvas)  devCtx.clearRect(0,  0, devCanvas.width,  devCanvas.height);
      return;
    }

    try {
      stream   = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      buf = new Float32Array(analyser.fftSize);

      const src = audioCtx.createMediaStreamSource(stream);
      src.connect(analyser);

      running = true;
      this.textContent = '■ Stop Mic';
      this.classList.add('active');

      // Initialise canvases after mic starts (layout settled by now)
      initCanvases();
      loop();
    } catch (e) {
      alert('Microphone access denied or unavailable.');
    }
  };

  // Also init canvases on load so they have correct width before mic starts
  window.addEventListener('load', initCanvases);

})();
