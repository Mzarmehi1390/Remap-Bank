import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
  cmsRole: "admin" | "editor" | "author" | null;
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
  const [cmsRole, setCmsRole] = useState<"admin" | "editor" | "author" | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadFor(u: AuthUser) {
    const p = await apiGetProfile(u.id);
    if (p && p.is_active === false) {
      await apiSignOut();
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      setCmsRole(null);
      return;
    }
    setProfile(p);
  }

  useEffect(() => {
    let mounted = true;
    void apiAuthMe()
      .then(async (me) => {
        if (!mounted) return;
        if (!me) return;
        setUser({ id: me.id, email: me.email });
        setIsAdmin(me.isAdmin);
        setCmsRole(me.cmsRole);
        await loadFor({ id: me.id, email: me.email });
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function refreshProfile() {
    if (user) await loadFor(user);
  }

  async function signIn(email: string, password: string) {
    await apiSignIn(email, password);
    const me = await apiAuthMe();
    if (me) {
      const u = { id: me.id, email: me.email };
      setUser(u);
      setIsAdmin(me.isAdmin);
      setCmsRole(me.cmsRole);
      await loadFor(u);
    }
    qc.invalidateQueries();
  }

  async function signUp(fullName: string, email: string, password: string) {
    const r = await apiSignUp(fullName, email, password);
    const me = await apiAuthMe();
    if (me) {
      const u = { id: me.id, email: me.email };
      setUser(u);
      setIsAdmin(me.isAdmin);
      setCmsRole(me.cmsRole);
      await loadFor(u);
    }
    qc.invalidateQueries();
    return r;
  }

  async function signOut() {
    await apiSignOut();
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    setCmsRole(null);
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
    cmsRole,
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
