import { Link } from 'react-router-dom'
import { postedAgo, useJobs } from '../lib/jobs'
import { termsLine } from '../lib/opportunity'

// The newest open jobs, for the homepage. Shows nothing until there is at least one.
export function OpenJobs({ max = 3 }: { max?: number }) {
  const { data: jobs = [] } = useJobs()
  if (!jobs.length) return null
  const shown = jobs.slice(0, max)

  return (
    <section aria-labelledby="open-jobs" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <span className="text-[13px] font-semibold uppercase tracking-[0.14em] text-brand">Now hiring</span>
          <h2 id="open-jobs" className="m-0 text-[32px] font-semibold leading-tight tracking-[-0.015em] sm:text-[40px]">Open jobs</h2>
          <span aria-hidden="true" className="block h-[3px] w-14 bg-brand" />
        </div>
        <Link to="/jobs" className="inline-flex min-h-11 items-center gap-2 font-semibold no-underline">
          See all jobs{jobs.length > max ? ` (${jobs.length})` : ''} <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className={`grid gap-4 ${shown.length > 1 ? 'md:grid-cols-2' : ''} ${shown.length > 2 ? 'lg:grid-cols-3' : ''}`}>
        {shown.map((j) => {
          const name = j.apply_method === 'direct' || j.title.trim().toLowerCase() === j.role.trim().toLowerCase() ? j.title : j.role
          return (
            <Link key={j.id} to={`/jobs/${j.id}`}
              className={`press group flex flex-col gap-3 rounded-2xl border border-line bg-white p-6 text-ink no-underline hover:border-brand hover:text-ink ${shown.length === 1 ? 'sm:flex-row sm:items-center sm:justify-between sm:gap-8' : ''}`}>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="self-start rounded-full bg-accent/25 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink">
                  {j.apply_method === 'direct' ? 'Apply directly' : 'Short task'}
                </span>
                <span className="font-[family-name:var(--font-display)] text-[24px] font-semibold leading-snug">{name}</span>
                <span className="text-ink-2">{j.company_name} · {j.industry}</span>
                {termsLine(j) && <span className="text-sm font-semibold text-brand">{termsLine(j)}</span>}
                <span className="text-sm text-muted">{[j.location, postedAgo(j.created_at)].filter(Boolean).join(' · ')}</span>
              </div>
              <span className="flex-none font-semibold text-brand">See the job <span aria-hidden="true" className="arrow">→</span></span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

// One line in the homepage hero naming the newest job, so it's seen before anyone scrolls.
export function HiringLine() {
  const { data: jobs = [] } = useJobs()
  const j = jobs[0]
  if (!j) return null
  const name = j.apply_method === 'direct' || j.title.trim().toLowerCase() === j.role.trim().toLowerCase() ? j.title : j.role
  const more = jobs.length - 1
  return (
    <Link to={jobs.length > 1 ? '/jobs' : `/jobs/${j.id}`}
      className="rise press group inline-flex max-w-full items-center gap-2.5 self-start rounded-[22px] border border-accent/50 bg-[rgba(4,61,44,0.6)] py-1.5 pl-1.5 pr-4 text-[14px] text-white no-underline backdrop-blur-sm hover:border-accent hover:text-white sm:text-[15px]">
      <span className="flex-none rounded-full bg-accent px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.08em] text-ink">Now hiring</span>
      <span className="min-w-0 leading-snug">
        <span className="font-semibold">{name}</span> at {j.company_name}{more > 0 ? ` and ${more} more` : ''}
      </span>
      <span aria-hidden="true" className="arrow flex-none text-accent">→</span>
    </Link>
  )
}
