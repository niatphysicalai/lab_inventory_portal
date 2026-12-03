/** /api/v1/student-requests/[id]/cancel — thin route delegating to borrowingService.cancelRequest. */
import { borrowingInstructorStudent } from '@/server/http/endpoints-borrowing-is';

export const runtime = 'nodejs';

export const POST = borrowingInstructorStudent.cancelRequest;
