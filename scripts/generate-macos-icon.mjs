// macOS icons need the artwork inset: the system draws app icons inside a
// shared optical grid, so a full-bleed master looks oversized in the Dock.
// One generator owns the macOS application icon and its provenance record.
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
  const offset = (512 * INSET).toFixed(2);
  const transform = `translate(${offset} ${offset}) scale(${1 - 2 * INSET})`;
  let padded;
  if (usesPngMaster) {
    const data = fs.readFileSync(master).toString('base64');
    padded = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><g transform="${transform}"><image href="data:image/png;base64,${data}" width="512" height="512"/></g></svg>`;
  } else {
    const markup = fs.readFileSync(master, 'utf8');
    const open = markup.indexOf('>', markup.indexOf('<svg'));
    const close = markup.lastIndexOf('</svg>');
    if (open < 0 || close < 0) throw Error('Unexpected brand master markup.');
    const inner = markup.slice(open + 1, close);
    padded = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><g transform="${transform}">${inner}</g></svg>`;
  }
  const source = path.join(staging, 'icon.svg');
  fs.writeFileSync(source, padded);
  try {
    const output = path.join(staging, 'out');
    fs.mkdirSync(output);
    execFileSync(process.execPath, [cli, 'icon', source, '--output', output], {cwd: repositoryRoot, stdio: 'inherit'});

    const iconRoot = path.join(repositoryRoot, 'src-tauri', 'icons');
    const generated = list(output);
    for (const name of ['icon.icns', 'icon.png']) {
      if (!generated.includes(name)) throw Error(`The icon generator did not produce ${name}.`);
    }
    for (const file of list(iconRoot)) {
      if (file !== 'tray-template.png') fs.rmSync(path.join(iconRoot, file), {recursive: true, force: true});
    }
    for (const name of ['icon.icns', 'icon.png']) {
      fs.copyFileSync(path.join(output, name), path.join(iconRoot, name));
    }
    const files = ['icon.icns', 'icon.png'].map(file => {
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
        description: 'Original full-bleed application mark, inset to 82% before icon generation',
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
