import { ROLE_LABEL, type InventoryStatus, type Role } from '@/contracts';
import { isSenderResponsible } from '@/client/presenters';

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
      <span className="block">{person.name}</span>
      <span className="block text-xs text-ink-3">
        {ROLE_LABEL[person.role]}
        {status && isSenderResponsible(status) ? ' · sender, until accepted' : ''}
      </span>
    </>
  );
}
