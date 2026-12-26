// macOS icons need the artwork inset: the system draws app icons inside a
// shared optical grid, so a full-bleed master looks oversized in the Dock.
// One generator owns every platform icon, the Windows installer alias and the
// provenance record so rebuilding can never mix old and new artwork.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Apple's grid keeps the artwork at roughly 82% of the 1024px canvas.
const INSET = 0.09;
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function list(directory, prefix = '') {
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const relative = prefix + entry.name;
    return entry.isDirectory() ? list(path.join(directory, entry.name), relative + '/') : [relative];
  }).sort();
}

export function generateBrandIcons(repositoryRoot = root) {
  const pngMaster = path.join(repositoryRoot, 'src/assets/brand/app-icon-mj.png');
  const usesPngMaster = fs.existsSync(pngMaster);
  const master = usesPngMaster
    ? pngMaster
    : path.join(repositoryRoot, 'src/assets/brand/app-icon-blue.svg');
  const masterRelative = path.relative(repositoryRoot, master).split(path.sep).join('/');
  const require = createRequire(import.meta.url);
  const cli = path.join(path.dirname(require.resolve('@tauri-apps/cli/package.json')), 'tauri.js');
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'mijia-brand-icon-'));
  let source = master;
  if (!usesPngMaster) {
    // The PNG master already carries Apple's optical grid (roughly 82% artwork
    // with transparent margins). Only the legacy full-bleed SVG fallback needs
    // the inset transform before handing the artwork to the icon generator.
    const markup = fs.readFileSync(master, 'utf8');
    const open = markup.indexOf('>', markup.indexOf('<svg'));
    const close = markup.lastIndexOf('</svg>');
    if (open < 0 || close < 0) throw Error('Unexpected brand master markup.');
    const inner = markup.slice(open + 1, close);
    const offset = (512 * INSET).toFixed(2);
    const padded = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">\n<g transform=\"translate(${offset} ${offset}) scale(${1 - 2 * INSET})\">${inner}</g>\n</svg>`;
    source = path.join(staging, 'icon.svg');
    fs.writeFileSync(source, padded);
  }
  try {
    const output = path.join(staging, 'out');
    fs.mkdirSync(output);
    execFileSync(process.execPath, [cli, 'icon', source, '--output', output], {cwd: repositoryRoot, stdio: 'inherit'});

    const iconRoot = path.join(repositoryRoot, 'src-tauri', 'icons');
    const generated = list(output);
    if (!generated.includes('icon.icns') || !generated.includes('icon.ico')) {
      throw Error('The icon generator did not produce the expected platform icons.');
    }
    // Refuse a partial update if a future CLI omits one of our existing formats.
    for (const file of list(iconRoot)) {
      if (file.startsWith('tray-template') || file === 'mijia.ico') continue;
      if (!generated.includes(file)) throw Error('Missing existing platform icon: ' + file);
    }
    for (const file of generated) {
      const destination = path.join(iconRoot, file);
      fs.mkdirSync(path.dirname(destination), {recursive: true});
      fs.copyFileSync(path.join(output, file), destination);
    }
    // NSIS reads the installer alias; keep its bytes identical to icon.ico.
    fs.copyFileSync(path.join(iconRoot, 'icon.ico'), path.join(iconRoot, 'mijia.ico'));

    const files = [...generated, 'mijia.ico'].sort().map(file => {
      const bytes = fs.readFileSync(path.join(iconRoot, file));
      return {path: 'src-tauri/icons/' + file, sha256: hash(bytes), bytes: bytes.length};
    });
    const aliases = ['src/mark.svg', 'src-tauri/icon.svg'].filter(file => fs.existsSync(path.join(repositoryRoot, file)))
      .map(file => ({path: file, sha256: hash(fs.readFileSync(path.join(repositoryRoot, file)))}));
    const masterBytes = fs.readFileSync(master);
    const provenance = {
      master: {path: masterRelative, sha256: hash(masterBytes)},
      generator: '@tauri-apps/cli ' + require('@tauri-apps/cli/package.json').version,
      inset: INSET,
      source: {
        description: usesPngMaster
          ? 'macOS branch app icon master with artwork at 82% of the canvas; passed directly to the icon generator'
          : 'Original full-bleed application mark, inset to 82% before icon generation',
        sha256: hash(masterBytes),
      },
      aliases,
      files,
    };
    fs.writeFileSync(path.join(repositoryRoot, 'src/assets/brand/provenance.json'), JSON.stringify(provenance, null, 2) + '\n');
    return {master: masterRelative, inset: INSET, platformFiles: files.length, aliases: aliases.length};
  } finally {
    fs.rmSync(staging, {recursive: true, force: true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify({icon: 'src-tauri/icons/icon.icns', ...generateBrandIcons()}));
}
