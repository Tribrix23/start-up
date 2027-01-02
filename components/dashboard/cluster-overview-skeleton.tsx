import layout from './database-analytics.module.css';
import styles from './dashboard-skeleton.module.css';

export function DatabaseTableSkeleton() {
  return <div className={styles.panel} role="status" aria-label="Loading saved databases" aria-busy="true" data-loading="database-table"><div aria-hidden="true">{[0,1,2].map(row=><div key={row} className={styles.row}>{[0,1,2,3].map(column=><span key={column} className={`${styles.block} ${styles.line}`}/>)}</div>)}</div></div>;
}

export default function ClusterOverviewSkeleton() {
  return <div className={layout.layout} role="status" aria-label="Loading cluster overview" aria-busy="true" data-loading="cluster-overview">
    <div className={layout.identity} aria-hidden="true">
      <span className={styles.block+" "+styles.title}/>
      <span className={styles.block+" "+styles.action}/>
    </div>
    <div className={layout.overview} aria-hidden="true">
      <div className={layout.topology}><div className={styles.canvas}/></div>
      <div className={layout.card+" "+layout.loadingPerformance}>
        <div className={styles.metricRows}>
          {[0,1,2].map(item=><div key={item}>
            <span className={styles.block+" "+styles.line}/>
            <span className={styles.block+" "+styles.value}/>
          </div>)}
        </div>
        <div className={styles.block+" "+styles.chart}/>
      </div>
      <div className={layout.connections}><div className={styles.block+" "+styles.chart}/></div>
    </div>
  </div>;
}
