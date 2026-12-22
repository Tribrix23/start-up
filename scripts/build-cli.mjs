import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const go=process.env.GO_BINARY || (process.platform==='win32'&&existsSync('C:/Program Files/Go/bin/go.exe')?'C:/Program Files/Go/bin/go.exe':'go');
const folder=new URL('../public/downloads/',import.meta.url);mkdirSync(folder,{recursive:true});
const targets=[['windows','amd64','pollybase-windows-amd64.exe'],['linux','amd64','pollybase-linux-amd64'],['darwin','arm64','pollybase-macos-arm64'],['darwin','amd64','pollybase-macos-amd64']];
const sums=[];
for(const [os,arch,file] of targets){console.log(`Building CLI: ${os}/${arch}`);const output=new URL(file,folder);const result=spawnSync(go,['build','-trimpath','-ldflags=-s -w','-o',fileURLToPath(output),'./cmd/pollybase'],{cwd:new URL('../backend/',import.meta.url),env:{...process.env,CGO_ENABLED:'0',GOOS:os,GOARCH:arch},stdio:'inherit'});if(result.error){console.error(`Could not run Go (${result.error.code}). Install Go or set GO_BINARY, then run npm run cli:build.`);process.exit(1);}if(result.status!==0)process.exit(result.status??1);sums.push(`${createHash('sha256').update(readFileSync(output)).digest('hex')}  ${file}`);}
writeFileSync(new URL('SHA256SUMS',folder),sums.join('\n')+'\n');
