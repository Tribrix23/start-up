export function githubMessage(code:string|undefined){
 const messages:Record<string,string>={
  canceled:'GitHub sign-in was canceled. You can try again or use email.',
  expired:'Your GitHub sign-in expired or your account changed. Please try again.',
  link_required:'An account already uses this email or GitHub identity. Sign in with your password, then connect GitHub in Account → Security.',
  not_registered:'No Pollybase account is connected to this GitHub account. Choose Sign up to create one.',
  verified_email_required:'Add a verified email address to your GitHub account, then try again.',
  failed:'GitHub sign-in could not be completed. Please try again.',
  unavailable:'GitHub sign-in is not configured yet. Use email sign-in for now.',
 };
 return code?messages[code]??'':'';
}
