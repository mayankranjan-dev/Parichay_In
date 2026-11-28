export type ApprovedTask = {
  destination?: string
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

export function loadApprovedPlans(): ApprovedPlan[] {
  const plans: ApprovedPlan[] = []
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(storagePrefix)) continue
    const stored = localStorage.getItem(key)
    if (stored === null) continue

    try {
      const plan: unknown = JSON.parse(stored)
      if (isApprovedPlan(plan) && key === storagePrefix + plan.id) plans.push(plan)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
  }
  return plans
}

export function saveApprovedPlan(plan: ApprovedPlan): void {
  if (plan.tasks.length) localStorage.setItem(storagePrefix + plan.id, JSON.stringify(plan))
  else localStorage.removeItem(storagePrefix + plan.id)
}
