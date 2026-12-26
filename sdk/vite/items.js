import {createAppClient} from '@pollybase/sdk/client';

const app = createAppClient();
export const items = signal => app.get('items', {signal});
