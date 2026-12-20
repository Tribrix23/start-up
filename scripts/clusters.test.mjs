import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
test('Go cluster integration suite', {skip:!process.env.TEST_DATABASE_URL},()=>{
 const go=process.env.GO_BINARY || (process.platform==='win32'&&existsSync('C:/Program Files/Go/bin/go.exe')?'C:/Program Files/Go/bin/go.exe':'go');
 const result=spawnSync(go,['test','-count=1','./...'],{cwd:new URL('../backend',import.meta.url),encoding:'utf8',env:process.env});
 assert.equal(result.status,0,result.stdout+result.stderr);
});
