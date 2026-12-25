import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import LoginPage from '@/components/auth/login-page';
import {githubFactor} from '@/lib/auth/page-data';
import {googleMfaCookie} from '@/lib/auth/google';
import {dashboardReturnTo} from '@/lib/auth/navigation';

export const metadata={title:'Verify Google sign-in — Pollybase',robots:{index:false,follow:false}};
export default async function GoogleVerification({searchParams}:{searchParams:Promise<{next?:string}>}){
 const pending=(await cookies()).get(googleMfaCookie)?.value;
 const factor=await githubFactor(pending,'google');
 if(!factor)redirect('/authenticate/login?google=expired');
 return <LoginPage returnTo={dashboardReturnTo((await searchParams).next)??undefined} githubFactor={factor}/>;
}
