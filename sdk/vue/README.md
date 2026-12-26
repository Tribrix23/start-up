# @pollybase/vue

Install with @pollybase/sdk 0.3.x and Vue 3.3+. In setup, import createAppClient and usePollybase from @pollybase/vue. Call `const {data,loading,error,reload} = usePollybase(createAppClient(), 'items')`. The second argument can be a ref or getter. The composable loads /api/items after mount and cancels stale requests. Your server authenticates the session and keeps the cluster key private.
