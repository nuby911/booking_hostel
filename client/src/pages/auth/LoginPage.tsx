import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, KeyRound, Mail } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AuthResponse } from "@/types";

interface LocationState {
  from?: {
    pathname: string;
    search?: string;
  };
}

export function LoginPage() {
  const {
    loginWithChallenge,
    completeTokenLogin,
    isAuthenticated,
    isLoading,
    user,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = location.state as LocationState | null;
  const fromPath = state?.from
    ? `${state.from.pathname}${state.from.search ?? ""}`
    : null;

  const [mode, setMode] = useState<"password" | "magic">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Auto-handle ?magicToken=... or ?verifyToken=... links cleanly
  useEffect(() => {
    const magicToken = searchParams.get("magicToken");
    const verifyToken = searchParams.get("verifyToken");

    if (magicToken) {
      setSubmitting(true);
      api
        .post<AuthResponse>("/auth/magic-link/verify", { token: magicToken })
        .then((res) => {
          completeTokenLogin(res.data.token, res.data.user);
          const dest = fromPath ?? (res.data.user.role === "admin" ? "/admin" : "/");
          navigate(dest, { replace: true });
        })
        .catch((err) => {
          setErrorMessage(
            err instanceof ApiError ? err.message : "Tautan masuk tidak valid atau kedaluwarsa"
          );
          setSearchParams({}, { replace: true });
        })
        .finally(() => setSubmitting(false));
      return;
    }

    if (verifyToken) {
      api
        .get<{ verified: boolean }>("/auth/verify-email/confirm", {
          params: { token: verifyToken },
        })
        .then(() => {
          setInfoMessage("Email Anda berhasil diverifikasi. Silakan masuk.");
          setSearchParams({}, { replace: true });
        })
        .catch((err) => {
          setErrorMessage(
            err instanceof ApiError ? err.message : "Token verifikasi email tidak valid"
          );
          setSearchParams({}, { replace: true });
        });
    }
  }, [searchParams, completeTokenLogin, fromPath, navigate, setSearchParams]);

  if (!isLoading && isAuthenticated) {
    const dest = fromPath ?? (user?.role === "admin" ? "/admin" : "/");
    return <Navigate to={dest} replace />;
  }

  const handlePasswordLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Email dan password wajib diisi");
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginWithChallenge({ email: email.trim(), password });
      if (result.requiresTwoFactor) {
        setChallengeToken(result.challengeToken);
        setInfoMessage(
          result.devOtpCode
            ? `Kode OTP 6 digit telah dikirim ke email Anda (Dev OTP: ${result.devOtpCode}).`
            : "Kode OTP 6 digit telah dikirim ke email Anda. Masukkan kode di bawah."
        );
        return;
      }
      const dest = fromPath ?? (result.user.role === "admin" ? "/admin" : "/");
      navigate(dest, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.errors?.[0]?.message || err.message);
      } else {
        setErrorMessage("Gagal masuk, silakan coba lagi");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!challengeToken || otpCode.trim().length !== 6) {
      setErrorMessage("Masukkan 6 digit kode OTP");
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await api.post<AuthResponse>("/auth/2fa/verify-login", {
        challengeToken,
        code: otpCode.trim(),
      });
      completeTokenLogin(res.data.token, res.data.user);
      const dest = fromPath ?? (res.data.user.role === "admin" ? "/admin" : "/");
      navigate(dest, { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Kode OTP tidak valid"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestMagicLink = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    if (!email.trim()) {
      setErrorMessage("Email wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ message: string; devMagicToken?: string }>(
        "/auth/magic-link/request",
        { email: email.trim() }
      );
      setInfoMessage(
        res.data.devMagicToken
          ? `${res.data.message} (Token lokal: ${res.data.devMagicToken.slice(0, 12)}...)`
          : res.data.message
      );
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Gagal mengirim tautan masuk"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-[1200px] items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
      <Card className="w-full max-w-[420px]">
        <CardHeader>
          <CardTitle className="text-2xl font-semibold tracking-tight">
            {challengeToken ? "Verifikasi 2 Langkah" : "Masuk"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-sm text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {infoMessage ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-[8px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2.5 text-sm text-[#15803D]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{infoMessage}</span>
            </div>
          ) : null}

          {challengeToken ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="otp-code" className="block text-sm font-medium text-[#0A0A0A]">
                  Kode OTP 6 Digit
                </label>
                <Input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  className="tracking-widest tabular-nums"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>
              <Button type="submit" className="w-full" isLoading={submitting}>
                Verifikasi & Masuk
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setChallengeToken(null);
                  setOtpCode("");
                  setInfoMessage(null);
                }}
              >
                Kembali ke Login
              </Button>
            </form>
          ) : mode === "password" ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-sm font-medium text-[#0A0A0A]">
                  Email
                </label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="block text-sm font-medium text-[#0A0A0A]">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 rounded-[4px]"
                  >
                    Lupa password?
                  </Link>
                </div>
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" className="w-full" isLoading={submitting}>
                Masuk
              </Button>

              <div className="border-t border-[#E5E7EB] pt-3">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setMode("magic");
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>Masuk dengan Magic Link</span>
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRequestMagicLink} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="magic-email" className="block text-sm font-medium text-[#0A0A0A]">
                  Email Akun
                </label>
                <Input
                  id="magic-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" isLoading={submitting}>
                Kirim Tautan Masuk Sekali Pakai
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setMode("password");
                  setErrorMessage(null);
                  setInfoMessage(null);
                }}
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Masuk dengan Password</span>
              </Button>
            </form>
          )}

          <p className="pt-1 text-center text-sm text-[#525252]">
            Belum punya akun?{" "}
            <Link
              to="/register"
              state={state ?? undefined}
              className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 rounded-[4px]"
            >
              Daftar
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default LoginPage;
