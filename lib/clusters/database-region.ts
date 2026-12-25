/** Hostname metadata only: never infer a database region from an IP or latency. */
export function detectDatabaseRegion(adapter:string,hostname:string):string|null {
 const host=hostname.trim().toLowerCase().replace(/\.$/,'');
 if(/[\s/:@?#,]/.test(host))return null;
 if(adapter==='supabase')return host.match(/^aws-\d+-([a-z]{2}(?:-[a-z]+)+-\d+)\.pooler\.supabase\.com$/)?.[1]??null;
 if(adapter==='neon'){
  const aws=host.match(/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.([a-z]{2}(?:-[a-z]+)+-\d+)\.(?:aws\.)?neon\.tech$/)?.[1];
  if(aws)return aws;
  const azure=host.match(/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(eastus2|westus3|gwc)\.azure\.neon\.tech$/)?.[1];
  return azure?`azure-${azure}`:null;
 }
 if(adapter==='postgres')return host.match(/^[a-z0-9.-]+\.([a-z]{2}(?:-[a-z]+)+-\d+)\.rds\.amazonaws\.com(?:\.cn)?$/)?.[1]??null;
 return null;
}
