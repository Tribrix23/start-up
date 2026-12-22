"use client";
import Link from 'next/link';
import {DashboardReady} from '@/components/dashboard/dashboard-loading-gate';
export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return <><DashboardReady/><main style={{maxWidth:560,margin:'100px auto',padding:24}}><h1>Could not load your dashboard</h1><p>Your cluster list could not be retrieved. Please try again.</p><div style={{display:'flex',gap:12,marginTop:20}}><button className="button button-primary" onClick={retry}>Try again</button><Link className="button" href="/">Back to home</Link></div></main></>;
}
