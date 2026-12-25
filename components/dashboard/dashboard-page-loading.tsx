"use client";
import {usePathname} from 'next/navigation';
import ClusterKeyLoading from './cluster-key-loading';
import ClusterOverviewSkeleton from './cluster-overview-skeleton';
export default function DashboardPageLoading(){
 const pathname=usePathname();
 if(pathname?.endsWith('/keys/new'))return <ClusterKeyLoading/>;
 return <div style={{padding:'32px',width:'100%',minWidth:0}}><ClusterOverviewSkeleton/></div>;
}
