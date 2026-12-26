import {createListHandler} from '@pollybase/sdk/server';
export {createClient, PollybaseError} from '@pollybase/sdk';
export function createListEndpoint(options) {
  const handle = createListHandler(options);
  return event => handle(event.request, event);
}
