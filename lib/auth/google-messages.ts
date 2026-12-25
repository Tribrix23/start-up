export function googleMessage(code: string | undefined) {
  const messages: Record<string,string> = {
    canceled: 'Google sign-in was canceled. Try again or use another sign-in method.',
    expired: 'Google sign-in expired or your account changed. Please try again.',
    link_required: 'An account already uses this email or Google identity. Sign in with your original method, then connect Google in Account → Security.',
    not_registered: 'No Pollybase account is connected to this Google account. Choose Sign up to create one.',
    verified_email_required: 'Google did not provide a verified email address. Use email signup instead.',
    failed: 'Google sign-in could not be completed. Please try again.',
    unavailable: 'Google sign-in is not configured yet. Use GitHub or email for now.',
  };
  return code ? messages[code] ?? '' : '';
}
