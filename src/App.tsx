import { useCallback, useEffect, useState, FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase as sb, LINKS, configured } from './lib/supabase'

type Feed = { id: string; title: string; description: string; image_path: string | null; created_at: string; author: string; like_count: number; liked_by_me: boolean }
type Sess = { id: string; title: string; subject: string; topic: string; description: string; faculty: string; location: string; starts_at: string; target_branch: string; target_section: string; status: string; capacity: number | null }
type Say = (m: string, bad?: boolean) => void
const fmt = (d: string) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
const inp = 'neu-in w-full border border-slate-300/70 px-4 py-2.5 text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500'
const btn = 'neu-btn neu-primary px-5 py-2.5 font-semibold disabled:opacity-50'
const btn2 = 'neu-btn px-4 py-2 text-sm font-semibold text-indigo-900 disabled:opacity-50'
const card = 'neu p-5 fade'
const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ?? ''
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, MIN_PW = 8

const P: Record<string, string> = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', feed: 'M4 5h16v11H8l-4 4z', ask: 'M12 5v14M5 12h14',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', mega: 'M3 11v2l14 6V5zM17 8a4 4 0 0 1 0 8',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', link: 'M10 14l4-4M8 12l-2 2a3 3 0 0 0 4 4l2-2M16 12l2-2a3 3 0 0 0-4-4l-2 2',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M22 21a7 7 0 0 0-5-6.700',
  star: 'M12 3l2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.800 6.100 21l1.200-6.500L2.500 9.900 9.100 9z', out: 'M9 4H5v16h4M16 8l4 4-4 4M20 12H9', menu: 'M4 6h16M4 12h16M4 18h16',
}
const Icon = ({ n }: { n: string }) => <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={P[n]} /></svg>
const Skel = () => <div className="space-y-4" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="neu h-28 animate-pulse" />)}</div>
const Empty = ({ children }: { children: string }) => <p className={card + ' text-center text-slate-600'}>{children}</p>
const Badge = ({ children, tone = 'indigo' }: { children: React.ReactNode; tone?: string }) =>
  <span className={'rounded-full px-2.5 py-0.5 text-xs font-bold ' + ({ indigo: 'bg-indigo-100 text-indigo-800', red: 'bg-red-100 text-red-800', green: 'bg-emerald-100 text-emerald-800', amber: 'bg-amber-100 text-amber-800' } as any)[tone]}>{children}</span>
const Head = ({ children, sub }: { children: string; sub?: string }) => <div className="mb-4"><h2 className="text-2xl font-extrabold text-navy">{children}</h2>{sub && <p className="text-sm text-slate-600">{sub}</p>}</div>

function PwInput({ value, onChange, placeholder, auto }: { value: string; onChange: (v: string) => void; placeholder: string; auto: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input className={inp + ' pr-16'} type={show ? 'text' : 'password'} autoComplete={auto} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
      <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-blue-800">{show ? 'Hide' : 'Show'}</button>
    </div>)
}

function AuthForm({ create, admin, say, onForgot }: { create: boolean; admin: boolean; say: Say; onForgot: () => void }) {
  const [email, setEmail] = useState(''), [name, setName] = useState(''), [branch, setBranch] = useState(''), [section, setSection] = useState('')
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false)
  const addr = email.trim().toLowerCase()
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(addr)) return say('Enter a valid email address.', true)
    if (!pw) return say('Enter your password.', true)
    if (create) {
      if (!admin && name.trim().length < 2) return say('Enter your full name.', true)
      if (!admin && (!branch.trim() || !section.trim())) return say('Enter your branch and section.', true)
      if (pw.length < MIN_PW) return say(`Password must be at least ${MIN_PW} characters.`, true)
      if (pw !== pw2) return say('Passwords do not match.', true)
    }
    setBusy(true)
    if (!create) {
      const { error } = await sb.auth.signInWithPassword({ email: addr, password: pw })
      setBusy(false)
      if (error) say(/invalid login/i.test(error.message) ? 'Incorrect email or password.' : /not confirmed/i.test(error.message) ? 'Please confirm your email first, or ask an administrator to disable email confirmation.' : error.message, true)
      return
    }
    const { data, error } = await sb.auth.signUp({ email: addr, password: pw, options: { data: admin ? undefined : { full_name: name.trim(), branch: branch.trim(), section: section.trim() } } })
    setBusy(false)
    if (error) return say(/already registered/i.test(error.message) ? 'An account with this email already exists. Please log in.'
      : /database error/i.test(error.message) ? (admin ? 'This email is not authorised for admin access.' : 'Could not create the account. Check your details.') : error.message, true)
    if (data.user?.identities?.length === 0) return say('An account with this email already exists. Please log in.', true)
    say(data.session ? 'Account created. Welcome!' : 'Account created. Confirm your email using the link we sent, then log in.')
  }
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <input className={inp} type="email" autoComplete="email" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} />
      {create && !admin && <>
        <input className={inp} placeholder="Full name" value={name} onChange={e => setName(e.target.value)} />
        <div className="flex gap-2">
          <input className={inp} maxLength={40} placeholder="Branch (e.g. Computer Science)" value={branch} onChange={e => setBranch(e.target.value)} />
          <input className={inp} maxLength={10} placeholder="Section (e.g. A)" value={section} onChange={e => setSection(e.target.value)} />
        </div></>}
      <PwInput value={pw} onChange={setPw} placeholder="Password" auto={create ? 'new-password' : 'current-password'} />
      {create && <PwInput value={pw2} onChange={setPw2} placeholder="Confirm password" auto="new-password" />}
      <button className={btn + ' w-full'} disabled={busy}>{busy ? 'Please wait…' : create ? 'Create account' : 'Log in'}</button>
      {!create && <button type="button" className="w-full text-sm text-blue-800" onClick={onForgot}>Forgot password?</button>}
    </form>)
}

function Forgot({ say, onBack }: { say: Say; onBack: () => void }) {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false)
  const addr = email.trim().toLowerCase()
  async function send(e: FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(addr)) return say('Enter a valid email address.', true)
    setBusy(true)
    const { error } = await sb.auth.resetPasswordForEmail(addr, { redirectTo: location.origin + location.pathname })
    setBusy(false)
    if (error) return say(/rate limit/i.test(error.message) ? 'Too many requests. Please wait a few minutes and try again.'
      : 'The reset email could not be sent. Email delivery (SMTP) may not be configured. Please ask an administrator to reset your password.', true)
    setDone(true)
  }
  if (done) return (
    <div className="space-y-3 text-sm text-slate-700">
      <p>If an account exists for <b>{addr}</b> and email delivery is set up on this project, a reset link has been sent. For privacy, this app cannot confirm whether the account exists.</p>
      <p>If nothing arrives within a few minutes, email delivery is probably not configured yet. Please ask an administrator to reset your password.</p>
      <button className="text-blue-800" onClick={onBack}>Back to login</button>
    </div>)
  return (
    <form onSubmit={send} className="space-y-3" noValidate>
      <p className="text-sm text-slate-600">Enter your email and we will try to send a reset link. This only works if email delivery is configured.</p>
      <input className={inp} type="email" autoComplete="email" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} />
      <button className={btn + ' w-full'} disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
      <button type="button" className="w-full text-sm text-blue-800" onClick={onBack}>Back to login</button>
    </form>)
}

function NewPassword({ say, done }: { say: Say; done: () => void }) {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (pw.length < MIN_PW) return say(`Password must be at least ${MIN_PW} characters.`, true)
    if (pw !== pw2) return say('Passwords do not match.', true)
    setBusy(true); const { error } = await sb.auth.updateUser({ password: pw }); setBusy(false)
    if (error) return say(error.message, true)
    say('Password updated.'); done()
  }
  return (
    <div className="mx-auto mt-10 max-w-md px-4"><div className={card}>
      <h2 className="mb-3 text-xl font-bold">Set a new password</h2>
      <form onSubmit={save} className="space-y-3">
        <PwInput value={pw} onChange={setPw} placeholder="New password" auto="new-password" />
        <PwInput value={pw2} onChange={setPw2} placeholder="Confirm new password" auto="new-password" />
        <button className={btn + ' w-full'} disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
      </form></div></div>)
}

function Ask({ uid, say, done }: { uid: string; say: Say; done: () => void }) {
  const [t, setT] = useState(''), [d, setD] = useState(''), [anon, setAnon] = useState(false), [f, setF] = useState<File | null>(null), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (t.trim().length < 8 || d.trim().length < 10) return say('Title needs 8+ characters and description 10+.', true)
    if (f && (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 2097152)) return say('Image must be PNG, JPG or WebP under 2 MB.', true)
    setBusy(true); let path: string | null = null
    if (f) {
      path = `${uid}/${crypto.randomUUID()}.${f.type.split('/')[1]}`
      const up = await sb.storage.from('question-images').upload(path, f, { contentType: f.type })
      if (up.error) { setBusy(false); return say('Image upload failed.', true) }
    }
    const { error } = await sb.from('questions').insert({ student_id: uid, title: t.trim(), description: d.trim(), image_path: path, anonymous: anon })
    setBusy(false)
    if (error) return say('Could not save your question.', true)
    say('Question submitted successfully'); done()
  }
  return (
    <form onSubmit={submit} className={card + ' space-y-3'}>
      <h2 className="text-xl font-bold">Ask a question</h2>
      <input className={inp} placeholder="Question title" maxLength={140} value={t} onChange={e => setT(e.target.value)} />
      <textarea className={inp + ' min-h-32'} placeholder="Detailed description" maxLength={2000} value={d} onChange={e => setD(e.target.value)} />
      <input className="text-sm" aria-label="Attach image" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setF(e.target.files?.[0] ?? null)} />
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} />Post anonymously (your name is hidden from other students; admins can still see it)</label>
      <button className={btn} disabled={busy}>{busy ? 'Submitting…' : 'Submit question'}</button>
    </form>)
}

function Links() {
  const items = [
    { n: 'FE WhatsApp Group', u: LINKS.whatsapp, c: 'bg-[#25D366]', p: 'M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.300 1.200-1.800 1.200-.5.1-1 .2-3.300-.7-2.800-1.200-4.600-4-4.700-4.200-.1-.2-1.100-1.500-1.100-2.800s.7-2 1-2.300c.2-.3.500-.3.700-.3h.5c.2 0 .4 0 .6.500l.8 2c.1.2.1.300 0 .5l-.4.600c-.1.200-.3.300-.1.600.2.300.8 1.300 1.700 2.100 1.100 1 2.100 1.300 2.400 1.400.3.200.5.100.6-.1l.9-1.100c.2-.3.400-.2.600-.1l1.900.9c.3.100.5.200.5.300.1.200.1.800-.1 1.500z' },
    { n: 'Instagram', u: LINKS.instagram, c: 'bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600', p: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zm0 2a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM17.500 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z' },
    { n: 'LinkedIn', u: LINKS.linkedin, c: 'bg-[#0A66C2]', p: 'M4.500 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3 9h3v12H3V9zm6 0h2.900v1.700c.5-.9 1.700-1.900 3.500-1.900 3.600 0 4.100 2.400 4.100 5.400V21h-3v-6c0-1.400 0-3.200-2-3.200s-2.300 1.500-2.300 3.100V21H9V9z' }]
  return <div className="grid gap-4 sm:grid-cols-3">{items.map(i => (
    <a key={i.n} href={i.u} target="_blank" rel="noopener noreferrer" className={card + ' flex flex-col items-center gap-3 py-8 transition hover:-translate-y-1 hover:shadow-md'}>
      <span className={`flex h-16 w-16 items-center justify-center rounded-2xl ${i.c}`}><svg viewBox="0 0 24 24" className="h-9 w-9" fill="#fff"><path d={i.p} /></svg></span>
      <span className="font-bold text-navy">{i.n}</span></a>))}</div>
}

function AdminLogin({ say, who, out }: { say: Say; who: string | null; out: () => void }) {
  const [email, setEmail] = useState(ADMIN_EMAIL), [pw, setPw] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(email.trim()) || !pw) return say('Enter the admin email and password.', true)
    setBusy(true); const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw }); setBusy(false)
    if (error) say(/invalid login/i.test(error.message) ? 'Incorrect email or password.' : error.message, true)
  }
  return <div className="mx-auto mt-16 max-w-md px-4"><div className={card}>
    <h1 className="text-2xl font-extrabold text-navy">Administrator login</h1><p className="mb-4 text-sm text-slate-600">Fusion Student Connect</p>
    {who ? <div className="space-y-3"><p>You are signed in as <b>{who}</b>, which is not an authorised administrator.</p><button className={btn2} onClick={out}>Log out</button></div>
      : <form onSubmit={submit} className="space-y-3" noValidate>
        <input className={inp} type="email" autoComplete="username" aria-label="Admin email" value={email} readOnly={!!ADMIN_EMAIL} onChange={e => setEmail(e.target.value)} />
        <PwInput value={pw} onChange={setPw} placeholder="Password" auto="current-password" />
        <button className={btn + ' w-full'} disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button></form>}
  </div></div>
}

function AuthScreen({ say }: { say: Say }) {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const title = mode === 'forgot' ? 'Reset password' : mode === 'signup' ? 'Create your account' : 'Student login'
  return (
    <div className="mx-auto mt-10 max-w-md px-4">
      <h1 className="text-4xl font-extrabold text-navy">Fusion Student Connect</h1>
      <p className="mb-6 text-slate-600">Connect. Ask. Share. Learn.</p>
      <div className={card}>
        <h2 className="mb-3 text-xl font-bold">{title}</h2>
        {mode === 'forgot' ? <Forgot say={say} onBack={() => setMode('login')} />
          : <AuthForm key={mode} create={mode === 'signup'} admin={false} say={say} onForgot={() => setMode('forgot')} />}
        {mode !== 'forgot' && <button className="mt-3 text-sm font-semibold text-indigo-800 underline" onClick={() => setMode(mode === 'signup' ? 'login' : 'signup')}>
          {mode === 'signup' ? 'Already have an account? Log in' : 'New student? Create account'}</button>}
      </div>
    </div>)
}

function Home({ uid, say, go }: { uid: string; say: Say; go: (p: string) => void }) {
  const [d, setD] = useState<any>(null)
  useEffect(() => { (async () => {
    const [p, f, s, a, n] = await Promise.all([
      sb.from('profiles').select('full_name,students(branch,section)').eq('id', uid).single(),
      sb.from('question_feed').select('id,title,author,created_at,like_count').order('created_at', { ascending: false }).limit(3),
      sb.from('sessions').select('id,title,starts_at,location,status').gte('starts_at', new Date().toISOString()).neq('status', 'cancelled').order('starts_at').limit(3),
      sb.from('announcements').select('id,title,priority,created_at').order('created_at', { ascending: false }).limit(3),
      sb.from('notifications').select('*', { count: 'exact', head: true }).eq('user_id', uid).eq('read', false)])
    if (p.error || f.error || s.error || a.error) say('Some dashboard data could not be loaded.', true)
    setD({ p: p.data, f: f.data ?? [], s: s.data ?? [], a: a.data ?? [], unread: n.count ?? 0 })
  })() }, [uid, say])
  if (!d) return <Skel />
  const st = d.p?.students, acts = [['ask', 'Ask a Question', 'ask'], ['sessions', 'Explore Sessions', 'cal'], ['notices', 'Announcements', 'mega'], ['me', 'My Profile', 'user']]
  return <div className="space-y-6">
    <div className={card}><p className="text-sm text-slate-600">Welcome back</p><h2 className="text-3xl font-extrabold text-navy">{d.p?.full_name ?? 'Student'}</h2>
      <p className="text-slate-600">{st ? `${st.branch} · Section ${st.section}` : ''}{d.unread > 0 && <> · <button className="font-semibold text-indigo-800 underline" onClick={() => go('alerts')}>{d.unread} unread notification{d.unread > 1 ? 's' : ''}</button></>}</p></div>
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{acts.map(([k, l, i]) => <button key={k} onClick={() => go(k)} className="neu neu-lift flex flex-col items-center gap-2 p-4 font-semibold text-indigo-900"><Icon n={i} />{l}</button>)}</div>
    <div className="grid gap-4 md:grid-cols-3">
      <section className={card}><h3 className="mb-2 font-bold">Recent questions</h3>{d.f.map((q: any) => <button key={q.id} onClick={() => go('feed')} className="block w-full py-1 text-left text-sm hover:underline">{q.title}<span className="block text-xs text-slate-500">{q.author} · {q.like_count} likes</span></button>)}{!d.f.length && <p className="text-sm text-slate-500">No questions yet.</p>}</section>
      <section className={card}><h3 className="mb-2 font-bold">Upcoming sessions</h3>{d.s.map((x: any) => <button key={x.id} onClick={() => go('sessions')} className="block w-full py-1 text-left text-sm hover:underline">{x.title}<span className="block text-xs text-slate-500">{fmt(x.starts_at)} · {x.location}</span></button>)}{!d.s.length && <p className="text-sm text-slate-500">Nothing scheduled.</p>}</section>
      <section className={card}><h3 className="mb-2 font-bold">Announcements</h3>{d.a.map((x: any) => <button key={x.id} onClick={() => go('notices')} className="block w-full py-1 text-left text-sm hover:underline">{x.priority === 'important' && <Badge tone="red">Important</Badge>} {x.title}<span className="block text-xs text-slate-500">{fmt(x.created_at)}</span></button>)}{!d.a.length && <p className="text-sm text-slate-500">No announcements.</p>}</section>
    </div></div>
}

function Notices({ say }: { say: Say }) {
  const [a, setA] = useState<any[] | null>(null)
  useEffect(() => { (async () => { const { data, error } = await sb.from('announcements').select('*').order('created_at', { ascending: false }); if (error) say('Could not load announcements.', true); setA(data ?? []) })() }, [say])
  if (!a) return <Skel />
  return <div className="space-y-4"><Head sub="Official updates from the organisers">Announcements</Head>
    {a.map(x => <article key={x.id} className={card + (x.priority === 'important' ? ' border-l-4 border-red-500' : '')}>
      <div className="flex items-center gap-2">{x.priority === 'important' && <Badge tone="red">Important</Badge>}<h3 className="text-lg font-bold text-navy">{x.title}</h3></div>
      <p className="mt-1 whitespace-pre-wrap text-slate-700">{x.body}</p><p className="mt-2 text-xs text-slate-500">{fmt(x.created_at)}</p></article>)}
    {!a.length && <Empty>No announcements yet.</Empty>}</div>
}

function HeartFeed({ uid, say }: { uid: string; say: Say }) {
  const [items, setItems] = useState<Feed[] | null>(null), [pop, setPop] = useState(''), [q, setQ] = useState(''), [sort, setSort] = useState<'latest' | 'popular'>('latest')
  const load = useCallback(async () => {
    const { data, error } = await sb.from('question_feed').select('*').order('created_at', { ascending: false })
    if (error) { say('Could not load questions.', true); setItems(i => i ?? []) } else setItems(data as Feed[])
  }, [say])
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t) }, [load])
  async function like(x: Feed) {
    setPop(x.id); setTimeout(() => setPop(''), 450)
    const r = x.liked_by_me ? await sb.from('question_likes').delete().match({ question_id: x.id, student_id: uid })
      : await sb.from('question_likes').insert({ question_id: x.id, student_id: uid })
    if (r.error && r.error.code !== '23505') say('Could not update your like.', true); else load()
  }
  if (!items) return <Skel />
  const s = q.trim().toLowerCase(), list = items.filter(x => !s || (x.title + x.description + x.author).toLowerCase().includes(s)).sort((a, b) => sort === 'popular' ? b.like_count - a.like_count : 0)
  return <div className="space-y-4"><Head sub="Questions from students across the community">Browse questions</Head>
    <div className="flex flex-wrap gap-3"><input className={inp + ' flex-1'} type="search" aria-label="Search questions" placeholder="Search questions…" value={q} onChange={e => setQ(e.target.value)} />
      {(['latest', 'popular'] as const).map(k => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)} className={btn2 + ' capitalize'}>{k}</button>)}</div>
    {list.map(x => (
      <article key={x.id} className={card}>
        <h3 className="text-lg font-bold text-navy">{x.title}</h3>
        <p className="mt-1 whitespace-pre-wrap text-slate-700">{x.description}</p>
        {x.image_path && <img alt="Attachment" loading="lazy" className="mt-3 max-h-80 rounded-xl" src={sb.storage.from('question-images').getPublicUrl(x.image_path).data.publicUrl} />}
        <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
          <span>{x.author} · {fmt(x.created_at)}</span>
          <button aria-pressed={x.liked_by_me} aria-label={x.liked_by_me ? 'Unlike' : 'Like'} onClick={() => like(x)} className="neu-btn flex items-center gap-1 px-3 py-1 font-semibold">
            <svg className={'h-6 w-6 ' + (pop === x.id ? 'pop' : '')} viewBox="0 0 24 24" fill={x.liked_by_me ? '#e11d48' : 'none'} stroke={x.liked_by_me ? '#e11d48' : '#475569'} strokeWidth="2"><path d="M12 21s-7-4.600-9.500-9A5.500 5.500 0 0 1 12 6a5.500 5.500 0 0 1 9.500 6c-2.500 4.400-9.500 9-9.500 9z" /></svg>{x.like_count}</button>
        </div>
      </article>))}
    {!list.length && <Empty>{s ? 'No questions match your search.' : 'No questions yet. Be the first to ask.'}</Empty>}</div>
}

function Sessions({ uid, say }: { uid: string; say: Say }) {
  const [list, setList] = useState<Sess[] | null>(null), [mine, setMine] = useState<string[]>([]), [cnt, setCnt] = useState<Record<string, number>>({}), [open, setOpen] = useState('')
  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([sb.from('sessions').select('*').order('starts_at'), sb.from('session_registrations').select('session_id').eq('student_id', uid), sb.rpc('session_reg_counts')])
    if (a.error || b.error) { say('Could not load sessions.', true); setList(l => l ?? []); return }
    setList(a.data as Sess[]); setMine((b.data ?? []).map(r => r.session_id)); setCnt(Object.fromEntries((c.data ?? []).map((r: any) => [r.session_id, r.n])))
  }, [uid, say])
  useEffect(() => { load() }, [load])
  async function toggle(s: Sess) {
    const had = mine.includes(s.id)
    const r = had ? await sb.from('session_registrations').delete().match({ session_id: s.id, student_id: uid }) : await sb.from('session_registrations').insert({ session_id: s.id, student_id: uid })
    if (r.error) say(/full/i.test(r.error.message) ? 'Sorry, this session is full.' : r.error.code === '23505' ? 'You are already registered.' : 'Registration failed.', true); else { say(had ? 'Registration cancelled' : 'Registration confirmed'); load() }
  }
  if (!list) return <Skel />
  const now = Date.now(), up = list.filter(s => new Date(s.starts_at).getTime() >= now || s.status === 'cancelled'), past = list.filter(s => !up.includes(s))
  const row = (s: Sess, canReg: boolean) => {
    const n = cnt[s.id] ?? 0, full = s.capacity != null && n >= s.capacity, reg = mine.includes(s.id)
    return <div key={s.id} className={card}>
      <div className="flex flex-wrap items-center gap-2"><Badge tone={s.status === 'cancelled' ? 'red' : 'indigo'}>{s.status}</Badge>{reg && <Badge tone="green">Registered</Badge>}{full && <Badge tone="amber">Full</Badge>}</div>
      <h3 className="mt-1 text-lg font-bold text-navy">{s.title}</h3>
      <p className="text-sm text-slate-600">{fmt(s.starts_at)} · {s.location}{s.capacity != null && ` · ${Math.max(s.capacity - n, 0)} of ${s.capacity} spots left`}</p>
      <button className="mt-1 text-sm font-semibold text-indigo-800 underline" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? '' : s.id)}>{open === s.id ? 'Hide details' : 'View details'}</button>
      {open === s.id && <div className="mt-2 space-y-1 text-sm text-slate-700"><p>{s.description}</p><p>Subject: {s.subject} · Topic: {s.topic}</p><p>Faculty: {s.faculty}</p><p>For: {s.target_branch} / {s.target_section}</p></div>}
      {canReg && s.status !== 'cancelled' && <button className={btn + ' mt-3'} disabled={full && !reg} onClick={() => toggle(s)}>{reg ? 'Cancel registration' : full ? 'Session full' : 'Register'}</button>}
    </div>
  }
  return <div className="space-y-4"><Head>Upcoming sessions</Head>{up.map(s => row(s, true))}{!up.length && <Empty>No upcoming sessions.</Empty>}
    <Head>Previously conducted</Head>{past.map(s => row(s, false))}{!past.length && <Empty>Nothing here yet.</Empty>}</div>
}

function Feedback({ uid, say }: { uid: string; say: Say }) {
  const [m, setM] = useState(''), [r, setR] = useState(5), [busy, setBusy] = useState(false)
  async function send(e: FormEvent) {
    e.preventDefault(); if (m.trim().length < 5) return say('Please write at least 5 characters.', true)
    setBusy(true); const { error } = await sb.from('feedback').insert({ student_id: uid, rating: r, message: m.trim() }); setBusy(false)
    if (error) return say('Could not send feedback.', true); say('Thanks for your feedback!'); setM('')
  }
  return <form onSubmit={send} className={card + ' mt-6 space-y-3'}><h3 className="font-bold">Send feedback to the team</h3>
    <textarea className={inp} maxLength={1000} placeholder="Your feedback" value={m} onChange={e => setM(e.target.value)} />
    <label className="flex items-center gap-2 text-sm">Rating <select className={inp + ' !w-auto'} value={r} onChange={e => setR(+e.target.value)}>{[5, 4, 3, 2, 1].map(n => <option key={n}>{n}</option>)}</select></label>
    <button className={btn} disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button></form>
}

function Alerts({ uid, go, changed }: { uid: string; go: (p: string) => void; changed: () => void }) {
  const [n, setN] = useState<{ id: string; message: string; read: boolean; created_at: string }[] | null>(null)
  const load = useCallback(async () => { const { data } = await sb.from('notifications').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(50); setN(data ?? []); changed() }, [uid, changed])
  useEffect(() => { load() }, [load])
  const dest = (m: string) => /announcement/i.test(m) ? 'notices' : /session|registration/i.test(m) ? 'sessions' : 'feed'
  async function open(x: { id: string; message: string; read: boolean }) { if (!x.read) await sb.from('notifications').update({ read: true }).eq('id', x.id); go(dest(x.message)) }
  if (!n) return <Skel />
  return <div className="space-y-3"><div className="flex items-center justify-between"><Head>Notifications</Head>
    <button className={btn2} disabled={!n.some(x => !x.read)} onClick={async () => { await sb.from('notifications').update({ read: true }).eq('user_id', uid).eq('read', false); load() }}>Mark all read</button></div>
    {n.map(x => <button key={x.id} onClick={() => open(x)} className={'neu block w-full p-4 text-left ' + (x.read ? 'text-slate-600' : 'border-l-4 border-indigo-600 font-semibold')}>{x.message}<span className="block text-xs font-normal text-slate-500">{fmt(x.created_at)}</span></button>)}
    {!n.length && <Empty>No notifications yet.</Empty>}</div>
}

function Me({ uid }: { uid: string }) {
  const [p, setP] = useState<any>(null), [qs, setQs] = useState<any[]>([]), [lk, setLk] = useState(0), [rg, setRg] = useState<any[]>([])
  useEffect(() => { (async () => {
    setP((await sb.from('profiles').select('full_name,email,students(branch,section)').eq('id', uid).single()).data)
    setQs((await sb.from('questions').select('id,title,created_at').eq('student_id', uid).order('created_at', { ascending: false })).data ?? [])
    setLk((await sb.from('question_likes').select('*', { count: 'exact', head: true }).eq('student_id', uid)).count ?? 0)
    setRg((await sb.from('session_registrations').select('sessions(title,starts_at)').eq('student_id', uid)).data ?? [])
  })() }, [uid])
  if (!p) return <Skel />
  return <div className="space-y-4"><div className={card + ' flex items-center gap-4'}>
    <div className="neu-primary flex h-16 w-16 items-center justify-center rounded-full text-2xl font-extrabold" aria-hidden>{p.full_name?.[0]?.toUpperCase()}</div>
    <div><h2 className="text-xl font-extrabold text-navy">{p.full_name}</h2><p className="text-sm text-slate-600">{p.email}</p><p className="text-sm">Branch {p.students?.branch} · Section {p.students?.section}</p></div></div>
    <div className={card}><h3 className="font-bold">My questions ({qs.length}) · Likes given: {lk}</h3>{qs.map(q => <p key={q.id} className="text-sm">{q.title}</p>)}</div>
    <div className={card}><h3 className="font-bold">My sessions</h3>{rg.map((r, i) => <p key={i} className="text-sm">{r.sessions?.title} · {fmt(r.sessions?.starts_at)}</p>)}{!rg.length && <p className="text-sm text-slate-500">None yet.</p>}</div></div>
}

const toLocal = (iso: string) => new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)

function Admin({ say, out, email }: { say: Say; out: () => void; email: string }) {
  const [tab, setTab] = useState('overview'), [rows, setRows] = useState<any[]>([]), [f, setF] = useState<any>({}), [stats, setStats] = useState<any>(null)
  const [q, setQ] = useState(''), [open, setOpen] = useState(''), [regs, setRegs] = useState<any[]>([]), [loading, setLoading] = useState(true), [menu, setMenu] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    if (tab === 'overview') {
      const c = async (t: string, fn?: (x: any) => any) => { const b = sb.from(t).select('*', { count: 'exact', head: true }); const { count } = await (fn ? fn(b) : b); return count ?? 0 }
      const now = new Date().toISOString()
      const [Students, Questions, Sessions, Upcoming, Registrations, Announcements, Feedback, recent] = await Promise.all([c('students'), c('questions'), c('sessions'), c('sessions', b => b.gte('starts_at', now).neq('status', 'cancelled')), c('session_registrations'), c('announcements'), c('feedback'),
        sb.from('questions').select('id,title,created_at,profiles(full_name)').order('created_at', { ascending: false }).limit(5)])
      setStats({ Students, Questions, Sessions, 'Upcoming sessions': Upcoming, Registrations, Announcements, Feedback, recent: recent.data ?? [] })
    } else {
      const t = tab === 'questions' ? sb.from('questions').select('*, profiles(full_name,email), question_likes(count)').order('created_at', { ascending: false })
        : tab === 'sessions' ? sb.from('sessions').select('*, session_registrations(count)').order('starts_at', { ascending: false })
        : tab === 'announcements' ? sb.from('announcements').select('*').order('created_at', { ascending: false })
        : tab === 'feedback' ? sb.from('feedback').select('*, profiles(full_name), sessions(title)').order('created_at', { ascending: false })
        : sb.from('profiles').select('id,full_name,email,students(branch,section,blocked)')
      const { data, error } = await t; if (error) say(error.message, true); else setRows(data ?? [])
    }
    setLoading(false)
  }, [tab, say])
  useEffect(() => { setQ(''); setF({}); setOpen(''); load() }, [load])
  const run = async (p: PromiseLike<{ error: any }>, ok: string) => { const { error } = await p; if (error) { say(error.message, true); return false } say(ok); load(); return true }
  async function showRegs(id: string) {
    if (open === id) return setOpen('')
    const [r, a] = await Promise.all([sb.from('session_registrations').select('student_id, profiles(full_name,email)').eq('session_id', id), sb.from('session_attendance').select('student_id,attended').eq('session_id', id)])
    setRegs((r.data ?? []).map((x: any) => ({ ...x, attended: !!a.data?.find((y: any) => y.student_id === x.student_id && y.attended) }))); setOpen(id)
  }
  async function mark(sid: string, stu: string, v: boolean) {
    const { error } = await sb.from('session_attendance').upsert({ session_id: sid, student_id: stu, attended: v })
    if (error) say(error.message, true); else setRegs(regs.map(x => x.student_id === stu ? { ...x, attended: v } : x))
  }
  async function saveSession(e: FormEvent) {
    e.preventDefault()
    const body = { title: f.title, subject: f.subject, topic: f.topic, faculty: f.faculty, location: f.location, description: f.description, starts_at: new Date(f.starts_at).toISOString(),
      capacity: f.capacity ? Number(f.capacity) : null, target_branch: f.target_branch || 'All', target_section: f.target_section || 'All', ...(f.id ? { status: f.status } : {}) }
    if (await run(f.id ? sb.from('sessions').update(body).eq('id', f.id) : sb.from('sessions').insert(body), f.id ? 'Session updated' : 'Session created')) setF({})
  }
  async function saveNotice(e: FormEvent) {
    e.preventDefault()
    const body = { title: f.title, body: f.body, priority: f.priority || 'normal', published: f.published ?? true }
    if (await run(f.id ? sb.from('announcements').update(body).eq('id', f.id) : sb.from('announcements').insert(body), f.id ? 'Announcement updated' : 'Announcement saved')) setF({})
  }
  async function delQuestion(x: any) {
    if (!confirm('Delete this question permanently?')) return
    if (x.image_path) await sb.storage.from('question-images').remove([x.image_path])
    run(sb.from('questions').delete().eq('id', x.id), 'Deleted')
  }
  const s = q.trim().toLowerCase(), has = (...v: any[]) => !s || v.join(' ').toLowerCase().includes(s)
  const nav = [['overview', 'Overview', 'grid'], ['questions', 'Questions', 'feed'], ['students', 'Students', 'users'], ['sessions', 'Sessions', 'cal'], ['announcements', 'Announcements', 'mega'], ['feedback', 'Feedback', 'star']]
  const search = <input className={inp + ' mb-4'} type="search" aria-label="Search" placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
  return <div className="min-h-screen md:flex">
    <aside className={(menu ? 'block' : 'hidden') + ' p-4 md:block md:w-64 md:shrink-0'}>
      <div className="neu p-4 md:sticky md:top-4"><div className="mb-4 font-extrabold text-navy">Fusion Admin</div>
        <nav className="space-y-2" aria-label="Admin sections">{nav.map(([k, l, i]) => <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setMenu(false) }} className="neu-btn flex w-full items-center gap-3 px-3 py-2 text-left font-semibold text-indigo-900"><Icon n={i} />{l}</button>)}</nav>
        <div className="mt-4 border-t border-slate-300 pt-3 text-xs text-slate-600 break-all">{email}</div>
        <button className={btn2 + ' mt-2 flex w-full items-center justify-center gap-2'} onClick={out}><Icon n="out" />Log out</button></div>
    </aside>
    <main className="min-w-0 flex-1 p-4">
      <div className="mb-4 flex items-center gap-3"><button className={btn2 + ' md:hidden'} aria-label="Toggle menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon n="menu" /></button>
        <h1 className="text-2xl font-extrabold capitalize text-navy">{tab}</h1></div>
      {loading ? <Skel /> : <>
        {tab === 'overview' && stats && <><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Object.entries(stats).filter(([k]) => k !== 'recent').map(([k, v]) => <div key={k} className={card}><div className="text-3xl font-extrabold text-navy">{String(v)}</div><div className="text-sm text-slate-600">{k}</div></div>)}</div>
          <div className={card + ' mt-4'}><h3 className="mb-2 font-bold">Recent questions</h3>{stats.recent.map((x: any) => <p key={x.id} className="text-sm">{x.title} <span className="text-slate-500">· {x.profiles?.full_name} · {fmt(x.created_at)}</span></p>)}{!stats.recent.length && <p className="text-sm text-slate-500">No activity yet.</p>}</div></>}
        {tab === 'questions' && <>{search}{rows.filter(x => has(x.title, x.description, x.profiles?.full_name)).map(x => <div key={x.id} className={card + ' mb-3'}><b>{x.title}</b>{x.hidden && <> <Badge tone="amber">hidden</Badge></>}{x.anonymous && <> <Badge>anonymous</Badge></>}<p className="text-sm">{x.description}</p>
          <p className="text-xs text-slate-600">{x.profiles?.full_name} · {x.profiles?.email} · {x.question_likes?.[0]?.count ?? 0} likes</p>
          <div className="mt-2 flex gap-2"><button className={btn2} onClick={() => run(sb.from('questions').update({ hidden: !x.hidden }).eq('id', x.id), 'Updated')}>{x.hidden ? 'Unhide' : 'Hide'}</button><button className={btn2 + ' !text-red-700'} onClick={() => delQuestion(x)}>Delete</button></div></div>)}{!rows.length && <Empty>No questions.</Empty>}</>}
        {tab === 'students' && <>{search}{rows.filter(r => r.students && has(r.full_name, r.email, r.students.branch, r.students.section)).map(r => <div key={r.id} className={card + ' mb-3 flex flex-wrap items-center justify-between gap-2'}><span>{r.full_name} · {r.email} · {r.students.branch}/{r.students.section} {r.students.blocked && <Badge tone="red">paused</Badge>}</span>
          <button className={btn2} onClick={() => run(sb.from('students').update({ blocked: !r.students.blocked }).eq('id', r.id), 'Updated')}>{r.students.blocked ? 'Restore' : 'Pause'}</button></div>)}{!rows.some(r => r.students) && <Empty>No students yet.</Empty>}</>}
        {tab === 'sessions' && <>
          <form className={card + ' mb-4 grid gap-3 sm:grid-cols-2'} onSubmit={saveSession}><h3 className="font-bold sm:col-span-2">{f.id ? 'Edit session' : 'New session'}</h3>
            {['title', 'subject', 'topic', 'faculty', 'location', 'description', 'target_branch', 'target_section'].map(k => <input key={k} required={['title', 'faculty', 'location'].includes(k)} className={inp} placeholder={k.replace('_', ' ') + (k.startsWith('target') ? ' (blank = All)' : '')} value={f[k] ?? ''} onChange={e => setF({ ...f, [k]: e.target.value })} />)}
            <input required type="datetime-local" aria-label="Start time" className={inp} value={f.starts_at ?? ''} onChange={e => setF({ ...f, starts_at: e.target.value })} />
            <input type="number" min={1} className={inp} placeholder="Capacity (blank = unlimited)" value={f.capacity ?? ''} onChange={e => setF({ ...f, capacity: e.target.value })} />
            {f.id && <select className={inp} aria-label="Status" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>{['scheduled', 'rescheduled', 'cancelled', 'completed'].map(x => <option key={x}>{x}</option>)}</select>}
            <div className="flex gap-2"><button className={btn}>{f.id ? 'Save changes' : 'Create session'}</button>{f.id && <button type="button" className={btn2} onClick={() => setF({})}>Cancel edit</button>}</div></form>
          {rows.map(x => <div key={x.id} className={card + ' mb-3'}><b>{x.title}</b> <Badge tone={x.status === 'cancelled' ? 'red' : 'indigo'}>{x.status}</Badge>
            <p className="text-sm">{fmt(x.starts_at)} · {x.location} · {x.session_registrations?.[0]?.count ?? 0}{x.capacity ? `/${x.capacity}` : ''} registered</p>
            <div className="mt-2 flex flex-wrap gap-2"><button className={btn2} onClick={() => { setF({ ...x, starts_at: toLocal(x.starts_at), capacity: x.capacity ?? '' }); scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button>
              <button className={btn2} onClick={() => showRegs(x.id)}>{open === x.id ? 'Hide' : 'Registrations & attendance'}</button>
              <button className={btn2 + ' !text-red-700'} onClick={() => confirm('Delete this session?') && run(sb.from('sessions').delete().eq('id', x.id), 'Deleted')}>Delete</button></div>
            {open === x.id && <div className="mt-3 space-y-1">{regs.map(r => <label key={r.student_id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={r.attended} onChange={e => mark(x.id, r.student_id, e.target.checked)} />{r.profiles?.full_name} · {r.profiles?.email}</label>)}{!regs.length && <p className="text-sm text-slate-500">No registrations.</p>}</div>}</div>)}{!rows.length && <Empty>No sessions yet.</Empty>}</>}
        {tab === 'announcements' && <>
          <form className={card + ' mb-4 space-y-3'} onSubmit={saveNotice}><h3 className="font-bold">{f.id ? 'Edit announcement' : 'New announcement'}</h3>
            <input required className={inp} placeholder="Title" value={f.title ?? ''} onChange={e => setF({ ...f, title: e.target.value })} />
            <textarea required className={inp + ' min-h-24'} placeholder="Notice" value={f.body ?? ''} onChange={e => setF({ ...f, body: e.target.value })} />
            <div className="flex flex-wrap items-center gap-4 text-sm"><label>Priority <select className={inp + ' !w-auto'} value={f.priority ?? 'normal'} onChange={e => setF({ ...f, priority: e.target.value })}><option>normal</option><option>important</option></select></label>
              <label className="flex gap-2"><input type="checkbox" checked={f.published ?? true} onChange={e => setF({ ...f, published: e.target.checked })} />Published (visible to students)</label></div>
            <div className="flex gap-2"><button className={btn}>{f.id ? 'Save changes' : 'Publish'}</button>{f.id && <button type="button" className={btn2} onClick={() => setF({})}>Cancel edit</button>}</div></form>
          {rows.map(a => <div key={a.id} className={card + ' mb-3'}><b>{a.title}</b> {a.priority === 'important' && <Badge tone="red">important</Badge>} {!a.published && <Badge tone="amber">draft</Badge>}<p className="whitespace-pre-wrap text-sm">{a.body}</p>
            <div className="mt-2 flex flex-wrap gap-2"><button className={btn2} onClick={() => { setF(a); scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button>
              <button className={btn2} onClick={() => run(sb.from('announcements').update({ published: !a.published }).eq('id', a.id), a.published ? 'Unpublished' : 'Published')}>{a.published ? 'Unpublish' : 'Publish'}</button>
              <button className={btn2 + ' !text-red-700'} onClick={() => confirm('Delete?') && run(sb.from('announcements').delete().eq('id', a.id), 'Deleted')}>Delete</button></div></div>)}{!rows.length && <Empty>No announcements.</Empty>}</>}
        {tab === 'feedback' && <>{rows.map(x => <div key={x.id} className={card + ' mb-3'}><p>{x.message}</p><p className="text-xs text-slate-600">{x.profiles?.full_name} · {x.rating ?? '–'}/5 · {x.sessions?.title ?? 'General'} · {fmt(x.created_at)}</p></div>)}{!rows.length && <Empty>No feedback yet.</Empty>}</>}
      </>}
    </main></div>
}

export default function App() {
  const [ses, setSes] = useState<Session | null>(null), [ready, setReady] = useState(false), [role, setRole] = useState<{ admin: boolean; student: boolean; blocked: boolean } | null>(null)
  const [recovering, setRecovering] = useState(false), [page, setPage] = useState('home'), [toast, setToast] = useState<{ m: string; bad?: boolean } | null>(null), [path, setPath] = useState(location.pathname), [unread, setUnread] = useState(0)
  const say: Say = useCallback((m, bad) => { setToast({ m, bad }); setTimeout(() => setToast(null), 3500) }, [])
  const nav = useCallback((p: string, replace?: boolean) => { history[replace ? 'replaceState' : 'pushState'](null, '', p); setPath(p) }, [])
  useEffect(() => {
    if (location.hash === '#admin') nav('/admin', true)
    sb.auth.getSession().then(({ data }) => { setSes(data.session); setReady(true) })
    const { data: l } = sb.auth.onAuthStateChange((e, s) => { if (e === 'PASSWORD_RECOVERY') setRecovering(true); setSes(s) }); const h = () => setPath(location.pathname)
    addEventListener('popstate', h); return () => { l.subscription.unsubscribe(); removeEventListener('popstate', h) }
  }, [nav])
  useEffect(() => {
    if (!ses) { setRole(null); return }
    (async () => { const a = await sb.rpc('is_admin'), s = await sb.from('students').select('blocked').eq('id', ses.user.id).maybeSingle()
      setRole({ admin: !!a.data, student: !!s.data, blocked: !!s.data?.blocked }) })()
  }, [ses])
  const uid = ses?.user.id, isStudent = !!role?.student && !role.blocked
  const countUnread = useCallback(async () => { if (!uid) return; const { count } = await sb.from('notifications').select('*', { count: 'exact', head: true }).eq('user_id', uid).eq('read', false); setUnread(count ?? 0) }, [uid])
  useEffect(() => { if (!isStudent) return; countUnread(); const t = setInterval(countUnread, 20000); return () => clearInterval(t) }, [isStudent, countUnread, page])
  const out = async () => { await sb.auth.signOut(); setRole(null) }
  const onAdmin = path === '/admin' || path.startsWith('/admin/')
  useEffect(() => {
    if (!onAdmin || !ready) return
    if (ses && role?.admin && path !== '/admin/dashboard') nav('/admin/dashboard', true)
    else if (!ses && path !== '/admin') nav('/admin', true)
  }, [onAdmin, ready, ses, role, path, nav])
  let body
  if (!configured) body = <div className="mx-auto max-w-lg p-8"><h1 className="text-xl font-bold">Setup needed</h1><p className="mt-2">Create a file named <b>.env</b> with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or set them in Vercel), then rebuild.</p></div>
  else if (recovering && ses) body = <NewPassword say={say} done={() => setRecovering(false)} />
  else if (!ready || (ses && !role)) body = <div className="p-8"><Skel /></div>
  else if (onAdmin) body = !ses ? <AdminLogin say={say} who={null} out={out} />
    : !role!.admin ? <AdminLogin say={say} who={ses.user.email ?? 'this account'} out={out} />
    : path === '/admin/dashboard' ? <Admin say={say} out={out} email={ses.user.email ?? ''} /> : <div className="p-8"><Skel /></div>
  else if (!ses) body = <AuthScreen say={say} />
  else if (!isStudent) body = <div className="mx-auto mt-16 max-w-md p-4"><div className={card + ' space-y-3'}>
    <p>{role!.blocked ? 'Your access is paused. Please contact the organisers.' : role!.admin ? 'This is an administrator account. Use the admin dashboard.' : 'No student profile found for this account.'}</p>
    <div className="flex gap-2">{role!.admin && <button className={btn} onClick={() => nav('/admin/dashboard')}>Open admin dashboard</button>}<button className={btn2} onClick={out}>Log out</button></div></div></div>
  else {
    const items = [['home', 'Home', 'home'], ['feed', 'Browse', 'feed'], ['ask', 'Ask', 'ask'], ['sessions', 'Sessions', 'cal'], ['notices', 'Notices', 'mega'], ['alerts', 'Alerts', 'bell'], ['connect', 'Connect', 'link'], ['me', 'Profile', 'user']]
    body = <><header className="p-3"><div className="neu mx-auto max-w-4xl p-3">
      <div className="mb-2 flex items-center"><div className="mr-auto"><div className="font-extrabold text-navy">Fusion Student Connect</div><div className="text-xs text-slate-600">Connect. Ask. Share. Learn.</div></div>
        <button className={btn2} onClick={out}>Log out</button></div>
      <nav aria-label="Main" className="flex gap-2 overflow-x-auto pb-2 pt-1">{items.map(([k, l, i]) => <button key={k} aria-pressed={page === k} onClick={() => setPage(k)} className="neu-btn relative flex shrink-0 items-center gap-2 px-3 py-1.5 text-sm font-semibold text-indigo-900"><Icon n={i} />{l}
        {k === 'alerts' && unread > 0 && <span className="rounded-full bg-red-600 px-1.5 text-xs text-white" aria-label={`${unread} unread`}>{unread}</span>}</button>)}</nav></div></header>
      <main className="mx-auto max-w-4xl p-4">{page === 'home' && <Home uid={uid!} say={say} go={setPage} />}{page === 'feed' && <HeartFeed uid={uid!} say={say} />}{page === 'ask' && <Ask uid={uid!} say={say} done={() => setPage('feed')} />}
        {page === 'sessions' && <Sessions uid={uid!} say={say} />}{page === 'notices' && <Notices say={say} />}{page === 'alerts' && <Alerts uid={uid!} go={setPage} changed={countUnread} />}
        {page === 'connect' && <><Head sub="Reach the Fusion team">Connect with us</Head><Links /><Feedback uid={uid!} say={say} /></>}{page === 'me' && <Me uid={uid!} />}</main></>
  }
  return <div className="min-h-screen">{body}
    {toast && <div role="status" className={'fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2 text-white shadow-lg ' + (toast.bad ? 'bg-red-700' : 'bg-navy')}>{toast.m}</div>}</div>
}
