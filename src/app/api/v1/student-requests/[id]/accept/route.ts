/** /api/v1/student-requests/[id]/accept — thin route delegating to borrowingService.studentAccept. */
import { borrowingInstructorStudent } from '@/server/http/endpoints-borrowing-is';

export const runtime = 'nodejs';

export const POST = borrowingInstructorStudent.studentAccept;
