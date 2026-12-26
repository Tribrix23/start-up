export * from '@pollybase/sdk/client';
import type {AppClient} from '@pollybase/sdk/client';
export function usePollybase<T = unknown>(client:AppClient, resource:string): {
  loading:boolean; data:T|null; error:unknown; reload:()=>void;
};
