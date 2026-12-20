import Link from "next/link";
import { databaseProviderLabels, type RegisteredDatabase } from "@/lib/clusters/database-overview";
import styles from "./cluster-workspace.module.css";

export default function RegisteredDatabaseOverview({ databases, manageHref }: { databases: RegisteredDatabase[]; manageHref: string }) {
  return <section className={styles.panel} aria-labelledby="registered-databases-heading">
    <div className={styles.panelHeader}><h2 id="registered-databases-heading">Connected databases</h2><Link href={manageHref}>Manage databases</Link></div>
    <div className={styles.databaseTable} role="region" aria-label="Saved database connections" tabIndex={0}>
      <table><thead><tr><th scope="col">Database</th><th scope="col">Provider</th><th scope="col">Last connection test</th><th scope="col">Latency</th></tr></thead>
        <tbody>{databases.map(database => <tr key={database.id}>
          <th scope="row"><strong>{database.name}</strong><small>{database.host} · {database.database}</small></th>
          <td>{databaseProviderLabels[database.adapter] ?? database.adapter}<small>{database.region || "No region specified"}</small></td>
          <td><span className={database.status === "connected" ? styles.verified : styles.unreachable}>{database.status === "connected" ? "Verified over TLS" : "Last test failed"}</span><small>{database.verifiedAt ? `Last successful check: ${new Date(database.verifiedAt).toLocaleString()}` : "No successful check recorded"}</small></td>
          <td>{database.status === "connected" ? `${database.latencyMs} ms` : "—"}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
