import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';

const root = resolve(import.meta.dirname, '..');
const folder = resolve(root, '.next', 'google-test-' + randomBytes(8).toString('hex'));
if (!folder.startsWith(resolve(root, '.next') + (process.platform === 'win32' ? '\\' : '/'))) throw Error('Invalid test directory');
mkdirSync(folder, { recursive: true, mode: 0o700 });
const bin = process.env.POSTGRES_BIN ?? (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/19/bin' : '/usr/bin');
const executable = name => join(bin, name + (process.platform === 'win32' ? '.exe' : ''));
const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 180000, ...options });
  if (result.error || result.status !== 0) throw Error(result.error?.message ?? result.stderr ?? 'Test command failed');
  return result;
};
const server = createServer();
await new Promise((accept, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', accept); });
const port = server.address().port;
await new Promise(accept => server.close(accept));
let started = false;
try {
  run(executable('initdb'), ['-D', join(folder, 'pg'), '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8']);
  writeFileSync(join(folder, 'pg', 'pg_hba.conf'), 'host all all 127.0.0.1/32 trust\n');
  run(executable('pg_ctl'), ['-D', join(folder, 'pg'), '-l', join(folder, 'pg.log'), '-o', `-h 127.0.0.1 -p ${port}`, '-w', 'start'], { stdio: 'ignore' }); started = true;
  const result = run(process.execPath, ['--conditions=react-server', '--test', 'scripts/google-auth.test.mjs', 'scripts/security.test.mjs', 'scripts/github-auth.test.mjs'], {
    env: { ...process.env, TEST_DATABASE_URL: `postgresql://postgres@127.0.0.1:${port}/postgres` },
    stdio: 'inherit',
  });
  process.exitCode = result.status;
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally {
  if (started || existsSync(join(folder, 'pg', 'postmaster.pid'))) {
    try { run(executable('pg_ctl'), ['-D', join(folder, 'pg'), '-m', 'immediate', '-w', 'stop']); }
    catch { console.error('Could not stop the disposable PostgreSQL process. Inspect the test directory.'); process.exitCode = 1; }
  }
}
