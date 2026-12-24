import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {currentUser} from '@/lib/auth/current-user';
import {userDestination} from '@/lib/auth/sessions';
import AccessDenied from '@/components/auth/access-denied';

export const metadata:Metadata={title:'Not authorized — Pollybase',robots:{index:false,follow:false}};
export default async function AccessDeniedPage(){
 const user=await currentUser();
 if(!user)redirect('/authenticate/login');
 return <AccessDenied destination={userDestination(user)}/>;
}
