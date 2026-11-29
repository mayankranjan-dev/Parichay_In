export const languages = [
  ['en-IN', 'English (India)'],
  ['hi-IN', 'Hindi'],
  ['mr-IN', 'Marathi'],
  ['kn-IN', 'Kannada'],
  ['ta-IN', 'Tamil'],
  ['te-IN', 'Telugu'],
  ['ml-IN', 'Malayalam'],
  ['bn-IN', 'Bengali'],
  ['gu-IN', 'Gujarati'],
  ['pa-IN', 'Punjabi'],
  ['od-IN', 'Odia'],
  ['ur-IN', 'Urdu'],
  ['as-IN', 'Assamese'],
].map(([code, label]) => ({ code, label }))

export type SpeechCapabilities = {
  sarvam: boolean
  transcription: string[]
  translation: string[]
  synthesis: string[]
}

export const defaultSpeech: SpeechCapabilities = {
  sarvam: false,
  transcription: [],
  translation: [],
  synthesis: [],
}
