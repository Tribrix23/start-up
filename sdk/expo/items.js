import {createAppClient} from '@pollybase/react';

export function items(appOrigin, sessionToken) {
  return createAppClient({origin:appOrigin, getToken:() => sessionToken}).get('items');
}
