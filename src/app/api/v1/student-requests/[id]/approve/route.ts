/** /api/v1/student-requests/[id]/approve — thin route delegating to borrowingService.approve. */
import { borrowingInstructorStudent } from '@/server/http/endpoints-borrowing-is';

export const runtime = 'nodejs';

export const POST = borrowingInstructorStudent.approve;
