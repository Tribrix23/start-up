import {policyDatabaseIDs,type TopologyGraph} from "./topology";
import type {Source} from "./explorer";
export type SchemaTarget={id:string;policy:string;name:string;members:string[]};
export function schemaTargets(graph:TopologyGraph,selected:Source[],databases:Source[]):SchemaTarget[]{
 const selectedIds=new Set(selected.map(db=>db.id));
 const policies=graph.edges.filter(edge=>!edge.draft&&policyDatabaseIDs(edge).some(id=>selectedIds.has(id)));
 const covered=new Set(policies.flatMap(policyDatabaseIDs));
 return [
  ...policies.map(p=>({id:p.id,policy:p.id,name:p.name+" · "+policyDatabaseIDs(p).map(id=>databases.find(db=>db.id===id)?.name??"Disconnected").join(", "),members:policyDatabaseIDs(p)})),
  ...selected.filter(db=>!covered.has(db.id)).map(db=>({id:"database:"+db.id,policy:"",name:db.name+" · No policy",members:[db.id]}))
 ];
}
