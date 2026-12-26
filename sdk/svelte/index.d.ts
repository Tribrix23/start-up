export * from '@pollybase/sdk/client';
export function createLoad<T = unknown>(resource:string): (event:{fetch:typeof fetch})=>Promise<{data:T}>;
