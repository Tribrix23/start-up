"use client";
import {useEffect, useState, useCallback} from 'react';
export {createAppClient, AppError} from '@pollybase/sdk/client';

export function usePollybase(client, resource) {
  const [state, set] = useState({loading:true, data:null, error:null});
  const [revision, update] = useState(0);
  const reload = useCallback(() => update(n => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    set({loading:true, data:null, error:null});
    client.get(resource,{signal:controller.signal}).then(
      data => { if (!controller.signal.aborted) set({loading:false,data,error:null}); },
      error => { if (!controller.signal.aborted) set({loading:false,data:null,error}); }
    );
    return () => controller.abort();
  },[client, resource, revision]);
  return {...state,reload};
}
