import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext({ user: null, loading: true });

export const ONBOARDING_PENDING_KEY = 'snaptree_onboarding_pending';
export const SESSION_EXPIRY_KEY = 'snaptree_session_expires_at';
export const SESSION_ONLY_KEY = 'snaptree_session_only';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const validateAndSetSession = async (session) => {
      const currentUser = session?.user ?? null;

      if (!currentUser) {
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      // 1. Check if user chose "Ask again next visit" or 30-day session expired
      const isSessionOnly = localStorage.getItem(SESSION_ONLY_KEY) === 'true';
      const hasActiveTabSession = sessionStorage.getItem(SESSION_ONLY_KEY) === 'active';
      const expiresAt = Number(localStorage.getItem(SESSION_EXPIRY_KEY) || 0);

      if ((isSessionOnly && !hasActiveTabSession) || (expiresAt > 0 && Date.now() > expiresAt)) {
        localStorage.removeItem(SESSION_ONLY_KEY);
        localStorage.removeItem(SESSION_EXPIRY_KEY);
        localStorage.removeItem(ONBOARDING_PENDING_KEY);
        await supabase.auth.signOut();
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      // 2. If user abandoned onboarding midway and opened any page fresh, forget their incomplete verification
      const isOnboardingPending = localStorage.getItem(ONBOARDING_PENDING_KEY) === 'true';
      const isOnAuthRoute = window.location.pathname.startsWith('/auth');

      if (isOnboardingPending && !isOnAuthRoute) {
        localStorage.removeItem(ONBOARDING_PENDING_KEY);
        localStorage.removeItem('pending_invite_code');
        await supabase.auth.signOut();
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      if (active) {
        setUser(currentUser);
        setLoading(false);
      }
    };

    // Initial check when the website opens
    supabase.auth.getSession().then(({ data: { session } }) => {
      validateAndSetSession(session);
    });

    // Listen for login / logout / OTP verification changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      validateAndSetSession(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);