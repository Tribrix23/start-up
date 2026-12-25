import Image from "next/image";
import { Database } from "@phosphor-icons/react";

const icons: Record<string,string> = {supabase:"supabase",postgres:"postgresql",neon:"neon",mongo:"mongodb"};

export default function DatabaseProviderIcon({ adapter, size=20 }: {adapter:string;size?:number}) {
  if(adapter==="pollybase")return <Image src="/pollybase-symbol-transparent.png" alt="" width={size} height={size} draggable={false}/>;
  const icon=icons[adapter];
  return icon?<Image src={`/providers/${icon}.svg`} alt="" width={size} height={size} draggable={false}/>:<Database size={size}/>;
}
