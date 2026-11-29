import type { ApprovedTask } from './approvedPlanStorage'
export type Review = {
  intent: 'add' | 'next' | 'complete' | 'nearby'
  query: string
  tasks: ApprovedTask[]
  warnings: string[]
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/' + path, {
    ...options,
    signal: options?.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'Check the request and try again.',
    )
  }
  return response.json()
}
export function post<T>(path: string, data: unknown, signal?: AbortSignal) {
  return api<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal,
  })
}
export function maps(
  destination: string,
  search = false,
  origin = '',
  waypoints: string[] = [],
  travel?: 'walking' | 'driving' | 'transit',
) {
  const params = new URLSearchParams({ api: '1' })
  params.set(search ? 'query' : 'destination', destination)
  if (!search && origin) params.set('origin', origin)
  if (!search && waypoints.length) params.set('waypoints', waypoints.join('|'))
  if (!search && travel) params.set('travelmode', travel)
  return (
    'https://www.google.com/maps/' + (search ? 'search' : 'dir') + '/?' + params
  )
}
