import type {Group} from './explorer';

// The signature distinguishes same-name tables with different column layouts;
// schema/name keeps the selection stable when that layout changes.
export function resolveExplorerTable(groups:Group[],saved:readonly string[],complete:boolean){
 const [schema,name,key]=saved;
 const same=groups.filter(g=>g.schema===schema&&g.name===name);
 const remembered=same.find(g=>g.key===key)??same[0];
 if(remembered)return remembered;
 // A partial catalog cannot prove that the remembered table was removed.
 if(name&&!complete)return undefined;
 const fallbackSchema=groups.some(g=>g.schema===schema)?schema:groups.some(g=>g.schema==='public')?'public':groups[0]?.schema;
 return groups.find(g=>g.schema===fallbackSchema);
}
