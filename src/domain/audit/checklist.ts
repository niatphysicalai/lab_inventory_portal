/**
 * Day-end checklist editing (FR-18). The CM saves the whole list (add, rename, reorder, remove); each save
 * becomes a NEW version effective from the next IST day (D-023 item 3). Earlier versions and the day-end
 * records that used them are never changed.
 */
import { DomainError } from '@/domain/errors';

export interface ChecklistEdit {
  /** Present when the line keeps an existing item (rename / reorder); absent for a new item. */
  id?: string;
  label: string;
}

export function validateChecklist(
  items: readonly ChecklistEdit[],
  currentIds: ReadonlySet<string>,
) {
  // Q-33 (empty list) is open; the approved design and the mock refuse an empty list.
  if (items.length === 0)
    throw new DomainError(
      'VALIDATION_FAILED',
      'The checklist needs at least one item.',
      'Add an item, then save.',
    );
  if (items.length > 100)
    throw new DomainError('VALIDATION_FAILED', 'The checklist can have at most 100 items.');
  const seenIds = new Set<string>();
  const fieldErrors: { path: string; message: string }[] = [];
  items.forEach((item, i) => {
    const label = item.label.trim();
    if (!label)
      fieldErrors.push({ path: `items.${i}.label`, message: 'Write the checklist item.' });
    if (label.length > 200)
      fieldErrors.push({
        path: `items.${i}.label`,
        message: 'Keep each item under 200 characters.',
      });
    if (item.id) {
      if (!currentIds.has(item.id))
        fieldErrors.push({
          path: `items.${i}.id`,
          message: 'This item is not in the current checklist. Refresh and try again.',
        });
      if (seenIds.has(item.id))
        fieldErrors.push({ path: `items.${i}.id`, message: 'This item appears twice.' });
      seenIds.add(item.id);
    }
  });
  if (fieldErrors.length)
    throw new DomainError('VALIDATION_FAILED', 'Some checklist items need fixing.', undefined, {
      fieldErrors,
    });
  return items.map((i) => i.label.trim());
}
