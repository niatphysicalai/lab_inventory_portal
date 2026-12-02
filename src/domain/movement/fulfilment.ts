/**
 * Request fulfilment options (D-029). SHARED CONTRACT used by Home and Requests so both classify a waiting
 * Lab Associate request the same way. This is a PRESENTATION classification only: it is not a request state,
 * it reserves nothing and it never chooses a source on the Central Manager's behalf.
 *
 * - 'CENTRAL_STORE': every line names a known item and the Central Store holds enough of it
 *   (With Central Manager, central store) to cover the requested quantity.
 * - 'NEEDS_SOURCE': at least one line is free text (no item), or the Central Store cannot cover it. The Central
 *   Manager chooses a supplying campus (transfer), ships what the Central Store has, or declines.
 */
export type FulfilmentOption = 'CENTRAL_STORE' | 'NEEDS_SOURCE';

export interface RequestLineForFulfilment {
  itemId: string | null;
  quantity: number;
}

/** Units With Central Manager in the Central Store, per item id. */
export type CentralAvailability = ReadonlyMap<string, number>;

export interface LineFulfilment {
  itemId: string | null;
  quantity: number;
  centralAvailable: number;
  coveredByCentral: boolean;
}

export function lineFulfilment(
  line: RequestLineForFulfilment,
  central: CentralAvailability,
): LineFulfilment {
  const available = line.itemId ? (central.get(line.itemId) ?? 0) : 0;
  return {
    itemId: line.itemId,
    quantity: line.quantity,
    centralAvailable: available,
    coveredByCentral: !!line.itemId && available >= line.quantity,
  };
}

/**
 * Lines asking for the same item are summed before comparing with Central Store stock, so two lines of 10 are
 * not both "covered" by 10 units.
 */
export function classifyRequest(
  lines: readonly RequestLineForFulfilment[],
  central: CentralAvailability,
): FulfilmentOption {
  if (lines.length === 0) return 'NEEDS_SOURCE';
  const wanted = new Map<string, number>();
  for (const l of lines) {
    if (!l.itemId) return 'NEEDS_SOURCE';
    wanted.set(l.itemId, (wanted.get(l.itemId) ?? 0) + l.quantity);
  }
  for (const [itemId, qty] of wanted) if ((central.get(itemId) ?? 0) < qty) return 'NEEDS_SOURCE';
  return 'CENTRAL_STORE';
}
