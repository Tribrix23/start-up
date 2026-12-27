import insights from './monitoring-insights.module.css';
import chart from './latency-chart.module.css';
import skeleton from './monitoring-skeleton.module.css';
import performance from './monitoring-performance.module.css';

function Bone({className=''}:{className?:string}){
 return <span className={`${skeleton.bone} ${className}`}/>;
}

function ChartSkeleton({connections=false}:{connections?:boolean}){
 return <section className={chart.card+" "+chart.performance+(connections?" "+chart.connections:"")}>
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

function TableSkeleton(){
 return <section className={insights.table}>
  <header><Bone className={skeleton.title}/></header>
  <table>
   <thead><tr>{Array.from({length:7},(_,i)=><th key={i}><Bone className={skeleton.columnTitle}/></th>)}</tr></thead>
   <tbody>{[0,1,2].map(row=><tr key={row}><th><Bone className={skeleton.database}/></th>
    {Array.from({length:6},(_,i)=><td key={i}><Bone className={skeleton.cell}/></td>)}</tr>)}</tbody>
  </table>
 </section>;
}

export default function MonitoringSkeleton({view}:{view:'overview'|'performance'|'usage'}){
 return <div role="status" aria-label={`Loading monitoring ${view}`} aria-busy="true">
  <div aria-hidden="true" className={performance.performance+" "+skeleton.content}>
   {view==="usage"?<div className={insights.pair}>
    <section className={insights.storage}>
      <Bone className={skeleton.title}/><Bone className={skeleton.subtitle}/>
      <div className={insights.breakdown}>
        <Bone className={skeleton.ring}/>
        <div className={insights.legend}>{[0,1,2,3].map(key=><Bone key={key} className={skeleton.item}/>)}</div>
      </div>
    </section>
    <ChartSkeleton connections/>
   </div>:<>
    <div className={performance.summaries}>{[0,1,2].map(key=>
      <div className={performance.summary} key={key}>
        <Bone className={skeleton.title}/><div className={performance.value}><Bone className={skeleton.chartTitle}/></div><Bone className={skeleton.subtitle}/>
      </div>)}</div>
    <ChartSkeleton/>
   </>}
   <TableSkeleton/>
  </div>
 </div>;
}
