export interface WorkspaceStorage {
  keys(): string[]
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const guestStorage: WorkspaceStorage = {
  keys: () => Object.keys(localStorage),
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
}

export function isWorkspaceKey(key: string) {
  return /^parichay-in:(city|language|places:v1|journeys:v1|approved-plans:v1:[a-zA-Z0-9-]{1,80})$/.test(
    key,
  )
}
