import type { WorkspaceStorage } from '../account/storage'
import { useState } from 'react'
import { maps } from './api'
const kinds = ['Home', 'College', 'Workplace'] as const
type Kind = (typeof kinds)[number]
const key = 'parichay-in:places:v1'
const journeysKey = 'parichay-in:journeys:v1'
type Journey = {
  id: string
  label: string
  from: string
  to: string
  stops: string[]
}

function readJourneys(storage: WorkspaceStorage): Journey[] {
  try {
    const value = JSON.parse(storage.getItem(journeysKey) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        typeof item.from === 'string' &&
        typeof item.to === 'string' &&
        Array.isArray(item.stops) &&
        item.stops.every((stop: unknown) => typeof stop === 'string'),
    )
  } catch {
    return []
  }
}
export function loadPlaces(storage: WorkspaceStorage): Record<Kind, string> {
  const places = { Home: '', College: '', Workplace: '' }
  try {
    const stored = JSON.parse(storage.getItem(key) ?? '{}')
    for (const kind of kinds)
      if (typeof stored?.[kind] === 'string') places[kind] = stored[kind]
  } catch {
    /* A fresh, empty list is still editable. */
  }
  return places
}
export function Routines({
  stops,
  mode,
  editLocations,
  storage,
}: {
  stops: string[]
  mode: 'journey' | 'locations'
  editLocations: () => void
  storage: WorkspaceStorage
}) {
  const [journeys, setJourneys] = useState(() => readJourneys(storage))
  function updateJourneys(updated: Journey[]) {
    try {
      storage.setItem(journeysKey, JSON.stringify(updated))
      setJourneys(updated)
      setMessage('Saved journeys updated.')
    } catch {
      setMessage('Could not save the journey.')
    }
  }
  const [places, setPlaces] = useState(() => loadPlaces(storage))
  const [saved, setSaved] = useState(places)
  const [from, setFrom] = useState<Kind>('College')
  const [to, setTo] = useState<Kind>('Home')
  const [message, setMessage] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const available = [...new Set(stops)]
  const waypoints = available.filter((stop) => selected.includes(stop))
  return (
    <section className="content-card routine">
      {mode === 'locations' && (
        <>
          <h2>Saved locations</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              try {
                storage.setItem(key, JSON.stringify(places))
                setSaved(places)
                setMessage('Locations saved in this workspace.')
              } catch {
                setMessage('Your browser could not save these locations.')
              }
            }}
          >
            {kinds.map((kind) => (
              <label key={kind}>
                {kind}
                <input
                  value={places[kind]}
                  maxLength={300}
                  placeholder="Place or full address"
                  onChange={(e) =>
                    setPlaces({ ...places, [kind]: e.target.value })
                  }
                />
              </label>
            ))}
            <button type="submit" className="button primary">
              Save locations
            </button>
          </form>
          <p role="status">{message}</p>
          {saved.Home.trim() && (
            <a
              className="text-button"
              href={maps(saved.Home)}
              target="_blank"
              rel="noreferrer"
            >
              Directions home ↗
            </a>
          )}
        </>
      )}
      {mode === 'journey' && (
        <>
          <h2 id="on-my-way">On My Way</h2>
          <h3>Saved locations</h3>
          <dl>
            {kinds.map((kind) => (
              <div key={kind}>
                <dt>{kind}</dt>
                <dd>{saved[kind] || 'Not set'}</dd>
              </div>
            ))}
          </dl>
          <button type="button" onClick={editLocations} className="text-button">
            Edit saved locations
          </button>
          <p>
            Choose a familiar journey and up to three approved stops, in
            itinerary order.
          </p>
          <div className="task-tools">
            {(['From', 'To'] as const).map((label) => (
              <label key={label}>
                {label}
                <select
                  value={label === 'From' ? from : to}
                  onChange={(e) =>
                    (label === 'From' ? setFrom : setTo)(e.target.value as Kind)
                  }
                >
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {available.map((stop) => (
            <label key={stop}>
              <input
                type="checkbox"
                checked={selected.includes(stop)}
                disabled={!selected.includes(stop) && waypoints.length >= 3}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...waypoints, stop]
                      : waypoints.filter((s) => s !== stop),
                  )
                }
              />{' '}
              {stop}
            </label>
          ))}
          {saved[from].trim() && saved[to].trim() && from !== to ? (
            <div className="task-tools">
              <a
                className="button secondary"
                href={maps(saved[to], false, saved[from], waypoints)}
                target="_blank"
                rel="noreferrer"
              >
                Open journey in Maps ↗
              </a>
              <button
                type="button"
                disabled={journeys.length >= 20}
                onClick={() =>
                  updateJourneys([
                    ...journeys,
                    {
                      id: crypto.randomUUID(),
                      label: from + ' to ' + to,
                      from: saved[from],
                      to: saved[to],
                      stops: waypoints,
                    },
                  ])
                }
              >
                Save routine
              </button>
            </div>
          ) : (
            <p>
              Save two distinct locations and choose your start and destination.
            </p>
          )}
          <h3>Saved routines</h3>
          {journeys.length === 0 && <p>Save a journey to use it again.</p>}
          <ul>
            {journeys.map((journey) => (
              <li key={journey.id} className="task-tools">
                <a
                  className="text-button"
                  href={maps(journey.to, false, journey.from, journey.stops)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {journey.label} in Maps
                </a>
                <button
                  type="button"
                  aria-label={'Remove routine ' + journey.label}
                  onClick={() =>
                    updateJourneys(
                      journeys.filter((item) => item.id !== journey.id),
                    )
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <p role="status">{message}</p>
        </>
      )}
    </section>
  )
}
