import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {targets, releaseFiles} from './release-platforms.mjs';

const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
if (!/^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA ?? '')) throw Error('Missing release commit.');
const output = path.resolve('release-assets');
fs.mkdirSync(output, {recursive: true});
const artifacts = [];
for (const platform of Object.keys(targets)) {
  const folder = path.resolve('artifacts', platform);
  const build = JSON.parse(fs.readFileSync(path.join(folder, 'build.json'), 'utf8'));
  const expectedFiles = new Set(releaseFiles(version, platform));
  if (build.target !== targets[platform] || build.unsignedLocal !== false || build.version !== version || build.platform !== platform || build.commit !== process.env.GITHUB_SHA || build.artifacts.length !== expectedFiles.size) throw Error(`Invalid build manifest: ${platform}.`);
  for (const record of build.artifacts) {
    if (path.basename(record.file) !== record.file || !expectedFiles.delete(record.file)) throw Error('Invalid artifact name.');
    const source = path.join(folder, record.file), bytes = fs.readFileSync(source);
    if (!bytes.length || bytes.length !== record.bytes || createHash('sha256').update(bytes).digest('hex') !== record.sha256) throw Error(`Artifact mismatch: ${record.file}.`);
    fs.copyFileSync(source, path.join(output, record.file));
    artifacts.push({...record, platform});
  }
  if (expectedFiles.size) throw Error(`Missing artifacts: ${platform}.`);
}
artifacts.sort((a, b) => a.file.localeCompare(b.file, 'en'));
fs.writeFileSync(path.join(output, 'SHA256SUMS'), artifacts.map(artifact => `${artifact.sha256}  ${artifact.file}`).join('\n') + '\n');
fs.writeFileSync(path.join(output, 'SHA256.json'), JSON.stringify({version, commit: process.env.GITHUB_SHA, artifacts}, null, 2) + '\n');
console.log('Verified both macOS architectures.');
