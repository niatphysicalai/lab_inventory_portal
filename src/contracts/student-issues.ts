/** Isomorphic types and labels for Student Issues escalated directly to the Central Manager. */

export const STUDENT_ISSUE_CATEGORIES = ['LAB_MANAGER', 'INSTRUCTOR', 'LAB_FACILITIES'] as const;
export type StudentIssueCategory = (typeof STUDENT_ISSUE_CATEGORIES)[number];

export const STUDENT_ISSUE_STATUSES = ['OPEN', 'VERIFIED', 'RESOLVED'] as const;
export type StudentIssueStatus = (typeof STUDENT_ISSUE_STATUSES)[number];

export const STUDENT_ISSUE_CATEGORY_LABELS: Record<StudentIssueCategory, string> = {
  LAB_MANAGER: 'Lab Manager',
  INSTRUCTOR: 'Instructor',
  LAB_FACILITIES: 'Lab Facilities',
};

export const STUDENT_ISSUE_STATUS_LABELS: Record<StudentIssueStatus, string> = {
  OPEN: 'Open',
  VERIFIED: 'Verified',
  RESOLVED: 'Resolved',
};

export interface StudentIssueView {
  events: { status: string; at: string; note: string | null }[];
  id: string;
  category: StudentIssueCategory;
  subject: string;
  description: string;
  status: StudentIssueStatus;
  createdAt: string;
  student: {
    role: string;
    id: string;
    name: string;
    studentId: string | null;
    niatId: string | null;
  };
  lab: {
    id: string;
    name: string;
    labManagerName: string | null;
    instructorName: string | null;
  } | null;
  verifiedBy: { id: string; name: string } | null;
  verifiedAt: string | null;
  verificationNote: string | null;
}
