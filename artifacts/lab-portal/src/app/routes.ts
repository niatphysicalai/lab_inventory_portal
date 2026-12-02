/** Route map: mirrors the original Next.js app directory. */
import type { ReactNode } from 'react';
import * as Root from '@/app/page';
import * as SignIn from '@/app/(public)/sign-in/page';
import * as CmHome from '@/app/(cm)/cm/page';
import * as Audits from '@/app/(cm)/cm/audits/page';
import * as Audit from '@/app/(cm)/cm/audits/[auditId]/page';
import * as Incoming from '@/app/(cm)/cm/incoming/page';
import * as IncomingShipment from '@/app/(cm)/cm/incoming/[shipmentId]/page';
import * as ItemPage from '@/app/(cm)/cm/items/[itemId]/page';
import * as Labs from '@/app/(cm)/cm/labs/page';
import * as LabPage from '@/app/(cm)/cm/labs/[labId]/page';
import * as People from '@/app/(cm)/cm/people/page';
import * as Person from '@/app/(cm)/cm/people/[userId]/page';
import * as ReplacePerson from '@/app/(cm)/cm/people/[userId]/replace/page';
import * as Problems from '@/app/(cm)/cm/problems/page';
import * as Send from '@/app/(cm)/cm/send/page';
import * as Checklist from '@/app/(cm)/cm/settings/checklist/page';
import * as Stock from '@/app/(cm)/cm/stock/page';
import * as StockUpload from '@/app/(cm)/cm/stock/upload/page';
import * as Student from '@/app/(cm)/cm/students/[studentId]/page';
import * as Transfers from '@/app/(cm)/cm/transfers/page';
import * as NewTransfer from '@/app/(cm)/cm/transfers/new/page';

export type RawParams = Record<string, string>;
export type RawSearch = Record<string, string | string[] | undefined>;

export type PageComponent = (props: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  params: Promise<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  searchParams: Promise<any>;
}) => ReactNode | Promise<ReactNode>;

interface PageModule {
  default: PageComponent;
  metadata?: { title?: string };
}

export interface RouteDef {
  pattern: string;
  group: 'root' | 'public' | 'cm';
  module: PageModule;
}

export const ROUTES: RouteDef[] = [
  { pattern: '/', group: 'root', module: Root as PageModule },
  { pattern: '/sign-in', group: 'public', module: SignIn as PageModule },
  { pattern: '/cm', group: 'cm', module: CmHome as PageModule },
  { pattern: '/cm/audits', group: 'cm', module: Audits as PageModule },
  { pattern: '/cm/audits/:auditId', group: 'cm', module: Audit as PageModule },
  { pattern: '/cm/incoming', group: 'cm', module: Incoming as PageModule },
  { pattern: '/cm/incoming/:shipmentId', group: 'cm', module: IncomingShipment as PageModule },
  { pattern: '/cm/items/:itemId', group: 'cm', module: ItemPage as PageModule },
  { pattern: '/cm/labs', group: 'cm', module: Labs as PageModule },
  { pattern: '/cm/labs/:labId', group: 'cm', module: LabPage as PageModule },
  { pattern: '/cm/people', group: 'cm', module: People as PageModule },
  { pattern: '/cm/people/:userId', group: 'cm', module: Person as PageModule },
  { pattern: '/cm/people/:userId/replace', group: 'cm', module: ReplacePerson as PageModule },
  { pattern: '/cm/problems', group: 'cm', module: Problems as PageModule },
  { pattern: '/cm/send', group: 'cm', module: Send as PageModule },
  { pattern: '/cm/settings/checklist', group: 'cm', module: Checklist as PageModule },
  { pattern: '/cm/stock', group: 'cm', module: Stock as PageModule },
  { pattern: '/cm/stock/upload', group: 'cm', module: StockUpload as PageModule },
  { pattern: '/cm/students/:studentId', group: 'cm', module: Student as PageModule },
  { pattern: '/cm/transfers', group: 'cm', module: Transfers as PageModule },
  { pattern: '/cm/transfers/new', group: 'cm', module: NewTransfer as PageModule },
];

export function matchRoute(pathname: string): { route: RouteDef; params: RawParams } | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const segs = path.split('/').filter(Boolean);
  let dynamicHit: { route: RouteDef; params: RawParams } | null = null;
  for (const route of ROUTES) {
    const pats = route.pattern.split('/').filter(Boolean);
    if (pats.length !== segs.length) continue;
    const params: RawParams = {};
    let ok = true;
    let dynamic = false;
    for (let i = 0; i < pats.length; i++) {
      const p = pats[i]!;
      const s = segs[i]!;
      if (p.startsWith(':')) {
        dynamic = true;
        try {
          params[p.slice(1)] = decodeURIComponent(s);
        } catch {
          params[p.slice(1)] = s;
        }
      } else if (p !== s) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    if (!dynamic) return { route, params };
    dynamicHit ??= { route, params };
  }
  return dynamicHit;
}

export function toSearchRecord(search: string): RawSearch {
  const out: RawSearch = {};
  new URLSearchParams(search).forEach((value, key) => {
    const prev = out[key];
    if (prev === undefined) out[key] = value;
    else out[key] = Array.isArray(prev) ? [...prev, value] : [prev, value];
  });
  return out;
}
