const assert=require('assert/strict'),fs=require('fs'),ts=require('typescript'),Module=require('module');
const mod=new Module('log-view-state',module);mod._compile(ts.transpileModule(fs.readFileSync('lib/clusters/log-view.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,'log-view-state.js');
const {defaultLogFilters,validLogFilters,logQuery,mergeLogEntries,logRenderWindow}=mod.exports;
const now=Date.parse('2026-12-24T12:00:00Z'),base=defaultLogFilters();
assert.equal(validLogFilters(base),true);assert.equal(validLogFilters({...base,levels:['bad']}),false);
assert.equal(validLogFilters({...base,sources:[null]}),false);
const q=logQuery({...base,q:'request 123',levels:['error'],sources:[],method:'POST',status:'5xx'},now);
assert.equal(q.get('from'),'2026-12-24T11:00:00.000Z');assert.equal(q.get('sources'),'__none__');assert.equal(q.get('status'),'5xx');assert.equal(q.get('levels'),'error');
assert.throws(()=>logQuery({...base,range:'custom',from:'bad',to:'bad'},now),/valid time range/);
assert.throws(()=>logQuery({...base,range:'custom',from:'2026-01-01',to:'2026-12-24'},now),/valid time range/);
const row=(id,at)=>({id,at,severity:'info',source:'Test',message:'safe',method:null,path:null,status:null,durationMs:null,requestId:null});
const early=row('z','2026-12-24T11:59:00.123001+00:00'),late=row('a','2026-12-24T11:59:00.123999+00:00');
const merged=mergeLogEntries([late,early],[early]);assert.deepEqual(merged.map(e=>e.id),['a','z']);
assert.equal(logQuery(base,now,early).get('beforeAt'),early.at);assert.equal(mergeLogEntries([late],[early],1).length,1);
assert.equal(mergeLogEntries([{...early}],[early])[0],early,'Unchanged events must retain row identity for memoization');
const historical=Array.from({length:200},(_,i)=>row('history-'+i,new Date(now-i*1000).toISOString()));
const newest=row('new-live-event',new Date(now+1000).toISOString());
const liveAndHistory=mergeLogEntries([newest,...historical.slice(0,99)],historical);
const traced={...newest,trace:{checkouts:2,checkoutMs:132,admissionMs:14}};
assert.equal(mergeLogEntries([structuredClone(traced)],[traced])[0],traced);
assert.equal(mergeLogEntries([{...traced,trace:{...traced.trace,problem:'cooldown'}}],[traced])[0].trace.problem,'cooldown');
assert.equal(liveAndHistory.length,201);assert.ok(liveAndHistory.some(r=>r.id==='history-199'));assert.equal(liveAndHistory[0].id,'new-live-event');
for(const scroll of [0,60,4000,1000000]){const window=logRenderWindow(2000,scroll);assert.ok(window.end-window.start<=40);assert.ok(window.start>=0&&window.end<=2000);assert.equal(window.top+(window.end-window.start)*60+window.bottom,120000);}
console.log('PASS log filter validation, time windows, none-selected sources, invalid range rejection, microsecond ordering, deduplication and exact history cursors');
console.log('PASS live arrivals retain loaded history and stable row identity; 2,000 loaded rows render fewer than 40 rows');

for(const height of [220,570,1200]){const w=logRenderWindow(2000,4000,height);assert.ok(w.end-w.start>=Math.ceil(height/60));assert.ok(w.end-w.start<=Math.ceil(height/60)+16);assert.equal(w.top+(w.end-w.start)*60+w.bottom,120000);}
console.log('PASS virtual log rows cover resized scrollports without changing total scroll height');
