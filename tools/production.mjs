// Export the tracked staging files to a new directory. Never edit staging in place or publish a partial build.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, SITE } from './pages.mjs';

if (process.argv.length !== 3) throw new Error('Usage: node tools/production.mjs <new directory>');
const destination = path.resolve(process.argv[2]);
if (await fs.stat(destination).catch(() => null)) throw new Error('Choose a new directory for the release.');
execFileSync('git', ['diff', '--quiet', '--'], { cwd: root });
const copy = await fs.mkdtemp(destination + '.building-');
try {
  execFileSync('git', ['checkout-index', '--all', '--prefix=' + copy + path.sep], { cwd: root });
  await fs.writeFile(path.join(copy, 'CNAME'), new URL(SITE).hostname);
  const readme = path.join(copy, 'README.md');
  await fs.writeFile(readme, (await fs.readFile(readme, 'utf8')).replace(/^# staging\.checkauto\.lt\n/, '# checkauto.lt\n'));

  // Generate with the final CNAME, preserving the sitemap dates for unchanged content.
  const { make } = await import(pathToFileURL(path.join(copy, 'tools/pages.mjs')));
  for (const [file, text] of await make()) {
    if (file.endsWith('.html')) await fs.writeFile(path.join(copy, file), text);
  }
  execFileSync(process.execPath, ['tests/search.mjs', '--production'], { cwd: copy, stdio: 'inherit' });
  await fs.rename(copy, destination);
} catch (error) {
  await fs.rm(copy, { recursive: true, force: true });
  throw error;
}
