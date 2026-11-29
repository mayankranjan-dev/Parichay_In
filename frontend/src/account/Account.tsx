import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './client'

export function Account({
  session,
  recovery,
  done,
}: {
  session: Session | null
  recovery: boolean
  done: () => void
}) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    setName(session?.user.user_metadata.display_name || '')
    setPassword('')
  }, [session?.user.user_metadata.display_name])
  if (!supabase)
    return (
      <div>
        <p>Account access is unavailable. You can still plan as a guest.</p>
        <button type="button" className="text-button" onClick={done}>
          Continue as guest
        </button>
      </div>
    )
  const auth = supabase.auth
  const redirect = window.location.origin + '/settings'
  async function submit() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (recovery && session) {
        const { error } = await auth.updateUser({ password })
        if (error) throw error
        done()
      } else if (session) {
        const { error } = await auth.updateUser({
          data: { display_name: name.trim() },
        })
        if (error) throw error
        setMessage('Profile saved.')
      } else if (mode === 'register') {
        const { data, error } = await auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirect },
        })
        if (error) throw error
        setMessage(
          data.session
            ? 'Account created.'
            : 'If verification is enabled, check your inbox for the confirmation link.',
        )
      } else if (mode === 'recover') {
        const { error } = await auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirect,
        })
        if (error) throw error
        setMessage('If this address can receive a reset link, check its inbox.')
      } else {
        const { error } = await auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
        done()
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Account request failed.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    setError('')
    try {
      const { error } = await auth.signOut({ scope: 'local' })
      if (error) throw error
      done()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-out failed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="account-form">
      {!session && (
        <div className="task-tools">
          {[
            ['login', 'Log in'],
            ['register', 'Sign up'],
            ['recover', 'Forgot password'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              disabled={busy}
              aria-pressed={value === mode}
              onClick={() => {
                setMode(value)
                setError('')
                setMessage('')
                setPassword('')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {session && <p>Signed in as {session.user.email}</p>}
        {!session && (
          <label>
            Email
            <input
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
        )}
        {session && !recovery && (
          <label>
            Display name
            <input
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
        )}
        {(recovery || (!session && mode !== 'recover')) && (
          <>
            <label>
              {recovery ? 'New password' : 'Password'}
              <input
                type={shown ? 'text' : 'password'}
                required
                minLength={recovery || mode === 'register' ? 8 : undefined}
                maxLength={128}
                autoComplete={
                  recovery || mode === 'register'
                    ? 'new-password'
                    : 'current-password'
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="text-button"
              onClick={() => setShown(!shown)}
            >
              {shown ? 'Hide password' : 'Show password'}
            </button>
          </>
        )}
        <button className="button primary" type="submit" disabled={busy}>
          {busy
            ? 'Please wait…'
            : recovery
              ? 'Reset password'
              : session
                ? 'Save profile'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'recover'
                    ? 'Request reset link'
                    : 'Sign in'}
        </button>
      </form>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
      {session && (
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => void logout()}
        >
          Log out
        </button>
      )}
      {!session && (
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={done}
        >
          Continue as guest
        </button>
      )}
    </div>
  )
}
