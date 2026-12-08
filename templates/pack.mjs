// Packs each template folder (template.json, optional scene.html, fonts) into one importable file.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { normalize, wrap } = createRequire(import.meta.url)('../server/templates.cjs');
const root = import.meta.dirname;

for (const dir of fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const at = (f) => path.join(root, dir.name, f);
  const raw = JSON.parse(fs.readFileSync(at('template.json'), 'utf8'));
  if (fs.existsSync(at('scene.html'))) raw.scene = fs.readFileSync(at('scene.html'), 'utf8');
  raw.fonts = (raw.fonts ?? []).map(({ file, ...f }) => ({ ...f, src: 'data:font/woff2;base64,' + fs.readFileSync(at(file)).toString('base64') }));
  const out = path.join(root, dir.name + '.ledtemplate.json');
  fs.writeFileSync(out, JSON.stringify(wrap(normalize(raw))));
  console.log(path.basename(out), Math.round(fs.statSync(out).size / 1024) + ' KB');
}
