import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {currentUser} from '@/lib/auth/current-user';
import {dashboardLoginURL} from '@/lib/auth/navigation';
import CliApproval from '@/components/auth/cli-approval';

export const metadata:Metadata={title:'Approve CLI sign-in — Pollybase',robots:{index:false,follow:false}};
export default async function CliApprovalPage({searchParams}:{searchParams:Promise<{code?:string}>}){
 const {code}=await searchParams;
 if(typeof code!=='string'||!/^[A-F0-9]{12}$/.test(code))return <main><h1>Start CLI sign-in from your terminal</h1><p>Run the connection command to get a new approval code.</p></main>;
 const user=await currentUser();
 if(!user)redirect(dashboardLoginURL('/authenticate/cli?code='+code));
 return <CliApproval code={code} email={user.email}/>;
}
