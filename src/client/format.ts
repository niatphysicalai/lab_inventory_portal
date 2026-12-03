/** Display formatting (DESIGN_SYSTEM §6). Isomorphic: safe in server and client components. */

const TZ = 'Asia/Kolkata';

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const count = new Intl.NumberFormat('en-IN');
const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: TZ,
});
const time = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: TZ,
});

/** Integer paise → "₹8,450" / "₹1,25,000" / "₹12.50". */
export function formatMoney(paise: number): string {
  return money.format(paise / 100);
}

export function formatCount(n: number): string {
  return count.format(n);
}

export function units(n: number): string {
  return `${formatCount(n)} ${n === 1 ? 'unit' : 'units'}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatCount(n)} ${n === 1 ? one : many}`;
}

/** ISO timestamp or 'YYYY-MM-DD' → "1 Dec 2026" (IST). */
export function formatDate(value: string): string {
  const d = value.length === 10 ? new Date(`${value}T12:00:00+05:30`) : new Date(value);
  return date.format(d);
}

export function formatTime(iso: string): string {
  return time.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return `${formatDate(iso)}, ${formatTime(iso)}`;
}

/** Calendar day of an ISO timestamp in IST, for grouping timelines. */
export function istDay(iso: string): string {
  return new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Rupee text typed by a person → integer paise, or null when it is not a valid amount. */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}
