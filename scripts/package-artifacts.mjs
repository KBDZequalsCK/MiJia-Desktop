// Package and inspect build files only. Never launches the built application.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {targets} from './release-platforms.mjs';

const unsignedLocal = process.argv[3] === '--unsigned-local';
if (process.argv[3] && !unsignedLocal) throw Error('Unknown packaging option.');
const platform = process.argv[2], target = targets[platform];
if (!target) throw Error('Expected a supported macOS platform identifier.');
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
const release = path.resolve(process.env.CARGO_TARGET_DIR ?? 'src-tauri/target', target, 'release');
const bundle = path.join(release, 'bundle');
const output = path.resolve(process.env.MIJIA_ARTIFACTS_ROOT ?? 'artifacts', platform);
fs.mkdirSync(output, {recursive: true});
const prefix = `mijia-desktop-v${version}-${platform}`;
const files = [];

function walk(directory) {
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => entry.isDirectory() ? walk(path.join(directory, entry.name)) : [path.join(directory, entry.name)]);
}
function one(list, description) {
  if (list.length !== 1) throw Error(`Expected one ${description}, found ${list.length}.`);
  return list[0];
}
function copy(source, suffix) {
  const name = prefix + suffix;
  fs.copyFileSync(source, path.join(output, name));
  files.push(name);
}
function verifyMachine(binary, expected) {
  const buffer = fs.readFileSync(binary);
  if (buffer.readUInt32LE(0) !== 0xfeedfacf) throw Error('Expected a thin 64-bit Mach-O file.');
  const actual = buffer.readUInt32LE(4);
  if (actual !== expected) throw Error(`Wrong Mach-O architecture: ${actual}.`);
}

const app = one(fs.readdirSync(path.join(bundle, 'macos')).filter(name => name.endsWith('.app')), 'macOS app');
const appPath = path.join(bundle, 'macos', app);
verifyMachine(path.join(appPath, 'Contents', 'MacOS', 'mijia-desktop'), platform === 'macos-arm64' ? 0x0100000c : 0x01000007);
execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], {stdio: 'inherit'});
const dmg = one(walk(path.join(bundle, 'dmg')).filter(name => name.endsWith('.dmg')), 'DMG');
execFileSync('hdiutil', ['verify', dmg], {stdio: 'inherit'});
copy(dmg, '.dmg');
const archive = prefix + '.app.tar.gz';
execFileSync('tar', ['-czf', path.join(output, archive), '-C', path.dirname(appPath), path.basename(appPath)]);
files.push(archive);

const artifacts = files.map(file => {
  const bytes = fs.readFileSync(path.join(output, file));
  return {file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')};
});
fs.writeFileSync(path.join(output, 'build.json'), JSON.stringify({version, platform, target, commit: process.env.GITHUB_SHA ?? null, artifacts, unsignedLocal, scope: 'static build/package inspection only; no application/UI/device execution'}, null, 2) + '\n');
console.log(JSON.stringify({platform, artifacts}, null, 2));
