/** /api/v1/student-requests/[id]/return — thin route delegating to borrowingService.startReturn. */
import { borrowingInstructorStudent } from '@/server/http/endpoints-borrowing-is';

export const runtime = 'nodejs';

export const POST = borrowingInstructorStudent.startReturn;
