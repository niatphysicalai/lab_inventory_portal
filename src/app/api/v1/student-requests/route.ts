/** /api/v1/student-requests — thin route delegating to borrowingService. */
import { borrowing } from '@/server/http/endpoints-borrowing';
import { borrowingInstructorStudent } from '@/server/http/endpoints-borrowing-is';

export const runtime = 'nodejs';

export const GET = borrowing.list;
export const POST = borrowingInstructorStudent.createRequest;
