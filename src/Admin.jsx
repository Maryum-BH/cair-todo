import { useCallback, useEffect, useState } from 'react'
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
    if (error) setMessage('Wrong username, email or password.')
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
  const [message, setMessage] = useState('')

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
    const values = { title: f.get('title'), description: f.get('description') }
    const deadline = f.get('deadline')
    // Only change the deadline if the admin actually edited it
    if (!editing || deadline !== toInput(editing.deadline)) {
      values.deadline = new Date(deadline).toISOString()
    }
    const ok = editing
      ? await update(editing.id, values)
      : await run(supabase.from('tasks').insert(values))
    if (ok) {
      setEditing(null)
      form.reset()
    }
  }

  const later = (task, hours) =>
    update(task.id, { deadline: new Date(Date.parse(task.deadline) + hours * 3600000).toISOString() })

  return (
    <Page>
      <button className={plain} onClick={() => supabase.auth.signOut()}>Log out</button>

      <form key={editing?.id ?? 'new'} onSubmit={save} className="space-y-3 rounded-xl border border-orange-300 p-4">
        <h2 className="font-semibold">{editing ? 'Edit task' : 'Add task'}</h2>
        <input className={input} name="title" placeholder="Title" defaultValue={editing?.title} required />
        <input className={input} name="description" placeholder="Description (optional)" defaultValue={editing?.description ?? ''} />
        <input className={input} name="deadline" type="datetime-local" defaultValue={editing ? toInput(editing.deadline) : ''} required />
        <button className={primary}>Save task</button>
        {editing && <button type="button" className="ml-3 underline" onClick={() => setEditing(null)}>Cancel</button>}
      </form>

      {message && <p className="text-red-600">{message}</p>}

      {tasks.map((task) => (
        <div key={task.id} className="space-y-2 rounded-xl border border-black/20 p-4">
          <p className={`font-semibold ${task.completed_at ? 'line-through' : ''}`}>{task.title}</p>
          <p className="text-sm">Due {show(task.deadline)}</p>

          <div className="flex flex-wrap gap-2">
            <button className={plain} onClick={() => setEditing(task)}>Edit</button>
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
      .then(({ data }) => setIsAdmin(data?.length > 0))
  }, [userId])

  if (session === undefined) return <Page><p>Loading...</p></Page>
  if (!session) return <Login />
  if (recovering) return <NewPassword onDone={() => setRecovering(false)} />
  if (isAdmin === null) return <Page><p>Checking access...</p></Page>
  if (!isAdmin) {
    return (
      <Page>
        <p>This account is not an admin.</p>
        <button className={plain} onClick={() => supabase.auth.signOut()}>Log out</button>
      </Page>
    )
  }
  return <Manager />
}
