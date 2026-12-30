import { CircleAlert } from 'lucide-react';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

export default function NotFound() {
  return (
    <div className="dot-board grid min-h-[60vh] place-items-center rounded-[24px] border border-line p-6">
      <div className="w-full max-w-xl">
        <EmptyState
          icon={CircleAlert}
          title="We couldn’t find this page"
          action={<LinkButton href="/cm">Go to Home</LinkButton>}
        >
          It may have been moved, or the link may be wrong.
        </EmptyState>
      </div>
    </div>
  );
}
