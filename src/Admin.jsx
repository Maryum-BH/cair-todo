import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

const input = 'w-full rounded-lg border border-black/30 px-3 py-2'
const primary = 'rounded-lg bg-orange-500 px-4 py-2 font-semibold text-black'
const plain = 'rounded-lg border border-black/30 px-3 py-1'

// Turns a timestamp into the format a date-time input needs (local time)
function toInput(value) {
  const d = new Date(value)
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const show = (value) => new Date(value).toLocaleString()

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1)
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const PERIODS = ['AM', 'PM']
const WHEEL_ITEM_H = 36

function parseTimeParts(hhmm) {
  const [hRaw, mRaw] = (hhmm || '23:59').split(':').map(Number)
  const h24 = Number.isFinite(hRaw) ? hRaw : 23
  const m = Number.isFinite(mRaw) ? mRaw : 59
  return {
    hour: h24 % 12 || 12,
    minute: String(m).padStart(2, '0'),
    period: h24 >= 12 ? 'PM' : 'AM',
  }
}

function buildTimeString(hour12, minuteStr, period) {
  let h24 = hour12 % 12
  if (period === 'PM') h24 += 12
  return `${String(h24).padStart(2, '0')}:${minuteStr}`
}

function formatTimeLabel(hhmm) {
  const { hour, minute, period } = parseTimeParts(hhmm)
  return `${hour}:${minute} ${period}`
}

function WheelColumn({ items, value, onChange, ariaLabel }) {
  const ref = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const idx = items.indexOf(value)
    if (idx >= 0) {
      const target = idx * WHEEL_ITEM_H
      if (Math.abs(el.scrollTop - target) > 2) {
        el.scrollTop = target
      }
    }
  }, [items, value])

  function handleScroll() {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      const el = ref.current
      if (!el) return
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / WHEEL_ITEM_H)))
      if (items[idx] !== value) onChange(items[idx])
    }, 60)
  }

  return (
    <div
      ref={ref}
      aria-label={ariaLabel}
      onScroll={handleScroll}
      className="no-scrollbar h-[180px] flex-1 snap-y snap-mandatory overflow-y-auto scroll-smooth"
      style={{ paddingTop: WHEEL_ITEM_H * 2, paddingBottom: WHEEL_ITEM_H * 2 }}
    >
      {items.map((item) => {
        const selected = item === value
        return (
          <button
            key={item}
            type="button"
            onClick={() => {
              const idx = items.indexOf(item)
              ref.current?.scrollTo({ top: idx * WHEEL_ITEM_H, behavior: 'smooth' })
              onChange(item)
            }}
            className={`flex h-9 w-full snap-center items-center justify-center text-lg tabular-nums transition-all ${
              selected ? 'font-semibold text-black scale-105' : 'text-black/35'
            }`}
          >
            {item}
          </button>
        )
      })}
    </div>
  )
}

function TimeWheel({ value, onChange }) {
  const { hour, minute, period } = parseTimeParts(value)

  return (
    <div className="relative overflow-hidden rounded-xl border border-black/10 bg-black/[0.02]">
      {/* Center selection highlight bar */}
      <div className="pointer-events-none absolute inset-x-2 top-1/2 h-9 -translate-y-1/2 rounded-lg border border-orange-300 bg-orange-100/60" />
      {/* Top & bottom fade masks */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-14 bg-gradient-to-b from-white to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-gradient-to-t from-white to-transparent" />

      <div className="relative z-0 flex items-center px-2">
        <WheelColumn
          items={HOURS_12}
          value={hour}
          ariaLabel="Hour"
          onChange={(h) => onChange(buildTimeString(h, minute, period))}
        />
        <span className="pb-0.5 text-lg font-semibold text-black/40">:</span>
        <WheelColumn
          items={MINUTES_60}
          value={minute}
          ariaLabel="Minute"
          onChange={(m) => onChange(buildTimeString(hour, m, period))}
        />
        <WheelColumn
          items={PERIODS}
          value={period}
          ariaLabel="AM or PM"
          onChange={(p) => onChange(buildTimeString(hour, minute, p))}
        />
      </div>
    </div>
  )
}

const timePresets = [
  { label: '9:00 AM', value: '09:00' },
  { label: '12:00 PM', value: '12:00' },
  { label: '5:00 PM', value: '17:00' },
  { label: '11:59 PM', value: '23:59' },
]

async function findEmail(name) {
  if (name.includes('@')) return name.trim()
  const { data } = await supabase.rpc('email_for_username', { name })
  return data
}

function Page({ children }) {
  return (
    <main className="min-h-screen bg-white p-6 text-black">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="border-b-4 border-orange-500 pb-2 text-2xl font-bold">CAIR To-do admin</h1>
        {children}
      </div>
    </main>
  )
}

function Login() {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  async function login(e) {
    e.preventDefault()
    const email = await findEmail(name)
    const { error } = await supabase.auth.signInWithPassword({ email: email || '', password })
    if (error) {
      setMessage(
        error.message === 'Invalid login credentials'
          ? 'Wrong username, email or password.'
          : error.message,
      )
    }
  }

  async function reset() {
    const email = await findEmail(name)
    if (!email) return setMessage('Type your username or email first.')
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/admin`,
    })
    setMessage(error ? error.message : 'Check your email for the reset link.')
  }

  return (
    <Page>
      <form onSubmit={login} className="space-y-3">
        <input className={input} placeholder="Username or email" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className={input} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className={primary}>Log in</button>
        <button type="button" className="ml-4 underline" onClick={reset}>Forgot password?</button>
        {message && <p>{message}</p>}
      </form>
    </Page>
  )
}

function NewPassword({ onDone }) {
  const [message, setMessage] = useState('')

  async function save(e) {
    e.preventDefault()
    const password = new FormData(e.target).get('password')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setMessage(error.message)
    else onDone()
  }

  return (
    <Page>
      <form onSubmit={save} className="space-y-3">
        <input className={input} name="password" type="password" minLength={8} placeholder="New password" required />
        <button className={primary}>Save password</button>
        {message && <p className="text-red-600">{message}</p>}
      </form>
    </Page>
  )
}

function Manager() {
  const [tasks, setTasks] = useState([])
  const [editing, setEditing] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deadlineDate, setDeadlineDate] = useState('')
  const [deadlineTime, setDeadlineTime] = useState('23:59')
  const [message, setMessage] = useState('')

  function startEdit(task) {
    setEditing(task)
    setFormOpen(true)
    const local = toInput(task.deadline)
    setDeadlineDate(local.slice(0, 10))
    setDeadlineTime(local.slice(11, 16))
  }

  function resetFormState() {
    setEditing(null)
    setFormOpen(false)
    setDeadlineDate('')
    setDeadlineTime('23:59')
  }

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('tasks')
      .select('*, deadline_changes(*)')
      .order('deadline')
    if (error) setMessage(error.message)
    else setTasks(data)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Runs a database change, then reloads the list
  async function run(query) {
    const { error } = await query
    setMessage(error ? error.message : '')
    await load()
    return !error
  }

  const update = (id, values) => run(supabase.from('tasks').update(values).eq('id', id))

  async function save(e) {
    e.preventDefault()
    const form = e.target
    const f = new FormData(form)
    const values = {
      title: f.get('title'),
      description: f.get('description'),
      assigned_to: f.get('assigned_to').trim() || null,
      team: f.get('team') || null,
    }
    const deadline = `${deadlineDate}T${deadlineTime}`
    // Only change the deadline if the admin actually edited it
    if (!editing || deadline !== toInput(editing.deadline)) {
      values.deadline = new Date(deadline).toISOString()
    }
    const ok = editing
      ? await update(editing.id, values)
      : await run(supabase.from('tasks').insert(values))
    if (ok) {
      resetFormState()
      form.reset()
    }
  }

  const later = (task, hours) =>
    update(task.id, { deadline: new Date(Date.parse(task.deadline) + hours * 3600000).toISOString() })

  return (
    <Page>
      <div className="flex items-center justify-between gap-2">
        <button
          className={primary}
          onClick={() => {
            if (formOpen && !editing) resetFormState()
            else {
              resetFormState()
              setFormOpen(true)
            }
          }}
        >
          {formOpen && !editing ? 'Close' : '+ Add task'}
        </button>
        <button className={plain} onClick={() => supabase.auth.signOut()}>Log out</button>
      </div>

      {formOpen && (
      <form key={editing?.id ?? 'new'} onSubmit={save} className="space-y-3 rounded-xl border border-orange-300 p-4">
        <h2 className="font-semibold">{editing ? 'Edit task' : 'Add task'}</h2>
        <input className={input} name="title" placeholder="Title" defaultValue={editing?.title} required />
        <select className={input} name="team" defaultValue={editing?.team ?? ''}>
          <option value="">Select team (optional)</option>
          <option value="UMRT">UMRT (UIU Mars Rover Team)</option>
          <option value="URRT">URRT (UIU Rescue Rover Team)</option>
        </select>
        <input className={input} name="assigned_to" placeholder="Assigned to (optional)" defaultValue={editing?.assigned_to ?? ''} />
        <input className={input} name="description" placeholder="Description (optional)" defaultValue={editing?.description ?? ''} />
        <div className="space-y-3 rounded-lg border border-black/15 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-black/70">Deadline date</span>
              <input
                className={input}
                type="date"
                name="deadline_date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-black/70">Deadline time</span>
              <input
                className={input}
                type="time"
                name="deadline_time"
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
                required
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-black/60">
              <span>Scroll or tap to pick time</span>
              <span className="font-semibold text-black tabular-nums">{formatTimeLabel(deadlineTime)}</span>
            </div>
            <TimeWheel value={deadlineTime} onChange={setDeadlineTime} />
          </div>

          <div className="flex flex-wrap gap-2">
            {timePresets.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setDeadlineTime(preset.value)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                  deadlineTime === preset.value
                    ? 'border-orange-500 bg-orange-100 text-black'
                    : 'border-black/20 text-black/70'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <button className={primary}>Save task</button>
        <button type="button" className="ml-3 underline" onClick={resetFormState}>Cancel</button>
      </form>
      )}

      {message && <p className="text-red-600">{message}</p>}

      {tasks.map((task) => (
        <div key={task.id} className="space-y-2 rounded-xl border border-black/20 p-4">
          <p className={`font-semibold ${task.completed_at ? 'line-through' : ''}`}>
            {task.team && <span className="mr-2 rounded bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">{task.team}</span>}
            {task.title}
          </p>
          {task.assigned_to && (
            <p className="text-sm font-medium text-black/80">Assigned to {task.assigned_to}</p>
          )}
          <p className="text-sm">Due {show(task.deadline)}</p>

          <div className="flex flex-wrap gap-2">
            <button className={plain} onClick={() => startEdit(task)}>Edit</button>
            <button className={plain} onClick={() => later(task, 1)}>+1 hour</button>
            <button className={plain} onClick={() => later(task, 24)}>+1 day</button>
            <button className={plain} onClick={() => update(task.id, { completed_at: task.completed_at ? null : new Date().toISOString() })}>
              {task.completed_at ? 'Reopen' : 'Complete'}
            </button>
            <button
              className={`${plain} text-red-600`}
              onClick={() => window.confirm(`Delete "${task.title}"?`) && run(supabase.from('tasks').delete().eq('id', task.id))}
            >
              Delete
            </button>
          </div>

          {task.deadline_changes.length > 0 && (
            <details className="text-sm">
              <summary>Deadline history ({task.deadline_changes.length})</summary>
              {[...task.deadline_changes].sort((a, b) => a.id - b.id).map((c) => (
                <p key={c.id}>
                  {show(c.old_deadline)} to {show(c.new_deadline)} (changed {show(c.changed_at)})
                </p>
              ))}
            </details>
          )}
        </div>
      ))}
    </Page>
  )
}

export default function Admin() {
  const [session, setSession] = useState(undefined)
  const [isAdmin, setIsAdmin] = useState(null)
  const [adminError, setAdminError] = useState('')
  const [recovering, setRecovering] = useState(false)
  const userId = session?.user.id

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(newSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return
    supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', userId)
      .then(({ data, error }) => {
        if (error) setAdminError(error.message)
        else setAdminError('')
        setIsAdmin(data?.length > 0)
      })
  }, [userId])

  if (session === undefined) return <Page><p>Loading...</p></Page>
  if (!session) return <Login />
  if (recovering) return <NewPassword onDone={() => setRecovering(false)} />
  if (isAdmin === null) return <Page><p>Checking access...</p></Page>
  if (!isAdmin) {
    return (
      <Page>
        <p>This account is not an admin.</p>
        {adminError && <p className="text-red-600">Error: {adminError}</p>}
        <p className="text-sm text-black/60">
          Signed in as {session.user.email} ({session.user.id})
        </p>
        <button className={plain} onClick={() => supabase.auth.signOut()}>Log out</button>
      </Page>
    )
  }
  return <Manager />
}
