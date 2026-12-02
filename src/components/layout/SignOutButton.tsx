'use client';

import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { signOut } from '@/data-access/client';
import { Button } from '@/components/ui/Button';

/** Ends the session through POST /api/v1/auth/sign-out, then reloads the sign-in page. */
export function SignOutButton() {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      icon={LogOut}
      pending={pending}
      pendingLabel="Signing out…"
      onClick={() => {
        setPending(true);
        void signOut();
      }}
    >
      Sign out
    </Button>
  );
}
