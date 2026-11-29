import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { App } from '../App'
import {
  loadApprovedPlans,
  saveApprovedPlan,
} from '../plans/approvedPlanStorage'
import { Account } from './Account'
import { supabase } from './client'
import { guestStorage, isWorkspaceKey, type WorkspaceStorage } from './storage'

export function Workspace() {
  const [session, setSession] = useState<Session | null>(null)
  const [guestMode, setGuestMode] = useState(false)
  const [open, setOpen] = useState(false)
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    const subscription = supabase?.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') {
        setRecovery(true)
        setOpen(true)
      }
      if (event === 'SIGNED_OUT') {
        setRecovery(false)
        setGuestMode(false)
      }
    })
    return () => subscription?.data.subscription.unsubscribe()
  }, [])
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    if (!open && dialog.current?.open) dialog.current?.close()
  }, [open])
  return (
    <>
      {session && !guestMode ? (
        <CloudWorkspace
          key={session.user.id}
          session={session}
          openAccount={() => setOpen(true)}
          continueAsGuest={() => setGuestMode(true)}
        />
      ) : (
        <App
          key="guest"
          storage={guestStorage}
          openAccount={() => setOpen(true)}
        />
      )}
      <dialog
        ref={dialog}
        aria-labelledby="account-title"
        className="account-dialog"
        onClose={() => setOpen(false)}
      >
        <div className="account-heading">
          <h2 id="account-title">PARICHAY In account</h2>
          <button
            type="button"
            className="text-button"
            onClick={() => setOpen(false)}
          >
            Close
          </button>
        </div>
        {open && (
          <Account
            session={session}
            recovery={recovery}
            done={() => {
              setRecovery(false)
              setOpen(false)
            }}
          />
        )}
        {guestMode && session && !recovery && (
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setGuestMode(false)
              setOpen(false)
            }}
          >
            Resume account workspace
          </button>
        )}
      </dialog>
    </>
  )
}

function CloudWorkspace({
  session,
  openAccount,
  continueAsGuest,
}: {
  session: Session
  openAccount: () => void
  continueAsGuest: () => void
}) {
  const userId = session.user.id
  const values = useRef(new Map<string, string>())
  const pending = useRef(new Map<string, string | null>())
  const saving = useRef(false)
  const alive = useRef(false)
  const [ready, setReady] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('Loading account workspace…')
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const [confirmImport, setConfirmImport] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry requests another initial load.
  useEffect(() => {
    let current = true
    alive.current = true
    void (async () => {
      if (!supabase) return
      const { data, error } = await supabase
        .from('workspace_entries')
        .select('entry_key,value')
        .eq('user_id', userId)
        .limit(1000)
      if (!current) return
      if (error) {
        setFailed(true)
        setStatus(
          'Account workspace unavailable. Apply the workspace migration or check your connection.',
        )
        return
      }
      values.current = new Map(
        data
          .filter(
            (row) =>
              isWorkspaceKey(row.entry_key) && typeof row.value === 'string',
          )
          .map((row) => [row.entry_key, row.value]),
      )
      setStatus('Account workspace synced.')
      setReady(true)
    })()
    return () => {
      current = false
      alive.current = false
    }
  }, [userId, attempt])
  async function flush() {
    if (!supabase || saving.current || !alive.current) return
    saving.current = true
    setFailed(false)
    setStatus('Saving account changes…')
    try {
      while (pending.current.size && alive.current) {
        const entry = pending.current.entries().next().value
        if (!entry) break
        const [key, value] = entry
        const { error } =
          value === null
            ? await supabase
                .from('workspace_entries')
                .delete()
                .eq('user_id', userId)
                .eq('entry_key', key)
            : await supabase
                .from('workspace_entries')
                .upsert(
                  { user_id: userId, entry_key: key, value },
                  { onConflict: 'user_id,entry_key' },
                )
        if (error) throw error
        if (pending.current.get(key) === value) pending.current.delete(key)
      }
      if (alive.current) setStatus('Account workspace synced.')
    } catch {
      if (alive.current) {
        setFailed(true)
        setStatus(
          'Sync failed. Keep this tab open and retry after reconnecting.',
        )
      }
    } finally {
      saving.current = false
    }
  }
  const storage: WorkspaceStorage = {
    keys: () => Array.from(values.current.keys()),
    getItem: (key) => values.current.get(key) ?? null,
    setItem(key, value) {
      if (
        !isWorkspaceKey(key) ||
        new TextEncoder().encode(value).length > 131072
      )
        throw new Error('Invalid workspace entry')
      if (values.current.get(key) === value) return
      values.current.set(key, value)
      pending.current.set(key, value)
      void flush()
    },
    removeItem(key) {
      if (!values.current.delete(key)) return
      pending.current.set(key, null)
      void flush()
    },
  }
  function retry() {
    if (ready) {
      void flush()
      return
    }
    setFailed(false)
    setStatus('Loading account workspace…')
    setAttempt((value) => value + 1)
  }
  function importPlans() {
    try {
      const already = new Set(loadApprovedPlans(storage).map((plan) => plan.id))
      for (const plan of loadApprovedPlans(guestStorage))
        if (!already.has(plan.id)) saveApprovedPlan(plan, storage)
      setRevision((value) => value + 1)
      setConfirmImport(false)
    } catch {
      setFailed(true)
      setStatus('Some guest plans could not be imported.')
    }
  }
  if (!ready)
    return (
      <main className="content-card account-loading">
        <h1>Account workspace</h1>
        <p role="status">{status}</p>
        {failed && (
          <button className="text-button" type="button" onClick={retry}>
            Retry loading
          </button>
        )}
        <button className="text-button" type="button" onClick={openAccount}>
          Open account
        </button>
        <button className="text-button" type="button" onClick={continueAsGuest}>
          Continue as guest
        </button>
      </main>
    )
  const accountTools = (
    <>
      <p role="status">{status}</p>
      {failed && (
        <button className="text-button" type="button" onClick={retry}>
          Retry sync
        </button>
      )}
      {confirmImport ? (
        <div>
          <p>
            Copy approved plans from this browser’s guest workspace into your
            account? Local originals will stay here.
          </p>
          <button type="button" className="text-button" onClick={importPlans}>
            Confirm guest plan import
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => setConfirmImport(false)}
          >
            Cancel import
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => setConfirmImport(true)}
        >
          Import guest plans
        </button>
      )}
    </>
  )
  return (
    <App
      revision={revision}
      storage={storage}
      openAccount={openAccount}
      displayName={String(session.user.user_metadata.display_name || '')}
      accountTools={accountTools}
    />
  )
}
