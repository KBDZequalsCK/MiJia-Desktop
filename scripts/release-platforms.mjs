export const targets = Object.freeze({
  'macos-x64': 'x86_64-apple-darwin',
  'macos-arm64': 'aarch64-apple-darwin',
});

export function releaseFiles(version, platform) {
  if (!Object.hasOwn(targets, platform)) throw Error('Unsupported release platform.');
  const prefix = `mijia-desktop-v${version}-${platform}`;
  return ['.dmg', '.app.tar.gz'].map(extension => prefix + extension);
}
