import {
  guestStorage,
  isWorkspaceKey,
  type WorkspaceStorage,
} from './account/storage'
import {
  defaultSpeech,
  languages,
  type SpeechCapabilities,
} from './voice/capabilities'
import { Playback } from './voice/Playback'
import { sarvamSpeech } from './voice/sarvam'
import { Translation } from './components/Translation'
import { loadPlaces, Routines } from './plans/Routines'
import { api, post, maps, type Review } from './plans/api'
import { TaskEditor } from './plans/TaskEditor'
import { Waveform } from './components/Waveform'
import { browserSpeech, inputLanguages } from './voice/provider'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './components/Icon'
import { Skyline } from './components/Skyline'
import { useVoice } from './voice/useVoice'
import { answerRequest, type Conversation, type Reply } from './voice/assistant'
import {
  loadApprovedPlans,
  saveApprovedPlan,
  type ApprovedPlan,
  type ApprovedTask,
} from './plans/approvedPlanStorage'
import logo from './assets/parichay-logo.png'

const sections = [
  'Home',
  'Plan',
  'Discover',
  'Talk',
  'Community',
  'Saved',
  'Settings',
]
function sectionPath(section: string) {
  return section === 'Home' ? '/' : '/' + section.toLowerCase()
}
function currentSection() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  return sections.find((section) => sectionPath(section) === path) ?? 'Home'
}
const quickActions = [
  {
    title: 'Plan My Day',
    icon: 'calendar',
    section: 'Plan',
  },
  {
    title: 'Find a Place',
    icon: 'pin',
    section: 'Discover',
  },
  {
    title: 'Translate & Talk',
    icon: 'translate',
    section: 'Talk',
  },
  {
    title: 'Explore the City',
    icon: 'discover',
    section: 'Discover',
  },
]

function readPreference(
  storage: WorkspaceStorage,
  key: string,
  fallback: string,
) {
  try {
    return storage.getItem('parichay-in:' + key) || fallback
  } catch {
    return fallback
  }
}

export function App({
  storage,
  openAccount,
  displayName,
  accountTools,
  revision = 0,
}: {
  storage: WorkspaceStorage
  openAccount: () => void
  displayName?: string
  accountTools?: ReactNode
  revision?: number
}) {
  const [section, setSection] = useState(currentSection)
  const [driverDestination, setDriverDestination] = useState('')
  const [city, setCity] = useState(() =>
    readPreference(storage, 'city', 'New Delhi'),
  )
  const [transcript, setTranscript] = useState('')
  const [notice, setNotice] = useState('')
  const [plans, setPlans] = useState<ApprovedPlan[]>(() => {
    try {
      return loadApprovedPlans(storage)
    } catch {
      return []
    }
  })
  const [plan, setPlan] = useState<ApprovedPlan>(
    () => plans[0] ?? { id: crypto.randomUUID(), tasks: [] },
  )
  const [dirty, setDirty] = useState(false)
  const [task, setTask] = useState('')
  const [language, setLanguage] = useState(() =>
    readPreference(storage, 'language', inputLanguages[0].code),
  )
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string[] | null>(null)
  const [nearby, setNearby] = useState('')
  const [voiceSearch, setVoiceSearch] = useState(false)
  const [reply, setReply] = useState<Reply | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const conversation = useRef<Conversation>({})
  const pendingRequest = useRef<AbortController | null>(null)
  const [budget, setBudget] = useState('')
  const [provider, setProvider] = useState(false)
  const [useAI, setUseAI] = useState(false)
  useEffect(() => {
    api<{ language_provider: boolean }>('capabilities')
      .then((data) => setProvider(data.language_provider))
      .catch(() => {})
  }, [])
  const [speech, setSpeech] = useState(defaultSpeech)
  const sarvam = speech.sarvam
  const [engine, setEngine] = useState('browser')
  useEffect(() => {
    api<SpeechCapabilities>('speech/providers')
      .then((data) => {
        setSpeech({ ...defaultSpeech, ...data })
        if (data.sarvam) setEngine('sarvam')
      })
      .catch(() => {})
  }, [])
  const didImport = useRef(revision)
  useEffect(() => {
    if (didImport.current !== revision) {
      didImport.current = revision
      setPlans(loadApprovedPlans(storage))
    }
  }, [revision, storage])
  const voice = useVoice(
    transcript,
    setTranscript,
    language,
    engine === 'sarvam' ? sarvamSpeech : browserSpeech,
    (text) => void askAssistant(text),
  )
  const cancelOnNavigation = useRef(voice.cancel)
  cancelOnNavigation.current = voice.cancel
  const recording = useRef(voice.active)
  recording.current = voice.active
  const voiceLabels = {
    idle: 'Start listening',
    starting: 'Connecting…',
    listening: 'Finish listening',
    processing: 'Finishing…',
    success: 'Speak again',
    error: 'Retry voice input',
  }
  const [input, setInput] = useState('Voice')
  useEffect(() => {
    const pop = () => {
      if (recording.current) cancelOnNavigation.current()
      pendingRequest.current?.abort()
      setSection(currentSection())
      setNotice('')
    }
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      pendingRequest.current?.abort()
    }
  }, [])
  useEffect(() => {
    document.title =
      section === 'Home' ? 'PARICHAY In' : section + ' · PARICHAY In'
    window.scrollTo(0, 0)
  }, [section])
  useEffect(() => {
    try {
      storage.setItem('parichay-in:city', city)
      storage.setItem('parichay-in:language', language)
    } catch {
      /* Preferences remain usable for this visit. */
    }
  }, [city, language, storage])
  function changeSection(value: string, anchor?: string) {
    if (voice.active) voice.cancel()
    pendingRequest.current?.abort()
    if (sectionPath(value) !== window.location.pathname)
      history.pushState(null, '', sectionPath(value))
    setSection(value)
    if (value !== 'Talk') setDriverDestination('')
    setNotice('')
    if (anchor)
      requestAnimationFrame(() =>
        document.getElementById(anchor)?.scrollIntoView(),
      )
  }
  const next = plan.tasks.find((item) => !item.completed)
  async function askAssistant(text: string) {
    if (!text.trim() || pendingRequest.current || busy) return
    const controller = new AbortController()
    pendingRequest.current = controller
    setAnalyzing(true)
    setReply(null)
    try {
      const result = await answerRequest(
        text,
        conversation.current,
        {
          language,
          city,
          home: loadPlaces(storage).Home,
          tasks: plan.tasks,
          speech,
          provider,
        },
        controller.signal,
      )
      if (controller.signal.aborted) return
      if (result.context) conversation.current = result.context
      setReply(result.reply)
    } catch (error) {
      if (!controller.signal.aborted)
        setReply({
          title: 'Request unavailable',
          text:
            error instanceof Error ? error.message : 'Try your request again.',
          retry: true,
        })
    } finally {
      pendingRequest.current = null
      setAnalyzing(false)
    }
  }
  function updatePlan(updated: ApprovedPlan) {
    setPlan(updated)
    setDirty(true)
    setPreview(null)
  }
  function editStop(item: ApprovedTask, changes: Partial<ApprovedTask>) {
    const destinationChanged =
      (changes.destination !== undefined &&
        changes.destination !== item.destination) ||
      (changes.point !== undefined &&
        (changes.point?.lat !== item.point?.lat ||
          changes.point?.lon !== item.point?.lon))
    updatePlan({
      ...plan,
      tasks: plan.tasks.map((stop) => {
        if (stop.id === item.id) return { ...stop, ...changes }
        if (
          destinationChanged &&
          stop.point &&
          !stop.near &&
          !stop.completed &&
          stop.after?.includes(item.id)
        )
          return { ...stop, destination: '', point: null }
        return stop
      }),
    })
  }
  function persist(updated: ApprovedPlan, message: string) {
    try {
      saveApprovedPlan(updated, storage)
      setPlans(loadApprovedPlans(storage))
      setPlan(updated)
      setDirty(false)
      setPreview(null)
      setNotice(message)
    } catch {
      setNotice('Saving failed. Keep this tab open and retry.')
    }
  }
  function openSavedPlan(saved: ApprovedPlan) {
    if (dirty) {
      setNotice('Approve your current changes before opening another plan.')
      return
    }
    setPlan(saved)
    changeSection('Plan')
  }
  function complete(id: string) {
    const updated = {
      ...plan,
      tasks: plan.tasks.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t,
      ),
    }
    if (dirty) updatePlan(updated)
    else
      persist(
        updated,
        'Task updated. ' +
          (updated.tasks.find((t) => !t.completed)?.label ??
            'All tasks complete.'),
      )
  }
  function receive(review: Review) {
    if (review.intent === 'next') {
      setNotice(
        next
          ? 'Next task: ' +
              next.label +
              (next.destination ? ' at ' + next.destination : '')
          : 'No pending tasks.',
      )
      return
    }
    if (review.intent === 'nearby') {
      setNearby(review.query)
      setVoiceSearch(false)
      changeSection('Discover')
      return
    }
    if (review.intent === 'complete') {
      const target = review.query.trim().toLocaleLowerCase()
      const matches = plan.tasks.filter(
        (t) =>
          !t.completed &&
          target &&
          t.label.toLocaleLowerCase().includes(target),
      )
      if (matches.length === 1)
        setReply({
          title: 'Confirm task completion',
          text: `Mark “${matches[0].label}” complete?`,
          complete: matches[0].id,
        })
      else
        setNotice(
          'Which task did you complete? Use its checkbox, or say “complete” and its title.',
        )
      return
    }
    if (plan.tasks.length + review.tasks.length > 40)
      throw new Error('A plan can contain up to 40 tasks.')
    changeSection(
      'Plan',
      review.tasks.some((item) => item.category)
        ? 'itinerary-title'
        : undefined,
    )
    updatePlan({ ...plan, tasks: [...plan.tasks, ...review.tasks] })
    setNotice(
      review.tasks.some((item) => item.category)
        ? 'Choose a place for each stop, then review and approve.'
        : 'Review each stop, confirm its destination or choose No travel needed.',
    )
  }
  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'Request failed. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function reviewPlan() {
    const draft = await post<Review>('itinerary', { tasks: plan.tasks })
    setPlan({ ...plan, tasks: draft.tasks })
    setPreview(draft.warnings)
    setNotice('Review the order and any warnings, then approve.')
  }
  function navigate() {
    if (!next?.destination || dirty) return
    const destination = next.point
      ? `${next.point.lat},${next.point.lon}`
      : next.destination
    window.open(
      maps(destination, false, '', [], next.travel || undefined),
      '_blank',
      'noopener,noreferrer',
    )
  }
  function talkToDriver() {
    if (!next?.destination || dirty) return
    setDriverDestination(next.destination)
    changeSection('Talk')
  }
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="header">
        <div className="header-row">
          <a
            className="brand"
            href="/"
            onClick={(event) => {
              event.preventDefault()
              changeSection('Home')
            }}
            aria-label="PARICHAY In home"
          >
            <img src={logo} alt="" />
            <span>
              <strong>PARICHAY In</strong>
              <small>Your Voice, Any City.</small>
            </span>
          </a>
          <div className="header-controls">
            <label className="selector">
              <Icon name="pin" />
              <span className="sr-only">Your city</span>
              <select
                value={city}
                onChange={(event) => setCity(event.target.value)}
              >
                <option>New Delhi</option>
                <option>Mumbai</option>
                <option>Bengaluru</option>
                <option>Chennai</option>
                <option>Hyderabad</option>
                <option>Kolkata</option>
                <option>Pune</option>
              </select>
            </label>
            <label className="selector">
              <Icon name="translate" />
              <span className="sr-only">Speech input language</span>
              <select
                value={language}
                disabled={voice.active}
                onChange={(event) => setLanguage(event.target.value)}
              >
                {(engine === 'sarvam' ? languages : inputLanguages).map(
                  (item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ),
                )}
              </select>
            </label>
            <button
              type="button"
              className="profile icon-button"
              aria-label="Profile settings"
              onClick={() => {
                if (voice.active) voice.cancel()
                openAccount()
              }}
            >
              <Icon name="user" />
            </button>
          </div>
        </div>
        <Skyline />
      </header>
      {busy && (
        <div role="status" className="notice">
          Preparing your request…
        </div>
      )}
      <div className={'layout page-' + section.toLowerCase()} inert={busy}>
        <aside className="sidebar">
          <nav aria-label="Main navigation">
            {sections.map((item) => (
              <button
                type="button"
                key={item}
                className={'nav-item ' + (section === item ? 'active' : '')}
                aria-current={section === item ? 'page' : undefined}
                onClick={() => changeSection(item)}
              >
                <Icon name={item.toLowerCase()} />
                <span>{item}</span>
              </button>
            ))}
          </nav>
          <p className="sidebar-foot">
            Everyday Access
            <br />
            for All
          </p>
        </aside>
        <main id="main" className="main" tabIndex={-1}>
          <div className="welcome">
            <p className="eyebrow">
              {new Intl.DateTimeFormat('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'Asia/Kolkata',
              }).format(new Date())}
            </p>
            <h1>
              {section === 'Home'
                ? 'Namaste, ' + (displayName || city)
                : section}
            </h1>
          </div>
          {['Home', 'Plan'].includes(section) && (
            <>
              <section className="voice-section" aria-label="Voice request">
                {section === 'Plan' && (
                  <fieldset
                    className="input-switch"
                    aria-label="Request format"
                  >
                    {['Voice', 'Text', 'Document'].map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={option === input}
                        onClick={() => {
                          if (voice.active) voice.cancel()
                          setInput(option)
                        }}
                      >
                        {option}
                      </button>
                    ))}
                  </fieldset>
                )}
                <div hidden={section === 'Plan' && input !== 'Voice'}>
                  <div className="studio">
                    <div className="studio-title">
                      <h2>
                        <Icon name="talk" size={18} />
                        Voice assistant
                      </h2>
                      <span role="status">
                        {
                          {
                            idle: 'Ready',
                            starting: 'Connecting',
                            listening: 'Listening',
                            processing: 'Processing',
                            success: 'Transcript available',
                            error: 'Needs attention',
                          }[voice.state]
                        }
                      </span>
                    </div>
                    <Waveform state={voice.state} />
                    <div className="studio-controls">
                      <button
                        type="button"
                        className="capture"
                        disabled={
                          analyzing ||
                          voice.state === 'processing' ||
                          voice.state === 'starting'
                        }
                        onClick={
                          voice.state === 'listening'
                            ? voice.stop
                            : () => {
                                setReply(null)
                                voice.start()
                              }
                        }
                      >
                        <Icon name="talk" size={18} />
                        {voiceLabels[voice.state]}
                      </button>
                      {voice.active && (
                        <button
                          type="button"
                          className="cancel"
                          onClick={voice.cancel}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <span className="studio-language">
                      {languages.find((item) => item.code === language)
                        ?.label ?? 'English'}{' '}
                      ·{' '}
                      {engine === 'sarvam'
                        ? 'Sarvam transcription'
                        : 'Browser speech'}
                      <label className="speech-provider">
                        <span>Voice provider</span>
                        <select
                          value={engine}
                          disabled={voice.active}
                          onChange={(event) => {
                            const provider = event.target.value
                            setEngine(provider)
                            if (
                              provider === 'browser' &&
                              !inputLanguages.some(
                                (item) => item.code === language,
                              )
                            )
                              setLanguage('en-IN')
                          }}
                        >
                          <option value="browser">Browser speech</option>
                          <option value="sarvam" disabled={!sarvam}>
                            Sarvam{sarvam ? '' : ' · setup required'}
                          </option>
                        </select>
                      </label>
                      {engine === 'sarvam' && (
                        <small>Audio is sent to Sarvam when you finish.</small>
                      )}
                    </span>
                  </div>
                </div>
                {voice.error && (
                  <p role="alert" className="error">
                    {voice.error}
                  </p>
                )}
                <form
                  className="transcript"
                  hidden={section === 'Plan' && input === 'Document'}
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (!useAI || section === 'Home') {
                      void askAssistant(transcript)
                      return
                    }
                    void run(async () => {
                      receive(
                        await post<Review>('extract', {
                          text: transcript,
                          language: language === 'hi-IN' ? 'hi-IN' : 'en-IN',
                          use_ai: useAI,
                        }),
                      )
                      setTranscript('')
                    })
                  }}
                >
                  <label htmlFor="transcript">Your transcript</label>
                  <textarea
                    id="transcript"
                    rows={2}
                    maxLength={12000}
                    readOnly={voice.active || analyzing}
                    value={transcript}
                    onChange={(event) => {
                      setTranscript(event.target.value)
                      setReply(null)
                    }}
                    placeholder="Speak or type a request…"
                  />
                  {provider && section === 'Plan' && (
                    <label>
                      <input
                        type="checkbox"
                        checked={useAI}
                        onChange={(e) => setUseAI(e.target.checked)}
                      />{' '}
                      Use online language provider
                    </label>
                  )}
                  <div className="input-footer">
                    <small>Edit or type a request.</small>
                    <button
                      type="submit"
                      className="text-button"
                      disabled={voice.active || analyzing || !transcript.trim()}
                    >
                      Review request
                    </button>
                  </div>
                </form>
                {analyzing && (
                  <p className="assistant-reply" role="status">
                    Analyzing request…
                  </p>
                )}
                {reply && !voice.active && (
                  <section
                    className="assistant-reply"
                    aria-label="Assistant response"
                  >
                    <div aria-live="polite">
                      <h3>{reply.title}</h3>
                      <p>{reply.text}</p>
                    </div>
                    {reply.tasks && (
                      <ul>
                        {reply.tasks.slice(0, 5).map((item) => (
                          <li key={item.id}>
                            {[item.label, item.destination, item.appointment]
                              .filter(Boolean)
                              .join(' · ')}
                          </li>
                        ))}
                        {reply.tasks.length > 5 && (
                          <li>{reply.tasks.length - 5} more stops</li>
                        )}
                      </ul>
                    )}
                    <div className="task-tools">
                      {reply.href && (
                        <a
                          className="button primary"
                          href={reply.href}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {reply.link}
                        </a>
                      )}
                      {reply.tasks && (
                        <button
                          type="button"
                          className="button primary"
                          onClick={() => {
                            if (!reply.tasks) return
                            if (plan.tasks.length + reply.tasks.length > 40) {
                              setNotice('A plan can contain up to 40 tasks.')
                              return
                            }
                            receive({
                              intent: 'add',
                              tasks: reply.tasks,
                              query: '',
                              warnings: [],
                            })
                            setInput('Voice')
                            setReply(null)
                            setTranscript('')
                          }}
                        >
                          {reply.tasks.some((item) => item.category)
                            ? 'Choose places in Plan'
                            : 'Review draft in Plan'}
                        </button>
                      )}
                      {reply.complete && (
                        <button
                          type="button"
                          className="button primary"
                          onClick={() => {
                            const task = plan.tasks.find(
                              (item) => item.id === reply.complete,
                            )
                            if (task && !task.completed) complete(task.id)
                            setReply(null)
                          }}
                        >
                          Confirm completion
                        </button>
                      )}
                      {reply.route && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => {
                            if (reply.query) {
                              setNearby(reply.query)
                              setVoiceSearch(true)
                              setBudget('')
                            }
                            if (reply.route) {
                              if (reply.route === 'Plan') setInput('Voice')
                              changeSection(reply.route)
                            }
                          }}
                        >
                          Open {reply.route}
                        </button>
                      )}
                      {reply.retry && (
                        <button
                          type="button"
                          onClick={() => void askAssistant(transcript)}
                        >
                          Retry request
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById('transcript')?.focus()
                        }
                      >
                        Edit request
                      </button>
                    </div>
                    <Playback
                      text={reply.text}
                      language={reply.translation?.language ?? language}
                      cloud={
                        sarvam &&
                        speech.synthesis.includes(
                          reply.translation?.language ?? language,
                        )
                      }
                      translateFrom={
                        !reply.translation &&
                        sarvam &&
                        !['en-IN', 'hi-IN'].includes(language) &&
                        speech.translation.includes(language)
                          ? 'en-IN'
                          : undefined
                      }
                      disabled={voice.active}
                      compact
                    />
                  </section>
                )}
                {(reply || analyzing || transcript) && (
                  <button
                    type="button"
                    className="text-button clear-conversation"
                    disabled={voice.active}
                    onClick={() => {
                      pendingRequest.current?.abort()
                      conversation.current = {}
                      setTranscript('')
                      setReply(null)
                    }}
                  >
                    Clear conversation
                  </button>
                )}
                <details
                  className="document-import"
                  hidden={section === 'Home' || input !== 'Document'}
                  open
                >
                  <summary>Import errands from a document</summary>
                  <label>
                    Choose PDF, DOCX or UTF-8 TXT (up to 4 MB)
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt"
                      disabled={voice.active}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        event.currentTarget.value = ''
                        if (!file) return
                        if (
                          !/\.(pdf|docx|txt)$/i.test(file.name) ||
                          !file.size ||
                          file.size > 4000000
                        ) {
                          setNotice(
                            'Choose a non-empty PDF, DOCX or TXT up to 4 MB.',
                          )
                          return
                        }
                        void run(async () =>
                          receive(
                            await api<Review>('documents', {
                              method: 'POST',
                              body: file,
                              headers: {
                                'X-Filename': encodeURIComponent(file.name),
                                'Content-Type': 'application/octet-stream',
                              },
                            }),
                          ),
                        )
                      }}
                    />
                  </label>
                </details>
              </section>
              {section === 'Home' && (
                <section className="quick-section">
                  <h2>Quick actions</h2>
                  <div className="quick-grid">
                    {quickActions.map((action) =>
                      action.title === 'Explore the City' ? (
                        <div className="quick-card planned" key={action.title}>
                          <Icon name={action.icon} />
                          <span>{action.title}</span>
                          <small>City+ · Planned</small>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="quick-card"
                          key={action.title}
                          onClick={() => {
                            if (action.section === 'Plan') changeSection('Plan')
                            else changeSection(action.section)
                          }}
                        >
                          <Icon name={action.icon} />
                          <span>{action.title}</span>
                          <small>
                            {action.section === 'Discover'
                              ? 'Maps search'
                              : action.section === 'Talk'
                                ? 'Language tools'
                                : 'Open planner'}
                          </small>
                        </button>
                      ),
                    )}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => changeSection('Saved', 'on-my-way')}
                    >
                      On My Way ↗
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
          {section === 'Talk' && (
            <Translation
              available={provider}
              capabilities={speech}
              destination={driverDestination}
            />
          )}
          {section === 'Discover' && (
            <section className="content-card">
              <Icon name="discover" size={32} />
              <h2>
                {voiceSearch ? 'Find a place' : 'Find a place in ' + city}
              </h2>
              <fieldset className="input-switch" aria-label="Place categories">
                {[
                  'Groceries',
                  'Pharmacy',
                  'Restaurants',
                  'Public transport',
                ].map((category) => (
                  <button
                    type="button"
                    key={category}
                    aria-pressed={nearby === category}
                    onClick={() => {
                      setVoiceSearch(false)
                      setNearby(category)
                    }}
                  >
                    {category}
                  </button>
                ))}
              </fieldset>
              <label>
                Budget preference{' '}
                <select
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                >
                  <option value="">Any budget</option>
                  <option value="budget friendly">Budget friendly</option>
                  <option value="mid range">Mid range</option>
                </select>
              </label>
              <label>
                Find nearby
                <input
                  value={nearby}
                  maxLength={300}
                  onChange={(e) => setNearby(e.target.value)}
                  placeholder="Pharmacy, market or place"
                />
              </label>
              {nearby.trim() && (
                <a
                  className="text-button"
                  href={maps(
                    [budget, nearby.trim(), voiceSearch ? '' : 'near ' + city]
                      .filter(Boolean)
                      .join(' '),
                    true,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  Search Google Maps
                </a>
              )}
              <p>
                {voiceSearch
                  ? 'Google Maps provides the results and directions.'
                  : `Search Google Maps for places in ${city}. Maps provides the results.`}
              </p>
            </section>
          )}
          {section === 'Community' && (
            <section className="content-card">
              <Icon name="community" size={32} />
              <h2>Community is coming later</h2>
              <p>
                Share a journey, exchange local tips and discover useful stops
                together.
              </p>
              <ul className="community-preview">
                <li>
                  <strong>Share a journey</strong>
                  <p>Send a route and its stops to someone you trust.</p>
                </li>
                <li>
                  <strong>Local suggestions</strong>
                  <p>Offer practical tips for common errands.</p>
                </li>
                <li>
                  <strong>Explore together</strong>
                  <p>Find places through community recommendations.</p>
                </li>
              </ul>
            </section>
          )}
          {(section === 'Saved' || section === 'Settings') && (
            <Routines
              storage={storage}
              mode={section === 'Saved' ? 'journey' : 'locations'}
              editLocations={() => changeSection('Settings')}
              stops={
                dirty
                  ? []
                  : plan.tasks
                      .filter((t) => !t.completed && t.destination)
                      .flatMap((t) => (t.destination ? [t.destination] : []))
              }
            />
          )}
          {section === 'Settings' && (
            <section className="content-card">
              <h2>Preferences</h2>
              <p>Choose your city and language in the header.</p>
              <h2>Accessibility and language</h2>
              <p id="language-note">
                English and Hindi speech input are available in supporting
                browsers. Open Talk for translation availability.
              </p>
              <h2>Privacy</h2>
              <p>
                Approved plans are saved in this browser on this device. Browser
                speech capture may use your browser provider’s speech service.
                When Sarvam is configured, it may receive requests that need
                language analysis.
              </p>
              <h2>Account</h2>
              <p>
                Manage login, recovery and profile details from your account.
              </p>
              <button
                type="button"
                className="text-button"
                onClick={openAccount}
              >
                Manage account
              </button>
              {accountTools}
              {storage === guestStorage && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    if (
                      !window.confirm(
                        'Delete guest plans, saved locations and preferences from this browser?',
                      )
                    )
                      return
                    try {
                      for (const key of storage.keys().filter(isWorkspaceKey))
                        storage.removeItem(key)
                      window.location.reload()
                    } catch {
                      setNotice('The browser could not clear guest data.')
                    }
                  }}
                >
                  Clear guest data
                </button>
              )}
            </section>
          )}
          {section === 'Saved' && (
            <section className="content-card">
              <h2>Your approved plans</h2>
              <button
                type="button"
                className="text-button"
                disabled={dirty}
                onClick={() => {
                  setPlan({ id: crypto.randomUUID(), tasks: [] })
                  setPreview(null)
                  changeSection('Plan')
                }}
              >
                Start a new plan
              </button>
              {plans.length ? (
                plans.map((saved) => (
                  <button
                    type="button"
                    className="saved-plan"
                    key={saved.id}
                    onClick={() => openSavedPlan(saved)}
                  >
                    {saved.tasks.length} tasks ·{' '}
                    {saved.tasks.filter((item) => item.completed).length}{' '}
                    complete <span>Open plan</span>
                  </button>
                ))
              ) : (
                <p>Your approved itineraries will appear here.</p>
              )}
            </section>
          )}
          <p className="notice" role="status">
            {notice}{' '}
          </p>
          {notice && (
            <Playback
              text={notice}
              language="en-IN"
              cloud={sarvam}
              disabled={voice.active}
            />
          )}
        </main>
        {section === 'Home' && (
          <aside className="itinerary overview" aria-labelledby="today-title">
            <h2 id="today-title">Today in {city}</h2>
            <p>
              {plan.tasks.filter((task) => task.completed).length} of{' '}
              {plan.tasks.length} tasks complete{dirty ? ' · Draft' : ''}
            </p>
            {plan.tasks.length > 0 && (
              <progress
                aria-label="Today's progress"
                value={plan.tasks.filter((task) => task.completed).length}
                max={plan.tasks.length}
              />
            )}
            <div className="next-task">
              <h3>Next stop</h3>
              <p>
                {next?.label ??
                  (plan.tasks.length
                    ? 'All tasks complete'
                    : 'No stops planned. Add an errand to get started.')}
              </p>
              {next?.destination && !dirty && (
                <div className="task-tools trip-actions">
                  <button
                    type="button"
                    className="button secondary"
                    onClick={navigate}
                  >
                    Open directions
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={talkToDriver}
                  >
                    Talk to driver
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="button primary"
              onClick={() => changeSection('Plan')}
            >
              Open Plan
            </button>
            <h3>Recent approved plans</h3>
            {plans.length ? (
              <ul className="recent-plans">
                {plans.slice(0, 3).map((saved) => (
                  <li key={saved.id}>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => openSavedPlan(saved)}
                    >
                      {saved.tasks[0]?.label ?? 'Approved itinerary'}
                    </button>
                    <small>
                      {saved.tasks.length}{' '}
                      {saved.tasks.length === 1 ? 'task' : 'tasks'}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Approved itineraries appear in Saved.</p>
            )}
          </aside>
        )}
        {section === 'Plan' && (
          <aside className="itinerary" aria-labelledby="itinerary-title">
            <div className="panel-heading">
              <Icon name="calendar" size={30} />
              <div>
                <h2 id="itinerary-title">Today’s itinerary</h2>
                <p>
                  {plan.tasks.find((item) => item.near)?.near || city} ·{' '}
                  {new Intl.DateTimeFormat('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    timeZone: 'Asia/Kolkata',
                  }).format(new Date())}
                </p>
              </div>
            </div>
            <div className="task-list">
              {plan.tasks.length === 0 && (
                <div className="empty-plan">
                  <Icon name="plan" size={25} />
                  <div>
                    <h3>No tasks yet</h3>
                    <p>Add your first stop below.</p>
                  </div>
                </div>
              )}
              {plan.tasks.map((item, index) => (
                <TaskEditor
                  key={item.id}
                  item={item}
                  index={index}
                  tasks={plan.tasks}
                  city={city}
                  showOptions={dirty}
                  complete={() => complete(item.id)}
                  edit={(changes) => editStop(item, changes)}
                  move={(by) => {
                    const tasks = plan.tasks.slice()
                    tasks.splice(index, 1)
                    tasks.splice(index + by, 0, item)
                    updatePlan({ ...plan, tasks })
                  }}
                  remove={() =>
                    updatePlan({
                      ...plan,
                      tasks: plan.tasks
                        .filter((t) => t.id !== item.id)
                        .map((t) => ({
                          ...t,
                          after: t.after?.filter((id) => id !== item.id),
                        })),
                    })
                  }
                />
              ))}
            </div>
            <form
              className="add-task"
              onSubmit={(event) => {
                event.preventDefault()
                if (!task.trim()) return
                updatePlan({
                  ...plan,
                  tasks: [
                    ...plan.tasks,
                    {
                      id: crypto.randomUUID(),
                      label: task.trim(),
                      completed: false,
                    },
                  ],
                })
                setTask('')
              }}
            >
              <label htmlFor="new-task">Add a task</label>
              <input
                id="new-task"
                maxLength={200}
                placeholder="What do you need to do?"
                value={task}
                onChange={(event) => setTask(event.target.value)}
              />
              <button
                type="submit"
                className="button secondary"
                disabled={!task.trim() || plan.tasks.length >= 40}
              >
                <Icon name="plus" size={18} />
                Add task
              </button>
            </form>
            <button
              type="button"
              className="button primary"
              disabled={
                !dirty ||
                plan.tasks.some(
                  (item) =>
                    !item.label.trim() ||
                    !!item.needs_time ||
                    (!item.local && !item.destination?.trim()),
                )
              }
              onClick={() =>
                !plan.tasks.length
                  ? persist(plan, 'Empty itinerary cleared.')
                  : preview
                    ? persist(
                        plan,
                        'Itinerary approved. Next: ' +
                          (next?.label ?? 'All tasks complete.'),
                      )
                    : void run(reviewPlan)
              }
            >
              {dirty && !plan.tasks.length
                ? 'Confirm empty itinerary'
                : preview
                  ? 'Approve & save itinerary'
                  : 'Review itinerary'}
            </button>
            {preview?.map((msg) => (
              <p className="plan-warning" key={msg}>
                {msg}
              </p>
            ))}
            <div className="next-task">
              <Icon name="navigate" size={20} />
              <small>NEXT PENDING TASK</small>
              <p>
                {next?.label ||
                  (plan.tasks.length
                    ? 'All tasks complete'
                    : 'Waiting for a task')}
              </p>
              <button
                type="button"
                className="button secondary"
                disabled={!next?.destination || dirty}
                onClick={navigate}
              >
                <Icon name="navigate" size={19} />
                Open directions
              </button>
              <small>Confirm your destination in Maps.</small>
              {next?.destination && !dirty && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={talkToDriver}
                >
                  Talk to driver
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
