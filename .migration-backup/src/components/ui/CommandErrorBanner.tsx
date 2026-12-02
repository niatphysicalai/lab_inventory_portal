'use client';

import { useRouter } from 'next/navigation';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import type { CommandError } from '@/client/use-command';

/** Plain-language error from a command (INTERACTION_PATTERNS §1). Conflicts offer a reload. */
export function CommandErrorBanner({
  error,
  className,
}: {
  error: CommandError | null;
  className?: string;
}) {
  const router = useRouter();
  if (!error) return null;
  const conflict = error.code === 'ITEM_CHANGED';
  const session = error.code === 'UNAUTHENTICATED';
  return (
    <Banner
      tone="danger"
      title={error.message}
      className={className}
      actions={
        conflict ? (
          <Button size="sm" onClick={() => router.refresh()}>
            Reload
          </Button>
        ) : session ? (
          <Button size="sm" onClick={() => router.push('/sign-in')}>
            Sign in again
          </Button>
        ) : undefined
      }
    >
      {error.action ? <p>{error.action}</p> : null}
      {error.code === 'INTERNAL' ? (
        <p className="mt-1 text-xs text-ink-3">Reference: {error.requestId}</p>
      ) : null}
    </Banner>
  );
}
