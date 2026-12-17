import { students } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = students.list;
export const POST = students.create;
