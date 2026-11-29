import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

function connect() {
  try {
    if (!url || !key || !new URL(url).protocol.startsWith('http')) return null
    // Only browser-safe publishable and legacy anon keys belong in a Vite build.
    if (key.startsWith('sb_publishable_')) return createClient(url, key)
    const claims = JSON.parse(
      atob(key.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')),
    )
    return claims.role === 'anon' ? createClient(url, key) : null
  } catch {
    return null
  }
}

export const supabase = connect()
