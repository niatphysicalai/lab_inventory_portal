import { ArrowRight, MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getStudentProfile } from '@/data-access/student/queries';
import { PageHeader } from '@/components/ui/PageHeader';

export const metadata: Metadata = { title: 'My profile' };

/** Read-only Student profile styled as a campus lab pass + structured details sheet. */
export default async function StudentProfilePage() {
  const profile = await getStudentProfile();

  return (
    <div className="min-w-0">
      <PageHeader title="My profile" description="Your profile details and assigned campus lab." />

      <div className="grid min-w-0 items-stretch gap-6 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] xl:gap-7">
        {/* Left: Student card matched to the combined height of the right-hand cards */}
        <aside aria-label="Student summary" className="flex min-w-0 flex-col">
          <div className="flex flex-1 flex-col overflow-hidden rounded-[24px] border-2 border-black bg-surface shadow-[5px_5px_0_#000]">
            {/* Top header */}
            <div className="border-b-2 border-black bg-[#e6f3fe] px-6 pt-4 pb-6">
              {/* Lanyard slot */}
              <div
                aria-hidden="true"
                className="mx-auto mb-5 h-2.5 w-14 rounded-full border-[1.5px] border-black bg-surface"
              />

              <div className="min-w-0">
                <h2 className="text-xl font-semibold tracking-[-0.02em] break-words text-ink">
                  {profile.name}
                </h2>
                {profile.studentId ? (
                  <span className="mt-2 inline-block rounded-full border-[1.5px] border-black bg-[#fdf1d6] px-2.5 py-0.5 font-mono text-xs font-medium text-ink">
                    {profile.studentId}
                  </span>
                ) : (
                  <span className="mt-1 block text-xs text-ink-2">Student</span>
                )}
              </div>
            </div>

            {/* Bottom body */}
            <div className="flex flex-1 flex-col justify-between gap-5 bg-surface px-6 py-5">
              <div>
                <p className="text-xs font-medium text-ink-2">College</p>
                <p className="mt-1 text-sm font-medium break-words text-ink">
                  {profile.collegeName ?? 'Not provided'}
                </p>
              </div>

              <div className="border-t border-dashed border-black/25 pt-4">
                <p className="text-xs font-medium text-ink-2">Assigned lab</p>
                {profile.lab ? (
                  <>
                    <p className="mt-1 text-base font-semibold tracking-[-0.015em] break-words text-ink">
                      {profile.lab.name}
                    </p>
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-2">
                      <MapPin
                        aria-hidden="true"
                        size={13}
                        strokeWidth={2}
                        className="mt-0.5 shrink-0 text-ink"
                      />
                      <span className="min-w-0 break-words">{profile.lab.location}</span>
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-ink-2">No lab linked yet</p>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Right: Contact & extra details card + Campus lab card */}
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="student-contact-heading" className="min-w-0">
            <div className="rounded-[24px] border-2 border-black bg-surface p-6 shadow-[5px_5px_0_#000] sm:px-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="student-contact-heading"
                  className="text-base font-semibold tracking-[-0.02em] text-ink"
                >
                  Contact &amp; account details
                </h2>
                <span className="text-xs text-ink-3">
                  Manage via <strong className="font-medium text-ink-2">Account security</strong>
                </span>
              </div>

              <dl className="mt-5 grid min-w-0 gap-x-8 gap-y-5 sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-ink-3">Email</dt>
                  <dd className="mt-1 min-w-0 text-sm break-all">
                    {profile.email ? (
                      <span className="font-medium text-ink">{profile.email}</span>
                    ) : (
                      <span className="text-ink-3">Not provided</span>
                    )}
                  </dd>
                </div>

                <div className="min-w-0">
                  <dt className="text-xs font-medium text-ink-3">Phone number</dt>
                  <dd className="mt-1 min-w-0 text-sm break-all">
                    {profile.phone ? (
                      <span className="font-mono font-medium text-ink">{profile.phone}</span>
                    ) : (
                      <span className="text-ink-3">Not provided</span>
                    )}
                  </dd>
                </div>

                <div className="min-w-0">
                  <dt className="text-xs font-medium text-ink-3">College ID</dt>
                  <dd className="mt-1 min-w-0 text-sm break-all">
                    {profile.collegeId ? (
                      <span className="font-mono font-medium text-ink">{profile.collegeId}</span>
                    ) : (
                      <span className="text-ink-3">Not provided</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Assigned Campus Lab card */}
          <section aria-labelledby="campus-lab-heading" className="min-w-0 flex-1">
            <div className="flex h-full flex-col justify-center rounded-[24px] border-2 border-black bg-[#e7f3ea] p-6 shadow-[5px_5px_0_#000] sm:px-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink-2">Assigned campus lab</p>
                  {profile.lab ? (
                    <>
                      <h2
                        id="campus-lab-heading"
                        className="mt-1.5 text-xl font-semibold tracking-[-0.02em] break-words text-ink"
                      >
                        {profile.lab.name}
                      </h2>
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-2">
                        <MapPin
                          aria-hidden="true"
                          size={15}
                          strokeWidth={2}
                          className="mt-0.5 shrink-0 text-ink"
                        />
                        <span className="min-w-0 break-words">{profile.lab.location}</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <h2
                        id="campus-lab-heading"
                        className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-ink"
                      >
                        No campus robotics lab linked
                      </h2>
                      <p className="mt-1 max-w-xl text-sm text-ink-2">
                        You can still review your profile and past borrowing records here. If you
                        expect access to a campus robotics lab, contact NxtWave student support or
                        your campus coordinator.
                      </p>
                    </>
                  )}
                </div>

                {profile.lab ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href="/student/stock"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-black bg-surface px-4 text-xs font-semibold text-ink shadow-[2px_2px_0_#000] transition-[transform,box-shadow] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#000] active:translate-x-0 active:translate-y-0 active:shadow-none"
                    >
                      Browse stock
                      <ArrowRight aria-hidden="true" size={13} strokeWidth={2.25} />
                    </Link>
                    <Link
                      href="/student/my-items"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-black bg-[#fdf1d6] px-4 text-xs font-semibold text-ink shadow-[2px_2px_0_#000] transition-[transform,box-shadow] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#000] active:translate-x-0 active:translate-y-0 active:shadow-none"
                    >
                      My items
                      <ArrowRight aria-hidden="true" size={13} strokeWidth={2.25} />
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
