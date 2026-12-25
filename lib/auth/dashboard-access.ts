import 'server-only';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {currentUser} from './current-user';
import {dashboardLoginURL} from './navigation';

export async function requireDashboardUser(ownerId?:string){
 const user=await currentUser();
 if(!user)redirect(dashboardLoginURL((await headers()).get('x-pollybase-request-path')));
 if(ownerId&&user.id!==ownerId)redirect('/access-denied');
 return user;
}
