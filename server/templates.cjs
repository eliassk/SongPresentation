// LED templates are data, never app code. A template file carries its own fonts and scene.
const crypto = require('crypto');

const FORMAT = 'songpresentation-template';
const VERSION = 1;
const MAX_ASSETS = 20e6;

const base = () => ({
  id: '',
  name: 'Template',
  background: false,
  colorTop: '#111111',
  colorBottom: '#111111',
  textColor: '#ffffff',
  secondaryColor: '#cfcfcf',
  font: "'Inter Variable', 'Segoe UI', Arial, sans-serif",
  textAlign: 'center',
  align: 'center',
  textAnimation: 'none',
  // 0 uses the display's weight or line height.
  weight: 0,
  lineHeight: 0,
  italic: false,
  uppercase: false,
  letterSpacing: 0,
  outline: 0,
  outlineColor: '#000000',
  shadow: 60,
  glow: 0,
  glowColor: '#ffffff',
  box: 0,
  boxColor: '#000000',
  boxRadius: 24,
  animStyle: 'rise',
  pace: 170,
  animMs: 900,
  animAmount: 100,
  startDelay: 150,
  easing: 'smooth',
  order: 'forward',
  exitStyle: 'none',
  exitMs: 400,
  idle: 'none',
  idleMs: 4000,
  idleAmount: 100,
  nameFromNote: true,
  nameSize: 100,
  nameColor: '#cfcfcf',
  place: 'display',
  x: 2,
  y: 4,
  w: 45,
  h: 60,
  top: 0,
  textSize: 0,
  scene: '',
  fonts: [],
});
const MOVES = ['rise', 'drop', 'left', 'right', 'fade', 'zoom', 'shrink', 'blur', 'flip', 'spin'];
const ENUMS = {
  textAlign: ['left', 'center', 'right'],
  align: ['top', 'center', 'bottom'],
  textAnimation: ['none', 'all', 'lines', 'words', 'letters'],
  place: ['display', 'custom'],
  animStyle: MOVES,
  exitStyle: ['none', ...MOVES],
  easing: ['smooth', 'bounce', 'soft', 'even'],
  order: ['forward', 'reverse', 'random'],
  idle: ['none', 'breathe', 'float', 'sway', 'pulse'],
};

const bad = (message) => Object.assign(new Error(message), { status: 400 });

/** Keeps known, valid fields only. Everything else falls back to the base template. */
function normalize(raw) {
  const out = base();
  if (typeof raw?.id !== 'string' || !raw.id || typeof raw.name !== 'string') throw bad('The template file is damaged.');
  for (const k of Object.keys(out)) {
    const v = raw[k];
    if (k === 'fonts' || typeof v !== typeof out[k]) continue;
    if (ENUMS[k] && !ENUMS[k].includes(v)) continue;
    if (/Color$|^color/.test(k) && !/^#[0-9a-f]{6}$/i.test(v)) continue;
    if (typeof v === 'number' && !(v >= 0 && v <= 10000)) continue;
    out[k] = v;
  }
  if (Array.isArray(raw.fonts))
    out.fonts = raw.fonts
      .filter((f) => typeof f?.family === 'string' && /^data:[\w./+-]*;base64,[A-Za-z0-9+/=]+$/.test(f.src))
      .map((f) => ({ family: f.family, weight: String(f.weight ?? 'normal'), range: String(f.range ?? ''), src: f.src }));
  if (out.scene.length + out.fonts.reduce((n, f) => n + f.src.length, 0) > MAX_ASSETS) throw bad('The template is too large.');
  return out;
}

const wrap = (template) => ({ format: FORMAT, version: VERSION, template });

function unwrap(file) {
  if (file?.format !== FORMAT) throw bad('This is not a template file.');
  if (!(file.version <= VERSION)) throw bad('This template file needs a newer version of the app.');
  return normalize(file.template);
}

// Every state message goes to every screen, so fonts and scenes travel separately. "rev" tells when to fetch them.
const slimmed = new WeakMap();
function slim(t) {
  let rev = slimmed.get(t);
  if (rev === undefined) {
    rev = t.scene || t.fonts.length ? crypto.createHash('sha1').update(JSON.stringify([t.scene, t.fonts])).digest('hex').slice(0, 12) : '';
    slimmed.set(t, rev);
  }
  const { scene, fonts, ...rest } = t;
  return { ...rest, rev };
}

module.exports = { normalize, wrap, unwrap, slim };
