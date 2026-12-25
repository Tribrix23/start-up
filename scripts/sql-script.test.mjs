import test from 'node:test';
import assert from 'node:assert/strict';
import {executeSQLScript} from '../lib/clusters/sql-script.ts';
import {sqlStatements} from '../lib/clusters/sql-statements.ts';
test('run all preserves dollar-quoted functions and dependency order',async()=>{
 const sql=`CREATE TABLE items(id uuid); CREATE FUNCTION f() RETURNS trigger AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END; $$ LANGUAGE plpgsql; CREATE INDEX idx ON items(id DESC);`;
 const statements=sqlStatements(sql),seen=[],results=[];
 const outcome=await executeSQLScript(statements,async text=>{seen.push(text);return {ok:true}},entry=>results.push(entry));
 assert.equal(statements.length,3);assert.deepEqual(seen,statements);assert.equal(outcome.completed,3);assert.equal(outcome.failed,null);assert.equal(results.length,3);
});
test('failure stops later statements and never retries a potentially committed write',async()=>{
 const seen=[],entries=[];
 const outcome=await executeSQLScript(['first','uncertain','never'],async sql=>{seen.push(sql);if(sql==='uncertain')throw Error('Lost response');return {inserted:1}},e=>entries.push(e));
 assert.deepEqual(seen,['first','uncertain']);assert.equal(outcome.completed,1);assert.equal(outcome.failed,2);assert.equal(entries[1].error,'Lost response');
});
