import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type VerifyState = "checking" | "valid" | "invalid";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [verifyState, setVerifyState] = useState<VerifyState>(
    token ? "checking" : "invalid",
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifyState("invalid");
      return;
    }

    let cancelled = false;
    setVerifyState("checking");

    api
      .get<{ valid: boolean }>("/auth/reset-password/verify", {
        params: { token },
      })
      .then((res) => {
        if (!cancelled) {
          setVerifyState(res.data?.valid ? "valid" : "invalid");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVerifyState("invalid");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage("Password minimal 6 karakter");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("Konfirmasi password tidak cocok");
      return;
    }

    setSubmitting(true);
    try {
      await api.post<{ reset: boolean }>("/auth/reset-password", {
        token,
        newPassword,
      });
      setIsDone(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.errors?.[0]?.message || err.message);
      } else {
        setErrorMessage("Gagal memperbarui password, silakan coba lagi");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-[1200px] items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
      <Card className="w-full max-w-[400px]">
        <CardHeader>
          <CardTitle className="text-2xl font-semibold tracking-tight">
            Reset Password
          </CardTitle>
        </CardHeader>
        <CardContent>
          {verifyState === "checking" ? (
            <div className="space-y-3 py-2">
              <SkeletonBox className="h-5 w-48" />
              <SkeletonBox className="h-10 w-full" />
              <SkeletonBox className="h-10 w-full" />
            </div>
          ) : isDone ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2 rounded-[8px] border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-3 text-sm text-[#15803D]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Password berhasil diperbarui. Silakan masuk dengan password
                  baru Anda.
                </span>
              </div>

              <Link
                to="/login"
                className={cn(
                  buttonVariants({ variant: "primary" }),
                  "w-full justify-center",
                )}
              >
                Masuk
              </Link>
            </div>
          ) : verifyState === "invalid" ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-sm text-[#B91C1C]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Tautan reset password tidak valid atau sudah kedaluwarsa.
                </span>
              </div>

              <Link
                to="/forgot-password"
                className={cn(
                  buttonVariants({ variant: "primary" }),
                  "w-full justify-center",
                )}
              >
                Minta Tautan Baru
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {errorMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-sm text-[#B91C1C]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-password"
                  className="block text-sm font-medium text-[#0A0A0A]"
                >
                  Password Baru
                </label>
                <Input
                  id="reset-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-sm font-medium text-[#0A0A0A]"
                >
                  Konfirmasi Password
                </label>
                <Input
                  id="reset-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Ulangi password baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" className="w-full" isLoading={submitting}>
                Simpan Password
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default ResetPasswordPage;
