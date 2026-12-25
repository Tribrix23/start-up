import type {Group} from './explorer';

export type SchemaPoint={x:number;y:number};
export type SchemaLayout={identity:string;points:Record<string,SchemaPoint>;columns:Record<string,number>};
export const schemaLayoutId=(table:Group)=>JSON.stringify([table.schema,table.name,table.sources.map(source=>source.id).sort()]);
export const schemaLayoutIdentity=(groups:Group[])=>JSON.stringify(groups.map(table=>[schemaLayoutId(table),table.columns.length]).sort());

/** Keep manual placements, and move automatic cards out of newly occupied space. */
export function extendSchemaLayout(previous:SchemaLayout,groups:Group[],manual:Record<string,SchemaPoint>):SchemaLayout{
 const points={...previous.points},columns={...previous.columns};
 for(const schema of new Set(groups.map(group=>group.schema))){
  const tables=groups.filter(group=>group.schema===schema);
  const count=columns[schema]??Math.max(1,Math.ceil(Math.sqrt(tables.length)));columns[schema]=count;
  const height=(table:Group)=>54+table.columns.length*26;
  const step=Math.max(180,...tables.map(height))+80;
  const occupied=tables.flatMap(table=>{const p=manual[schemaLayoutId(table)]??manual[table.key];return p?[{...p,height:height(table)}]:[]});
  for(const table of tables){
   const id=schemaLayoutId(table),fixed=manual[id]??manual[table.key];if(fixed){points[id]=fixed;continue;}
   const collides=(p:SchemaPoint)=>occupied.some(other=>p.x<other.x+330&&p.x+330>other.x&&p.y<other.y+other.height+40&&p.y+height(table)+40>other.y);
   let candidate=points[id];
   if(!candidate||collides(candidate)){
    for(let slot=0;;slot++){const p={x:(slot%count)*370,y:Math.floor(slot/count)*step};if(!collides(p)){candidate=p;break;}}
   }
   points[id]=candidate;occupied.push({...candidate,height:height(table)});
  }
 }
 return {identity:schemaLayoutIdentity(groups),points,columns};
}
