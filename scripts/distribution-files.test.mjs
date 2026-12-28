import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {distributionDocuments, licenseDirectories, licenseFiles, copyDistributionFiles} from './distribution-files.mjs';
import {targets, releaseFiles} from './release-platforms.mjs';

test('macOS bundles share the exact public document list', () => {
  const resources = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8')).bundle.resources;
  assert.deepEqual(Object.keys(resources).sort(), [
    ...distributionDocuments.map(name => '../' + name),
    ...licenseDirectories.map(name => '../licenses/' + name + '/'),
    ...licenseFiles.map(name => '../licenses/' + name),
  ].sort());
  for (const name of distributionDocuments) {
    assert.equal(fs.statSync(name).isFile(), true, name);
    assert.equal(resources['../' + name], name);
  }
});

test('copy distributes allowlisted documents and license bytes without development records', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mijia-distribution-'));
  try {
    const source = path.join(root, 'source'), output = path.join(root, 'output');
    for (const name of distributionDocuments) {
      fs.mkdirSync(path.dirname(path.join(source, name)), {recursive: true});
      fs.writeFileSync(path.join(source, name), 'public:' + name);
    }
    fs.mkdirSync(path.join(source, 'licenses'), {recursive: true});
    for (const name of licenseDirectories) fs.mkdirSync(path.join(source, 'licenses', name));
    for (const name of licenseFiles) fs.writeFileSync(path.join(source, 'licenses', name), Buffer.from([0, 13, 10, 255]));
    fs.writeFileSync(path.join(source, 'docs', 'PRIVATE_REVIEW.md'), 'not distributed');
    copyDistributionFiles(output, source);
    for (const name of distributionDocuments) assert.equal(fs.readFileSync(path.join(output, name), 'utf8'), 'public:' + name);
    assert.equal(fs.existsSync(path.join(output, 'docs', 'PRIVATE_REVIEW.md')), false);
    assert.deepEqual(fs.readFileSync(path.join(output, 'licenses', 'github-octicons-LICENSE')), Buffer.from([0, 13, 10, 255]));
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});

test('the release contains Intel and Apple Silicon downloads only', () => {
  assert.deepEqual(Object.keys(targets), ['macos-x64', 'macos-arm64']);
  const files = Object.keys(targets).flatMap(platform => releaseFiles('0.1.10', platform));
  assert.equal(files.length, 4);
  assert.equal(new Set(files).size, 4);
  assert(files.every(name => name.includes('-macos-') && (name.endsWith('.dmg') || name.endsWith('.app.tar.gz'))));
});
