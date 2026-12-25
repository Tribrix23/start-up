import test from 'node:test';
import assert from 'node:assert/strict';
import {highlightSQL} from '../lib/clusters/sql-highlight.ts';

test('SQL highlighting distinguishes the sample types, defaults and literals',()=>{
 const sql="CREATE TABLE categories (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(80) NOT NULL UNIQUE, color VARCHAR(20) DEFAULT 'zinc', created_at TIMESTAMPTZ DEFAULT NOW());";
 const tokens=highlightSQL(sql);
 assert.equal(tokens.map(t=>t.text).join(''),sql);
 for(const [text,kind] of [['CREATE','keyword'],['UUID','type'],['gen_random_uuid','function'],['80','number'],["'zinc'",'string']]) assert.ok(tokens.some(t=>t.text===text&&t.kind===kind));
});

test('comments, quoted identifiers, escaped strings and dollar quotes stay intact',()=>{
 const sql=`/* outer /* inner */ done */ SELECT "a""b", E'it\\'s', 'O''Brien', $body$-- <script> ;$body$ -- end\nFROM x;`;
 const tokens=highlightSQL(sql);
 assert.equal(tokens.map(t=>t.text).join(''),sql);
 assert.ok(tokens.some(t=>t.kind==='identifier'&&t.text==='"a""b"'));
 assert.equal(tokens.filter(t=>t.kind==='comment').length,2);
 assert.equal(tokens.filter(t=>t.kind==='string').length,3);
});

test('every incomplete prefix remains lossless while typing',()=>{
 const sql=`SELECT 'unfinished', $$ dollar $$, "quoted", 1.3e-2 /* nested /* x */ */\n-- comment`;
 for(let i=0;i<=sql.length;i++){
  const prefix=sql.slice(0,i),tokens=highlightSQL(prefix);
  assert.equal(tokens.map(t=>t.text).join(''),prefix);
  assert.ok(tokens.every(t=>t.text.length>0));
 }
});
