import AccessTokens from '@/components/dashboard/access-tokens';
import styles from '@/components/dashboard/access-tokens.module.css';
export default async function NewTokenPage({params}:{params:Promise<{userId:string}>}){const {userId}=await params;return <main className={styles.createScreen}><AccessTokens userId={userId} create/></main>;}
