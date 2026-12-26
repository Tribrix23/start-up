export type ReplicationLimits={plan:string;active:boolean;synchronous:boolean;lagAlerts:boolean;federation:boolean;topologies:number;maxTablesPerPolicy:number;maxTargets:number};
export type ReplicationJob={promoted?:boolean;id:string;policyId:string;schema:string;table:string;mode:string;state:string;desired:string;message:string;checkedAt:string|null;nextCheckAt:string;createdAt:string};
export type ReplicationTarget={connectionId?:string;id:string;jobId:string;name:string;subscription:string;state:string;lagBytes:number|null;message:string;checkedAt:string|null};
export type ReplicationSnapshot={jobs:ReplicationJob[];targets:ReplicationTarget[];limits:ReplicationLimits};
export const replicationLabels:Record<string,string>={synced:'Snapshot synced',queued:'Queued',copying:'Synchronizing',streaming:'Streaming',paused:'Paused',stopping:'Stopping',stopped:'Stopped',attention:'Needs attention','awaiting-config':'Publisher setup required','plan-blocked':'Plan action required'};
export function replicationPolicyState(jobs:ReplicationJob[],policyId:string){
 const active=jobs.filter(job=>job.policyId===policyId&&job.state!=='stopped');
 if(!active.length)return 'Not deployed';
 for(const state of ['attention','plan-blocked','awaiting-config','stopping','queued','copying','paused'])if(active.some(job=>job.state===state))return replicationLabels[state];
 return active.some(job=>job.state==='synced')?'Snapshot synced':'Streaming';
}
