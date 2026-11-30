import { useEffect, useState, createContext, useContext, type ReactNode } from 'react';
import { supabase, type AppUser } from './supabase';

type AuthState = {
  user: AppUser | null;
  loading: boolean;
};

const AuthContext = createContext<AuthState>({ user: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadProfile(userId: string) {
      const { data, error } = await supabase
        .from('app_users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (!mounted) return;
      if (error || !data) {
        // پروفایل وجود ندارد؛ آن را می‌سازیم
        const { data: session } = await supabase.auth.getSession();
        const email = session.session?.user.email ?? '';
        const fullName =
          (session.session?.user.user_metadata?.full_name as string | undefined) ?? email.split('@')[0];
        const { data: created } = await supabase
          .from('app_users')
          .upsert({ id: userId, email, full_name: fullName, role: 'assessor' })
          .select()
          .maybeSingle();
        setUser(created ?? null);
      } else {
        setUser(data);
      }
      setLoading(false);
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        loadProfile(data.session.user.id);
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        if (session?.user) {
          await loadProfile(session.user.id);
        } else {
          setUser(null);
          setLoading(false);
        }
      })();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={{ user, loading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
