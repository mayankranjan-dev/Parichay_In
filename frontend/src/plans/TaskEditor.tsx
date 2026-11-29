import type { ApprovedTask } from './approvedPlanStorage'
import { PlaceOptions } from './PlaceOptions'
interface Props {
  item: ApprovedTask
  index: number
  tasks: ApprovedTask[]
  edit: (changes: Partial<ApprovedTask>) => void
  move: (by: number) => void
  remove: () => void
  complete: () => void
  city: string
  showOptions: boolean
}
export function TaskEditor({
  item,
  index,
  tasks,
  edit,
  move,
  remove,
  complete,
  city,
  showOptions,
}: Props) {
  return (
    <article className="task-editor">
      <div className="task-card">
        <input
          type="checkbox"
          checked={item.completed}
          onChange={complete}
          aria-label={'Complete task ' + (index + 1)}
        />
        <div>
          <input
            className="task-label"
            aria-label={'Task ' + (index + 1)}
            value={item.label}
            maxLength={500}
            onChange={(e) => edit({ label: e.target.value })}
          />
          <small>
            {item.completed ? 'Completed' : 'Pending'}{' '}
            {item.appointment && ' · ' + item.appointment}
            {item.destination && ' · ' + item.destination}
          </small>
        </div>
        <button
          type="button"
          className="remove-task"
          aria-label={'Remove task ' + (index + 1)}
          onClick={remove}
        >
          ×
        </button>
      </div>
      {showOptions && item.category && !item.local && !item.completed && (
        <PlaceOptions item={item} tasks={tasks} city={city} onSelect={edit} />
      )}
      <details open={!item.completed && !item.category}>
        <summary>{item.category ? 'Edit stop or enter a place' : 'Stop details & order'}</summary>
        <label>
          Destination{' '}
          <input
            value={item.destination ?? ''}
            maxLength={300}
            disabled={item.local}
            placeholder="Which place or address?"
            onChange={(e) => edit({ destination: e.target.value, point: null })}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!item.local}
            onChange={(e) => edit({ local: e.target.checked, destination: '', point: null })}
          />{' '}
          No travel needed
        </label>
        <label>
          {item.needs_time ? 'What time is the appointment?' : 'Appointment time (optional)'}
          <input
            type="time"
            value={item.appointment ?? ''}
            onChange={(e) => edit({ appointment: e.target.value, needs_time: false })}
          />
        </label>
        {item.needs_time && <button type="button" className="text-button" onClick={()=>edit({needs_time:false})}>Use flexible time</button>}
        <label>
          Requirements
          <input
            value={item.requirement ?? ''}
            maxLength={300}
            onChange={(e) => edit({ requirement: e.target.value })}
          />
        </label>
        {tasks.length > 1 && (
          <fieldset>
            <legend>Must follow</legend>
            {tasks
              .filter((t) => t.id !== item.id)
              .map((t) => (
                <label key={t.id}>
                  <input
                    type="checkbox"
                    checked={item.after?.includes(t.id) ?? false}
                    onChange={(e) =>
                      edit({
                        after: e.target.checked
                          ? [...(item.after ?? []), t.id]
                          : (item.after ?? []).filter((id) => id !== t.id),
                      })
                    }
                  />{' '}
                  {t.label}
                </label>
              ))}
          </fieldset>
        )}
        <div className="task-tools">
          <button type="button" disabled={index === 0} onClick={() => move(-1)}>
            Move up
          </button>
          <button
            type="button"
            disabled={index === tasks.length - 1}
            onClick={() => move(1)}
          >
            Move down
          </button>
        </div>
      </details>
    </article>
  )
}
