import {notFound} from 'next/navigation';
import {listClusters} from '@/lib/clusters/service';
import ClusterKeyForm from '@/components/dashboard/cluster-key-form';
import {resolveCluster} from '@/lib/dashboard/cluster-config';
export default async function NewKeyPage({params,searchParams}:{params:Promise<{userId:string;clusterId:string}>;searchParams:Promise<{environment?:string}>}){const {userId,clusterId}=await params;const query=await searchParams;const cluster=resolveCluster(await listClusters(),clusterId);if(!cluster)notFound();return <ClusterKeyForm key={cluster.id} userId={userId} clusterId={cluster.id} clusterName={cluster.name} environment={query.environment==='production'?'production':'development'}/>;}
