import {createAppClient} from '@pollybase/sdk/client';
export {createAppClient, AppError} from '@pollybase/sdk/client';
export function createLoad(resource) {
  return async ({fetch}) => ({data:await createAppClient({fetch}).get(resource)});
}
