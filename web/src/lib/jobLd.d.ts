import type { Job } from './jobs'

export function jobName(job: Job): string
export function jobMeta(job: Job): { title: string; description: string }
export function jobPostingLd(job: Job): object
export function jobHtml(job: Job): string
export function jobListHtml(jobs: Job[]): string
export function jobListLd(jobs: Job[]): object
