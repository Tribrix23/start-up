import styles from './workspace-monitoring.module.css';
import chart from './latency-chart.module.css';
import skeleton from './monitoring-skeleton.module.css';

function Bone({className=''}:{className?:string}){
 return <span className={`${skeleton.bone} ${className}`}/>;
}

function MetricSkeleton(){
 return <section className={`${styles.card} ${styles.metricCard}`}>
  <h2><Bone className={skeleton.title}/></h2>
  <div className={styles.bars}>{[0,1,2].map(row=><div key={row} className={skeleton.barRow}>
   <Bone className={skeleton.database}/><Bone className={skeleton.bar}/><Bone className={skeleton.value}/>
  </div>)}</div>
 </section>;
}

function ChartSkeleton(){
 return <section className={chart.card}>
  <header className={chart.header}>
   <div><h2><Bone className={skeleton.chartTitle}/></h2><span><Bone className={skeleton.subtitle}/></span></div>
   <div className={chart.actions}><Bone className={skeleton.badge}/><Bone className={skeleton.icon}/></div>
  </header>
  <div className={skeleton.plot}>
   <div className={skeleton.grid}>{[0,1,2].map(row=><div key={row}><Bone className={skeleton.tick}/><span/></div>)}</div>
   <div className={skeleton.axis}><Bone/><Bone/><Bone/></div>
  </div>
  <div className={chart.legend}>{[0,1,2].map(item=><span key={item} className={skeleton.legendItem}><Bone className={skeleton.dot}/><Bone className={skeleton.legendLabel}/><Bone className={skeleton.value}/></span>)}</div>
 </section>;
}

function TableSkeleton({usage}:{usage:boolean}){
 const columns=usage?6:4;
 return <section className={styles.card}>
  <h2><Bone className={skeleton.title}/></h2>
  <div className={styles.tableWrap}><table className={skeleton.table}>
   <thead><tr>{Array.from({length:columns},(_,column)=><th key={column}><Bone className={skeleton.columnTitle}/></th>)}</tr></thead>
   <tbody>{[0,1,2].map(row=><tr key={row}>{Array.from({length:columns},(_,column)=><td key={column}><Bone className={column===0?skeleton.database:skeleton.cell}/></td>)}</tr>)}</tbody>
  </table></div>
 </section>;
}

export default function MonitoringSkeleton({view}:{view:'overview'|'performance'|'usage'}){
 const metrics=<div className={styles.grid}><MetricSkeleton/><MetricSkeleton/></div>;
 return <div role="status" aria-label={`Loading monitoring ${view}`} aria-busy="true">
  <div aria-hidden="true" className={skeleton.content}>
   {view==='overview'?<><ChartSkeleton/>{metrics}<TableSkeleton usage={false}/></>:view==='performance'?<>{metrics}<ChartSkeleton/><div className={skeleton.note}><Bone/></div></>:<>{metrics}<TableSkeleton usage/></>}
  </div>
 </div>;
}
