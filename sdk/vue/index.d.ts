export * from '@pollybase/sdk/client';
import type {AppClient} from '@pollybase/sdk/client';
import type {ShallowRef, MaybeRefOrGetter} from 'vue';
export function usePollybase<T = unknown>(client:AppClient, resource:MaybeRefOrGetter<string>): {
  data:ShallowRef<T|null>; loading:ShallowRef<boolean>; error:ShallowRef<unknown>; reload:()=>void;
};
