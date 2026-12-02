import Logo from '../components/Logo';
import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { otpProvider, useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';

  const [mode, setMode] = useState(initialMode); // 'login' | 'signup' | 'verify_otp' | 'forgot'
  const [channel, setChannel] = useState('email'); // 'email' (ready for 'phone')
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const { loginWithUsernameOrEmail } = useAuth();
  const navigate = useNavigate();

  async function handleSignup(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // Check username uniqueness first
      const { data: existing } = await supabase.rpc('get_email_by_username', {
        p_username: username.trim(),
      });
      if (existing) {
        throw new Error('That username is already taken.');
      }

      await otpProvider.sendSignupOtp({
        channel,
        identifier: email,
        password,
        username,
      });
      setMode('verify_otp');
      setMessage(`We sent a 6-digit verification code to ${email}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await otpProvider.verifySignupOtp({
        channel,
        identifier: email,
        token: otpCode,
        username,
      });
      navigate('/teams');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginWithUsernameOrEmail(loginId, password);
      navigate('/teams');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetErr) throw resetErr;
      setMessage('Password reset instructions sent to your email.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
        <Link to="/" className="inline-flex items-center gap-2 mb-6">
          <Logo size="sm" />
          <span className="font-bold text-lg">Snap Tree</span>
        </Link>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {message}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <h2 className="text-2xl font-bold">Welcome back</h2>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Username or Email</label>
              <input
                type="text"
                required
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="samarth or you@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-sm text-slate-400">Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(''); setMessage(''); }}
                  className="text-xs text-emerald-400 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <button
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Log in'}
            </button>
            <p className="text-sm text-slate-400 text-center">
              New to Snap Tree?{' '}
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); setMessage(''); }}
                className="text-emerald-400 hover:underline"
              >
                Create an account
              </button>
            </p>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-4">
            <h2 className="text-2xl font-bold">Create your account</h2>

            <div className="flex gap-2 p-1 bg-slate-800 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setChannel('email')}
                className={`flex-1 py-1.5 rounded-md font-medium ${
                  channel === 'email' ? 'bg-slate-700 text-white' : 'text-slate-400'
                }`}
              >
                Email OTP
              </button>
              <button
                type="button"
                disabled
                title="Phone/SMS OTP coming soon"
                className="flex-1 py-1.5 rounded-md font-medium text-slate-500 cursor-not-allowed"
              >
                Phone OTP (Soon)
              </button>
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-1">Unique Username</label>
              <input
                type="text"
                required
                pattern="[a-zA-Z0-9_]{3,20}"
                title="3–20 letters, numbers, or underscores"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="samarth_01"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Password (min 6 chars)</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <button
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Sending OTP...' : 'Send Verification Code'}
            </button>
            <p className="text-sm text-slate-400 text-center">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); setMessage(''); }}
                className="text-emerald-400 hover:underline"
              >
                Log in
              </button>
            </p>
          </form>
        )}

        {mode === 'verify_otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <h2 className="text-2xl font-bold">Verify your email</h2>
            <div>
              <label className="block text-sm text-slate-400 mb-1">6-Digit OTP Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none text-center tracking-widest text-xl font-mono"
              />
            </div>
            <button
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Verifying...' : 'Verify & Continue'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <h2 className="text-2xl font-bold">Reset password</h2>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Account Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:border-emerald-500 outline-none"
              />
            </div>
            <button
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setMessage(''); }}
              className="w-full text-sm text-slate-400 hover:text-white"
            >
              Back to login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}