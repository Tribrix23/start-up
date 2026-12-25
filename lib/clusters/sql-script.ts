export type ScriptEntry={statement:number;status:'completed'|'failed';result?:unknown;error?:string};
/** No retries: a lost response may follow a committed write. */
export async function executeSQLScript(statements:string[],execute:(sql:string)=>Promise<unknown>,progress:(entry:ScriptEntry)=>void){
 for(let i=0;i<statements.length;i++){
  try{const result=await execute(statements[i]);progress({statement:i+1,status:'completed',result})}
  catch(error){progress({statement:i+1,status:'failed',error:error instanceof Error?error.message:'Execution failed.'});return {completed:i,failed:i+1}}
 }
 return {completed:statements.length,failed:null};
}
