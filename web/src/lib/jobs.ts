import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { Kind } from './opportunity'

export type Job = {
  id: string
  title: string
  role: string
  instructions: string
  minutes_estimate: number | null
  openings: number | null
  location: string | null
  start_note: string | null
  salary_range: string | null
  created_at: string
  updated_at: string
  company_name: string
  company_website: string | null
  company_linkedin: string | null
  company_social: string | null
  industry: string
  kind: Kind
  stipend: string | null
  duration_months: number | null
  hours_per_week: number | null
  apply_method: 'task' | 'direct'
}

export function useJobs(id?: string) {
  return useQuery({
    queryKey: ['public-jobs', id ?? 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_jobs', id ? { p_job: id } : {})
      if (error) throw error
      return (data ?? []) as Job[]
    },
  })
}

// Title, description and Google for Jobs markup live in jobLd.js, shared with the server.
export { jobMeta, jobPostingLd } from './jobLd.js'

export function postedAgo(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (days <= 0) return 'Posted today'
  if (days === 1) return 'Posted yesterday'
  if (days < 30) return `Posted ${days} days ago`
  return `Posted ${new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}
