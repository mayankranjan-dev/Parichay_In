export type VoiceState =
  'idle' | 'starting' | 'success' | 'listening' | 'processing' | 'error'
export interface TaskExtractionRequest {
  transcript: string
  city: string
  language: string
}
export interface TaskDraft {
  id: string
  label: string
  completed: boolean
}
export interface TaskExtractionResult {
  tasks: TaskDraft[]
  clarificationQuestions: string[]
}
export interface CompanionBackend {
  extractTasks(request: TaskExtractionRequest): Promise<TaskExtractionResult>
}
