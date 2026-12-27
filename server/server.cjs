const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const store = require('./store.cjs');
const defaults = require('./defaults.cjs');
const events = require('./events.cjs');
const templates = require('./templates.cjs');
const songtreasures = require('./sources/songtreasures.cjs');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

function lanIps() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

// Keep in sync with src/shared/slides.ts.
function slideKeys(song) {
  if (!song?.order) return [];
  return song.order.filter((k) => Object.values(song.lyrics).some((l) => l[k]?.length));
}

const META = ['title', 'number', 'collection', 'collectionKey', 'author', 'year', 'composer', 'copyright', 'key', 'header'];

// A medley stores only its parts. Slide keys become "<part>:<verse>" so parts never collide.
function resolveMedley(song, getRaw) {
  if (!song?.medley) return song;
  const out = { ...song, order: [], lyrics: {}, parts: [] };
  song.medley.forEach((p, i) => {
    const src = getRaw(p.songId);
    if (!src) return;
    const meta = Object.fromEntries(META.map((k) => [k, src[k]]));
    out.parts[i] = { songId: src.id, ...meta };
    const keys = p.keys?.length ? p.keys : src.order;
    for (const k of keys) out.order.push(`${i}:${k}`);
    for (const [lang, verses] of Object.entries(src.lyrics ?? {}))
      for (const k of new Set(keys)) if (verses[k]) (out.lyrics[lang] ??= {})[`${i}:${k}`] = verses[k];
  });
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    // A letter such as "ł" MAY be split between two chunks.
    req.setEncoding('utf8');
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

function sendJson(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function songSummary(s) {
  const titles = Object.values(s.title ?? {});
  const firstLines = Object.values(s.lyrics ?? {}).map((l) => l[s.order?.[0]]?.[0] ?? '');
  return {
    id: s.id,
    number: s.number ?? null,
    collection: s.collection ?? '',
    collectionKey: s.collectionKey ?? s.collection ?? '',
    title: s.title,
    medley: s.medley?.length ?? 0,
    source: s.source ?? '',
    versionOf: s.versionOf ?? null,
    versionName: s.versionName ?? '',
    header: s.header ?? 'full',
    languages: Object.keys(s.lyrics ?? {}).filter((l) => Object.values(s.lyrics[l]).some((v) => v.length)),
    slides: slideKeys(s).length,
    search: [s.number, s.collection, ...titles, ...firstLines].join(' ').toLowerCase(),
  };
}

function startServer({ port, dataDir, distDir, getSongTreasuresToken = null }) {
  const db = store.open(dataDir);
  const getSong = (id) => resolveMedley(db.getSong(id), db.getSong);
  const state = db.state;
  const clients = new Set();
  let songsVersion = 0;
  let importStatus = { running: false, done: 0, total: 0, message: '', error: '' };
  let stToken = null;
  let stTokenAt = 0;

  // Token MUST be refreshed well before Firebase's 1 h expiry.
  async function stTokenGet(interactive) {
    if (!getSongTreasuresToken) throw new Error('SongTreasures sign-in works only in the desktop app.');
    if (!interactive && stToken && Date.now() - stTokenAt < 40 * 60e3) return stToken;
    const t = await getSongTreasuresToken({ interactive });
    if (!t) throw Object.assign(new Error('Not signed in to SongTreasures.'), { code: 401 });
    stToken = t;
    stTokenAt = Date.now();
    return t;
  }

  // Follows a SongTreasures band session. The leader's song is only suggested, never put live.
  const hasStSongs = () => !!state.stImport?.collections?.length || db.listSongs().some((s) => s.source === 'songtreasures');
  let stSession = { code: '', suggestion: null, error: '' };
  let stTimer = null;

  function stSongFor(songbookId, number) {
    const col = state.stImport?.collections?.find((c) => c.id === songbookId);
    if (!col || number == null) return null;
    return db.listSongs().find((s) => s.source === 'songtreasures' && s.collection === col.name && s.number === number) ?? null;
  }

  async function stPoll() {
    const code = stSession.code;
    if (!code) return;
    try {
      const r = await songtreasures.readBandSession(await stTokenGet(false), code);
      if (stSession.code !== code) return;
      const song = stSongFor(r.songbookId, r.songNumber);
      const col = state.stImport?.collections?.find((c) => c.id === r.songbookId);
      const suggestion = r.songNumber == null ? null : {
        songId: song?.id ?? null,
        number: r.songNumber,
        collection: song?.collectionKey ?? col?.name ?? '',
        title: song ? (Object.values(song.title ?? {})[0] ?? '') : '',
        updatedAt: r.updatedAt,
      };
      const next = { code, suggestion, error: '' };
      if (JSON.stringify(next) !== JSON.stringify(stSession)) {
        stSession = next;
        broadcast();
      }
    } catch (e) {
      if (e.code === 401) stToken = null;
      if (stSession.code === code && stSession.error !== e.message) {
        stSession = { ...stSession, error: e.message };
        broadcast();
      }
    }
  }

  function stFollow(code) {
    clearInterval(stTimer);
    stTimer = null;
    stSession = { code: (code ?? '').trim().toUpperCase(), suggestion: null, error: '' };
    if (!stSession.code) return;
    stPoll();
    stTimer = setInterval(stPoll, 3000);
  }

  // A silent check, so the follow box shows only with a live SongTreasures sign-in.
  if (getSongTreasuresToken && hasStSongs()) stTokenGet(false).then(() => broadcast(), () => {});

  // Text size each display fitted to. Reported by the displays, not saved.
  const fitted = {};

  // How many browsers show each display right now.
  function connected() {
    const out = {};
    for (const c of clients) if (c.display) out[c.display] = (out[c.display] ?? 0) + 1;
    return out;
  }

  // A version belongs to its original. Without the original it stands on its own.
  const rootId = (id) => {
    const v = db.getSong(id)?.versionOf;
    return v && db.getSong(v) ? v : id;
  };
  const currentEvent = () => state.events.find((e) => e.id === state.eventId) ?? null;
  // Keep in sync with placeIn in src/shared/slides.ts.
  const placeIn = (ids, id) => (ids.includes(id) ? ids.indexOf(id) : ids.findIndex((x) => rootId(x) === rootId(id)));
  // The open event decides which version of a song is shown.
  const inEvent = (id) => currentEvent()?.ids.find((x) => rootId(x) === rootId(id)) ?? id;

  // The first audience display shows every language of the event, the others show the first one.
  function applyEventLanguages(ev) {
    const main = state.profiles.find((p) => p.mode !== 'confidence');
    for (const p of state.profiles) {
      const own = (ev.screens?.[p.id] ?? []).filter((l) => ev.languages.includes(l));
      p.languages = own.length ? own : p === main ? [...ev.languages] : ev.languages.slice(0, 1);
    }
  }
  // A screen keeps its choice when the languages of the event change.
  function keepScreens(ev, before) {
    // With one language there was nothing to choose.
    if (before.length < 2) return {};
    const main = state.profiles.find((p) => p.mode !== 'confidence')?.id;
    const added = ev.languages.filter((l) => !before.includes(l));
    const out = {};
    for (const [id, own] of Object.entries(ev.screens ?? {})) {
      const kept = own.filter((l) => ev.languages.includes(l));
      // The main screen showed every language, so it shows the new one too.
      if (id === main && before.every((l) => own.includes(l))) kept.push(...added);
      if (kept.length) out[id] = kept;
    }
    return out;
  }
  const cleanIds = (ids) => [...new Set((Array.isArray(ids) ? ids : []).filter((id) => db.getSong(id)))];
  const cleanLanguages = (codes) => {
    const known = (Array.isArray(codes) ? codes : []).filter((c) => state.languages.some((l) => l.code === c));
    return known.length ? [...new Set(known)] : [state.languages[0].code];
  };

  const fullState = () => ({
    ...state,
    layouts: state.layouts.map(templates.slim),
    fitted,
    connected: connected(),
    liveSong: liveSong(),
    songsVersion,
    importStatus,
    stImport: state.stImport ?? null,
    stSession: { ...stSession, available: !!stToken && hasStSongs(), canSignIn: !!getSongTreasuresToken, signedIn: !!stToken },
    server: { port, ips: lanIps(), hostname: os.hostname(), version: require('../package.json').version },
  });

  // Sung-language overrides travel on the song so every display reads them the same way.
  function liveSong() {
    const s = state.live.songId ? getSong(state.live.songId) : null;
    return s && state.sung[s.id] ? { ...s, sung: state.sung[s.id] } : s;
  }

  function broadcast() {
    const msg = JSON.stringify({ type: 'state', state: fullState() });
    for (const c of clients) if (c.readyState === 1) c.send(msg);
  }

  function enabledIndices(songId) {
    const n = slideKeys(getSong(songId)).length;
    const off = new Set(state.disabled[songId] ?? []);
    const on = [...Array(n).keys()].filter((i) => !off.has(i));
    return on.length ? on : [...Array(n).keys()];
  }

  function collectionSongs(collectionKey) {
    return db
      .listSongs()
      .filter((s) => rootId(s.id) === s.id && (s.collectionKey ?? s.collection) === collectionKey)
      .sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9));
  }

  // A note key is a verse key ("c": every refrain) or "<verse key>#<n>" (only its n-th time).
  // Both MUST NOT exist for one verse, so a shared note is copied to each place first.
  function splitNote(songId, base) {
    const song = state.notes[songId];
    if (!song?.[base]) return;
    const times = slideKeys(getSong(songId)).filter((k) => k === base).length || 1;
    for (let n = 1; n <= times; n++) song[`${base}#${n}`] ??= structuredClone(song[base]);
    delete song[base];
  }
  function joinNotes(songId, base, keep) {
    const song = state.notes[songId];
    if (!song) return;
    if (song[keep]) song[base] = song[keep];
    for (const k of Object.keys(song)) if (k.startsWith(base + '#')) delete song[k];
    pruneNotes(songId, base);
  }
  function annotation(songId, key) {
    const [base, n] = String(key).split('#');
    if (n) splitNote(songId, base);
    else joinNotes(songId, base, `${base}#1`);
    const song = (state.notes[songId] ??= {});
    const v = (song[key] ??= { text: '', marks: {} });
    v.marks ??= {};
    v.comments ??= {};
    return v;
  }
  function pruneNotes(songId, key) {
    const v = state.notes[songId]?.[key];
    if (v && !v.text && !Object.keys(v.marks).length && !Object.keys(v.comments ?? {}).length) delete state.notes[songId][key];
    if (state.notes[songId] && !Object.keys(state.notes[songId]).length) delete state.notes[songId];
  }

  const actions = {
    stFollow({ code }) {
      stFollow(code);
    },
    setLive({ songId, slideIndex = 0 }) {
      // A deleted song MUST NOT empty the screens.
      if (!db.getSong(songId)) return false;
      const on = enabledIndices(songId);
      const target = on.find((i) => i >= slideIndex) ?? on[on.length - 1] ?? 0;
      state.live = { songId, slideIndex: target, blank: false };
    },
    step({ delta }) {
      const on = enabledIndices(state.live.songId);
      const cur = state.live.slideIndex;
      const next = delta > 0 ? on.find((i) => i > cur) : [...on].reverse().find((i) => i < cur);
      if (next !== undefined) state.live.slideIndex = next;
    },
    toggleVerse({ songId, index }) {
      const off = new Set(state.disabled[songId] ?? []);
      off.has(index) ? off.delete(index) : off.add(index);
      state.disabled[songId] = [...off].sort((a, b) => a - b);
      if (!state.disabled[songId].length) delete state.disabled[songId];
      if (state.live.songId !== songId || !off.has(state.live.slideIndex)) return;
      // Skipping the live verse moves on, but MUST NOT undo Blank.
      const { blank } = state.live;
      actions.setLive({ songId, slideIndex: state.live.slideIndex });
      state.live.blank = blank;
    },
    setAllVerses({ songId, enabled }) {
      if (enabled) delete state.disabled[songId];
      else state.disabled[songId] = [...Array(Math.max(0, slideKeys(getSong(songId)).length - 1)).keys()].map((i) => i + 1);
    },
    songStep({ delta }) {
      const cur = db.getSong(rootId(state.live.songId));
      if (!cur) return;
      const list = collectionSongs(cur.collectionKey ?? cur.collection);
      const i = list.findIndex((s) => s.id === cur.id);
      const next = list[i + delta];
      if (next) actions.setLive({ songId: inEvent(next.id) });
    },
    goNumber({ collectionKey, number }) {
      const key = String(collectionKey ?? '').toLowerCase();
      const song = db
        .listSongs()
        .find((s) => rootId(s.id) === s.id && String(s.collectionKey ?? s.collection ?? '').toLowerCase() === key && String(s.number) === String(number));
      if (song) actions.setLive({ songId: inEvent(song.id) });
    },
    blank({ value }) {
      state.live.blank = value ?? !state.live.blank;
    },
    clear() {
      state.live = { songId: null, slideIndex: 0, blank: false };
    },
    // The client picks the id, so it can open the new event at once.
    eventCreate({ id, name, date, languages, ids }) {
      if (typeof id !== 'string' || !id || state.events.some((e) => e.id === id)) return false;
      const ev = { id, name: '', date: '', languages: cleanLanguages(languages), screens: {}, ids: cleanIds(ids) };
      state.events.unshift(ev);
      actions.eventUpdate({ id, name, date });
    },
    eventUpdate({ id, name, date, languages, screens, ids }) {
      const ev = state.events.find((e) => e.id === id);
      if (!ev) return false;
      if (name !== undefined) ev.name = String(name).trim();
      if (date !== undefined) ev.date = /^\d{4}-\d\d-\d\d$/.test(date) ? date : '';
      if (ids !== undefined) ev.ids = cleanIds(ids);
      if (languages !== undefined) {
        const before = ev.languages;
        ev.languages = cleanLanguages(languages);
        ev.screens = keepScreens(ev, before);
      }
      if (screens !== undefined) ev.screens = { ...ev.screens, ...screens };
      if (ev.id === state.eventId && (languages !== undefined || screens !== undefined)) applyEventLanguages(ev);
    },
    // Empty id closes the event. A meeting without one uses the default language on every screen.
    eventOpen({ id }) {
      if (!id) {
        if (!state.eventId) return false;
        state.eventId = null;
        for (const p of state.profiles) p.languages = [state.languages[0].code];
        return;
      }
      const ev = state.events.find((e) => e.id === id);
      if (!ev) return false;
      state.eventId = id;
      applyEventLanguages(ev);
    },
    eventDelete({ id }) {
      state.events = state.events.filter((e) => e.id !== id);
      if (state.eventId === id) state.eventId = null;
    },
    // Annotations live in state, never on the song, so imports MUST NOT overwrite them.
    noteSet({ songId, key, text }) {
      const v = annotation(songId, key);
      v.text = String(text ?? '');
      pruneNotes(songId, key);
    },
    lineMark({ songId, key, line, mark }) {
      const v = annotation(songId, key);
      if (mark) v.marks[line] = String(mark);
      else delete v.marks[line];
      pruneNotes(songId, key);
    },
    lineComment({ songId, key, line, text }) {
      const v = annotation(songId, key);
      const t = String(text ?? '').trim();
      if (t) v.comments[line] = t;
      else delete v.comments[line];
      pruneNotes(songId, key);
    },
    markPresetsSet({ marks }) {
      if (Array.isArray(marks)) state.markPresets = [...new Set(marks.map((m) => String(m).trim()).filter(Boolean))];
    },
    // "all" uses the note at "keep" for every place the verse is sung. Otherwise each place gets its own copy.
    noteScope({ songId, key, all, keep }) {
      if (all) joinNotes(songId, key, keep);
      else splitNote(songId, key);
    },
    // Empty versionOf makes the song stand on its own again.
    songLink({ songId, versionOf, name }) {
      const song = db.getSong(songId);
      const to = versionOf ? rootId(versionOf) : null;
      if (!song || song.medley || song.source === 'songtreasures' || to === songId) return false;
      if (to && db.listSongs().some((s) => s.versionOf === songId)) return false;
      const { versionOf: _, versionName: __, ...rest } = song;
      db.saveSong(to ? { ...rest, versionOf: to, versionName: String(name ?? '').trim() } : rest);
      songsVersion++;
    },
    // key "*" sets the language for the whole song. A verse key overrides it. Empty lang clears.
    sungSet({ songId, key, lang }) {
      const m = (state.sung[songId] ??= {});
      if (lang) m[key] = String(lang);
      else delete m[key];
      if (!Object.keys(m).length) delete state.sung[songId];
    },
    // Empty layoutId puts the song back on the standard look.
    songLayoutSet({ songId, layoutId }) {
      if (state.layouts.some((l) => l.id === layoutId)) state.songLayouts[songId] = layoutId;
      else delete state.songLayouts[songId];
    },
    // Forces the standard look on every screen until switched back.
    layoutsOff({ value }) {
      state.layoutsOff = value ?? !state.layoutsOff;
    },
    layoutSave({ layout }) {
      try {
        layout = templates.normalize(layout);
      } catch {
        return false;
      }
      const i = state.layouts.findIndex((l) => l.id === layout.id);
      if (i === -1) state.layouts.push(layout);
      else state.layouts[i] = layout;
    },
    layoutDelete({ id }) {
      state.layouts = state.layouts.filter((l) => l.id !== id);
      for (const [songId, l] of Object.entries(state.songLayouts)) if (l === id) delete state.songLayouts[songId];
    },
    eventStep({ delta }) {
      const ids = (currentEvent()?.ids ?? []).filter((id) => db.getSong(id));
      if (!ids.length) return;
      const i = placeIn(ids, state.live.songId);
      const next = i === -1 ? 0 : Math.max(0, Math.min(i + delta, ids.length - 1));
      actions.setLive({ songId: ids[next] });
    },
    profileUpdate({ profile }) {
      const i = state.profiles.findIndex((p) => p.id === profile.id);
      if (i === -1) return false;
      const languages = profile.languages?.length ? profile.languages : state.profiles[i].languages;
      state.profiles[i] = { ...profile, languages: state.profiles[i].languages };
      if (languages.join() !== state.profiles[i].languages.join()) return actions.profileLanguages({ id: profile.id, languages });
    },
    profileAdd({ fromId, id, name }) {
      const src = state.profiles.find((p) => p.id === fromId) ?? defaults.baseProfile({});
      const copy = structuredClone(src);
      const taken = !id || state.profiles.some((p) => p.id === id);
      copy.id = taken ? 'display-' + crypto.randomBytes(3).toString('hex') : id;
      copy.name = String(name || src.name + ' (2)');
      state.profiles.push(copy);
    },
    profileDelete({ id }) {
      if (state.profiles.length > 1) state.profiles = state.profiles.filter((p) => p.id !== id);
    },
    profileReset({ id }) {
      const i = state.profiles.findIndex((x) => x.id === id);
      if (i === -1) return;
      const def = defaults.state().profiles.find((x) => x.id === id) ?? defaults.baseProfile({ id, name: state.profiles[i].name });
      // Languages belong to the event, not to the look.
      state.profiles[i] = { ...def, name: state.profiles[i].name, languages: state.profiles[i].languages };
    },
    profileLanguages({ id, languages }) {
      const p = state.profiles.find((x) => x.id === id);
      if (!p || !Array.isArray(languages) || !languages.length) return false;
      p.languages = languages;
      const ev = currentEvent();
      if (ev && languages.every((l) => ev.languages.includes(l))) ev.screens = { ...ev.screens, [id]: languages };
    },
    fontStep({ id, delta }) {
      const p = state.profiles.find((x) => x.id === id);
      if (!p) return;
      // A template with its own size is stepped instead, so the standard size stays untouched.
      const own = p.useLayouts && p.mode !== 'confidence' && !state.layoutsOff && state.layouts.find((l) => l.id === state.songLayouts[state.live.songId]);
      if (own && own.textSize) {
        own.textSize = Math.max(10, Math.min(own.textSize, fitted[id] ?? own.textSize) + delta);
        return;
      }
      if (!p.text.autoFit) {
        p.text.size = Math.max(10, p.text.size + delta);
        return;
      }
      // Step from the size the display really uses. Stepping the max alone shows no change while it is above the fitted size.
      const base = Math.min(p.text.maxSize, fitted[id] ?? p.text.maxSize);
      p.text.maxSize = Math.max(10, base + delta);
      if (p.text.minSize > p.text.maxSize) p.text.minSize = p.text.maxSize;
    },
    fitted({ id, size }) {
      if (typeof size !== 'number' || fitted[id] === size) return false;
      fitted[id] = size;
    },
    languagesSet({ languages }) {
      if (Array.isArray(languages) && languages.length) state.languages = languages;
    },
  };

  async function startImport({ collections, languages }, known, res) {
    if (importStatus.running) return sendJson(res, 409, { error: 'Import already running.' });
    const token = await stTokenGet(false);
    importStatus = { running: true, done: 0, total: 0, message: known ? 'Checking for updates…' : 'Starting…', error: '' };
    broadcast();
    songtreasures
      .importCollections({
        token,
        collections,
        languages,
        dataDir,
        known,
        save: (song) => {
          // Skipped verses are stored by position, so they MUST reset when the order changes.
          const prev = db.getSong(song.id);
          if (prev && JSON.stringify(prev.order) !== JSON.stringify(song.order)) delete state.disabled[song.id];
          db.saveSong(song);
        },
        progress: (p) => {
          importStatus = { ...importStatus, ...p };
          broadcast();
        },
      })
      .then((r) => {
        const message = known
          ? r.imported
            ? 'Updated: {changed}. New: {added}. Unchanged: {same}.'
            : 'Everything is up to date.'
          : 'Downloaded songs: {count} of {total}.';
        const vars = { changed: r.imported - r.added, added: r.added, same: r.unchanged, count: r.imported, total: r.total };
        importStatus = { running: false, done: r.total, total: r.total, message, vars, error: '' };
        if (state.stImport) state.stImport.lastSync = new Date().toISOString();
        db.saveState();
      })
      .catch((e) => {
        importStatus = { ...importStatus, running: false, error: e.message };
      })
      .finally(() => {
        songsVersion++;
        broadcast();
      });
    return sendJson(res, 202, { ok: true });
  }

  async function handleSongTreasures(req, res, url) {
    const route = url.pathname.replace('/api/st/', '');
    try {
      if (route === 'status') return sendJson(res, 200, { available: !!getSongTreasuresToken, signedIn: !!stToken });
      if (route === 'cancel' && req.method === 'POST') {
        if (getSongTreasuresToken) await getSongTreasuresToken({ cancel: true });
        return sendJson(res, 200, { ok: true });
      }
      if (route === 'login' && req.method === 'POST') {
        await stTokenGet(true);
        broadcast();
        return sendJson(res, 200, { ok: true });
      }
      if (route === 'collections') return sendJson(res, 200, await songtreasures.listCollections(await stTokenGet(false), dataDir));
      if (route === 'import' && req.method === 'POST') {
        const { collections, languages, languageNames = {} } = await readBody(req);
        for (const code of languages)
          if (!state.languages.some((l) => l.code === code)) state.languages.push({ code, name: languageNames[code] ?? code });
        // Remembered for "Check for updates".
        const prev = state.stImport ?? { collections: [], languages: [] };
        const cols = [...prev.collections.filter((c) => !collections.some((n) => n.id === c.id)), ...collections];
        state.stImport = { collections: cols, languages: [...new Set([...prev.languages, ...languages])], lastSync: prev.lastSync ?? null };
        db.saveState();
        return startImport({ collections, languages }, null, res);
      }
      // A full re-import fetches every song again, changed or not.
      if ((route === 'resync' || route === 'reimport') && req.method === 'POST') {
        let cfg = state.stImport;
        const imported = db.listSongs().filter((s) => s.source === 'songtreasures');
        if (!cfg?.collections?.length && imported.length) {
          // Imports from before stImport existed: rebuild the config from the stored songs.
          const names = new Set(imported.map((s) => s.collection));
          const all = await songtreasures.listCollections(await stTokenGet(false), dataDir);
          const langs = [...new Set(imported.flatMap((s) => Object.keys(s.lyrics)))];
          const order = state.languages.map((l) => l.code);
          langs.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
          cfg = state.stImport = { collections: all.filter((c) => names.has(c.name)), languages: langs, lastSync: null };
          db.saveState();
        }
        if (!cfg?.collections?.length) return sendJson(res, 400, { error: 'Import a collection first.' });
        if (route === 'reimport') return startImport(cfg, null, res);
        const known = new Map(db.listSongs().filter((s) => s.source === 'songtreasures').map((s) => [s.id, s.remoteUpdatedAt ?? null]));
        return startImport(cfg, known, res);
      }
      return sendJson(res, 404, { error: 'not found' });
    } catch (e) {
      if (e.code === 401) stToken = null;
      return sendJson(res, e.code === 401 ? 401 : 500, { error: e.message });
    }
  }

  async function handleEvent(req, res, url) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
    const route = url.pathname.replace('/api/event/', '');
    const body = await readBody(req);
    if (route === 'export') {
      const event = state.events.find((x) => x.id === body.id);
      if (!event) return sendJson(res, 404, { error: 'not found' });
      return sendJson(res, 200, events.build({ event, state, getSong: db.getSong }));
    }
    if (route !== 'check' && route !== 'import') return sendJson(res, 404, { error: 'not found' });
    try {
      events.validate(body.event);
      events.matchByText(body.event, db.listSongs, db.getSong);
    } catch (e) {
      return sendJson(res, e.status ?? 500, { error: e.message });
    }
    if (route === 'check') {
      const p = events.plan(body.event, state, db.getSong);
      const title = (s) => [s.collectionKey, s.number, Object.values(s.title)[0]].filter((x) => x != null && x !== '').join(' ');
      return sendJson(res, 200, {
        name: body.event.setlist.name,
        items: body.event.setlist.ids.length,
        added: p.added.length,
        changed: [...p.changed.map(title), ...p.changedLayouts.map((l) => l.name)],
      });
    }
    const result = events.apply(body.event, body, state, db.getSong, db.saveSong, () => crypto.randomBytes(4).toString('hex'));
    if (result.id === state.eventId) applyEventLanguages(currentEvent());
    // A replaced live song MAY have fewer verses now.
    const last = slideKeys(getSong(state.live.songId)).length - 1;
    state.live.slideIndex = Math.max(0, Math.min(state.live.slideIndex, last));
    songsVersion++;
    db.saveState();
    broadcast();
    return sendJson(res, 200, result);
  }

  // GET /<id> is the full template with fonts and scene. POST imports a template file.
  async function handleTemplates(req, res, url) {
    if (req.method === 'GET') {
      const found = state.layouts.find((l) => l.id === decodeURIComponent(url.pathname.replace('/api/templates/', '')));
      return found ? sendJson(res, 200, url.searchParams.has('file') ? templates.wrap(found) : found) : sendJson(res, 404, { error: 'not found' });
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
    try {
      const { file, replace } = await readBody(req);
      const layout = templates.unwrap(file);
      if (!replace && state.layouts.some((l) => l.id === layout.id)) return sendJson(res, 409, { name: layout.name });
      actions.layoutSave({ layout });
      db.saveState();
      broadcast();
      return sendJson(res, 200, layout);
    } catch (e) {
      return sendJson(res, e.status ?? 500, { error: e.message });
    }
  }

  async function handleApi(req, res, url) {
    if (url.pathname.startsWith('/api/st/')) return handleSongTreasures(req, res, url);
    if (url.pathname.startsWith('/api/templates')) return handleTemplates(req, res, url);
    if (url.pathname.startsWith('/api/event/')) return handleEvent(req, res, url);
    const m = url.pathname.match(/^\/api\/songs(?:\/(.+))?$/);
    if (!m) return sendJson(res, 404, { error: 'not found' });
    const id = m[1] && decodeURIComponent(m[1]);

    if (req.method === 'GET' && !id) return sendJson(res, 200, db.listSongs().map(songSummary));
    if (req.method === 'GET') {
      const s = getSong(id);
      return s ? sendJson(res, 200, s) : sendJson(res, 404, { error: 'not found' });
    }
    // A version starts as a full copy, with its notes, skipped verses and LED look.
    if (req.method === 'POST' && id?.endsWith('/version')) {
      const from = db.getSong(id.slice(0, -'/version'.length));
      if (!from || from.medley) return sendJson(res, 404, { error: 'not found' });
      const { name } = await readBody(req);
      const { source: _, remoteUpdatedAt: __, ...copy } = structuredClone(from);
      const song = { ...copy, id: 'local-' + crypto.randomBytes(4).toString('hex'), versionOf: rootId(from.id), versionName: String(name ?? '').trim() };
      db.saveSong(song);
      for (const k of ['notes', 'disabled', 'sung', 'songLayouts']) if (state[k][from.id]) state[k][song.id] = structuredClone(state[k][from.id]);
      songsVersion++;
      db.saveState();
      broadcast();
      return sendJson(res, 200, song);
    }
    if (req.method === 'POST' && !id) {
      const song = await readBody(req);
      const prev = song.id ? db.getSong(song.id) : null;
      if (prev?.source === 'songtreasures') return sendJson(res, 403, { error: 'The original text is locked. Make your own version instead.' });
      // Skipped verses are stored by position, so they MUST reset when the order changes.
      if (prev && !song.medley && JSON.stringify(prev.order) !== JSON.stringify(song.order)) delete state.disabled[song.id];
      // Derived fields MUST NOT be stored on a medley.
      if (song.medley) for (const k of ['order', 'lyrics', 'parts', 'sung']) delete song[k];
      if (!song.id) song.id = 'local-' + crypto.randomBytes(4).toString('hex');
      db.saveSong(song);
      // A shorter live song MUST NOT leave the position past its end.
      if (state.live.songId === song.id) state.live.slideIndex = Math.max(0, Math.min(state.live.slideIndex, slideKeys(getSong(song.id)).length - 1));
      songsVersion++;
      db.saveState();
      broadcast();
      return sendJson(res, 200, song);
    }
    if (req.method === 'DELETE' && id) {
      // Events fall back to the original of a deleted version.
      const root = rootId(id);
      for (const ev of state.events) ev.ids = [...new Set(ev.ids.map((x) => (x === id ? root : x)))].filter((x) => x !== id);
      for (const s of db.listSongs()) if (s.versionOf === id) { const { versionOf: _, versionName: __, ...rest } = s; db.saveSong(rest); }
      db.deleteSong(id);
      for (const k of ['sung', 'songLayouts', 'notes', 'disabled']) delete state[k][id];
      if (state.live.songId === id) actions.clear();
      songsVersion++;
      db.saveState();
      broadcast();
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 405, { error: 'method not allowed' });
  }

  // Printable event for musicians. Opens in the system browser.
  function servePrint(res, id) {
    const ev = state.events.find((e) => e.id === id) ?? currentEvent();
    const name = ev?.name || ev?.date || 'SongPresentation';
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const langs = state.languages.map((l) => l.code);
    const rows = (ev?.ids ?? [])
      .map((id) => getSong(id))
      .filter(Boolean)
      .map((s, i) => {
        const titles = langs.map((l) => s.title?.[l]).filter(Boolean);
        const parts = (s.parts ?? []).filter(Boolean).map((p) => `${esc(p.collectionKey ?? '')} ${esc(p.number ?? '')} ${esc(langs.map((l) => p.title?.[l]).find(Boolean) ?? '')}${p.key ? ` (${esc(p.key)})` : ''}`);
        const sub = parts.length ? `<br><span>${parts.join(' → ')}</span>` : titles[1] ? `<br><span>${esc(titles[1])}</span>` : '';
        return `<tr><td class="i">${i + 1}</td><td class="c">${esc(s.collectionKey)} ${esc(s.number ?? '')}</td><td><b>${esc(titles[0] ?? '')}</b>${s.versionName ? ` <span>(${esc(s.versionName)})</span>` : ''}${sub}</td><td class="k">${esc(s.key ?? '')}</td></tr>`;
      })
      .join('');
    const html = `<!doctype html><meta charset="utf-8"><title>${esc(name)}</title>
<style>body{font:15px/1.4 system-ui,sans-serif;margin:40px;color:#1d1c1a}h1{font-size:22px;margin:0 0 16px}table{border-collapse:collapse;width:100%}td{padding:10px 8px;border-bottom:1px solid #ddd;vertical-align:top}.i,.k{width:2em;color:#777}.c{width:6em;color:#8a6a32;font-weight:600}span{color:#777}@media print{body{margin:16mm}}</style>
<h1>${esc(name)}</h1><table>${rows || ''}</table><script>print()</script>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  }

  function serveStatic(res, pathname) {
    let file =
      pathname === '/'
        ? 'index.html'
        : pathname.startsWith('/display')
          ? 'display.html'
          : pathname === '/remote'
            ? 'remote.html'
            : pathname.slice(1);
    if (pathname.startsWith('/assets/')) file = pathname.slice(1);
    const full = path.normalize(path.join(distDir, file));
    if (!full.startsWith(path.normalize(distDir))) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(full, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end('Not found. Run "npm run build" first.');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (url.pathname === '/print/event' || url.pathname === '/print/setlist') return servePrint(res, url.searchParams.get('id'));
      serveStatic(res, url.pathname);
    } catch (e) {
      sendJson(res, 500, { error: String(e.message ?? e) });
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  });

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: 'state', state: fullState() }));
    ws.on('close', () => {
      clients.delete(ws);
      if (ws.display) broadcast();
    });
    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      // A display page tells which display it shows.
      if (msg.type === 'hello') {
        ws.display = String(msg.display ?? '');
        return broadcast();
      }
      const fn = Object.hasOwn(actions, msg.type) ? actions[msg.type] : null;
      if (!fn) return;
      if (fn(msg) === false) return;
      db.saveState();
      broadcast();
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    // 0.0.0.0 so OBS and other LAN machines can reach the displays.
    server.listen(port, '0.0.0.0', () => {
      console.log(`SongPresentation server on :${port} (${lanIps().join(', ')})`);
      resolve(server);
    });
  });
}

module.exports = { startServer };

if (require.main === module) {
  startServer({
    port: Number(process.env.SP_PORT) || 4000,
    dataDir: process.env.SP_DATA || path.join(__dirname, '..', '.data'),
    distDir: path.join(__dirname, '..', 'dist'),
  });
}
