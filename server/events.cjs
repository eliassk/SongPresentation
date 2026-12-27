// Event file: an event with everything needed to show it on another computer.
// The key "setlist" is kept, so older versions of the app can still open the file.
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
const SHOWN = ['title', 'number', 'collection', 'collectionKey', 'author', 'year', 'composer', 'copyright', 'key', 'order', 'lyrics', 'medley', 'versionName'];
const shown = (s) => stable([...SHOWN.map((k) => s[k]), s.header ?? 'full']);

// The event version wins, but languages that exist only on this computer MUST survive.
function mergeSong(local, song) {
  if (!local) return song;
  const out = { ...local, ...song, title: { ...local.title, ...song.title } };
  if (!song.medley) out.lyrics = { ...local.lyrics, ...song.lyrics };
  return out;
}

function build({ event, state, getSong }) {
  const songs = new Map();
  const add = (id) => {
    const s = getSong(id);
    if (!s || songs.has(id)) return;
    songs.set(id, s);
    for (const p of s.medley ?? []) add(p.songId);
  };
  event.ids.forEach(add);
  const ids = [...songs.keys()];
  const pick = (map) => Object.fromEntries(ids.filter((id) => map[id]).map((id) => [id, map[id]]));
  const songLayouts = pick(state.songLayouts);
  const used = new Set(Object.values(songLayouts));
  const codes = new Set([...event.languages, ...[...songs.values()].flatMap((s) => Object.keys(s.lyrics ?? {}))]);
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    setlist: { ...event, ids: event.ids.filter((id) => songs.has(id)) },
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
  // Files from before 0.9 carry no date or languages.
  const e = ev.setlist;
  e.date = /^\d{4}-\d\d-\d\d$/.test(e.date) ? e.date : '';
  e.languages = Array.isArray(e.languages) ? e.languages.filter((c) => typeof c === 'string') : [];
  e.screens = isObj(e.screens) ? Object.fromEntries(Object.entries(e.screens).filter(([, v]) => Array.isArray(v))) : {};
  ev.layouts = ev.layouts.map(templates.normalize);
}

const clean = (t) => String(t ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

// Same text: same verse order, and every language both sides have matches line for line.
function sameText(a, b) {
  if (stable(a.order) !== stable(b.order)) return false;
  const common = Object.keys(a.lyrics ?? {}).filter((l) => b.lyrics?.[l]);
  const lines = (s, l) => stable(Object.fromEntries(Object.entries(s.lyrics[l]).map(([k, v]) => [k, v.map(clean)])));
  return common.length > 0 && common.every((l) => lines(a, l) === lines(b, l));
}

/**
 * Songs typed in by hand get a random id on each computer. A song of the file that is not here by id
 * takes the id of a song here with the same title and text, so it is not added twice.
 * A version never takes the place of an original, even with the same text.
 * Rewrites the file's ids in place. Changes nothing on this computer.
 */
function matchByText(ev, listSongs, getSong) {
  const byTitle = new Map();
  for (const s of listSongs()) {
    if (s.medley) continue;
    for (const t of new Set(Object.values(s.title ?? {}).map(clean))) if (t) byTitle.set(t, [...(byTitle.get(t) ?? []), s]);
  }
  const map = new Map();
  for (const s of ev.songs) {
    if (s.medley || getSong(s.id)) continue;
    const titles = new Set(Object.values(s.title).map(clean));
    const hit = [...titles].flatMap((t) => byTitle.get(t) ?? []).find((x) => !!x.versionOf === !!s.versionOf && sameText(x, s));
    if (hit) map.set(s.id, hit);
  }
  if (!map.size) return;
  const to = (id) => map.get(id)?.id ?? id;
  const seen = new Set();
  // The wording here wins. The file only adds what is missing, e.g. another language.
  const keepLocal = (s) => {
    const here = map.get(s.id);
    return here ? { ...s, title: { ...s.title, ...here.title }, lyrics: { ...s.lyrics, ...here.lyrics } } : s;
  };
  ev.songs = ev.songs
    .map(keepLocal)
    .map((s) => ({ ...s, id: to(s.id), ...(s.versionOf ? { versionOf: to(s.versionOf) } : {}), ...(s.medley ? { medley: s.medley.map((p) => ({ ...p, songId: to(p.songId) })) } : {}) }))
    .filter((s) => !seen.has(s.id) && seen.add(s.id));
  ev.setlist.ids = ev.setlist.ids.map(to);
  for (const k of ['disabled', 'notes', 'sung', 'songLayouts']) ev[k] = Object.fromEntries(Object.entries(ev[k]).map(([id, v]) => [to(id), v]));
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
function apply(ev, { replace }, state, getSong, saveSong, newId) {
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

  // The same event opened again updates itself. Another event with that name is kept.
  const ids = ev.setlist.ids.filter((id) => getSong(id));
  let target = state.events.find((x) => x.id === ev.setlist.id);
  const taken = (n) => state.events.some((x) => x !== target && x.name === n && x.date === ev.setlist.date);
  let name = ev.setlist.name;
  for (let i = 2; taken(name); i++) name = `${ev.setlist.name} (${i})`;
  const languages = ev.setlist.languages.length ? ev.setlist.languages : (target?.languages ?? [state.languages[0].code]);
  if (!target) state.events.unshift((target = { id: ev.setlist.id || newId() }));
  Object.assign(target, { name, date: ev.setlist.date || target.date || '', languages, screens: { ...target.screens, ...ev.setlist.screens }, ids });
  return { id: target.id, name };
}

module.exports = { build, validate, matchByText, plan, apply };
