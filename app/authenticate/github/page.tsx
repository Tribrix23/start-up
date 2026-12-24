import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import LoginPage from '@/components/auth/login-page';
import {database} from '@/lib/db';
import {githubMfaCookie} from '@/lib/auth/github';
import {tokenHash} from '@/lib/auth/sessions';
import {configuredFactors} from '@/lib/auth/mfa';
import {dashboardReturnTo} from '@/lib/auth/navigation';

export const metadata={title:'Verify GitHub sign-in — Pollybase',robots:{index:false,follow:false}};
export default async function GithubVerification({searchParams}:{searchParams:Promise<{next?:string}>}){
 const pending=(await cookies()).get(githubMfaCookie)?.value;
 if(!pending||!/^[a-f0-9]{64}$/.test(pending))redirect('/authenticate/login?github=expired');
 const row=(await database().query("SELECT u.id,u.email FROM pollybase_security_challenges c JOIN pollybase_users u ON u.id=c.user_id WHERE c.id=$1 AND c.purpose='login' AND c.expires_at>now() AND c.attempts<5",[tokenHash(pending)])).rows[0];
 if(!row)redirect('/authenticate/login?github=expired');
 return <LoginPage returnTo={dashboardReturnTo((await searchParams).next)??undefined} githubFactor={{email:row.email,emailSent:false,...await configuredFactors(row.id)}}/>;
}
