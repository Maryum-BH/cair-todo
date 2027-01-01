import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import logo from './assets/cair-logo.png'

function formatTime(ms) {
  const total = Math.floor(Math.abs(ms) / 1000)
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60

  const pad = (n) => String(n).padStart(2, '0')
  const days = d > 0 ? `${d}d ` : ''

  return `${days}${pad(h)}h ${pad(m)}m ${pad(s)}s`
}

export default function App() {
  const [now, setNow] = useState(Date.now())

  const [taskList, setTaskList] = useState([])
  const [error, setError] = useState('')

  // Load tasks, and reload whenever they change
  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .is('completed_at', null)

      if (error) return setError(error.message)
      setError('')
      setTaskList(data.map((t) => ({ ...t, deadline: Date.parse(t.deadline) })))
    }

    load()
    const channel = supabase
      .channel('tasks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, load)
      .subscribe((status) => status === 'SUBSCRIBED' && load())
    const backup = setInterval(load, 60000)

    return () => {
      clearInterval(backup)
      supabase.removeChannel(channel)
    }
  }, [])

  // Update the current time every second
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Earliest deadline first, so overdue tasks are at the top
  const tasks = [...taskList].sort((a, b) => a.deadline - b.deadline)

  const sections = [
    { key: 'UMRT', label: 'UMRT — UIU Mars Rover Team', items: tasks.filter((t) => t.team === 'UMRT') },
    { key: 'URRT', label: 'URRT — UIU Rescue Rover Team', items: tasks.filter((t) => t.team === 'URRT') },
  ]
  const unassigned = tasks.filter((t) => t.team !== 'UMRT' && t.team !== 'URRT')
  if (unassigned.length > 0) {
    sections.push({ key: 'other', label: 'General', items: unassigned })
  }

  return (
    <main className="min-h-screen bg-white p-6 text-black">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-4 border-orange-500 pb-3">
          <img src={logo} alt="CAIR, Centre for Artificial Intelligence & Robotics" className="h-28 w-auto max-w-full object-contain" />
          <h1 className="text-3xl font-bold text-black">To-do</h1>
        </header>

        {error && <p className="mb-3 text-red-600">Could not load tasks: {error}</p>}

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {sections.map((section) => (
            <section
              key={section.key}
              className={section.key === 'other' ? 'md:col-span-2' : ''}
            >
              <h2 className="mb-3 border-b-2 border-orange-500 pb-1 text-xl font-bold">
                {section.label}
              </h2>
              {section.items.length === 0 ? (
                <p className="text-sm text-black/50">No active tasks.</p>
              ) : (
                <ul className="space-y-3">
                  {section.items.map((task) => {
                    const left = task.deadline - now
                    const overdue = left < 0

                    return (
                      <li
                        key={task.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-5 ${
                          overdue ? 'border-red-600 bg-white' : 'border-orange-300 bg-white'
                        }`}
                      >
                        <div>
                          <h3 className="text-lg font-semibold">{task.title}</h3>
                          {task.assigned_to && (
                            <p className="text-sm font-medium text-black/80">
                              Assigned to {task.assigned_to}
                            </p>
                          )}
                          <p className="text-sm text-black/60">
                            Due {new Date(task.deadline).toLocaleString()}
                          </p>
                        </div>
                        <p
                          className={`text-right text-xl font-bold tabular-nums ${
                            overdue ? 'text-red-600' : 'text-green-700'
                          }`}
                        >
                          {overdue ? '-' : ''}
                          {formatTime(left)}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}