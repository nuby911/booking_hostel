import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  api,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from "@/lib/api";
import type { AuthResponse, TwoFactorChallengeResponse, User } from "@/types";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone?: string | null;
  password: string;
}

export interface UpdateProfilePayload {
  name?: string;
  phone?: string | null;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  loginWithChallenge: (
    payload: LoginPayload
  ) => Promise<
    | { requiresTwoFactor: true; challengeToken: string; devOtpCode?: string }
    | { requiresTwoFactor: false; user: User }
  >;
  completeTokenLogin: (token: string, user: User) => void;
  refreshUser: () => Promise<void>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => void;
  updateProfile: (payload: UpdateProfilePayload) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const initialToken = getStoredToken();
    if (!initialToken) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    api
      .get<User>("/auth/me")
      .then((res) => {
        if (!cancelled) {
          setUser(res.data);
          setToken(initialToken);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearStoredToken();
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const completeTokenLogin = useCallback((nextToken: string, nextUser: User) => {
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get<User>("/auth/me");
    setUser(res.data);
  }, []);

  const loginWithChallenge = useCallback(async (payload: LoginPayload) => {
    const res = await api.post<AuthResponse | TwoFactorChallengeResponse>(
      "/auth/login",
      payload
    );
    if ("requiresTwoFactor" in res.data && res.data.requiresTwoFactor) {
      return {
        requiresTwoFactor: true as const,
        challengeToken: res.data.challengeToken,
        devOtpCode: res.data.devOtpCode,
      };
    }
    const authData = res.data as AuthResponse;
    setStoredToken(authData.token);
    setToken(authData.token);
    setUser(authData.user);
    return { requiresTwoFactor: false as const, user: authData.user };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<User> => {
    const result = await loginWithChallenge(payload);
    if (result.requiresTwoFactor) {
      throw new Error("Verifikasi dua langkah (OTP) diperlukan");
    }
    return result.user;
  }, [loginWithChallenge]);

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    const cleanedPhone = payload.phone?.trim() ? payload.phone.trim() : null;
    const res = await api.post<AuthResponse>("/auth/register", {
      name: payload.name.trim(),
      email: payload.email.trim(),
      phone: cleanedPhone,
      password: payload.password,
    });
    setStoredToken(res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const updateProfile = useCallback(async (payload: UpdateProfilePayload): Promise<User> => {
    const body: UpdateProfilePayload = {};
    if (payload.name !== undefined) {
      body.name = payload.name.trim();
    }
    if (payload.phone !== undefined) {
      body.phone = payload.phone?.trim() ? payload.phone.trim() : null;
    }
    const res = await api.patch<User>("/auth/me", body);
    setUser(res.data);
    return res.data;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      login,
      loginWithChallenge,
      completeTokenLogin,
      refreshUser,
      register,
      logout,
      updateProfile,
    }),
    [
      user,
      token,
      isLoading,
      login,
      loginWithChallenge,
      completeTokenLogin,
      refreshUser,
      register,
      logout,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
