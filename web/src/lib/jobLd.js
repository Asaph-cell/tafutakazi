// One job's search data: page title, description, Google for Jobs markup (schema.org JobPosting)
// and plain readable text. Plain JavaScript so both the app (src/lib/jobs.ts, JobPage) and the
// Cloudflare middleware (functions/_middleware.js) use the same words.

const SITE = 'https://tafutakazi.co.ke'
const LABEL = { job: 'Job', internship: 'Internship', graduate_trainee: 'Graduate trainee', volunteer: 'Volunteer' }
const EMPLOYMENT = { job: 'FULL_TIME', internship: 'INTERN', graduate_trainee: ['FULL_TIME', 'TEMPORARY'], volunteer: 'VOLUNTEER' }

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const withProtocol = (u) => (u.startsWith('http') ? u : `https://${u}`)
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

// "Internship · KSh 20,000 a month · 6 months" (empty for ordinary jobs)
function terms(job) {
  const kind = job.kind ?? 'job'
  if (kind === 'job') return ''
  return [
    LABEL[kind],
    job.stipend,
    job.duration_months ? `${job.duration_months} ${job.duration_months === 1 ? 'month' : 'months'}` : null,
    kind === 'volunteer' && job.hours_per_week ? `${job.hours_per_week} hrs a week` : null,
  ].filter(Boolean).join(' · ')
}

// The job's name as people search for it: a direct listing's own title, otherwise the role.
export function jobName(job) {
  const kind = job.kind ?? 'job'
  const base = job.apply_method === 'direct' ? job.title : job.role
  return kind === 'job' || (kind === 'graduate_trainee' && /trainee/i.test(base)) ? base : `${base} ${LABEL[kind].toLowerCase()}`
}

// location is the way of working (On site, Hybrid, Remote), not a town.
const place = (job) => (job.location ? `Kenya (${job.location.toLowerCase()})` : 'Kenya')

export function jobMeta(job) {
  const name = jobName(job)
  const t = terms(job)
  return {
    title: `${name} at ${job.company_name}`,
    description: job.apply_method === 'direct'
      ? `${job.company_name} is hiring a ${name} in ${place(job)}.${t ? ` ${t}.` : ''} See the role and apply free on Tafutakazi.`
      : `${job.company_name} is hiring a ${name} in ${place(job)}.${t ? ` ${t}.` : ''} Do a short task to show what you can do, free on Tafutakazi.`,
  }
}

function salary(range) {
  if (!range) return undefined
  const nums = (range.replace(/,/g, '').match(/\d{4,}/g) ?? []).map(Number)
  if (!nums.length) return undefined
  return {
    '@type': 'MonetaryAmount',
    currency: 'KES',
    value: { '@type': 'QuantitativeValue', minValue: Math.min(...nums), maxValue: Math.max(...nums), unitText: 'MONTH' },
  }
}

const paragraphs = (text) => text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')

export function jobPostingLd(job) {
  const kind = job.kind ?? 'job'
  const posted = new Date(job.created_at)
  const validThrough = new Date(posted.getTime() + 60 * 86400000)
  const sameAs = [job.company_website, job.company_linkedin, job.company_social].filter(Boolean).map(withProtocol)
  const remote = job.location === 'Remote'
  const direct = job.apply_method === 'direct'
  const t = terms(job)
  return {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: jobName(job),
    description:
      `<p>${esc(job.company_name)} is hiring a ${esc(jobName(job))}. ${t ? `${esc(t)}. ` : ''}` +
      (direct
        ? 'Sign up free on Tafutakazi to see how to apply, and send your Tafutakazi profile with your application to show your proven work.</p>'
        : `Do this short task on Tafutakazi${job.minutes_estimate ? ` (about ${Math.max(1, Math.round(job.minutes_estimate / 60))} hours)` : ''} to show what you can do. ` +
          'The company sees your work and invites the people it wants to interview.</p>' +
          (same(job.title, job.role) ? '' : `<p><strong>${esc(job.title)}</strong></p>`)) +
      paragraphs(job.instructions),
    identifier: { '@type': 'PropertyValue', name: 'Tafutakazi', value: job.id },
    datePosted: posted.toISOString().slice(0, 10),
    validThrough: validThrough.toISOString(),
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company_name,
      ...(job.company_website ? { url: withProtocol(job.company_website) } : {}),
      ...(sameAs.length ? { sameAs } : {}),
    },
    ...(remote
      ? { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: { '@type': 'Country', name: 'Kenya' } }
      : { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: 'KE' } } }),
    ...(job.industry ? { industry: job.industry } : {}),
    ...(job.openings ? { totalJobOpenings: job.openings } : {}),
    ...(salary(job.salary_range) ? { baseSalary: salary(job.salary_range) } : {}),
    employmentType: EMPLOYMENT[kind] ?? 'FULL_TIME',
    directApply: false,
    url: `${SITE}/jobs/${job.id}`,
  }
}

// Readable page text for crawlers that don't run JavaScript.
export function jobHtml(job) {
  const { title, description } = jobMeta(job)
  return `<h1>${esc(title)}</h1><p>${esc(description)}</p>` +
    `<p>${esc(job.company_name)} · ${esc(job.industry ?? '')}${terms(job) ? ` · ${esc(terms(job))}` : ''}</p>` +
    paragraphs(job.instructions) +
    `<p><a href="${SITE}/join">Sign up free to apply</a> · <a href="${SITE}/jobs">See all jobs</a></p>`
}

// The /jobs list, live: links for crawlers and an ItemList for search engines.
export function jobListHtml(jobs) {
  if (!jobs.length) return ''
  return `<h2>Open jobs</h2><ul>${jobs.map((j) => `<li><a href="${SITE}/jobs/${esc(j.id)}">${esc(jobMeta(j).title)}</a></li>`).join('')}</ul>`
}

export function jobListLd(jobs) {
  return {
    '@context': 'https://schema.org/',
    '@type': 'ItemList',
    name: 'Jobs and internships in Kenya on Tafutakazi',
    itemListElement: jobs.map((j, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/jobs/${j.id}`, name: jobMeta(j).title })),
  }
}
