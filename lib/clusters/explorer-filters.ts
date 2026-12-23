export type RowFilter = { column:string; op:string; value:string };
export type RowSort = { column:string; desc:boolean };
export const operators = [
  ["=", "Equals"], ["<>", "Not equal"], [">", "Greater than"], ["<", "Less than"],
  [">=", "Greater or equal"], ["<=", "Less or equal"], ["LIKE", "Like"], ["ILIKE", "ILike"],
  ["IS NULL", "Is null"], ["IS NOT NULL", "Is not null"],
] as const;

export function parseFilter(text:string, columns:string[]):RowFilter|null {
  const input=text.trim();
  const column=[...columns].sort((a,b)=>b.length-a.length).find(name=>input.startsWith(name)&&/^(?:\s|[=<>!])/.test(input.slice(name.length)));
  if(!column)return null;
  const expression=input.slice(column.length).trim();
  if(/^is (not )?null$/i.test(expression))return {column,op:expression.toUpperCase(),value:""};
  const match=/^(>=|<=|<>|!=|==|=|<|>|ilike\b|like\b)\s*(.+)$/i.exec(expression);
  if(!match)return null;
  const op=match[1]==="!="?"<>":match[1]==="=="?"=":match[1].toUpperCase();
  let value=match[2].trim();
  if(!value)return null;
  if(value.startsWith('"')||value.startsWith("'")){
    if(value.length<2 || !value.endsWith(value[0]))return null;
    value=value.slice(1,-1).replaceAll(value[0].repeat(2),value[0]);
  }
  return {column,op,value};
}

export function matchesDatabase(name:string,filter:RowFilter){
 const a=name.toLowerCase(),b=filter.value.toLowerCase();
 switch(filter.op){
 case "=":return a===b;case "<>":return a!==b;
 case ">":return a>b;case "<":return a<b;case ">=":return a>=b;case "<=":return a<=b;
 case "IS NULL":return false;case "IS NOT NULL":return true;
 case "LIKE":case "ILIKE":{
  const pattern=Array.from(filter.value,c=>c==="%"?".*":c==="_"?".":c.replace(/[.*+?^${}()|[\]\\]/g,character=>"\\"+character)).join("");
  return new RegExp("^"+pattern+"$",filter.op==="ILIKE"?"i":"").test(name);
 }
 default:return false;
 }
}
