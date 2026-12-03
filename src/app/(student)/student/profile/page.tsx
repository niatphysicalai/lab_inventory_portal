import { Building2, MapPin, User } from 'lucide-react';
import type { Metadata } from 'next';
import { getStudentProfile } from '@/data-access/student/queries';
import { LIFECYCLE_HELP } from '@/components/copy/labels';
import { LabStatusBadge } from '@/components/domain/StatusBadge';
import { Banner } from '@/components/ui/Banner';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'My profile' };

/** Read-only Student profile showing SSO-managed identity details and assigned campus lab. */
export default async function StudentProfilePage() {
  const profile = await getStudentProfile();

  return (
    <div className="min-w-0 max-w-2xl">
      <PageHeader
        title="My profile"
        description="Your student identity and campus assignment managed through NxtWave SSO."
      />

      <Banner tone="info" title="Managed through NxtWave SSO" className="mb-5">
        Your profile details are synced from NxtWave SSO and cannot be edited in the Lab Portal. If
        something looks incorrect, contact NxtWave student support or your campus coordinator.
      </Banner>

      <section aria-labelledby="student-identity-heading" className="mb-5 min-w-0">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <User aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" />
            <h2
              id="student-identity-heading"
              className="text-base font-semibold tracking-[-0.01em] text-ink"
            >
              Identity details
            </h2>
          </div>

          <dl className="divide-y divide-line">
            <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
              <dt className="text-ink-2">Full name</dt>
              <dd className="min-w-0 break-words font-medium text-ink">{profile.name}</dd>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
              <dt className="text-ink-2">Email</dt>
              <dd className="min-w-0 break-all">
                {profile.email ? (
                  <span className="text-ink">{profile.email}</span>
                ) : (
                  <span className="text-ink-3">Not provided by NxtWave SSO</span>
                )}
              </dd>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
              <dt className="text-ink-2">Student ID</dt>
              <dd className="min-w-0 break-all">
                {profile.studentId ? (
                  <span className="font-mono text-[13px] text-ink">{profile.studentId}</span>
                ) : (
                  <span className="text-ink-3">Not provided</span>
                )}
              </dd>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
              <dt className="text-ink-2">College</dt>
              <dd className="min-w-0 break-words">
                {profile.collegeName ? (
                  <span className="text-ink">{profile.collegeName}</span>
                ) : (
                  <span className="text-ink-3">Not provided</span>
                )}
              </dd>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
              <dt className="text-ink-2">College ID</dt>
              <dd className="min-w-0 break-all">
                {profile.collegeId ? (
                  <span className="font-mono text-[13px] text-ink">{profile.collegeId}</span>
                ) : (
                  <span className="text-ink-3">Not provided</span>
                )}
              </dd>
            </div>
          </dl>
        </Card>
      </section>

      <section aria-labelledby="campus-lab-heading" className="min-w-0">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <Building2
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="shrink-0 text-ink-3"
            />
            <h2
              id="campus-lab-heading"
              className="text-base font-semibold tracking-[-0.01em] text-ink"
            >
              Assigned campus lab
            </h2>
          </div>

          {profile.lab ? (
            <dl className="divide-y divide-line">
              <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
                <dt className="text-ink-2">Campus lab</dt>
                <dd className="min-w-0 break-words font-medium text-ink">{profile.lab.name}</dd>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-baseline">
                <dt className="text-ink-2">Location</dt>
                <dd className="flex min-w-0 items-start gap-1.5 break-words text-ink">
                  <MapPin
                    aria-hidden="true"
                    size={14}
                    strokeWidth={1.75}
                    className="mt-0.5 shrink-0 text-ink-3"
                  />
                  <span className="min-w-0 break-words">{profile.lab.location}</span>
                </dd>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:grid-cols-[160px_1fr] sm:items-center">
                <dt className="text-ink-2">Status</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                  <LabStatusBadge lifecycle={profile.lab.lifecycle} />
                  {profile.lab.lifecycle !== 'ACTIVE' ? (
                    <span className="text-xs text-ink-3">
                      {LIFECYCLE_HELP[profile.lab.lifecycle]}
                    </span>
                  ) : null}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="min-w-0 px-5 py-4 text-sm">
              <p className="font-medium text-ink">
                No campus robotics lab is currently linked to your college.
              </p>
              <p className="mt-1 text-ink-2">
                You can still review your profile and past borrowing records here. If you expect
                access to a campus robotics lab, contact NxtWave student support or your campus
                coordinator.
              </p>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
