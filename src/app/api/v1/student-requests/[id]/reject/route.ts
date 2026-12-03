/** /api/v1/student-requests/[id]/reject — thin route delegating to borrowingService.reject. */
import { borrowingInstructorStudent } from '@/server/http/endpoints-borrowing-is';

export const runtime = 'nodejs';

export const POST = borrowingInstructorStudent.reject;
