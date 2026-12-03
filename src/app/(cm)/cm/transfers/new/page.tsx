import { redirect } from 'next/navigation';
import { first, type RawSearchParams } from '@/client/search-params';

/**
 * The old "Start a transfer" wizard is now part of Send to lab (D-029). Old links keep working:
 * `?fromLab=<id>` → `type=transfer&from=<id>`, `?request=<id>` is kept.
 */
export default async function StartTransferRedirect({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams({ type: 'transfer' });
  const from = first(sp.fromLab) ?? first(sp.from);
  const to = first(sp.toLab) ?? first(sp.to);
  const request = first(sp.request);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (request) params.set('request', request);
  redirect(`/cm/send?${params.toString()}`);
}
