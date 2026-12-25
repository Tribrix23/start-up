type NoticeKind='connected'|'created'|'provisioning';
export type DatabaseNotice={kind:NoticeKind;name:string;createdAt:number};
type NoticeStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const pending=new Map<string,DatabaseNotice>();
const key=(cluster:string)=>`pollybase:database-notice:${cluster}`;
function browserStorage():NoticeStorage|undefined{try{return typeof window==='undefined'?undefined:window.sessionStorage}catch{return undefined}}

/** Carry only a display name and outcome across the successful redirect. */
export function rememberDatabaseNotice(cluster:string,kind:NoticeKind,name:string,storage=browserStorage()){
 const notice:DatabaseNotice={kind,name:name.slice(0,63),createdAt:Date.now()};
 pending.set(cluster,notice);
 try{storage?.setItem(key(cluster),JSON.stringify(notice))}catch{/* SPA navigation still has the in-memory fallback. */}
}

export function takeDatabaseNotice(cluster:string,storage=browserStorage()):DatabaseNotice|null{
 let value:unknown=pending.get(cluster);pending.delete(cluster);
 try{const raw=storage?.getItem(key(cluster));storage?.removeItem(key(cluster));if(raw)value=JSON.parse(raw)}catch{/* Use the in-memory outcome if storage is unavailable. */}
 if(!value||typeof value!=='object')return null;
 const notice=value as DatabaseNotice;
 if(!['connected','created','provisioning'].includes(notice.kind)||typeof notice.name!=='string'||notice.name.length>63||!Number.isFinite(notice.createdAt)||Date.now()-notice.createdAt>60000||notice.createdAt>Date.now()+1000)return null;
 return notice;
}
