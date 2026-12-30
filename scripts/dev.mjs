import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { backendURL } from '../lib/clusters/backend.mjs';
const require=createRequire(import.meta.url);
// Load files for the launcher and Go only. Next loads the files itself.
// Passing the expanded values as shell variables would mask later .env edits.
const nextEnv = { ...process.env };
require('@next/env').loadEnvConfig(process.cwd(), true);
const go=process.env.GO_BINARY || (process.platform==='win32' && existsSync('C:/Program Files/Go/bin/go.exe') ? 'C:/Program Files/Go/bin/go.exe' : 'go');
const health = process.env.POLLYBASE_ROLE === 'frontend' ? null : backendURL('/healthz');
const local = health && health.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(health.hostname);
const ready = () => fetch(health, { redirect:'error', signal:AbortSignal.timeout(1500) })
  .then(response => response.ok).catch(() => false);
let backend = null;
if (process.env.POLLYBASE_ROLE !== 'frontend' && local && !(await ready())) {
  const host = health.hostname === 'localhost' ? '127.0.0.1' : health.hostname;
  backend = spawn(go,['run','.'],{
    cwd:new URL('../backend',import.meta.url),stdio:'inherit',windowsHide:true,
    env:{...process.env,GO_LISTEN_ADDR:host+':'+(health.port || '80')},
  });
  backend.on('error', error => { console.error(error.message); process.exitCode = 1; });
  const deadline = Date.now() + 90000;
  while (!(await ready())) {
    if (process.exitCode || backend.exitCode !== null || Date.now() >= deadline) {
      backend.kill();
      throw new Error('Go backend did not start. Check GO_BACKEND_URL and the Go service logs.');
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}
const devArgs=process.argv.slice(2);
if (process.env.POLLYBASE_ROLE === 'frontend' && process.env.PUBLIC_ORIGIN &&
    !devArgs.some(value=>value==='-p'||value==='--port'||value.startsWith('--port='))) {
  const configured=new URL(process.env.PUBLIC_ORIGIN);
  if (configured.port) devArgs.push('--port',configured.port);
}
const frontend=spawn(process.execPath,['node_modules/next/dist/bin/next','dev',...devArgs],{stdio:'inherit',env:nextEnv,windowsHide:true});
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;backend?.kill();frontend.kill();process.exitCode=code;}
for(const child of [backend,frontend].filter(Boolean)){child.on('error',()=>stop(1));child.on('exit',code=>stop(code??1));}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
