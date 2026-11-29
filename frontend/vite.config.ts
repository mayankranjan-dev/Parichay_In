import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'

function publicKey(key: string) {
  if (!key || key.startsWith('sb_publishable_')) return key
  try {
    if (
      JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString())
        .role === 'anon'
    )
      return key
  } catch {
    // Invalid values are rejected below without printing them.
  }
  throw new Error(
    'Supabase frontend configuration requires a publishable or legacy anon key.',
  )
}

export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, resolve(process.cwd(), '..'), 'VITE_SUPABASE_')
  const url = process.env.VITE_SUPABASE_URL ?? local.VITE_SUPABASE_URL ?? ''
  const key =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    local.VITE_SUPABASE_PUBLISHABLE_KEY ||
    local.VITE_SUPABASE_ANON_KEY ||
    ''
  return {
    plugins: [react(), tailwindcss()],
    envPrefix: [],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
        publicKey(key),
      ),
    },
    server: {
      proxy: {
        '/api': 'http://127.0.0.1:8000',
      },
    },
  }
})
