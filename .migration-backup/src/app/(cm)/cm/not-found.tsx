import { CircleAlert } from 'lucide-react';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

export default function NotFound() {
  return (
    <EmptyState
      icon={CircleAlert}
      title="We couldn’t find this page"
      action={<LinkButton href="/cm">Go to Home</LinkButton>}
    >
      It may have been moved, or the link may be wrong.
    </EmptyState>
  );
}
