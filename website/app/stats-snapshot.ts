import data from '../data/github-stats.json';
import type { DesktopRelease } from './release';

export interface GitHubStatsSnapshot {
  repository: string;
  stars: number;
  downloads: number;
  published: string[];
  latestRelease: DesktopRelease | null;
  updatedAt: string;
}

// GitHub's release can transiently have no uploaded assets while assets are replaced.
// Type the snapshot explicitly so TypeScript never infers an empty array as never[].
const snapshot: GitHubStatsSnapshot = data as GitHubStatsSnapshot;

export default snapshot;
