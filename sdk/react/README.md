# @pollybase/react

Install with @pollybase/sdk 0.3.x and React 18+. React DOM, Expo and React Native share the same hook.

```js
import {createAppClient, usePollybase} from '@pollybase/react';
const client = createAppClient();
export function useItems() {
  return usePollybase(client, 'items');
}
```

The hook returns data, loading, error and reload. Keep the client stable between renders. On mobile, pass `{origin: 'https://app.example.com', getToken: readSessionToken}` to createAppClient. Use an application session, never a cluster key.

In a Next.js server route import createClient and createListHandler from `@pollybase/react/next`. Use a fixed table, explicit fields and an authorize callback that returns true only for permitted users. See the SDK server guide.
