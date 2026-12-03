import type { InventoryStatus, Role } from '@/contracts';
import { isSenderResponsible } from '@/client/presenters';
import { displayRole } from '@/components/copy/labels';

/** "Name" with "Role · sender" underneath (COMPONENT_SPECIFICATIONS §23 ResponsibleCell). */
export function Responsible({
  person,
  status,
}: {
  person: { name: string; role: Role };
  status?: InventoryStatus;
}) {
  return (
    <>
      <span className="block font-medium text-ink">{person.name}</span>
      <span className="block text-xs text-ink-3">
        {displayRole(person.role)}
        {status && isSenderResponsible(status) ? ' · sender, until accepted' : ''}
      </span>
    </>
  );
}
