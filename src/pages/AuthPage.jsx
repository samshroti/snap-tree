import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [validating, setValidating] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);

  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      if (loading) return;

      if (!user) {
        if (active) {
          setIsAllowed(false);
          setValidating(false);
        }
        return;
      }

      // 1. If user abandoned onboarding midway, clear the incomplete session
      if (localStorage.getItem('snaptree_onboarding_pending') === 'true') {
        localStorage.removeItem('snaptree_onboarding_pending');
        await supabase.auth.signOut();
        if (active) {
          setIsAllowed(false);
          setValidating(false);
        }
        return;
      }

      // 2. Enforce "Ask again next visit" or 30-day session limit
      const isSessionOnly = localStorage.getItem('snaptree_session_only') === 'true';
      const hasActiveTabSession = sessionStorage.getItem('snaptree_session_only') === 'active';
      const expiresAt = Number(localStorage.getItem('snaptree_session_expires_at') || 0);

      if ((isSessionOnly && !hasActiveTabSession) || (expiresAt > 0 && Date.now() > expiresAt)) {
        localStorage.removeItem('snaptree_session_only');
        localStorage.removeItem('snaptree_session_expires_at');
        await supabase.auth.signOut();
        if (active) {
          setIsAllowed(false);
          setValidating(false);
        }
        return;
      }

      if (active) {
        setIsAllowed(true);
        setValidating(false);
      }
    };

    verifySession();
    return () => {
      active = false;
    };
  }, [user, loading]);

  if (loading || validating) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">
        Loading...
      </div>
    );
  }

  if (!isAllowed) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/auth?mode=login&redirect=${redirect}`} replace />;
  }

  return children;
}