// Static, nonce-authorized script: resolve the saved appearance before the first paint.
// Dashboard routes and their branded launch screen use the saved appearance.
export const dashboardThemeInitializer = `(()=>{if(!location.pathname.startsWith('/dashboard/')&&location.pathname!=='/onboarding/launch')return;let p='system';try{const s=localStorage.getItem('pollybase-theme');if(s==='light'||s==='dark'||s==='system')p=s}catch{}const d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.dashboardTheme=d?'dark':'light'})()`;
