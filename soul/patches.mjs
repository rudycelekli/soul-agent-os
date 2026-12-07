import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

// Applies every soul/patches/*.patch to the code base, in name order.
// A patch that is already applied is skipped, so running this twice changes nothing.
// When upstream moved the lines a patch changes, it tries a 3-way merge.
// The merge runs on a scratch index, so files the branding already changed don't block it.
// If that leaves conflicts, it reports the patch and leaves the markers to resolve.
export function applyPatches(root, dir = join(root, 'soul', 'patches')) {
  const applied = [];
  const skipped = [];
  const failed = [];
  if (!existsSync(dir)) return { applied, skipped, failed };
  const git = (args, env) =>
    execFileSync('git', args, {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      env: env && { ...process.env, ...env },
    });
  const works = (...args) => {
    try {
      git(args);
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
      git(['apply', patch]);
      applied.push(name);
    } else {
      const scratch = mkdtempSync(join(tmpdir(), 'soul-index-'));
      const env = { GIT_INDEX_FILE: join(scratch, 'index') };
      try {
        copyFileSync(resolve(root, git(['rev-parse', '--git-path', 'index']).trim()), env.GIT_INDEX_FILE);
        const paths = git(['apply', '--numstat', patch])
          .split('\n')
          .filter(Boolean)
          .map((line) => line.split('\t')[2]);
        git(['add', '--', ...paths], env);
        git(['apply', '--3way', patch], env);
        applied.push(name);
      } catch (error) {
        failed.push({ name, detail: String(error.stderr || error.message).trim() });
      } finally {
        rmSync(scratch, { recursive: true, force: true });
      }
    }
  }
  return { applied, skipped, failed };
}
