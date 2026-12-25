import type {Group} from './explorer';

// The signature distinguishes same-name tables with different column layouts;
// schema/name keeps the selection stable when that layout changes.
export function resolveExplorerTable(groups:Group[],saved:readonly string[],complete:boolean,schemas:readonly string[]=[]){
 const [schema,name,key]=saved;
 const same=groups.filter(g=>g.schema===schema&&g.name===name);
 const remembered=same.find(g=>g.key===key)??same[0];
 if(remembered)return remembered;
 // A partial catalog cannot prove that the remembered table was removed.
 if(name&&!complete)return undefined;
 const available=new Set([...schemas,...groups.map(group=>group.schema)]);
 const fallbackSchema=available.has(schema)?schema:available.has('public')?'public':schemas[0]??groups[0]?.schema;
 return groups.find(g=>g.schema===fallbackSchema);
}
