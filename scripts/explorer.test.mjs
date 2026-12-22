import {test} from "node:test";
import assert from "node:assert/strict";
import {groupTables, alignRows} from "../lib/clusters/explorer.ts";

const id={name:"id",type:"bigint",primary:true};
const email={name:"email",type:"text",primary:false};
const table={schema:"public",name:"users",columns:[id,email]};
const catalog=(name,t)=>({source:{name,id:name},tables:[t]});
test("one source stays independent, matching sources align by column name and retain duplicates",()=>{
  const a=catalog("db1",table);
  const reversed={...table,columns:[email,id]};
  const b=catalog("db2",reversed);
  assert.equal(groupTables([a])[0].sources.length,1);
  const groups=groupTables([a,b]);
  assert.equal(groups.length,1);
  assert.deepEqual(groups[0].sources.map(s=>s.name),["db1","db2"]);
  const row=["9007199254740993",null];
  assert.deepEqual(alignRows(groups[0],{table:reversed,rows:[[null,row[0]],[null,row[0]]]}),[row,row]);
});
test("different names, schemas, types and missing columns remain separate",()=>{
  const tables=[table,{...table,name:"other"},{...table,schema:"other"},{...table,columns:[id]},{...table,columns:[id,{...email,type:"integer"}]},{...table,columns:[id,{...email,name:"role"}]}];
  const groups=groupTables(tables.map((t,i)=>catalog(String(i),t)));
  assert.equal(groups.length,tables.length);
  assert.throws(()=>alignRows(groupTables([catalog("db1",table)])[0],{table:tables[3],rows:[]}),/changed/);
});

import {mergePage} from "../lib/clusters/explorer.ts";

test("combined sort advances only consumed rows and retains matching source tokens",()=>{
  const group=groupTables([catalog("db1",table),catalog("db2",table)])[0];
  for(const desc of [false,true]){
    const parts=[[2,7,9,11,22,88,90],Array.from({length:81},(_,i)=>i+1).filter(n=>![2,7,9,11,22].includes(n))];
    const expected=parts.flat().sort((a,b)=>desc?b-a:a-b);
    let positions={};
    const seen=[];
    for(let page=0;page<6;page++){
      const items=group.sources.map((source,i)=>{
        const offset=positions[source.id]??0;
        const ids=(desc?[...parts[i]].reverse():parts[i]).slice(offset,offset+25);
        return {source,value:{rows:ids.map(id=>[String(id),null]),more:offset+25<parts[i].length,tokens:ids.map(id=>source.id+"-"+id)}};
      });
      const data=mergePage(items,group,{column:"id",desc},positions);
      for(const {source,row,token} of data.rows){seen.push(Number(row[0]));assert.equal(token,source.id+"-"+row[0]);}
      positions=data.next;
      if(!data.more)break;
    }
    assert.deepEqual(seen,expected);
  }
});
test("bigints, decimal fractions, duplicates and nulls sort precisely",()=>{
  const group=groupTables([catalog("db1",table)])[0];
  const rows=["9007199254740993",null,"9007199254740992","-0.1","-0.12","-0.1"].map(x=>[x]);
  assert.deepEqual(mergePage([{source:group.sources[0],value:{rows}}],group,{column:"id",desc:false},{}).rows.map(r=>r.row[0]),["-0.12","-0.1","-0.1","9007199254740992","9007199254740993",null]);
});
