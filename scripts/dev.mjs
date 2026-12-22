import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
require('@next/env').loadEnvConfig(process.cwd(), true);
const go=process.env.GO_BINARY || (process.platform==='win32' && existsSync('C:/Program Files/Go/bin/go.exe') ? 'C:/Program Files/Go/bin/go.exe' : 'go');
const bypassAuth = process.env.DEV_BYPASS_AUTH === 'true';
const running = bypassAuth || await fetch(new URL('/healthz', process.env.GO_BACKEND_URL ?? 'http://127.0.0.1:8081'), { signal: AbortSignal.timeout(1500) }).then(response => response.ok).catch(() => false);
const backend=running ? null : spawn(go,['run','.'],{cwd:new URL('../backend',import.meta.url),stdio:'inherit',env:process.env,windowsHide:true});
const frontend=spawn(process.execPath,['node_modules/next/dist/bin/next','dev',...process.argv.slice(2)],{stdio:'inherit',env:process.env,windowsHide:true});
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;backend?.kill();frontend.kill();process.exitCode=code;}
for(const child of [backend,frontend].filter(Boolean)){child.on('error',()=>stop(1));child.on('exit',code=>stop(code??1));}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
