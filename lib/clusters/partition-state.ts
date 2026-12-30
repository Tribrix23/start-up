export type RegionalDatabase={id:string;name:string;region:string;adapter:string;pollydbIsolation?:string;status:string};

export function partitionState(databases:RegionalDatabase[],id:string,region:string,regional:boolean){
 const db=databases.find(item=>item.id===id);
 if(!db)return 'pending';
 if(db.region!==region||db.adapter!=='pollybase'||db.pollydbIsolation==='failed'||db.status==='provisioning_failed')return 'failed';
 return db.pollydbIsolation==='ready'||(!regional&&db.pollydbIsolation==='shared')?'ready':'pending';
}
