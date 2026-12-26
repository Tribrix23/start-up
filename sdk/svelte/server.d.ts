import type {ListOptions} from '@pollybase/sdk/server';
export {createClient, PollybaseError} from '@pollybase/sdk';
export function createListEndpoint<E extends {request:Request}>(options:ListOptions<E>): (event:E)=>Promise<Response>;
