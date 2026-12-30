/** Split editor statements without treating quoted SQL or comments as delimiters. */
export function sqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "", i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (sql.startsWith("--", i)) {
      const end = sql.indexOf("\n", i + 2);
      i = end < 0 ? sql.length : end;
      current += " ";
    } else if (sql.startsWith("/*", i)) {
      let depth = 1;
      i += 2;
      while (i < sql.length && depth) {
        if (sql.startsWith("/*", i)) { depth++; i += 2; }
        else if (sql.startsWith("*/", i)) { depth--; i += 2; }
        else i++;
      }
      if (depth) throw Error("Close the SQL comment before running the query.");
      current += " ";
    } else if (c === "'" || c === '"') {
      const escape = c === "'" && /(?:^|[^\w])e$/i.test(current);
      current += c; i++;
      let closed = false;
      while (i < sql.length) {
        const next = sql[i++]; current += next;
        if (escape && next === "\\" && i < sql.length) current += sql[i++];
        else if (next === c) {
          if (sql[i] === c) { current += sql[i++]; }
          else { closed = true; break; }
        }
      }
      if (!closed) throw Error("Close the quoted SQL value before running the query.");
    } else if (c === "$" && /^(?:\$\$|\$[A-Za-z_][\w]*\$)/.test(sql.slice(i))) {
      const delimiter = sql.slice(i).match(/^(?:\$\$|\$[A-Za-z_][\w]*\$)/)![0];
      const end = sql.indexOf(delimiter, i + delimiter.length);
      if (end < 0) throw Error("Close the dollar-quoted SQL value before running the query.");
      current += sql.slice(i, end + delimiter.length); i = end + delimiter.length;
    } else if (c === ";") {
      if (current.trim()) statements.push(current.trim());
      current = ""; i++;
    } else { current += c; i++; }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

export function nextQueryName(names: string[]): string {
  let number=1;
  const used=new Set(names);
  while(used.has('Query '+number))number++;
  return 'Query '+number;
}

/** A local SQL title derived from the command and its first target table. */
export function sqlQueryName(sql: string): string {
  // The draft may end inside a literal or comment while the user is typing.
  // Keep execution strict, but still derive a title from the leading command.
  let statement: string;
  try { statement=sqlStatements(sql)[0]??''; }
  catch { statement=sql; }
  const tokens=statement.match(/\$(?:[A-Za-z_]\w*)?\$[\s\S]*?\$(?:[A-Za-z_]\w*)?\$|'(?:''|[^'])*'|"(?:""|[^"])*"|[A-Za-z_][\w$]*|[.(),]/g)??[];
  const words=tokens.filter(t=>!t.startsWith("'")&&!t.startsWith('$'));
  const command=words[0]?.toUpperCase()??'SQL';
  const targets:Record<string,string>={SELECT:'FROM',INSERT:'INTO',DELETE:'FROM',ALTER:'TABLE',CREATE:'TABLE',DROP:'TABLE',TRUNCATE:'TABLE'};
  let index=command==='UPDATE'?1:words.findIndex(t=>t.toUpperCase()===targets[command])+1;
  if(command==='CREATE' && index>0 && words.slice(index,index+3).join(' ').toUpperCase()==='IF NOT EXISTS')index+=3;
  let table='';
  if(index>0&&words[index]&&/^[A-Za-z_"]/.test(words[index])){
    table=words[index];
    if(words[index+1]==='.'&&words[index+2])table+='.'+words[index+2];
  }
  if(!/^[A-Z_][A-Z_0-9$]*$/.test(command))return 'SQL query';
  return ((command.charAt(0)+command.slice(1).toLowerCase())+(table?' '+table:' query')).slice(0,100);
}
