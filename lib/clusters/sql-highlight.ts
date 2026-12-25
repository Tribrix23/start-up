export type SQLToken={text:string;kind:"plain"|"keyword"|"type"|"string"|"identifier"|"number"|"comment"|"function"|"operator"};
const keywords=new Set("SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE EXTENSION IF NOT EXISTS ALTER ADD DROP RENAME COLUMN TO PRIMARY KEY FOREIGN REFERENCES UNIQUE NULL DEFAULT CONSTRAINT CHECK CASCADE RESTRICT AND OR AS JOIN LEFT RIGHT INNER OUTER FULL ON GROUP BY ORDER ASC DESC LIMIT OFFSET HAVING DISTINCT RETURNING WITH UNION ALL TRUE FALSE IS IN LIKE ILIKE BETWEEN BEGIN COMMIT ROLLBACK CONFLICT DO NOTHING EXCLUDED OVER PARTITION USING CASE WHEN THEN ELSE END".split(" "));
const types=new Set("UUID TEXT VARCHAR CHARACTER VARYING INTEGER INT INT2 INT4 INT8 SMALLINT BIGINT NUMERIC DECIMAL BOOLEAN BOOL DATE TIME TIMESTAMP TIMESTAMPTZ INTERVAL JSON JSONB REAL DOUBLE PRECISION SERIAL BIGSERIAL BYTEA".split(" "));

// Lossless and tolerant of incomplete input while typing. Tokens are rendered
// as React text nodes; SQL never becomes markup.
export function highlightSQL(sql:string):SQLToken[]{
 const tokens:SQLToken[]=[];
 let i=0;
 const emit=(end:number,kind:SQLToken["kind"])=>{tokens.push({text:sql.slice(i,end),kind});i=end};
 while(i<sql.length){
  if(sql.startsWith("--",i)){const end=sql.indexOf("\n",i);emit(end<0?sql.length:end,"comment");continue}
  if(sql.startsWith("/*",i)){
   let end=i+2,depth=1;
   while(end<sql.length&&depth){if(sql.startsWith("/*",end)){depth++;end+=2}else if(sql.startsWith("*/",end)){depth--;end+=2}else end++}
   emit(end,"comment");continue;
  }
  const dollar=sql.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/)?.[0];
  if(dollar){const end=sql.indexOf(dollar,i+dollar.length);emit(end<0?sql.length:end+dollar.length,"string");continue}
  const escaped=/^[eE]'/.test(sql.slice(i,i+2));
  if(sql[i]==="'"||sql[i]==='"'||escaped){
   const quote=escaped?"'":sql[i];let end=i+(escaped?2:1);
   while(end<sql.length){if(escaped&&sql[end]==="\\"){end=Math.min(end+2,sql.length);continue}if(sql[end++]===quote){if(sql[end]===quote){end++;continue}break}}
   emit(end,quote==='"'?"identifier":"string");continue;
  }
  const number=sql.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
  if(number){emit(i+number[0].length,"number");continue}
  const word=sql.slice(i).match(/^[A-Za-z_\u0080-\uffff][A-Za-z_0-9$\u0080-\uffff]*/);
  if(word){const end=i+word[0].length,upper=word[0].toUpperCase();emit(end,keywords.has(upper)?"keyword":types.has(upper)?"type":/^\s*\(/.test(sql.slice(end))?"function":"plain");continue}
  const spaces=sql.slice(i).match(/^\s+/);
  if(spaces){emit(i+spaces[0].length,"plain");continue}
  emit(i+1,/[+*/%=<>!|:&^-]/.test(sql[i])?"operator":"plain");
 }
 return tokens;
}
