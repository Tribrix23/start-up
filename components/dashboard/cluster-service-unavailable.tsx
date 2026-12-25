"use client";

import {useRouter} from "next/navigation";
import {useTransition} from "react";
import styles from "./cluster-service-unavailable.module.css";

export default function ClusterServiceUnavailable() {
  const router=useRouter();
  const [pending,startTransition]=useTransition();
  return <main className={styles.main}>
    <section role="alert" className={styles.card}>
      <h1>Cluster service temporarily unavailable</h1>
      <p>Your clusters could not be loaded. Retry the connection to continue.</p>
      <button type="button" disabled={pending} onClick={()=>startTransition(()=>router.refresh())}>
        {pending?"Reconnecting…":"Retry connection"}
      </button>
    </section>
  </main>;
}
