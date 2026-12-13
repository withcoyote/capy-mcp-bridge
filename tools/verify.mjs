// Only an explicit --fetch may contact Capy. Never use a stale contract after a failed refresh.
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
if (args.length && !(args.length === 1 && args[0] === '--fetch') &&
    !(args.length === 2 && args[0] === '--openapi' && args[1] && !args[1].startsWith('--'))) {
  console.error('Usage: npm run verify [-- --openapi <file> | -- --fetch]');
  process.exit(1);
}

function run(command, ...argv) {
  const { error, status } = spawnSync(command, argv, { stdio: 'inherit' });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

run(process.execPath, 'tools/manifest.mjs');
// A local npm ignore-scripts setting can suppress pretest. Run its check explicitly
// on reuse, or generate and check both pins. Then run the suite without repeating pretest.
run(process.execPath, 'tools/contract/generate.mjs', ...(args.length ? args : ['--verify']));
run('npm', 'test', '--ignore-scripts');
run('npm', 'run', 'build');
run('npm', 'run', 'smoke');
