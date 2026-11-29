import { useEffect, useState } from 'react'
import { maps, post } from './api'
import type { ApprovedTask } from './approvedPlanStorage'

type Place = {
  name: string
  area: string
  point: NonNullable<ApprovedTask['point']>
  meters: number
}
type Nearby = {
  anchor: string
  distance: 'walking' | 'straight-line'
  places: Place[]
}
const labels: Record<string, string> = {
  bank: 'Banks',
  cafe: 'Cafés',
  atm: 'ATMs',
  pharmacy: 'Pharmacies',
  restaurant: 'Restaurants',
  grocery: 'Grocery stores',
  hospital: 'Hospitals',
}

export function PlaceOptions({
  item,
  tasks,
  city,
  onSelect,
}: {
  item: ApprovedTask
  tasks: ApprovedTask[]
  city: string
  onSelect: (changes: Partial<ApprovedTask>) => void
}) {
  const category = item.category || ''
  const previous = tasks
    .filter((task) => item.after?.includes(task.id) && !task.local)
    .at(-1)
  const walking = item.travel === 'walking'
  const [manualAnchor, setManualAnchor] = useState('')
  const [enteredAnchor, setEnteredAnchor] = useState('')
  const anchor =
    manualAnchor ||
    item.near ||
    previous?.destination ||
    (!walking && !previous ? city : '') ||
    ''
  const point = manualAnchor || item.near ? null : previous?.point
  const lat = point?.lat
  const lon = point?.lon
  const [attempt, setAttempt] = useState(0)
  const searchKey = JSON.stringify([category, anchor, walking, lat, lon, attempt])
  const [result, setResult] = useState<{
    key: string
    data?: Nearby
    error?: string
  } | null>(null)
  const status = result?.key === searchKey ? result : null
  useEffect(() => {
    if (!anchor || !category) return
    const controller = new AbortController()
    // Defer the request until the task and its predecessor have settled.
    const timer = window.setTimeout(() => {
      void post<Nearby>(
        'places/nearby',
        {
          category,
          anchor,
          walking,
          origin: lat != null && lon != null ? { lat, lon } : null,
        },
        controller.signal,
      )
        .then((data) => setResult({ key: searchKey, data }))
        .catch((error) => {
          if (!controller.signal.aborted)
            setResult({
              key: searchKey,
              error: error.message || 'Place search is unavailable.',
            })
        })
    }, 120)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [category, anchor, walking, lat, lon, searchKey])

  const heading = labels[category]
  if (!heading) return null
  return (
    <section className="place-options" aria-label={heading + ' near this stop'}>
      <h3>
        {heading}
        {anchor ? ' near ' + (status?.data?.anchor || anchor) : ''}
      </h3>
      <p role="status">
        {anchor
          ? status?.error ||
            (status?.data
              ? status.data.places.length
                ? walking
                  ? 'Sorted by walking-route distance.'
                  : 'Sorted by straight-line distance.'
                : walking
                  ? 'No mapped options found within a 1.5 km walking route.'
                  : 'No mapped matches found nearby.'
              : 'Looking up nearby options…')
          : previous
            ? `Choose a destination for “${previous.label}” first.`
            : 'Enter a starting place to check walking routes.'}
      </p>
      {status?.data?.places.map((place) => {
        const destination = [place.name, place.area]
          .filter(Boolean)
          .join(', ')
          .slice(0, 300)
        const selected =
          item.destination === destination &&
          item.point?.lat === place.point.lat &&
          item.point?.lon === place.point.lon
        const distance =
          place.meters < 1000
            ? `${place.meters} m`
            : `${(place.meters / 1000).toFixed(1)} km`
        return (
          <button
            type="button"
            className="place-choice"
            key={`${place.point.lat},${place.point.lon}`}
            aria-pressed={selected}
            onClick={() =>
              onSelect({
                destination,
                point: place.point,
                ...(manualAnchor ? { near: manualAnchor } : {}),
              })
            }
          >
            <span>
              <strong>{place.name}</strong>
              <small>{place.area}</small>
            </span>
            <span>
              <strong>{distance}</strong>
              <small>
                {selected ? 'Selected' : walking ? 'on foot' : 'straight line'}
              </small>
            </span>
          </button>
        )
      })}
      <div className="place-actions">
        {anchor && (
          <a
            className="text-button"
            href={maps(`${heading} near ${anchor}`, true)}
            target="_blank"
            rel="noreferrer"
          >
            More options in Google Maps
          </a>
        )}
        {status?.error && (
          <button
            className="text-button"
            type="button"
            onClick={() => setAttempt((count) => count + 1)}
          >
            Retry place search
          </button>
        )}
      </div>
      {(!previous || !!anchor) && (
        <details className="place-anchor">
          <summary>
            {anchor ? 'Change starting point' : 'Add a starting point'}
          </summary>
          <label>
            Starting place
            <input
              value={enteredAnchor}
              maxLength={300}
              onChange={(event) => setEnteredAnchor(event.target.value)}
              placeholder="Place and city"
            />
          </label>
          <button
            className="text-button"
            type="button"
            disabled={!enteredAnchor.trim()}
            onClick={() => setManualAnchor(enteredAnchor.trim())}
          >
            Search from here
          </button>
        </details>
      )}
      {status?.data && (
        <small className="place-attribution">
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors
          </a>
          {walking && (
            <>
              {' '}
              ·{' '}
              <a
                href="https://www.openstreetmap.org/fixthemap"
                target="_blank"
                rel="noreferrer"
              >
                Fix the map
              </a>
            </>
          )}
        </small>
      )}
    </section>
  )
}
