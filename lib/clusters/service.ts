import 'server-only';
import { cookies } from 'next/headers';
import type { ClusterDraft } from '../dashboard/cluster-config';
export async function listClusters():Promise<(ClusterDraft & {id:string})[]> {
  const response=await fetch(new URL('/api/clusters',process.env.GO_BACKEND_URL??'http://127.0.0.1:8081'),{headers:{Cookie:(await cookies()).toString()},cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw new Error('Could not load clusters from the Go service.');
  return (await response.json()).clusters;
}
