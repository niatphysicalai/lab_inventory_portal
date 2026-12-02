import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/data-access/server';

export const dynamic = 'force-dynamic';

/** Sends a signed-in Central Manager to Home, everyone else to sign-in. */
export default async function RootPage() {
  const user = await getCurrentUser();
  redirect(user?.role === 'CENTRAL_MANAGER' ? '/cm' : '/sign-in');
}
