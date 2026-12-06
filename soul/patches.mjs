import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

// Applies every soul/patches/*.patch to the code base, in name order.
// A patch that is already applied is skipped, so running this twice changes nothing.
// When upstream moved the lines a patch changes, it tries a 3-way merge.
// If that leaves conflicts, it reports the patch and leaves the markers to resolve.
export function applyPatches(root, dir = join(root, 'soul', 'patches')) {
  const applied = [];
  const skipped = [];
  const failed = [];
  if (!existsSync(dir)) return { applied, skipped, failed };
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const works = (...args) => {
    try {
      git(...args);
      return true;
    } catch {
      return false;
    }
  };
  for (const name of readdirSync(dir)
    .filter((file) => file.endsWith('.patch'))
    .sort()) {
    const patch = relative(root, join(dir, name));
    if (works('apply', '--reverse', '--check', patch)) skipped.push(name);
    else if (works('apply', '--check', patch)) {
      git('apply', patch);
      applied.push(name);
    } else {
      try {
        git('apply', '--3way', patch);
        applied.push(name);
      } catch (error) {
        failed.push({ name, detail: String(error.stderr || error.message).trim() });
      }
    }
  }
  return { applied, skipped, failed };
}
