import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import LoginPage from '@/components/auth/login-page';
import {githubFactor} from '@/lib/auth/page-data';
import {githubMfaCookie} from '@/lib/auth/github';
import {dashboardReturnTo} from '@/lib/auth/navigation';

export const metadata={title:'Verify GitHub sign-in — Pollybase',robots:{index:false,follow:false}};
export default async function GithubVerification({searchParams}:{searchParams:Promise<{next?:string}>}){
 const pending=(await cookies()).get(githubMfaCookie)?.value;
 const factor=await githubFactor(pending);
 if(!factor)redirect('/authenticate/login?github=expired');
 return <LoginPage returnTo={dashboardReturnTo((await searchParams).next)??undefined} githubFactor={factor}/>;
}
