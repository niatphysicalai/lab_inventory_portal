import type { Metadata } from 'next';
import Link from 'next/link';
import { plural } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { cn } from '@/components/ui/cn';
import { Banner } from '@/components/ui/Banner';
import { PageHeader } from '@/components/ui/PageHeader';
import { getStudentRequestPageData } from '@/data-access/student/queries';
import { categoriesFor } from '@/domain/stock/categories';
import { PartPicker } from '@/app/(student)/student/request/_components/PartPicker';
import { StudentRequestsList } from '@/app/(student)/student/request/_components/StudentRequestsList';

export const metadata: Metadata = { title: 'Request equipment' };

/**
 * Raise a request by picking parts from the student's own active campus lab, or look through every
 * request already sent. A campus that is not taking requests shows only the list.
 */
export default async function StudentRequestPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const data = await getStudentRequestPageData(first(sp.itemId));
  const canRequest = Boolean(data.lab && data.labActive);
  const showList = !canRequest || first(sp.view) === 'requests';
  const items = data.availableItems
    .map((item) => ({ ...item, categories: categoriesFor(item) }))
    // A part chosen on the Stock page comes first.
    .sort(
      (a, b) =>
        Number(b.itemId === data.preselectedItemId) - Number(a.itemId === data.preselectedItemId),
    );

  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-150',
        active ? 'bg-black text-white' : 'text-ink-2 hover:bg-subtle hover:text-ink',
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="min-w-0">
      <PageHeader
        title={showList ? 'Your requests' : 'Select lab parts'}
        description={
          showList
            ? 'Everything you have asked for, with its status.'
            : 'Add the parts you need, then send them to your Instructor as one request.'
        }
        actions={
          canRequest ? (
            <nav
              aria-label="Requests"
              className="flex items-center gap-1 rounded-full border border-line bg-surface p-1"
            >
              {tab('/student/request', 'Select parts', !showList)}
              {tab(
                '/student/request?view=requests',
                `Your requests (${data.requests.length})`,
                showList,
              )}
            </nav>
          ) : undefined
        }
      />

      {!data.lab ? (
        <Banner tone="info" title="No campus lab is linked to your college yet" className="mb-6">
          New requests are not available until your college has an active campus lab.
        </Banner>
      ) : !data.labActive ? (
        <Banner
          tone="info"
          title={
            data.lab.lifecycle === 'CLOSING'
              ? `${data.lab.name} is closing`
              : `${data.lab.name} is currently inactive`
          }
          className="mb-6"
        >
          New requests are not available. {plural(data.requests.length, 'earlier request')} shown
          below.
        </Banner>
      ) : null}

      {showList ? (
        <StudentRequestsList requests={data.requests} />
      ) : (
        <PartPicker
          key={data.preselectedItemId ?? 'all'}
          items={items}
          preselectedItemId={data.preselectedItemId}
          initialPhone={data.userPhone}
          initialEmail={data.userEmail}
        />
      )}
    </div>
  );
}
