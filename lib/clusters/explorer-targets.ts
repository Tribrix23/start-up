import {policyDatabaseIDs,type TopologyGraph} from "./topology";
import type {Source} from "./explorer";
export type SchemaTarget={id:string;policy:string;name:string;members:string[]};
// New tables are not yet policy-managed. Creation may target an individual
// database, including a member of an existing policy, or a whole policy.
export function createTableTargets(graph:TopologyGraph,databases:Source[]):SchemaTarget[]{
 const pg=databases.filter(db=>db.adapter!=="mongo"),known=new Set(pg.filter(db=>db.adapter!=="pollybase").map(db=>db.id));
 return [
  ...graph.edges.filter(edge=>!edge.draft&&policyDatabaseIDs(edge).length>0&&policyDatabaseIDs(edge).every(id=>known.has(id))).map(edge=>({id:edge.id,policy:edge.id,name:edge.name+" · "+policyDatabaseIDs(edge).map(id=>pg.find(db=>db.id===id)!.name).join(", "),members:policyDatabaseIDs(edge)})),
  ...pg.map(db=>({id:"database:"+db.id,policy:"",name:db.name,members:[db.id]}))
 ];
}
export function schemaTargets(graph:TopologyGraph,selected:Source[],databases:Source[]):SchemaTarget[]{
 const selectedIds=new Set(selected.map(db=>db.id));
 const policies=graph.edges.filter(edge=>!edge.draft&&policyDatabaseIDs(edge).some(id=>selectedIds.has(id)));
 const covered=new Set(policies.flatMap(policyDatabaseIDs));
 return [
  ...policies.map(p=>({id:p.id,policy:p.id,name:p.name+" · "+policyDatabaseIDs(p).map(id=>databases.find(db=>db.id===id)?.name??"Disconnected").join(", "),members:policyDatabaseIDs(p)})),
  ...selected.filter(db=>!covered.has(db.id)).map(db=>({id:"database:"+db.id,policy:"",name:db.name+" · No policy",members:[db.id]}))
 ];
}
