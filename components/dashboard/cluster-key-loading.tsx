import styles from './cluster-key-loading.module.css';
import layout from './access-tokens.module.css';
export default function ClusterKeyLoading(){
 return <main className={layout.createScreen} role="status" aria-label="Loading API key form" aria-busy="true"><div className={layout.creation+' '+styles.loading} aria-hidden="true">
  <div className={styles.back}/><div className={styles.title}/><div className={styles.subtitle}/>
  <div className={styles.card}><div className={styles.fields}>{[0,1,2].map(i=><div key={i}><span/><div className={styles.input}/><span/></div>)}</div><div className={styles.label}/>{[0,1].map(i=><div className={styles.scope} key={i}><span/><div><span/><span/></div></div>)}<div className={styles.footer}><span/><span/></div></div>
 </div></main>;
}
