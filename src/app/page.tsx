import { redirect } from 'next/navigation';
import { homePathFor } from '@/contracts/auth/home-path';
import { getCurrentUser } from '@/data-access/server';

export const dynamic = 'force-dynamic';

/** Sends a signed-in person to their role's workspace (D-030), everyone else to sign-in. */
export default async function RootPage() {
  const user = await getCurrentUser();
  redirect((user && homePathFor(user.role)) ?? '/sign-in');
}
