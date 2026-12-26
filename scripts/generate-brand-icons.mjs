// Rebuild every project icon from the same inset master used by macOS builds.
// Kept as the `icons:generate` entry point for compatibility with upstream docs.
import {generateBrandIcons} from './generate-macos-icon.mjs';
console.log(JSON.stringify({...generateBrandIcons(), scope: 'brand resources only; no application build or installation'}));
