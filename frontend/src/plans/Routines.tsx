import { useState } from 'react'
import { maps } from './api'
const kinds = ['Home', 'College', 'Workplace'] as const
type Kind = (typeof kinds)[number]
const key = 'parichay-in:places:v1'
function load(): Record<Kind, string> {
  const places = { Home: '', College: '', Workplace: '' }
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}')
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
}: {
  stops: string[]
  mode: 'journey' | 'locations'
  editLocations: () => void
}) {
  const [places, setPlaces] = useState(load)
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
                localStorage.setItem(key, JSON.stringify(places))
                setSaved(places)
                setMessage('Locations saved on this device.')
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
            <a
              className="button secondary"
              href={maps(saved[to], false, saved[from], waypoints)}
              target="_blank"
              rel="noreferrer"
            >
              Open journey in Maps ↗
            </a>
          ) : (
            <p>
              Save two distinct locations and choose your start and destination.
            </p>
          )}
        </>
      )}
    </section>
  )
}
