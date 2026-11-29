import { guestStorage, type WorkspaceStorage } from '../account/storage'

export type ApprovedTask = {
  destination?: string
  category?: string
  near?: string
  travel?: '' | 'walking'
  point?: { lat: number; lon: number } | null
  appointment?: string
  requirement?: string
  after?: string[]
  local?: boolean
  needs_time?: boolean
  id: string
  label: string
  completed: boolean
}

export type ApprovedPlan = {
  id: string
  tasks: ApprovedTask[]
  savedAt?: number
}

const storagePrefix = 'parichay-in:approved-plans:v1:'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isApprovedTask(value: unknown): value is ApprovedTask {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    typeof value.completed === 'boolean'
  )
}

function isApprovedPlan(value: unknown): value is ApprovedPlan {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isApprovedTask)
  )
}

export function loadApprovedPlans(
  storage: WorkspaceStorage = guestStorage,
): ApprovedPlan[] {
  const plans: ApprovedPlan[] = []
  for (const key of storage.keys()) {
    if (!key.startsWith(storagePrefix)) continue
    const stored = storage.getItem(key)
    if (stored === null) continue

    try {
      const plan: unknown = JSON.parse(stored)
      if (isApprovedPlan(plan) && key === storagePrefix + plan.id)
        plans.push(plan)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
  }
  return plans.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
}

export function saveApprovedPlan(
  plan: ApprovedPlan,
  storage: WorkspaceStorage = guestStorage,
): void {
  if (plan.tasks.length)
    storage.setItem(
      storagePrefix + plan.id,
      JSON.stringify({ ...plan, savedAt: Date.now() }),
    )
  else storage.removeItem(storagePrefix + plan.id)
}
