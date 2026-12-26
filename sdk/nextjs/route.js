import 'server-only';
import {createClient, createListHandler} from '@pollybase/react/next';
import {auth} from '@/auth';

export async function GET(request) {
  const client = createClient(process.env.POLLYBASE_URL, process.env.POLLYBASE_API_KEY);
  return createListHandler({
    client, table:'item', fields:['id','name'],
    authorize: async () => (await auth())?.user?.role === 'admin'
  })(request);
}
