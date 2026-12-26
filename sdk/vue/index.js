import {shallowRef, watch, toValue, onMounted, onUnmounted} from 'vue';
export {createAppClient, AppError} from '@pollybase/sdk/client';

export function usePollybase(client, resource) {
  const data = shallowRef(null);
  const error = shallowRef(null);
  const loading = shallowRef(true);
  const revision = shallowRef(0);
  let stop;
  onMounted(() => {
    stop = watch([() => toValue(resource),revision], async ([name], _, cleanup) => {
      const controller = new AbortController();
      cleanup(() => controller.abort());
      loading.value = true;
      data.value = error.value = null;
      try {
        const result = await client.get(name,{signal:controller.signal});
        if (!controller.signal.aborted) data.value = result;
      } catch (e) {
        if (!controller.signal.aborted) error.value = e;
      } finally {
        if (!controller.signal.aborted) loading.value = false;
      }
    }, {immediate:true});
  });
  onUnmounted(() => stop?.());
  return {data,error,loading,reload:() => { revision.value++; }};
}
