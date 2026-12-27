const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const defaults = require('./defaults.cjs');
const templates = require('./templates.cjs');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback();
  }
}

// Atomic write. A crash mid-write MUST NOT corrupt the file.
function writeJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Fills fields added in newer versions. Saved values win.
function merge(base, saved) {
  if (!isObj(base) || !isObj(saved)) return saved ?? base;
  const out = { ...base };
  for (const k of Object.keys(saved)) out[k] = merge(base[k], saved[k]);
  return out;
}

// Setlists became events. Unsaved edits of the open setlist MUST survive as an event of their own.
// An older version MAY write its setlists again later. Then they are added to the events that are here.
function setlistsToEvents(state) {
  const { setlist = [], setlistName = '', savedSetlists = [] } = state;
  const shown = [...new Set(state.profiles.flatMap((p) => p.languages))];
  const languages = shown.length ? shown : [state.languages[0]?.code ?? 'pl'];
  const screens = Object.fromEntries(state.profiles.map((p) => [p.id, [...p.languages]]));
  const event = (id, name, ids) => ({ id, name, date: '', languages: [...languages], screens: structuredClone(screens), ids: [...ids] });
  const made = savedSetlists.map((x) => event(x.id, x.name, x.ids));
  const same = made.find((e) => e.name === setlistName);
  let open = null;
  if (same && (!setlist.length || same.ids.join() === setlist.join())) open = same;
  else if (setlist.length) made.unshift((open = event(crypto.randomBytes(4).toString('hex'), same ? `${setlistName} (2)` : setlistName, setlist)));
  // An event opened from a file has the same id in both versions of the app.
  const here = new Map(state.events.map((e) => [e.id, e]));
  const fresh = made.filter((e) => here.get(e.id)?.ids.join() !== e.ids.join());
  for (const e of fresh) if (here.has(e.id)) e.id = crypto.randomBytes(4).toString('hex');
  state.events = [...fresh, ...state.events];
  if (!state.events.some((e) => e.id === state.eventId)) state.eventId = open?.id ?? null;
  for (const k of ['setlist', 'setlistName', 'savedSetlists']) delete state[k];
}

// Default names of older versions. A name the user typed is kept.
const RENAMED = { 'LED wall (PL | NO)': 'LED wall', 'Stage confidence (singers)': 'Singers' };

function open(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const stateFile = path.join(dataDir, 'state.json');
  const songsFile = path.join(dataDir, 'songs.json');

  const saved = readJson(stateFile, defaults.state);
  const state = merge(defaults.state(), saved);
  const base = defaults.baseProfile({});
  state.profiles = state.profiles.map((p) => merge(base, p));
  // Added once for installs from before the confidence view existed.
  if (!state.confidenceAdded) {
    if (!state.profiles.some((p) => p.mode === 'confidence')) state.profiles.push(defaults.confidenceProfile());
    state.confidenceAdded = true;
  }
  // Once: the old yellow default for Norwegian became grey. A colour the user picked stays.
  if (!state.greyMigrated) {
    for (const p of state.profiles) {
      const st = p.text?.perLanguage?.no;
      if (st && st.color?.toLowerCase() === '#e9c46a') st.color = '#cfcfcf';
    }
    state.greyMigrated = true;
  }
  if (saved.setlist || saved.savedSetlists) {
    // Kept so an older version of the app can be restored by hand. The first copy MUST NOT be replaced.
    const backup = path.join(dataDir, 'state.before-events.json');
    if (!fs.existsSync(backup)) fs.copyFileSync(stateFile, backup);
    setlistsToEvents(state);
    for (const p of state.profiles) p.name = RENAMED[p.name] ?? p.name;
  }
  state.layouts = state.layouts.map((l) => templates.normalize(l));
  // Once: the LED wall of an older install starts using song layouts.
  if (!state.layoutsAdded) {
    const wall = state.profiles.find((p) => p.id === 'led-wall') ?? state.profiles.find((p) => p.mode !== 'confidence');
    if (wall) wall.useLayouts = true;
    state.layoutsAdded = true;
  }
  const songs = new Map(readJson(songsFile, defaults.songs).map((s) => [s.id, s]));

  let stateTimer = null;
  let songsTimer = null;
  const writeSongs = () => {
    clearTimeout(songsTimer);
    songsTimer = setTimeout(() => writeJson(songsFile, [...songs.values()]), 300);
  };
  return {
    dataDir,
    state,
    listSongs: () => [...songs.values()],
    getSong: (id) => songs.get(id) ?? null,
    saveSong(song) {
      songs.set(song.id, song);
      writeSongs();
    },
    deleteSong(id) {
      songs.delete(id);
      writeSongs();
    },
    saveState() {
      clearTimeout(stateTimer);
      stateTimer = setTimeout(() => writeJson(stateFile, state), 300);
    },
  };
}

module.exports = { open };
