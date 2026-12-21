import styles from './dashboard-skeleton.module.css';

export function DatabaseTableSkeleton() {
  return <div className={styles.panel} role="status" aria-label="Loading saved databases" aria-busy="true" data-loading="database-table"><div aria-hidden="true">{[0,1,2].map(row=><div key={row} className={styles.row}>{[0,1,2,3].map(column=><span key={column} className={`${styles.block} ${styles.line}`}/>)}</div>)}</div></div>;
}

export default function ClusterOverviewSkeleton() {
  return <div className={styles.overview} role="status" aria-label="Loading cluster overview" aria-busy="true" data-loading="cluster-overview">
    <div className={styles.summary} aria-hidden="true"><div className={styles.identity}><span className={`${styles.block} ${styles.title}`}/><span className={`${styles.block} ${styles.subtitle}`}/><div className={styles.facts}>{[0,1,2,3].map(item=><div key={item} className={styles.fact}><span className={`${styles.block} ${styles.icon}`}/><div className={styles.lines}><span className={`${styles.block} ${styles.shortLine}`}/><span className={`${styles.block} ${styles.line}`}/></div></div>)}</div></div><div className={styles.canvas}>{[0,1].map(item=><span key={item} className={`${styles.block} ${styles.card}`}/>)}</div></div>
    <div className={styles.panel} aria-hidden="true"><div className={styles.tabs}>{[0,1,2].map(item=><div key={item}><span className={`${styles.block} ${styles.line}`}/><span className={`${styles.block} ${styles.value}`}/></div>)}</div><div className={`${styles.block} ${styles.chart}`}/></div>
    <div className={styles.columns} aria-hidden="true">{[0,1].map(item=><div key={item} className={styles.panel}><div className={`${styles.block} ${styles.chart}`}/></div>)}</div>
  </div>;
}
