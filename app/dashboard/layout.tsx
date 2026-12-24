import DashboardLoadingGate from '@/components/dashboard/dashboard-loading-gate';
import {requireDashboardUser} from '@/lib/auth/dashboard-access';
export default async function DashboardLayout({children}:{children:React.ReactNode}){await requireDashboardUser();return <DashboardLoadingGate>{children}</DashboardLoadingGate>;}
