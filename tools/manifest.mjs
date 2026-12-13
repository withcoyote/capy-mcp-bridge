// Hash the working bytes of tracked sources only. Local settings and build inputs stay private.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const name = 'MANIFEST.sha256';

export function trackedSources() {
  const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  if (!paths.includes(name)) throw Error('Run from the repository root with a tracked manifest.');
  for (const path of paths) {
    if (/[\r\n\\]/.test(path) || !lstatSync(path).isFile()) throw Error('Unsupported file in source tree');
    if (/openapi|(^|\/)dist\/|(^|\/)contracts\/contract\.json(?:\.|$)|\.map$/i.test(path)) {
      throw Error('Untrack the API description, generated contract or build output before continuing.');
    }
  }
  return paths.filter(path => path !== name).sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = trackedSources();
  const manifest = paths.map(path => {
    const digest = createHash('sha256').update(readFileSync(path)).digest('hex');
    return digest + '  ' + path + '\n';
  }).join('');
  if (process.argv[2] === '--write') writeFileSync(name, manifest);
  else if (readFileSync(name, 'utf8') !== manifest) {
    throw Error('Source file list or contents changed. Review the diff, stage new files and run npm run manifest.');
  }
  console.log('Source manifest · ' + paths.length + ' files');
}
