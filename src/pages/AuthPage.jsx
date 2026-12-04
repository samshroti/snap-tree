import { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Users,
  ShieldCheck,
} from 'lucide-react';

const ONBOARDING_PENDING_KEY = 'snaptree_onboarding_pending';
const SESSION_EXPIRY_KEY = 'snaptree_session_expires_at';
const SESSION_ONLY_KEY = 'snaptree_session_only';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export default function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const mode = searchParams.get('mode') || 'login';
  const rawRedirect = searchParams.get('redirect');
  const redirectParam =
    rawRedirect && !rawRedirect.startsWith('/auth') ? rawRedirect : null;

  // Shared state
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberOption, setRememberOption] = useState('30d');

  // Forgot password OTP state
  const [forgotStep, setForgotStep] = useState('none');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Signup & Join verification state
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [inviteCode, setInviteCode] = useState('');

  // Onboarding profile state
  const [needsProfile, setNeedsProfile] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [username, setUsername] = useState('');
  const [dob, setDob] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [gender, setGender] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  const justVerifiedRef = useRef(false);

  // Reset frozen spinner state when returning via browser Back button (bfcache)
  useEffect(() => {
    const resetSpinners = () => {
      setGoogleLoading(false);
      setLoading(false);
    };

    window.addEventListener('pageshow', resetSpinners);
    window.addEventListener('focus', resetSpinners);
    return () => {
      window.removeEventListener('pageshow', resetSpinners);
      window.removeEventListener('focus', resetSpinners);
    };
  }, []);

  const applySessionPreference = (option) => {
    localStorage.removeItem(ONBOARDING_PENDING_KEY);
    if (option === '30d') {
      localStorage.setItem(SESSION_EXPIRY_KEY, String(Date.now() + THIRTY_DAYS_MS));
      localStorage.removeItem(SESSION_ONLY_KEY);
      sessionStorage.removeItem(SESSION_ONLY_KEY);
    } else {
      localStorage.removeItem(SESSION_EXPIRY_KEY);
      localStorage.setItem(SESSION_ONLY_KEY, 'true');
      sessionStorage.setItem(SESSION_ONLY_KEY, 'active');
    }
  };

  const resetAuthFormState = () => {
    setError('');
    setInfo('');
    setForgotStep('none');
    setOtpSent(false);
    setOtp('');
    setEmail('');
    setNeedsProfile(false);
    justVerifiedRef.current = false;
  };

  const clearIncompleteVerification = async () => {
    localStorage.removeItem(ONBOARDING_PENDING_KEY);
    localStorage.removeItem('pending_invite_code');
    resetAuthFormState();
    await supabase.auth.signOut();
  };

  const handleDobPartChange = (part, value) => {
    const nextDay = part === 'day' ? value : dobDay;
    const nextMonth = part === 'month' ? value : dobMonth;
    const nextYear = part === 'year' ? value : dobYear;

    if (part === 'day') setDobDay(value);
    if (part === 'month') setDobMonth(value);
    if (part === 'year') setDobYear(value);

    if (nextDay && nextMonth && nextYear) {
      setDob(`${nextYear}-${nextMonth.padStart(2, '0')}-${nextDay.padStart(2, '0')}`);
    } else {
      setDob('');
    }
  };

  const switchMode = async (nextMode) => {
    if (needsProfile || localStorage.getItem(ONBOARDING_PENDING_KEY) === 'true') {
      await clearIncompleteVerification();
    } else {
      resetAuthFormState();
    }
    setSearchParams(
      redirectParam ? { mode: nextMode, redirect: redirectParam } : { mode: nextMode }
    );
  };

  useEffect(() => {
    let active = true;

    const checkSessionAndProfile = async () => {
      if (!user) {
        setNeedsProfile(false);
        return;
      }
      if (forgotStep === 'newpass') return;

      const isSessionOnly = localStorage.getItem(SESSION_ONLY_KEY) === 'true';
      const hasActiveTabSession = sessionStorage.getItem(SESSION_ONLY_KEY) === 'active';
      const expiresAt = Number(localStorage.getItem(SESSION_EXPIRY_KEY) || 0);

      if ((isSessionOnly && !hasActiveTabSession) || (expiresAt > 0 && Date.now() > expiresAt)) {
        localStorage.removeItem(SESSION_ONLY_KEY);
        localStorage.removeItem(SESSION_EXPIRY_KEY);
        await supabase.auth.signOut();
        return;
      }

      setCheckingProfile(true);
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, username')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;
      setCheckingProfile(false);

      if (!profile) {
        const wasAbandoned =
          localStorage.getItem(ONBOARDING_PENDING_KEY) === 'true' && !justVerifiedRef.current;

        if (wasAbandoned) {
          await clearIncompleteVerification();
          return;
        }

        localStorage.setItem(ONBOARDING_PENDING_KEY, 'true');
        setNeedsProfile(true);
      } else {
        localStorage.removeItem(ONBOARDING_PENDING_KEY);
        const pendingInvite = localStorage.getItem('pending_invite_code');
        if (pendingInvite) {
          localStorage.removeItem('pending_invite_code');
          navigate(`/join/${pendingInvite}`, { replace: true });
        } else if (redirectParam) {
          navigate(redirectParam, { replace: true });
        } else {
          navigate('/teams', { replace: true });
        }
      }
    };

    checkSessionAndProfile();
    return () => {
      active = false;
    };
  }, [user, forgotStep, navigate, redirectParam]);

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    justVerifiedRef.current = true;
    localStorage.removeItem(ONBOARDING_PENDING_KEY);

    if (mode === 'login') {
      applySessionPreference(rememberOption);
    } else {
      applySessionPreference('30d');
    }

    if (mode === 'join' && inviteCode.trim()) {
      const cleanCode = inviteCode.trim().split('/').pop();
      localStorage.setItem('pending_invite_code', cleanCode);
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth?mode=${mode}`,
      },
    });
    if (error) {
      setError(error.message);
      setGoogleLoading(false);
    }
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let loginEmail = identifier.trim();
      if (!loginEmail.includes('@')) {
        const { data: resolvedEmail, error: rpcError } = await supabase.rpc(
          'get_email_by_username',
          { p_username: loginEmail }
        );
        if (rpcError || !resolvedEmail) {
          throw new Error('No account found with that username.');
        }
        loginEmail = resolvedEmail;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });
      if (signInError) throw signInError;

      applySessionPreference(rememberOption);
    } catch (err) {
      setError(err.message || 'Invalid login credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: resetEmail.trim(),
    });
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      setForgotStep('otp');
      setInfo(`Verification code sent to ${resetEmail.trim()}`);
    }
  };

  const handleVerifyResetOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email: resetEmail.trim(),
      token: resetOtp.trim(),
      type: 'email',
    });
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      setInfo('Verified! Enter your new password below.');
      setForgotStep('newpass');
    }
  };

  const handleSaveNewPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      applySessionPreference('30d');
      setForgotStep('none');
      navigate('/teams', { replace: true });
    }
  };

  const handleSendSignupOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    if (mode === 'join' && inviteCode.trim()) {
      const cleanCode = inviteCode.trim().split('/').pop();
      localStorage.setItem('pending_invite_code', cleanCode);
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
    });
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      setOtpSent(true);
    }
  };

  const handleVerifySignupOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    justVerifiedRef.current = true;

    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otp.trim(),
      type: 'email',
    });
    setLoading(false);
    if (error) {
      justVerifiedRef.current = false;
      setError(error.message);
    }
  };

  const handleCompleteProfile = async (e) => {
    e.preventDefault();
    setError('');

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setError('Username must be 3–20 characters (letters, numbers, or underscores only).');
      return;
    }
    if (!dob) {
      setError('Please select your complete date of birth (Day, Month, and Year).');
      return;
    }
    if (!gender) {
      setError('Please select your gender.');
      return;
    }

    setLoading(true);
    try {
      const { data: existingEmail } = await supabase.rpc('get_email_by_username', {
        p_username: cleanUsername,
      });
      if (existingEmail) {
        throw new Error('That username is already taken. Please choose another.');
      }

      if (signupPassword.trim()) {
        if (signupPassword.trim().length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const { error: passErr } = await supabase.auth.updateUser({
          password: signupPassword.trim(),
        });
        if (passErr) throw passErr;
      }

      const { error: insertErr } = await supabase.from('profiles').insert({
        id: user.id,
        username: cleanUsername,
        email: user.email,
        dob,
        gender,
        avatar_url: user.user_metadata?.avatar_url || null,
      });
      if (insertErr) {
        if (insertErr.code === '23505') {
          throw new Error('That username is already taken. Please choose another.');
        }
        throw insertErr;
      }

      applySessionPreference('30d');
      justVerifiedRef.current = false;
      setNeedsProfile(false);

      const pendingInvite = localStorage.getItem('pending_invite_code');
      if (pendingInvite) {
        localStorage.removeItem('pending_invite_code');
        navigate(`/join/${pendingInvite}`, { replace: true });
      } else if (redirectParam) {
        navigate(redirectParam, { replace: true });
      } else {
        navigate('/teams', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setLoading(false);
    }
  };

  if (checkingProfile) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">
        Preparing your Snap Tree account...
      </div>
    );
  }

  if (user && needsProfile) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium truncate">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">Verified: {user.email}</span>
            </div>
            <button
              type="button"
              onClick={clearIncompleteVerification}
              className="text-xs text-slate-400 hover:text-amber-400 underline shrink-0 cursor-pointer"
            >
              Use different email
            </button>
          </div>

          <h1 className="text-2xl font-bold mb-1">Complete your profile</h1>
          <p className="text-sm text-slate-400 mb-6">
            Choose a unique username and tell us a bit about yourself to finish setting up Snap Tree.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleCompleteProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Unique Username *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. samarth_01"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Date of Birth *
              </label>
              <div className="grid grid-cols-3 gap-2">
                <select
                  required
                  value={dobDay}
                  onChange={(e) => handleDobPartChange('day', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Day</option>
                  {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  required
                  value={dobMonth}
                  onChange={(e) => handleDobPartChange('month', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Month</option>
                  {[
                    ['1', 'Jan'],
                    ['2', 'Feb'],
                    ['3', 'Mar'],
                    ['4', 'Apr'],
                    ['5', 'May'],
                    ['6', 'Jun'],
                    ['7', 'Jul'],
                    ['8', 'Aug'],
                    ['9', 'Sep'],
                    ['10', 'Oct'],
                    ['11', 'Nov'],
                    ['12', 'Dec'],
                  ].map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  required
                  value={dobYear}
                  onChange={(e) => handleDobPartChange('year', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">Year</option>
                  {Array.from({ length: 80 }, (_, i) => String(new Date().getFullYear() - 5 - i)).map(
                    (y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Gender *
              </label>
              <select
                required
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">Select...</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Create Password (for username/password login)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save & Continue to Snap Tree'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <Link to="/" className="flex items-center justify-center gap-2.5 mb-6">
          <img src="/favicon.svg" alt="Snap Tree" className="w-9 h-9 rounded-xl" />
          <span className="text-xl font-bold tracking-tight">Snap Tree</span>
        </Link>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 mb-6 text-xs font-semibold">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`py-2 rounded-lg transition cursor-pointer ${
              mode === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`py-2 rounded-lg transition cursor-pointer ${
              mode === 'signup' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Get Started
          </button>
          <button
            type="button"
            onClick={() => switchMode('join')}
            className={`py-2 rounded-lg transition cursor-pointer ${
              mode === 'join' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Join a Team
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {info}
          </div>
        )}

        {mode === 'login' && forgotStep === 'none' && (
          <>
            <h1 className="text-2xl font-bold text-center mb-1">Welcome back</h1>
            <p className="text-sm text-slate-400 text-center mb-6">
              Log in with your unique username or email address
            </p>

            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Username or Email Address
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="samarth_01 or you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-400">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setForgotStep('email');
                    }}
                    className="text-xs text-emerald-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label
                  htmlFor="remember-select"
                  className="flex items-center gap-1.5 text-xs text-slate-400"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Keep me signed in:</span>
                </label>
                <select
                  id="remember-select"
                  value={rememberOption}
                  onChange={(e) => setRememberOption(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="30d">For 30 days</option>
                  <option value="session">Ask again next visit</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Log In'}
              </button>
            </form>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-slate-900 px-3 text-slate-500">or</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 transition disabled:opacity-50 cursor-pointer"
            >
              {googleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Continue with Google'}
            </button>
          </>
        )}

        {mode === 'login' && forgotStep !== 'none' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-center">Reset Password via OTP</h1>

            {forgotStep === 'email' && (
              <form onSubmit={handleSendResetOtp} className="space-y-4">
                <p className="text-xs text-slate-400 text-center">
                  Enter your registered email address and we will send you a 6-digit verification code.
                </p>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {loading ? 'Sending...' : 'Send OTP Code'}
                </button>
              </form>
            )}

            {forgotStep === 'otp' && (
              <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                <input
                  type="text"
                  required
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value)}
                  placeholder="6-digit OTP"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-center tracking-widest font-mono text-lg focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Verify Code'}
                </button>
              </form>
            )}

            {forgotStep === 'newpass' && (
              <form onSubmit={handleSaveNewPassword} className="space-y-4">
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {loading ? 'Updating...' : 'Update Password & Sign In'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setForgotStep('none');
                setError('');
                setInfo('');
              }}
              className="w-full text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Back to Log In
            </button>
          </div>
        )}

        {(mode === 'signup' || mode === 'join') && (
          <>
            <h1 className="text-2xl font-bold text-center mb-1">
              {mode === 'join' ? 'Join a Team' : 'Create your account'}
            </h1>
            <p className="text-sm text-slate-400 text-center mb-6">
              {mode === 'join'
                ? 'Verify your account to accept a team invite or browse your teams'
                : 'Step 1: Verify your email to set up your Snap Tree profile'}
            </p>

            {mode === 'join' && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Team Invite Code or Link (Optional)
                </label>
                <div className="relative">
                  <Users className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Paste invite code or link..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 transition disabled:opacity-50 cursor-pointer"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              )}
              Continue with Google
            </button>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-slate-900 px-3 text-slate-500">or verify with email code</span>
              </div>
            </div>

            {!otpSent ? (
              <form onSubmit={handleSendSignupOtp} className="space-y-4">
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      Send Verification Code <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifySignupOtp} className="space-y-4">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      Code sent to <strong>{email}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtp('');
                    }}
                    className="text-emerald-200 hover:text-white underline shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-center tracking-widest font-mono text-lg focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Verify Email'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}