import { Waveform } from './components/Waveform'
import { inputLanguages } from './voice/provider'
import { useState } from 'react'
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
  }
  function approve() {
    try {
      saveApprovedPlan(plan)
      setPlans(loadApprovedPlans())
      setDirty(false)
      setNotice('Itinerary approved and saved on this device.')
    } catch {
      setNotice(
        'Your browser could not save this plan. Keep this page open and try again.',
      )
    }
  }
  function navigate() {
    if (!next) return
    window.open(
      'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent(next.label + ', ' + city),
      '_blank',
      'noopener,noreferrer',
    )
    setNotice(
      'Maps opened a search for your task. Confirm the destination there.',
    )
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
            href="#"
            onClick={() => changeSection('Home')}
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
      <div className="layout">
        <aside className="sidebar">
          <nav aria-label="Main navigation">
            {sections.map((item) => (
              <button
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
          {['Home', 'Plan', 'Talk'].includes(section) && (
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
                      <button className="cancel" onClick={voice.cancel}>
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
                    if (!transcript.trim()) return
                    setTask(transcript.trim())
                    document.getElementById('new-task')?.focus()
                    setNotice(
                      'Review the task before adding it to your itinerary.',
                    )
                  }}
                >
                  <label htmlFor="transcript">Your transcript</label>
                  <textarea
                    id="transcript"
                    rows={2}
                    readOnly={voice.active}
                    value={transcript}
                    onChange={(event) => setTranscript(event.target.value)}
                    placeholder="Speak or type an errand…"
                  />
                  <div className="input-footer">
                    <small>Edit before adding to your day.</small>
                    <button
                      className="text-button"
                      disabled={voice.active || !transcript.trim()}
                    >
                      Use as task ↗
                    </button>
                  </div>
                </form>
              </section>
              <section className="quick-section">
                <h2>Quick actions</h2>
                <div className="quick-grid">
                  {quickActions.map((action) =>
                    action.section === 'Plan' ? (
                      <button
                        className="quick-card"
                        key={action.title}
                        onClick={() =>
                          document.getElementById('new-task')?.focus()
                        }
                      >
                        <Icon name={action.icon} />
                        <span>{action.title}</span>
                        <small>Open planner ↗</small>
                      </button>
                    ) : (
                      <div className="quick-card planned" key={action.title}>
                        <Icon name={action.icon} />
                        <span>{action.title}</span>
                        <small>Planned</small>
                      </div>
                    ),
                  )}
                </div>
              </section>
            </>
          )}
          {section === 'Discover' && (
            <section className="content-card">
              <Icon name="discover" size={32} />
              <h2>Place discovery</h2>
              <p>
                Place search and city discovery are coming soon. You can add a
                place you already know to your itinerary.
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
            <section className="content-card">
              <h2>Your preferences</h2>
              <p>Choose your city and language in the header.</p>
              <p id="language-note">
                English and Hindi speech input are available in supporting
                browsers. More languages and translation are coming later.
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
              {plans.length ? (
                plans.map((saved) => (
                  <button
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
              <div
                className={'task-card ' + (item.completed ? 'completed' : '')}
                key={item.id}
              >
                <input
                  type="checkbox"
                  checked={item.completed}
                  aria-label={'Complete task ' + (index + 1)}
                  onChange={(event) =>
                    updatePlan({
                      ...plan,
                      tasks: plan.tasks.map((existing) =>
                        existing.id === item.id
                          ? { ...existing, completed: event.target.checked }
                          : existing,
                      ),
                    })
                  }
                />
                <div>
                  <label className="sr-only" htmlFor={item.id}>
                    Task {index + 1}
                  </label>
                  <input
                    id={item.id}
                    className="task-label"
                    value={item.label}
                    maxLength={200}
                    onChange={(event) =>
                      updatePlan({
                        ...plan,
                        tasks: plan.tasks.map((existing) =>
                          existing.id === item.id
                            ? { ...existing, label: event.target.value }
                            : existing,
                        ),
                      })
                    }
                  />
                  <small>{item.completed ? 'Completed' : 'Pending'}</small>
                </div>
                <button
                  className="remove-task"
                  aria-label={'Remove task ' + (index + 1)}
                  onClick={() =>
                    updatePlan({
                      ...plan,
                      tasks: plan.tasks.filter(
                        (existing) => existing.id !== item.id,
                      ),
                    })
                  }
                >
                  ×
                </button>
              </div>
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
            <button className="button secondary" disabled={!task.trim()}>
              <Icon name="plus" size={18} />
              Add task
            </button>
          </form>
          <button
            className="button primary"
            disabled={
              !dirty ||
              !plan.tasks.length ||
              plan.tasks.some((item) => !item.label.trim())
            }
            onClick={approve}
          >
            Approve & save itinerary
          </button>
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
              className="button secondary"
              disabled={!next || dirty}
              onClick={navigate}
            >
              <Icon name="navigate" size={19} />
              Search in Maps
            </button>
            <small>Confirm your destination in Maps.</small>
          </div>
        </aside>
      </div>
    </div>
  )
}

