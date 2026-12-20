import DashboardLoadingGate from '@/components/dashboard/dashboard-loading-gate';
export default function DashboardLayout({children}:{children:React.ReactNode}){return <DashboardLoadingGate>{children}</DashboardLoadingGate>;}
