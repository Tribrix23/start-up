import 'server-only';
import {cache} from 'react';
import { backendURL } from './backend.mjs';
import { headers } from 'next/headers';
import { frontend, callApi } from '../server-bridge';
import type { ClusterDraft } from '../dashboard/cluster-config';
import {ClusterServiceUnavailableError} from './service-error';
export const loadClusterDashboard = cache(async function loadClusterDashboard(): Promise<{
  accountPlan: string;
  clusters: (ClusterDraft & {id: string})[];
}> {
  const source=await headers();
  try {
  const response=frontend() ? await callApi('/api/clusters',source) :
    await fetch(backendURL('/api/clusters'),{headers:{Cookie:source.get('cookie')??''},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw new ClusterServiceUnavailableError();
  const data=await response.json();
  if(!Array.isArray(data.clusters)) throw new ClusterServiceUnavailableError();
  return {accountPlan: data.accountPlan ?? 'Developer', clusters: data.clusters};
  } catch(error) {
    throw error instanceof ClusterServiceUnavailableError ? error : new ClusterServiceUnavailableError(error);
  }
});

export async function listClusters() {
  return (await loadClusterDashboard()).clusters;
}
