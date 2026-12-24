export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.VERCEL !== '1') {
    const {registerClientAddress} = await import('@/lib/clusters/client-address');
    registerClientAddress();
  }
}
