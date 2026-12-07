import { useState } from 'react';
import { BrainCircuit, Loader2 } from 'lucide-react';
import { authApi, authToken } from '../lib/api';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', fullName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await authApi.login({ username: form.username.trim(), password: form.password })
          : await authApi.register({ ...form, username: form.username.trim(), email: form.email.trim() || undefined });
      authToken.set(res.token);
      onAuthenticated(res.data);
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-900">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-lg dark:border-slate-700 dark:bg-slate-800" aria-label={mode === 'login' ? 'Sign in' : 'Create account'}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600">
            <BrainCircuit className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">AI Academic Hub</h1>
            <p className="text-xs text-slate-500">{mode === 'login' ? 'Sign in to your library' : 'Create your account'}</p>
          </div>
        </div>

        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          {mode === 'login' ? 'Username or email' : 'Username'}
          <input className={`${input} mt-1`} name="username" autoComplete="username" value={form.username} onChange={set('username')} required />
        </label>
        {mode === 'register' && (
          <>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Full name
              <input className={`${input} mt-1`} name="fullName" autoComplete="name" value={form.fullName} onChange={set('fullName')} required />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Email (optional)
              <input className={`${input} mt-1`} type="email" name="email" autoComplete="email" value={form.email} onChange={set('email')} />
            </label>
          </>
        )}
        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Password
          <input className={`${input} mt-1`} type="password" name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : undefined} value={form.password} onChange={set('password')} required />
          {mode === 'register' && <span className="mt-1 block text-[10px] font-normal text-slate-400">At least 8 characters.</span>}
        </label>

        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

        <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
        <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }} className="w-full text-center text-xs font-medium text-blue-600 hover:underline">
          {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}
