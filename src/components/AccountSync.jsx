import { useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { getSession } from '@/lib/auth/session';
import { linkPlatformAccount } from '@/lib/auth/providers';

// One email, one account: a signed-in app user gets the same Sus or Bus
// account the browser extension signs in with, and the extension on this site
// is handed that session so its lists stay in step.
function handToExtension(account) {
  if (!account?.token) return;
  window.postMessage(
    { source: 'sb-site', type: 'sb:account', token: account.token, email: account.email || '' },
    window.location.origin
  );
}

export default function AccountSync() {
  const { isAuthenticated, isLoadingAuth } = useAuth();

  useEffect(() => {
    if (isLoadingAuth || !isAuthenticated) return;
    // The account page runs this linking itself, with the recovery code in hand.
    if (window.location.pathname.startsWith('/account')) return;
    const existing = getSession();
    if (existing) {
      handToExtension(existing);
      return;
    }
    linkPlatformAccount().then((account) => handToExtension(account));
  }, [isAuthenticated, isLoadingAuth]);

  return null;
}