export type Column = { name: string; type: string; primary: boolean; sensitive?: boolean; foreign?:boolean; foreignSources?:string[] };
export type Table = { schema: string; name: string; columns: Column[] };
export type Source = { id: string; name: string; adapter: string };
export type Group = Table & { key: string; sources: Source[] };
export type Page = { table: Table; managed?:boolean; tokens?: string[]; rows: (string | null)[][]; more: boolean };

export function signature(table: Table) {
  const columns = table.columns.map(c => [c.name, c.type]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return JSON.stringify([table.schema, table.name, columns]);
}

export function groupTables(catalogs: {source: Source; tables: Table[]}[]) {
  const groups = new Map<string, Group>();
  for (const {source, tables} of catalogs) {
    for (const table of tables) {
      const key = signature(table);
      const group = groups.get(key);
      if (!group) {
        groups.set(key, {...table, columns: table.columns.map(c => ({...c,foreignSources:c.foreign?[source.name]:[]})), key, sources: [source]});
      } else {
        group.sources.push(source);
        const primary = new Set(table.columns.filter(c => c.primary).map(c => c.name));
        for (const col of group.columns) {col.primary &&= primary.has(col.name);if(table.columns.some(c=>c.name===col.name&&c.foreign)){col.foreign=true;col.foreignSources=[...col.foreignSources??[],source.name]}}
      }
    }
  }
  return [...groups.values()].sort((a,b) => a.schema.localeCompare(b.schema) || a.name.localeCompare(b.name));
}

// Keep unrelated group objects intact so adding a sidebar entry does not
// restart the selected table's row request or discard its local state.
export function mergeTableGroups(existing:Group[],incoming:Group[]):Group[]{
  const merged=new Map(existing.map(group=>[group.key,group]));
  for(const group of incoming){
    const previous=merged.get(group.key);
    merged.set(group.key,previous?{...previous,sources:[...new Map([...previous.sources,...group.sources].map(source=>[source.id,source])).values()],columns:previous.columns.map(column=>{
      const next=group.columns.find(item=>item.name===column.name)!;
      return {...column,primary:column.primary&&next.primary,foreign:column.foreign||next.foreign,foreignSources:[...new Set([...column.foreignSources??[],...next.foreignSources??[]])]};
    })}:group);
  }
  return [...merged.values()].sort((a,b)=>a.schema.localeCompare(b.schema)||a.name.localeCompare(b.name));
}

export function alignRows(group: Group, page: Page) {
  if (signature(page.table) !== group.key) throw Error("Columns changed. Refresh Explorer.");
  const positions = new Map(page.table.columns.map((c,i) => [c.name,i]));
  const order = group.columns.map(c => positions.get(c.name)!);
  return page.rows.map(row => order.map(i => row[i]));
}

export type GridRow = { source:Source; row:(string|null)[]; managed:boolean; token:string };
export type Positions = Record<string,number>;

function numericCompare(a:string,b:string) {
  if (/^-?\d+(\.\d+)?$/.test(a)&&/^-?\d+(\.\d+)?$/.test(b)) {
    const [ai,af=""]=a.split("."),[bi,bf=""]=b.split(".");
    const n=Math.max(af.length,bf.length);
    const left=BigInt(ai+af.padEnd(n,"0")), right=BigInt(bi+bf.padEnd(n,"0"));
    return left<right?-1:left>right?1:0;
  }
  if(a==="NaN"||b==="NaN")return Number(a==="NaN")-Number(b==="NaN");
  return Number(a)-Number(b);
}

// Consume only the visible prefix of each source so the next page resumes at its first unseen row.
export function mergePage(items:{source:Source;value:Page}[],group:Group,sort:{column:string;desc:boolean}|null,positions:Positions){
  const rows=items.flatMap(({source,value})=>value.rows.map((row,i)=>({source,row,managed:!!value.managed,token:value.tokens?.[i]??""})));
  const next={...positions};
  if(sort){
    const index=group.columns.findIndex(c=>c.name===sort.column);
    const numeric=/^(smallint|integer|bigint|numeric|real|double precision)(\(.*\))?$/.test(group.columns[index].type);
    rows.sort((left,right)=>{
      const a=left.row[index],b=right.row[index];
      if(a===b)return 0;
      if(a===null||b===null)return a===null?1:-1;
      const comparison=numeric?numericCompare(a,b):compareText(a,b);
      return sort.desc?-comparison:comparison;
    });
  }
  const visible=sort?rows.slice(0,25):rows;
  for(const {source} of visible)next[source.id]=(next[source.id]??0)+1;
  return {rows:visible,next,more:rows.length>visible.length||items.some(i=>i.value.more)};
}

function compareText(a:string,b:string){
  for(let i=0;i<Math.min(a.length,b.length);i++){
    const x=a.codePointAt(i)!,y=b.codePointAt(i)!;
    if(x!==y)return x-y;
    if(x>65535)i++;
  }
  return a.length-b.length;
}
