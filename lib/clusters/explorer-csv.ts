export function parseExplorerCsv(text:string,columns:string[]){
 const records:string[][]=[];let row:string[]=[],cell="",quoted=false,closed=false;
 text=text.replace(/^\uFEFF/,"");
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
  if(c==='"'){if(cell||closed)throw Error("Unexpected quote in CSV.");quoted=true;continue}
  if(c===","||c==="\n"||c==="\r"){
   row.push(cell);cell="";closed=false;
   if(c!==","){if(c==="\r"&&text[i+1]==="\n")i++;if(row.some(v=>v!==""))records.push(row);row=[]}
  }else{if(closed)throw Error("Unexpected text after quoted CSV value.");cell+=c}
 }
 if(quoted)throw Error("Unclosed quoted CSV value.");
 if(cell||row.length||closed){row.push(cell);records.push(row)}
 const headers=records.shift();
 if(!headers?.length||new Set(headers).size!==headers.length||headers.some(h=>!columns.includes(h)))throw Error("CSV headers must be unique existing column names.");
 if(!records.length||records.length>100)throw Error("Choose a CSV with 1–100 data rows.");
 return records.map(values=>{
  if(values.length!==headers.length)throw Error("Each CSV row must match the header count.");
  return Object.fromEntries(headers.map((h,i)=>[h,values[i]]));
 });
}
