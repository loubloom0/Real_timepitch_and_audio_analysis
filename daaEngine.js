/*
  ╔══════════════════════════════════════════════════════════╗
  ║           RAGA ALANKAR TRAINER — daaEngine.js            ║
  ║                                                          ║
  ║  Purpose: Implements core DAA (Design & Analysis of      ║
  ║  Algorithms) components used throughout the app:         ║
  ║                                                          ║
  ║  1. DYNAMIC PROGRAMMING — DTW (Dynamic Time Warping)     ║
  ║     Optimal alignment of sung pitch sequence vs target.  ║
  ║     Time: O(n·m)  Space: O(n·m)                         ║
  ║                                                          ║
  ║  2. GREEDY ALGORITHM — Adaptive pattern selector         ║
  ║     Selects next alankar greedily based on weak degrees. ║
  ║     Time: O(p·d)  where p=patterns, d=degrees per pat   ║
  ║                                                          ║
  ║  3. GRAPH + BFS — Scale degree complexity graph          ║
  ║     Models note transitions as a weighted graph.         ║
  ║     BFS finds shortest melodic path between notes.       ║
  ║     Time: O(V+E) = O(8+16) ≈ O(1) for 8-node graph      ║
  ║                                                          ║
  ║  4. AUTO-CORRELATION ANALYSIS — O(n²) pitch detection    ║
  ║     Exposed for complexity panel display.                ║
  ║                                                          ║
  ║  Exposes globals:                                        ║
  ║    window.dtwAlign(pitchLog, targetDegrees)              ║
  ║    window.greedyNextPattern(weakMap, patterns)           ║
  ║    window.bfsShortestPath(fromDeg, toDeg)                ║
  ║    window.daaStats  — live complexity counters           ║
  ║    window.updateDAAPanel()  — refresh UI panel           ║
  ╚══════════════════════════════════════════════════════════╝
*/

(function DAAEngine() {

  // ── Shared stats object read by the DAA panel ─────────────
  window.daaStats = {
    dtw:    { ops: 0, n: 0, m: 0, lastScore: null },
    greedy: { comparisons: 0, patternsEvaluated: 0, chosen: '' },
    bfs:    { nodesVisited: 0, pathLength: 0, path: [] },
    autocorr: { n: 2048, ops: 2048 * 2048 }  // fixed for fftSize=2048
  };

  // ═══════════════════════════════════════════════════════════
  // 1. DYNAMIC PROGRAMMING — Dynamic Time Warping (DTW)
  //    Aligns a recorded pitch sequence to the target pattern.
  //    Allows elastic matching: a held note or slight timing
  //    offset does not break the alignment.
  //
  //    dp[i][j] = minimum cost to align pitchLog[0..i]
  //               with targetFreqs[0..j]
  //
  //    Recurrence:
  //      dp[i][j] = cost(i,j) + min(dp[i-1][j],    ← insertion
  //                                  dp[i][j-1],    ← deletion
  //                                  dp[i-1][j-1])  ← match
  //
  //    Returns normalised similarity score 0–100.
  // ═══════════════════════════════════════════════════════════
  window.dtwAlign = function(pitchLog, targetDegrees) {
    if (!pitchLog || pitchLog.length === 0) return null;
    if (!window.scaleFrequencies) return null;

    // Build target frequency array from degrees
    var targetFreqs = targetDegrees.map(function(d) {
      return window.scaleFrequencies[d];
    });

    var n = pitchLog.length;
    var m = targetFreqs.length;

    // Initialise DP table with Infinity
    var dp = [];
    for (var i = 0; i <= n; i++) {
      dp[i] = new Array(m + 1).fill(Infinity);
    }
    dp[0][0] = 0;

    var ops = 0;

    // Cost: absolute cents distance between user frequency and target
    // Uses closest-octave matching so octave errors don't dominate
    function cost(userFreq, targetFreq) {
      var best = targetFreq;
      var bestDiff = Infinity;
      for (var oct = -2; oct <= 2; oct++) {
        var f = targetFreq * Math.pow(2, oct);
        var d = Math.abs(userFreq - f);
        if (d < bestDiff) { bestDiff = d; best = f; }
      }
      var cents = Math.abs(1200 * Math.log2(userFreq / best));
      // Normalise: 0 cents = 0.0 cost, 100 cents = 1.0 cost
      return Math.min(cents / 100, 1.0);
    }

    // Fill DP table — O(n·m)
    for (var i = 1; i <= n; i++) {
      for (var j = 1; j <= m; j++) {
        ops++;
        var c = cost(pitchLog[i - 1], targetFreqs[j - 1]);
        dp[i][j] = c + Math.min(
          dp[i - 1][j],      // insertion (user held note too long)
          dp[i][j - 1],      // deletion  (user skipped a note)
          dp[i - 1][j - 1]   // match
        );
      }
    }

    // Traceback path (for visualisation)
    var path = [];
    var pi = n, pj = m;
    while (pi > 0 && pj > 0) {
      path.unshift([pi - 1, pj - 1]);
      var ins = dp[pi - 1][pj];
      var del = dp[pi][pj - 1];
      var mat = dp[pi - 1][pj - 1];
      var mn  = Math.min(ins, del, mat);
      if      (mn === mat) { pi--; pj--; }
      else if (mn === ins) { pi--; }
      else                 { pj--; }
    }

    // Normalise score: lower DTW cost = higher accuracy
    var rawCost = dp[n][m];
    var maxPossibleCost = Math.max(n, m); // worst case: every note off by 100¢
    var similarity = Math.max(0, 1 - rawCost / maxPossibleCost) * 100;

    // Update stats
    window.daaStats.dtw = {
      ops:       ops,
      n:         n,
      m:         m,
      lastScore: Math.round(similarity * 10) / 10,
      path:      path
    };

    window.updateDAAPanel && window.updateDAAPanel();
    return similarity;
  };


  // ═══════════════════════════════════════════════════════════
  // 2. GREEDY ALGORITHM — Adaptive pattern selector
  //
  //    Given a map of how poorly each scale degree has been
  //    sung (weakMap[degree] = cumulative error in cents),
  //    greedily selects the pattern whose degrees have the
  //    highest total weakness score.
  //
  //    Strategy: GREEDY MAXIMUM — at each call, pick the
  //    pattern that maximises coverage of weak degrees.
  //
  //    Time complexity: O(p × d)
  //      p = number of patterns, d = avg degrees per pattern
  //
  //    This is greedy (not optimal) because it only looks one
  //    step ahead — it does not plan a sequence of patterns
  //    that together would give the best long-term coverage.
  // ═══════════════════════════════════════════════════════════
  window.greedyNextPattern = function(weakMap, patterns) {
    if (!patterns || patterns.length === 0) return null;

    var bestScore = -1;
    var bestPattern = patterns[0];
    var comparisons = 0;

    for (var i = 0; i < patterns.length; i++) {
      var p = patterns[i];
      var score = 0;

      // Score = sum of weakness values for unique degrees in pattern
      var seen = {};
      for (var j = 0; j < p.degrees.length; j++) {
        comparisons++;
        var deg = p.degrees[j];
        if (!seen[deg]) {
          seen[deg] = true;
          score += (weakMap[deg] || 0);
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestPattern = p;
      }
    }

    window.daaStats.greedy = {
      comparisons:        comparisons,
      patternsEvaluated:  patterns.length,
      chosen:             bestPattern.name,
      score:              Math.round(bestScore)
    };

    window.updateDAAPanel && window.updateDAAPanel();
    return bestPattern;
  };


  // ═══════════════════════════════════════════════════════════
  // 3. GRAPH + BFS — Scale degree transition graph
  //
  //    The 8 scale degrees (Sa…Sa̍) form a directed weighted
  //    graph where edges represent melodic steps.
  //    Edge weight = interval in semitones (difficulty).
  //
  //    BFS finds the shortest (fewest steps) melodic path
  //    from one degree to another, ignoring edge weights.
  //
  //    This is used to explain why certain patterns are
  //    harder: a pattern that jumps over more graph nodes
  //    is harder for a beginner.
  //
  //    Graph: 8 vertices, edges between every pair of degrees
  //    that appear consecutively in any known pattern.
  //    |V| = 8, |E| ≤ 56 (complete directed graph)
  //    BFS: O(V + E)
  // ═══════════════════════════════════════════════════════════

  // Adjacency list: SCALE_GRAPH[degree] = [neighbour degrees]
  // Built from all patterns in both difficulty levels.
  var SCALE_GRAPH = {};
  for (var d = 0; d < 8; d++) SCALE_GRAPH[d] = [];

  // Add directed edges for every consecutive pair in every pattern
  // (populated lazily once patterns are available)
  window._buildScaleGraph = function(patterns) {
    // Reset
    for (var d = 0; d < 8; d++) SCALE_GRAPH[d] = [];

    patterns.forEach(function(p) {
      for (var i = 0; i < p.degrees.length - 1; i++) {
        var from = p.degrees[i];
        var to   = p.degrees[i + 1];
        if (SCALE_GRAPH[from].indexOf(to) === -1) {
          SCALE_GRAPH[from].push(to);
        }
      }
    });
  };

  // BFS: shortest path (min hops) from fromDeg to toDeg
  window.bfsShortestPath = function(fromDeg, toDeg) {
    if (fromDeg === toDeg) {
      window.daaStats.bfs = { nodesVisited: 1, pathLength: 0, path: [fromDeg] };
      window.updateDAAPanel && window.updateDAAPanel();
      return [fromDeg];
    }

    var visited  = {};
    var queue    = [[fromDeg]];  // queue of paths
    var nodesVisited = 0;
    visited[fromDeg] = true;

    while (queue.length > 0) {
      var path = queue.shift();
      var node = path[path.length - 1];
      nodesVisited++;

      var neighbours = SCALE_GRAPH[node] || [];
      for (var i = 0; i < neighbours.length; i++) {
        var next = neighbours[i];
        if (!visited[next]) {
          visited[next] = true;
          var newPath = path.concat([next]);
          if (next === toDeg) {
            window.daaStats.bfs = {
              nodesVisited: nodesVisited,
              pathLength:   newPath.length - 1,
              path:         newPath
            };
            window.updateDAAPanel && window.updateDAAPanel();
            return newPath;
          }
          queue.push(newPath);
        }
      }
    }

    // No path found (disconnected graph)
    window.daaStats.bfs = { nodesVisited: nodesVisited, pathLength: -1, path: [] };
    window.updateDAAPanel && window.updateDAAPanel();
    return null;
  };


  // ═══════════════════════════════════════════════════════════
  // Weakness map — tracks cumulative pitch error per degree
  // Updated by comparisonEngine each scoring interval.
  // ═══════════════════════════════════════════════════════════
  window.degreeWeakness = {};  // degree → cumulative abs cents error
  for (var d = 0; d < 8; d++) window.degreeWeakness[d] = 0;

  window.recordDegreeError = function(degree, absCents) {
    if (degree >= 0 && degree < 8) {
      window.degreeWeakness[degree] = (window.degreeWeakness[degree] || 0) + absCents;
    }
  };


  // ═══════════════════════════════════════════════════════════
  // DAA Panel — live display of algorithm stats in the UI
  // ═══════════════════════════════════════════════════════════
  window.updateDAAPanel = function() {
    var s = window.daaStats;

    var dtwEl = document.getElementById('daa-dtw');
    if (dtwEl && s.dtw.ops > 0) {
      dtwEl.innerHTML =
        '<span class="daa-algo">DP · DTW</span>' +
        ' <span class="daa-complexity">O(n·m)</span>' +
        ' <span class="daa-detail">n=' + s.dtw.n +
        ' m=' + s.dtw.m +
        ' ops=' + s.dtw.ops.toLocaleString() +
        (s.dtw.lastScore !== null ? ' · score=' + s.dtw.lastScore + '%' : '') +
        '</span>';
    }

    var greedyEl = document.getElementById('daa-greedy');
    if (greedyEl && s.greedy.patternsEvaluated > 0) {
      greedyEl.innerHTML =
        '<span class="daa-algo">Greedy</span>' +
        ' <span class="daa-complexity">O(p·d)</span>' +
        ' <span class="daa-detail">patterns=' + s.greedy.patternsEvaluated +
        ' cmp=' + s.greedy.comparisons +
        ' → <em>' + s.greedy.chosen + '</em></span>';
    }

    var bfsEl = document.getElementById('daa-bfs');
    if (bfsEl && s.bfs.pathLength >= 0) {
      var pathStr = s.bfs.path.length > 0
        ? s.bfs.path.map(function(d) {
            return window.sargamNames ? window.sargamNames[d] : d;
          }).join('→')
        : '—';
      bfsEl.innerHTML =
        '<span class="daa-algo">BFS · Graph</span>' +
        ' <span class="daa-complexity">O(V+E)</span>' +
        ' <span class="daa-detail">visited=' + s.bfs.nodesVisited +
        ' hops=' + s.bfs.pathLength +
        ' path=' + pathStr + '</span>';
    }

    var acEl = document.getElementById('daa-autocorr');
    if (acEl) {
      acEl.innerHTML =
        '<span class="daa-algo">Auto-Corr</span>' +
        ' <span class="daa-complexity">O(n²)</span>' +
        ' <span class="daa-detail">n=' + s.autocorr.n.toLocaleString() +
        ' ops≈' + (s.autocorr.ops / 1000000).toFixed(1) + 'M / frame</span>';
    }
  };


  // ── Pitch log: comparisonEngine feeds detected freqs here ──
  window.pitchLog = [];
  window.logPitch = function(freq) {
    if (freq > 0) window.pitchLog.push(freq);
    // Cap log to last 200 samples (~20s at 100ms intervals)
    if (window.pitchLog.length > 200) window.pitchLog.shift();
  };

  // Reset pitch log on new pattern
  window.resetPitchLog = function() {
    window.pitchLog = [];
    for (var d = 0; d < 8; d++) window.degreeWeakness[d] = 0;
  };

})();
