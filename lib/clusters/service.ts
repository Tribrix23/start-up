import 'server-only';
import { backendURL } from './backend.mjs';
import { headers } from 'next/headers';
import { frontend, callApi } from '../server-bridge';
import type { ClusterDraft } from '../dashboard/cluster-config';
export async function listClusters():Promise<(ClusterDraft & {id:string})[]> {
  const source=await headers();
  const response=frontend() ? await callApi('/api/clusters',source) :
    await fetch(backendURL('/api/clusters'),{headers:{Cookie:source.get('cookie')??''},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw new Error('Could not load clusters from the Go service.');
  return (await response.json()).clusters;
}
