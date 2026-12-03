/** /api/v1/lm/audits/[id]/marks — save Present/Missing marks and photos as a draft. */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const PUT = lmAuditing.saveMarks;
