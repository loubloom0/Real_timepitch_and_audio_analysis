/*
  ╔══════════════════════════════════════════════════════════╗
  ║            RAGA ALANKAR TRAINER — songEngine.js          ║
  ║                                                          ║
  ║  Purpose: Karaoke-style song practice mode.              ║
  ║                                                          ║
  ║  How it works:                                           ║
  ║    • Loads .json song files (from /songs/ folder or      ║
  ║      pasted manually into the JSON editor).              ║
  ║    • Each song has a "notes" array: degree + lyric.      ║
  ║    • When a song is activated, its degrees are passed    ║
  ║      to setActiveAlankar() — the same comparisonEngine   ║
  ║      pipeline used for alankars.                         ║
  ║    • The note-row chips show the lyric word below the    ║
  ║      sargam name, giving the karaoke effect.             ║
  ║                                                          ║
  ║  Song JSON format (see /songs/*.json for examples):      ║
  ║    {                                                      ║
  ║      "id":          "unique_id",                         ║
  ║      "title":       "Display Name",                      ║
  ║      "raga":        "Yaman",                             ║
  ║      "difficulty":  "beginner" | "intermediate",         ║
  ║      "description": "...",                               ║
  ║      "suggestedTonic": "C",   (optional)                 ║
  ║      "suggestedOctave": 3,    (optional)                 ║
  ║      "notes": [                                          ║
  ║        { "degree": 0, "lyric": "Sa", "beats": 2 },      ║
  ║        ...                                               ║
  ║      ]                                                   ║
  ║    }                                                      ║
  ║                                                          ║
  ║  Exposes globals:                                        ║
  ║    window.loadSongFromObject(songObj)                    ║
  ║    window.activeSongNotes   — lyric map for renderer     ║
  ╚══════════════════════════════════════════════════════════╝
*/

(function SongEngine() {

  // ── Built-in bundled songs (so app works without a server) ──
  // These mirror the /songs/*.json files but are embedded here
  // so the app works when opened as a local file (file://).
  var BUNDLED_SONGS = [
    {
      id: 'yaman_ektara',
      title: 'Ek Tara (Raag Yaman)',
      raga: 'Yaman',
      difficulty: 'beginner',
      description: 'A gentle composition in Raag Yaman. Uses the characteristic teevra Ma (sharp fourth). Suggested tonic: C3.',
      suggestedTonic: 'C',
      suggestedOctave: 3,
      notes: [
        { degree: 0, lyric: 'Ek',   beats: 2 },
        { degree: 2, lyric: 'ta-',  beats: 1 },
        { degree: 4, lyric: '-ra',  beats: 1 },
        { degree: 5, lyric: 'bo-',  beats: 2 },
        { degree: 4, lyric: '-le',  beats: 2 },
        { degree: 2, lyric: 'Sa',   beats: 1 },
        { degree: 0, lyric: 'Re',   beats: 1 },
        { degree: 2, lyric: 'Ga',   beats: 2 },
        { degree: 4, lyric: 'prem', beats: 2 },
        { degree: 5, lyric: 'ki',   beats: 1 },
        { degree: 7, lyric: 'ba-',  beats: 2 },
        { degree: 6, lyric: '-ni',  beats: 1 },
        { degree: 5, lyric: 'su-',  beats: 1 },
        { degree: 4, lyric: '-na',  beats: 2 },
        { degree: 2, lyric: 're',   beats: 2 },
        { degree: 0, lyric: 'man',  beats: 4 }
      ]
    },
    {
      id: 'bhairavi_babulmora',
      title: 'Babul Mora (Raag Bhairavi)',
      raga: 'Bhairavi',
      difficulty: 'intermediate',
      description: 'A famous thumri by Nawab Wajid Ali Shah. Deeply emotive composition. Suggested tonic: D3.',
      suggestedTonic: 'D',
      suggestedOctave: 3,
      notes: [
        { degree: 5, lyric: 'Ba-',   beats: 2 },
        { degree: 4, lyric: '-bul',  beats: 2 },
        { degree: 5, lyric: 'mo-',   beats: 2 },
        { degree: 4, lyric: '-ra',   beats: 2 },
        { degree: 2, lyric: 'nai-',  beats: 2 },
        { degree: 1, lyric: '-har',  beats: 2 },
        { degree: 0, lyric: 'chhu-', beats: 2 },
        { degree: 0, lyric: '-to',   beats: 4 },
        { degree: 2, lyric: 'ja-',   beats: 2 },
        { degree: 4, lyric: '-ye',   beats: 4 },
        { degree: 5, lyric: 'Sa-',   beats: 2 },
        { degree: 5, lyric: '-hib',  beats: 2 },
        { degree: 6, lyric: 'mera',  beats: 2 },
        { degree: 5, lyric: 'lu-',   beats: 2 },
        { degree: 4, lyric: '-ta',   beats: 2 },
        { degree: 2, lyric: 'ja-',   beats: 2 },
        { degree: 0, lyric: '-ye',   beats: 4 }
      ]
    },
    {
      id: 'lag_ja_gale',
      title: 'Lag Ja Gale (Lata Mangeshkar)',
      raga: 'Bhimpalasi',
      difficulty: 'beginner',
      description: 'Iconic 1964 Bollywood melody, one of Lata Mangeshkar\'s most beloved songs. Suggested tonic: G3.',
      suggestedTonic: 'G',
      suggestedOctave: 3,
      notes: [
        { degree: 4, lyric: 'Lag',  beats: 2 },
        { degree: 5, lyric: 'ja',   beats: 2 },
        { degree: 4, lyric: 'ga-',  beats: 2 },
        { degree: 2, lyric: '-le',  beats: 4 },
        { degree: 2, lyric: 'ke',   beats: 1 },
        { degree: 4, lyric: 'phir', beats: 2 },
        { degree: 5, lyric: 'ye',   beats: 2 },
        { degree: 4, lyric: 'ha-',  beats: 2 },
        { degree: 2, lyric: '-sin', beats: 2 },
        { degree: 0, lyric: 'raat', beats: 4 },
        { degree: 2, lyric: 'ho',   beats: 2 },
        { degree: 4, lyric: 'na',   beats: 2 },
        { degree: 5, lyric: 'ho',   beats: 4 },
        { degree: 4, lyric: 'mil',  beats: 2 },
        { degree: 2, lyric: 'ke',   beats: 2 },
        { degree: 1, lyric: 'bhi',  beats: 2 },
        { degree: 0, lyric: 'hum',  beats: 4 }
      ]
    }
  ];

  // ── State ─────────────────────────────────────────────────
  var library       = [];   // all loaded song objects
  var activeSong    = null; // currently selected song

  // Expose lyric map globally so renderAlankarNotes can pick it up
  window.activeSongNotes = null;   // array of note objects for active song

  // ── PATCH: override renderAlankarNotes to inject lyrics ──
  // We wrap the original function once songEngine loads.
  // This means lyrics show automatically when a song is active.
  var _origRender = null;

  function patchRenderer() {
    if (typeof window.renderAlankarNotes !== 'function') {
      // alankarEngine hasn't loaded yet — retry after a tick
      setTimeout(patchRenderer, 50);
      return;
    }
    _origRender = window.renderAlankarNotes;

    window.renderAlankarNotes = function(degrees, currentIdx) {
      // Call original to build chips
      _origRender(degrees, currentIdx);

      // If a song is active, inject lyrics into chips
      if (window.activeSongNotes) {
        window.activeSongNotes.forEach(function(noteObj, i) {
          var chip = document.getElementById('note-' + i);
          if (!chip) return;
          // Add or update lyric line
          var existing = chip.querySelector('.lyric-line');
          if (!existing) {
            existing = document.createElement('div');
            existing.className = 'lyric-line';
            chip.appendChild(existing);
          }
          existing.textContent = noteObj.lyric || '';
        });
      }
    };
  }

  // ── Render the song library list ─────────────────────────
  function renderLibrary() {
    var list = document.getElementById('song-list');
    if (!list) return;
    list.innerHTML = '';

    if (library.length === 0) {
      list.innerHTML = '<span class="song-empty">No songs loaded yet. Use the JSON editor below to add songs.</span>';
      return;
    }

    library.forEach(function(song) {
      var card = document.createElement('div');
      card.className = 'song-card' + (activeSong && activeSong.id === song.id ? ' active' : '');
      card.innerHTML =
        '<div class="song-card-title">' + escHtml(song.title) + '</div>' +
        '<div class="song-card-meta">' +
          '<span class="song-badge">' + escHtml(song.raga || '—') + '</span>' +
          '<span class="song-badge song-badge-diff">' + escHtml(song.difficulty || '—') + '</span>' +
          '<span class="song-note-count">' + (song.notes ? song.notes.length : 0) + ' notes</span>' +
        '</div>' +
        '<div class="song-card-desc">' + escHtml(song.description || '') + '</div>';

      card.addEventListener('click', function() {
        selectSong(song);
      });
      list.appendChild(card);
    });
  }

  // ── Select and activate a song ────────────────────────────
  function selectSong(song) {
    activeSong             = song;
    window.activeSongNotes = song.notes;

    // Highlight card
    document.querySelectorAll('.song-card').forEach(function(c) {
      c.classList.remove('active');
    });
    renderLibrary();

    // Show song info + load button
    var infoEl = document.getElementById('song-active-info');
    if (infoEl) {
      infoEl.innerHTML =
        '<span class="song-active-title">' + escHtml(song.title) + '</span>' +
        (song.suggestedTonic
          ? ' <span class="song-tonic-hint">Suggested tonic: <strong>' +
            escHtml(song.suggestedTonic + (song.suggestedOctave || '')) +
            '</strong></span>'
          : '');
    }

    document.getElementById('song-load-btn').disabled = false;
  }

  // ── Load selected song into the practice engine ──────────
  function loadActiveSong() {
    if (!activeSong || !activeSong.notes || activeSong.notes.length === 0) return;

    var degrees = activeSong.notes.map(function(n) { return n.degree; });

    // Switch tonic if suggested
    if (activeSong.suggestedTonic) {
      var note = activeSong.suggestedTonic;
      var oct  = activeSong.suggestedOctave || 3;
      // Programmatically click the right tonic button
      var tonicBtn = document.querySelector('.tonic-btn[data-note="' + note + '"]');
      if (tonicBtn && !tonicBtn.classList.contains('active')) {
        tonicBtn.click();
      }
      // Set octave
      var octBtn = document.querySelector('#octave-seg .seg-btn[data-oct="' + oct + '"]');
      if (octBtn && !octBtn.classList.contains('active')) {
        octBtn.click();
      }
    }

    // Update pattern info display
    document.getElementById('pattern-info').textContent =
      activeSong.title + ' · ' + degrees.length + ' notes';

    // Remove score panel if visible
    document.getElementById('score-panel').classList.remove('visible');
    document.getElementById('status-line').textContent = 'Sing to begin…';

    // Render chips with lyrics via the patched renderer
    if (typeof window.renderAlankarNotes === 'function') {
      window.renderAlankarNotes(degrees, 0);
    }

    // Enable control buttons
    document.getElementById('next-btn').disabled   = false;
    document.getElementById('repeat-btn').disabled = false;

    // Hand off to comparison engine
    if (typeof window.setActiveAlankar === 'function') {
      window.setActiveAlankar(degrees, activeSong.title);
    }

    // Also update shared globals used by alankarEngine
    window.currentAlankarDegrees = degrees;
    window.currentNoteIndex      = 0;

    // Scroll to alankar panel
    var alankarPanel = document.getElementById('pattern-info');
    if (alankarPanel) alankarPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ── Parse and add a song from JSON text ──────────────────
  function importFromJson(jsonText) {
    var statusEl = document.getElementById('song-import-status');
    try {
      var obj = JSON.parse(jsonText);

      // Support both single song object and array of songs
      var songs = Array.isArray(obj) ? obj : [obj];
      var added = 0;
      songs.forEach(function(s) {
        if (!s.id || !s.title || !Array.isArray(s.notes)) {
          throw new Error('Song must have id, title, and notes array.');
        }
        // Remove any existing song with same id
        library = library.filter(function(x) { return x.id !== s.id; });
        library.push(s);
        added++;
      });

      renderLibrary();
      setStatus(statusEl, '✓ Added ' + added + ' song(s) to library.', 'ok');
      document.getElementById('song-json-editor').value = '';
    } catch (e) {
      setStatus(statusEl, '✗ ' + e.message, 'err');
    }
  }

  function setStatus(el, msg, type) {
    if (!el) return;
    el.textContent = msg;
    el.className   = 'song-import-status ' + (type === 'err' ? 'err' : 'ok');
    setTimeout(function() { el.textContent = ''; el.className = 'song-import-status'; }, 4000);
  }

  // ── Try to load songs from /songs/ via fetch ──────────────
  // This works when served via a local HTTP server.
  // Falls back silently if running as file://.
  var SONG_FILES = [
    'songs/raag_yaman_ektara.json',
    'songs/bhairavi_babulmora.json',
    'songs/lag_ja_gale.json'
  ];

  function tryFetchSongs() {
    var promises = SONG_FILES.map(function(path) {
      return fetch(path)
        .then(function(r) { return r.ok ? r.json() : null; })
        .catch(function() { return null; });
    });
    Promise.all(promises).then(function(results) {
      results.forEach(function(s) {
        if (s && s.id) {
          library = library.filter(function(x) { return x.id !== s.id; });
          library.push(s);
        }
      });
      renderLibrary();
    });
  }

  // ── HTML helpers ─────────────────────────────────────────
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Build the Song Library UI panel ──────────────────────
  function buildUI() {
    var app = document.querySelector('.app');
    if (!app) return;

    // Insert Song panel before the score panel
    var scorePanel = document.getElementById('score-panel');
    var panel = document.createElement('div');
    panel.className = 'panel';
    panel.id = 'song-panel';
    panel.innerHTML = [
      '<div class="panel-title">▸ Song Library</div>',

      // Library list
      '<div id="song-list" class="song-list">',
        '<span class="song-empty">Loading songs…</span>',
      '</div>',

      // Active song info + load button
      '<div class="song-active-row">',
        '<div id="song-active-info" class="song-active-info">No song selected</div>',
        '<button class="btn-primary" id="song-load-btn" disabled>▶ Practice Song</button>',
      '</div>',

      // Collapsible JSON editor
      '<details class="song-editor-details">',
        '<summary class="song-editor-summary">＋ Add Custom Song (JSON)</summary>',
        '<div class="song-editor-body">',
          '<p class="song-editor-hint">',
            'Paste a song JSON object or array below. ',
            'Each note needs: <code>degree</code> (0–7), <code>lyric</code> (text), <code>beats</code> (number).<br>',
            'See the <a href="songs/raag_yaman_ektara.json" target="_blank" class="song-link">sample JSON files</a> in the /songs/ folder for the full format.',
          '</p>',
          '<textarea id="song-json-editor" class="song-json-editor" rows="12" spellcheck="false" placeholder=\'{ "id": "my_song", "title": "My Song", "raga": "Bhairav", "difficulty": "beginner", "description": "...", "notes": [ { "degree": 0, "lyric": "Sa", "beats": 2 } ] }\'></textarea>',
          '<div class="song-editor-actions">',
            '<button class="btn-primary" id="song-import-btn">Import Song</button>',
            '<span id="song-import-status" class="song-import-status"></span>',
          '</div>',
        '</div>',
      '</details>'
    ].join('');

    app.insertBefore(panel, scorePanel);

    // Bind import button
    document.getElementById('song-import-btn').addEventListener('click', function() {
      var text = document.getElementById('song-json-editor').value.trim();
      if (!text) return;
      importFromJson(text);
    });

    // Bind load button
    document.getElementById('song-load-btn').addEventListener('click', function() {
      loadActiveSong();
    });
  }

  // ── Public API ────────────────────────────────────────────
  window.loadSongFromObject = function(songObj) {
    if (!songObj || !songObj.id) return;
    library = library.filter(function(x) { return x.id !== songObj.id; });
    library.push(songObj);
    renderLibrary();
    selectSong(songObj);
  };

  // ── Boot ─────────────────────────────────────────────────
  // Build UI, then load bundled songs, then try fetch
  document.addEventListener('DOMContentLoaded', function() {
    buildUI();
    // Load bundled songs first (always available)
    library = BUNDLED_SONGS.slice();
    renderLibrary();
    // Try to load from /songs/ folder too (works with local server)
    tryFetchSongs();
    // Patch renderer after alankarEngine has loaded
    patchRenderer();
  });

})();
