'use client';
import {createAppClient, usePollybase} from '@pollybase/react';

const client = createAppClient();
export default function Items() {
  const {data, loading, error, reload} = usePollybase(client, 'items');
  if (loading) return <p>Loading…</p>;
  if (error) return <button onClick={reload}>Retry</button>;
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}
