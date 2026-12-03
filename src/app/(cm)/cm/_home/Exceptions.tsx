import Link from 'next/link';
import type { DashboardLabOperations } from '@/data-access/views-home';
import { formatCount, plural } from '@/client/format';

/**
 * Compact exception indicators (D-030 §2): two links, no lists. Each goes to the page where the work is done.
 */
export function ExceptionLinks({ ops }: { ops: DashboardLabOperations }) {
  const closing = ops.closing.length;
  const open = ops.notClosedToday.length;
  return (
    <section aria-label="Exceptions">
      <ul className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-ink-2">
        <li>
          <Link href="/cm/labs?lifecycle=CLOSING" className="text-accent hover:underline">
            {closing === 0 ? 'No labs closing' : `${plural(closing, 'lab')} closing`}
          </Link>
        </li>
        <li>
          <Link
            href={`/cm/day-end?status=open&date=${ops.today}`}
            className="text-accent hover:underline"
          >
            {open === 0
              ? 'Every active lab has closed its day'
              : `${formatCount(open)} of ${formatCount(ops.activeLabs)} active labs have not closed today`}
          </Link>
        </li>
      </ul>
    </section>
  );
}
