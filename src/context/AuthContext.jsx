import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext({});

// Modular OTP channel abstraction so SMS/phone OTP can be added cleanly later
export const otpProvider = {
  async sendSignupOtp({ channel = 'email', identifier, password, username }) {
    if (channel === 'email') {
      const { data, error } = await supabase.auth.signUp({
        email: identifier.trim(),
        password,
        options: { data: { username: username.trim() } },
      });
      if (error) throw error;
      return data;
    }
    if (channel === 'phone') {
      throw new Error('Phone/SMS OTP channel not enabled yet.');
    }
  },

  async verifySignupOtp({ channel = 'email', identifier, token, username }) {
    const verifyPayload =
      channel === 'email'
        ? { email: identifier.trim(), token: token.trim(), type: 'signup' }
        : { phone: identifier.trim(), token: token.trim(), type: 'sms' };

    const { data, error } = await supabase.auth.verifyOtp(verifyPayload);
    if (error) throw error;

    if (data?.user) {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: data.user.id,
        username: username.trim(),
        email: channel === 'email' ? identifier.trim().toLowerCase() : null,
        phone: channel === 'phone' ? identifier.trim() : null,
      });
      if (profileError) throw profileError;
    }
    return data;
  },
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(userId) {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    setProfile(data || null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      loadProfile(currentUser?.id).finally(() => setLoading(false));
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      loadProfile(currentUser?.id);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function loginWithUsernameOrEmail(loginId, password) {
    let emailToUse = loginId.trim();
    if (!emailToUse.includes('@')) {
      const { data: resolvedEmail, error: rpcError } = await supabase.rpc(
        'get_email_by_username',
        { p_username: emailToUse }
      );
      if (rpcError || !resolvedEmail) {
        throw new Error('No account found with that username.');
      }
      emailToUse = resolvedEmail;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailToUse,
      password,
    });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, loginWithUsernameOrEmail, signOut, refreshProfile: () => loadProfile(user?.id) }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);