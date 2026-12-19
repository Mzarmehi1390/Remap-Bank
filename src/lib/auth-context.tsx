import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CUSTOM_BACKEND } from "./backend";
import {
  apiAuthMe,
  apiChangePassword,
  apiGetProfile,
  apiSignIn,
  apiSignOut,
  apiSignUp,
  apiUpdateProfile,
  type Profile,
} from "./api";

export type AuthUser = { id: string; email: string | null };

type AuthState = {
  user: AuthUser | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<{ needsEmailConfirm: boolean }>;
  signOut: () => Promise<void>;
  updateProfile: (fullName: string, mobile: string | null) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadFor(u: AuthUser) {
    const p = await apiGetProfile(u.id);
    if (p && p.is_active === false) {
      await apiSignOut();
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      return;
    }
    setProfile(p);
  }

  useEffect(() => {
    let mounted = true;
    if (CUSTOM_BACKEND) {
      void apiAuthMe()
        .then(async (me) => {
          if (!mounted) return;
          if (!me) return;
          setUser({ id: me.id, email: me.email });
          setIsAdmin(me.isAdmin);
          await loadFor({ id: me.id, email: me.email });
        })
        .catch((e) => console.error(e))
        .finally(() => {
          if (mounted) setLoading(false);
        });
      return () => {
        mounted = false;
      };
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!mounted) return;
      if (s?.user) {
        const u = { id: s.user.id, email: s.user.email ?? null };
        setUser(u);
        // defer DB calls out of the auth callback
        setTimeout(async () => {
          if (!mounted) return;
          const p = await apiGetProfile(u.id);
          if (!mounted) return;
          setProfile(p);
          if (p && p.is_active === false) {
            void supabase.auth.signOut();
            return;
          }
          const me = await apiAuthMe();
          if (mounted) setIsAdmin(me?.isAdmin ?? false);
          setLoading(false);
        }, 0);
      } else {
        setUser(null);
        setProfile(null);
        setIsAdmin(false);
        setLoading(false);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        const u = { id: data.session.user.id, email: data.session.user.email ?? null };
        setUser(u);
        void apiGetProfile(u.id)
          .then(async (p) => {
            if (!mounted) return;
            setProfile(p);
            if (p && p.is_active === false) {
              void supabase.auth.signOut();
              return;
            }
            const me = await apiAuthMe();
            if (mounted) setIsAdmin(me?.isAdmin ?? false);
          })
          .finally(() => mounted && setLoading(false));
      } else setLoading(false);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function refreshProfile() {
    if (user) await loadFor(user);
  }

  async function signIn(email: string, password: string) {
    await apiSignIn(email, password);
    if (CUSTOM_BACKEND) {
      const me = await apiAuthMe();
      if (me) {
        const u = { id: me.id, email: me.email };
        setUser(u);
        setIsAdmin(me.isAdmin);
        await loadFor(u);
      }
    }
    qc.invalidateQueries();
  }

  async function signUp(fullName: string, email: string, password: string) {
    const r = await apiSignUp(fullName, email, password);
    if (CUSTOM_BACKEND) {
      const me = await apiAuthMe();
      if (me) {
        const u = { id: me.id, email: me.email };
        setUser(u);
        setIsAdmin(me.isAdmin);
        await loadFor(u);
      }
    }
    qc.invalidateQueries();
    return r;
  }

  async function signOut() {
    await apiSignOut();
    if (CUSTOM_BACKEND) {
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
    }
    qc.clear();
  }

  async function updateProfile(fullName: string, mobile: string | null) {
    if (!user) throw new Error("وارد حساب کاربری شوید");
    await apiUpdateProfile(user.id, { fullName, mobile });
    await refreshProfile();
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    if (!user) throw new Error("وارد حساب کاربری شوید");
    await apiChangePassword(user.id, user.email, currentPassword, newPassword);
  }

  const value: AuthState = {
    user,
    profile,
    isAdmin,
    loading,
    refreshProfile,
    signIn,
    signUp,
    signOut,
    updateProfile,
    changePassword,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
