import {env} from '$env/dynamic/private';
import {createClient, createListEndpoint} from '@pollybase/sveltekit/server';

export async function GET(event) {
  return createListEndpoint({
    client:createClient(env.POLLYBASE_URL,env.POLLYBASE_API_KEY),
    table:'item', fields:['id','name'],
    authorize:(_, {locals}) => locals.user?.role === 'admin'
  })(event);
}
