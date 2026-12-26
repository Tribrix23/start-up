# @pollybase/sveltekit

Install with @pollybase/sdk 0.3.x. In +page.js import createLoad from @pollybase/sveltekit and export `const load = createLoad('items')`. The returned object has a data property. This uses SvelteKit's request-scoped fetch.

Only in +server.js import createClient and createListEndpoint from @pollybase/sveltekit/server. Use the SDK server guide's list options. The authorize callback receives (request, event). Check event.locals.user before returning true. Keep cluster keys in private server environment variables.
