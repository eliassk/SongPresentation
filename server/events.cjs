// Event file: a setlist with everything needed to show it on another computer.
const templates = require('./templates.cjs');

const FORMAT = 'songpresentation-event';
const VERSION = 1;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join()}]`;
  if (!isObj(v)) return JSON.stringify(v ?? null);
  return `{${Object.keys(v).filter((k) => v[k] != null && v[k] !== '').sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join()}}`;
}

// What the audience sees. Import bookkeeping such as remoteUpdatedAt does not make a song different.
const SHOWN = ['title', 'number', 'collection', 'collectionKey', 'author', 'year', 'composer', 'copyright', 'key', 'order', 'lyrics', 'medley'];
const shown = (s) => stable([...SHOWN.map((k) => s[k]), s.header ?? 'full']);

// The event version wins, but languages that exist only on this computer MUST survive.
function mergeSong(local, song) {
  if (!local) return song;
  const out = { ...local, ...song, title: { ...local.title, ...song.title } };
  if (!song.medley) out.lyrics = { ...local.lyrics, ...song.lyrics };
  return out;
}

function build({ setlist, state, getSong }) {
  const songs = new Map();
  const add = (id) => {
    const s = getSong(id);
    if (!s || songs.has(id)) return;
    songs.set(id, s);
    for (const p of s.medley ?? []) add(p.songId);
  };
  setlist.ids.forEach(add);
  const ids = [...songs.keys()];
  const pick = (map) => Object.fromEntries(ids.filter((id) => map[id]).map((id) => [id, map[id]]));
  const songLayouts = pick(state.songLayouts);
  const used = new Set(Object.values(songLayouts));
  const codes = new Set([...songs.values()].flatMap((s) => Object.keys(s.lyrics ?? {})));
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    setlist: { id: setlist.id, name: setlist.name, ids: setlist.ids.filter((id) => songs.has(id)) },
    songs: [...songs.values()],
    disabled: pick(state.disabled),
    notes: pick(state.notes),
    sung: pick(state.sung),
    songLayouts,
    layouts: state.layouts.filter((l) => used.has(l.id)),
    languages: state.languages.filter((l) => codes.has(l.code)),
  };
}

function validate(ev) {
  const bad = (message) => Object.assign(new Error(message), { status: 400 });
  if (ev?.format !== FORMAT) throw bad('This is not an event file.');
  if (!(ev.version <= VERSION)) throw bad('This event file needs a newer version of the app.');
  const songOk = (s) =>
    typeof s?.id === 'string' && isObj(s.title) &&
    (Array.isArray(s.medley) ? s.medley.every((p) => typeof p?.songId === 'string') : Array.isArray(s.order) && isObj(s.lyrics));
  const ok =
    typeof ev.setlist?.name === 'string' && Array.isArray(ev.setlist.ids) &&
    Array.isArray(ev.songs) && ev.songs.every(songOk) &&
    ['disabled', 'notes', 'sung', 'songLayouts'].every((k) => isObj(ev[k])) &&
    Array.isArray(ev.layouts) && ev.layouts.every((l) => typeof l?.id === 'string' && typeof l.name === 'string') &&
    Array.isArray(ev.languages) && ev.languages.every((l) => typeof l?.code === 'string');
  if (!ok) throw bad('The event file is damaged.');
  ev.layouts = ev.layouts.map(templates.normalize);
}

/** Compares the file with this computer. Changes nothing. */
function plan(ev, state, getSong) {
  const added = [];
  const changed = [];
  const same = [];
  for (const s of ev.songs) {
    const local = getSong(s.id);
    (!local ? added : shown(mergeSong(local, s)) === shown(local) ? same : changed).push(s);
  }
  const local = (l) => state.layouts.find((x) => x.id === l.id);
  return {
    added,
    changed,
    same,
    newLayouts: ev.layouts.filter((l) => !local(l)),
    changedLayouts: ev.layouts.filter((l) => local(l) && stable(local(l)) !== stable(l)),
  };
}

/** Writes the event into the library. With replace off, songs and layouts that differ stay as they are here. */
function apply(ev, { replace, open }, state, getSong, saveSong, newId) {
  const p = plan(ev, state, getSong);
  const write = replace ? [...p.added, ...p.changed] : p.added;
  for (const s of write) saveSong(mergeSong(getSong(s.id), s));

  for (const l of p.newLayouts) state.layouts.push(l);
  if (replace) for (const l of p.changedLayouts) state.layouts[state.layouts.findIndex((x) => x.id === l.id)] = l;
  for (const l of ev.languages) if (!state.languages.some((x) => x.code === l.code)) state.languages.push(l);

  // Skipped verses are stored by position, so they MUST only follow a song that matches the file.
  for (const { id } of [...write, ...p.same]) {
    for (const k of ['disabled', 'sung', 'songLayouts']) {
      if (ev[k][id]) state[k][id] = ev[k][id];
      else delete state[k][id];
    }
    if (ev.notes[id]) state.notes[id] = ev.notes[id];
  }

  // The same event imported again updates its setlist. Another setlist with that name is kept.
  const ids = ev.setlist.ids.filter((id) => getSong(id));
  let target = state.savedSetlists.find((x) => x.id === ev.setlist.id);
  const taken = (n) => state.savedSetlists.some((x) => x !== target && x.name === n);
  let name = ev.setlist.name;
  for (let i = 2; taken(name); i++) name = `${ev.setlist.name} (${i})`;
  const wasOpen = !!target && target.name === state.setlistName;
  if (!target) state.savedSetlists.unshift((target = { id: ev.setlist.id || newId() }));
  Object.assign(target, { name, ids });
  if (open) state.setlist = [...ids];
  if (open || wasOpen) state.setlistName = name;
  return { name };
}

module.exports = { build, validate, plan, apply };
