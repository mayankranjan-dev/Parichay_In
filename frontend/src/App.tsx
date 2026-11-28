import { Translation } from './components/Translation'
import { Routines } from './plans/Routines'
import { api, post, maps, type Review } from './plans/api'
import { TaskEditor } from './plans/TaskEditor'
import { Waveform } from './components/Waveform'
import { inputLanguages } from './voice/provider'
import { useEffect, useState } from 'react'
import { Icon } from './components/Icon'
import { Skyline } from './components/Skyline'
import { useVoice } from './voice/useVoice'
import {
  loadApprovedPlans,
  saveApprovedPlan,
  type ApprovedPlan,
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

export function App() {
  const [section, setSection] = useState('Home')
  const [city, setCity] = useState('New Delhi')
  const [transcript, setTranscript] = useState('')
  const [notice, setNotice] = useState('')
  const [plans, setPlans] = useState<ApprovedPlan[]>(() => {
    try {
      return loadApprovedPlans()
    } catch {
      return []
    }
  })
  const [plan, setPlan] = useState<ApprovedPlan>(
    () => plans[0] ?? { id: crypto.randomUUID(), tasks: [] },
  )
  const [dirty, setDirty] = useState(false)
  const [task, setTask] = useState('')
  const [language, setLanguage] = useState(inputLanguages[0].code)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string[] | null>(null)
  const [nearby, setNearby] = useState('')
  const [provider, setProvider] = useState(false)
  const [useAI, setUseAI] = useState(false)
  useEffect(() => {
    api<{ language_provider: boolean }>('capabilities')
      .then((data) => setProvider(data.language_provider))
      .catch(() => {})
  }, [])
  const voice = useVoice(transcript, setTranscript, language)
  const voiceLabels = {
    idle: 'Start listening',
    starting: 'Connecting…',
    listening: 'Finish listening',
    processing: 'Finishing…',
    success: 'Speak again',
    error: 'Retry voice input',
  }
  function changeSection(value: string) {
    if (voice.active) voice.cancel()
    setSection(value)
    setNotice('')
  }
  const next = plan.tasks.find((item) => !item.completed)
  function updatePlan(updated: ApprovedPlan) {
    setPlan(updated)
    setDirty(true)
    setPreview(null)
  }
  function persist(updated: ApprovedPlan, message: string) {
    try {
      saveApprovedPlan(updated)
      setPlans(loadApprovedPlans())
      setPlan(updated)
      setDirty(false)
      setPreview(null)
      setNotice(message)
    } catch {
      setNotice('Saving failed. Keep this tab open and retry.')
    }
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
      if (matches.length === 1) complete(matches[0].id)
      else
        setNotice(
          'Which task did you complete? Use its checkbox, or say “complete” and its title.',
        )
      return
    }
    if (plan.tasks.length + review.tasks.length > 40)
      throw new Error('A plan can contain up to 40 tasks.')
    updatePlan({ ...plan, tasks: [...plan.tasks, ...review.tasks] })
    setNotice(
      'Review each stop, confirm its destination or choose No travel needed.',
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
    if (next?.destination && !dirty)
      window.open(maps(next.destination), '_blank', 'noopener,noreferrer')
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
                {inputLanguages.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="profile icon-button"
              aria-label="Profile settings"
              onClick={() => changeSection('Settings')}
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
      <div className="layout" inert={busy}>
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
            <h1>{section === 'Home' ? 'Namaste!' : section}</h1>
          </div>
          {['Home', 'Plan'].includes(section) && (
            <>
              <section className="voice-section" aria-label="Voice request">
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
                          success: 'Captured',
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
                        voice.state === 'processing' ||
                        voice.state === 'starting'
                      }
                      onClick={
                        voice.state === 'listening' ? voice.stop : voice.start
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
                    {language === 'hi-IN' ? 'हिन्दी' : 'English'} · Browser
                    speech
                  </span>
                </div>
                {voice.error && (
                  <p role="alert" className="error">
                    {voice.error}
                  </p>
                )}
                <form
                  className="transcript"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void run(async () => {
                      receive(
                        await post<Review>('extract', {
                          text: transcript,
                          language,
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
                    readOnly={voice.active}
                    value={transcript}
                    onChange={(event) => setTranscript(event.target.value)}
                    placeholder="Speak or type an errand…"
                  />
                  {provider && (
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
                    <small>Edit before adding to your day.</small>
                    <button
                      type="submit"
                      className="text-button"
                      disabled={voice.active || !transcript.trim()}
                    >
                      Review request
                    </button>
                  </div>
                </form>
                <details className="document-import">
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
                          if (action.section === 'Plan')
                            document.getElementById('new-task')?.focus()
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
                    onClick={() => changeSection('Settings')}
                  >
                    On My Way ↗
                  </button>
                </div>
              </section>
            </>
          )}
          {section === 'Talk' && <Translation available={provider} />}
          {section === 'Discover' && (
            <section className="content-card">
              <Icon name="discover" size={32} />
              <h2>Place discovery</h2>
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
                  href={maps(nearby + ' near ' + city, true)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Search Google Maps
                </a>
              )}
              <p>
                Search Google Maps for places in {city}. Maps provides the
                results.
              </p>
            </section>
          )}
          {section === 'Community' && (
            <section className="content-card">
              <Icon name="community" size={32} />
              <h2>Community is coming later</h2>
              <p>Local connections are a future expansion of PARICHAY In.</p>
            </section>
          )}
          {section === 'Settings' && (
            <Routines
              stops={
                dirty
                  ? []
                  : plan.tasks
                      .filter((t) => !t.completed && t.destination)
                      .flatMap((t) => t.destination ? [t.destination] : [])
              }
            />
          )}
          {section === 'Settings' && (
            <section className="content-card">
              <h2>Your preferences</h2>
              <p>Choose your city and language in the header.</p>
              <p id="language-note">
                English and Hindi speech input are available in supporting
                browsers. Open Talk for translation availability.
              </p>
              <p>
                Approved plans are saved in this browser on this device. Browser
                speech capture may use your browser provider’s speech service.
              </p>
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
                    onClick={() => {
                      if (dirty) {
                        setNotice(
                          'Approve your current changes before opening another plan.',
                        )
                        return
                      }
                      setPlan(saved)
                      setSection('Plan')
                    }}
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
            {notice && window.speechSynthesis && (
              <button
                type="button"
                disabled={voice.active}
                onClick={() => voice.speak(notice)}
              >
                Read aloud
              </button>
            )}
          </p>
        </main>
        <aside className="itinerary" aria-labelledby="itinerary-title">
          <div className="panel-heading">
            <Icon name="calendar" size={30} />
            <div>
              <h2 id="itinerary-title">Today’s itinerary</h2>
              <p>
                {city} ·{' '}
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
                complete={() => complete(item.id)}
                edit={(changes) =>
                  updatePlan({
                    ...plan,
                    tasks: plan.tasks.map((t) =>
                      t.id === item.id ? { ...t, ...changes } : t,
                    ),
                  })
                }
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
              !plan.tasks.length ? persist(plan, 'Empty itinerary cleared.') : preview
                ? persist(
                    plan,
                    'Itinerary approved. Next: ' +
                      (next?.label ?? 'All tasks complete.'),
                  )
                : void run(reviewPlan)
            }
          >
            {dirty && !plan.tasks.length ? 'Confirm empty itinerary' : preview ? 'Approve & save itinerary' : 'Review itinerary'}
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
          </div>
        </aside>
      </div>
    </div>
  )
}
