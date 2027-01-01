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

  return (
    <main className="min-h-screen bg-white p-6 text-black">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-4 border-orange-500 pb-3">
          <img src={logo} alt="CAIR, Centre for Artificial Intelligence & Robotics" className="h-28 w-auto max-w-full object-contain" />
          <h1 className="text-3xl font-bold text-black">To-do</h1>
        </header>

        {error && <p className="mb-3 text-red-600">Could not load tasks: {error}</p>}

        <ul className="space-y-3">
          {tasks.map((task) => {
            const left = task.deadline - now
            const overdue = left < 0

            return (
              <li
                key={task.id}
                className={`flex items-center justify-between gap-4 rounded-xl border p-5 ${
                  overdue ? 'border-red-600 bg-white' : 'border-orange-300 bg-white'
                }`}
              >
                <div>
                  <h2 className="text-xl font-semibold">{task.title}</h2>
                  <p className="text-sm text-black/60">
                    Due {new Date(task.deadline).toLocaleString()}
                  </p>
                </div>
                <p
                  className={`text-right text-2xl font-bold tabular-nums ${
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
      </div>
    </main>
  )
}