import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ForgotPasswordResponseData {
  devResetUrl?: string;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setDevResetUrl(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Email wajib diisi");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<ForgotPasswordResponseData | null>(
        "/auth/forgot-password",
        { email: trimmedEmail },
      );
      setSuccessMessage(
        res.message || "Jika email terdaftar, tautan reset password telah dikirim.",
      );
      if (res.data?.devResetUrl) {
        setDevResetUrl(res.data.devResetUrl);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.errors?.[0]?.message || err.message);
      } else {
        setErrorMessage("Gagal memproses permintaan, silakan coba lagi");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-[1200px] items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
      <Card className="w-full max-w-[400px]">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-semibold tracking-tight">
            Lupa Password
          </CardTitle>
          <p className="text-sm text-[#525252]">
            Masukkan email akun Anda untuk menerima tautan reset password.
          </p>
        </CardHeader>
        <CardContent>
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

            {successMessage ? (
              <div
                role="status"
                className="space-y-3 rounded-[8px] border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-3 text-sm text-[#15803D]"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{successMessage}</span>
                </div>

                {devResetUrl ? (
                  <div className="border-t border-[#BBF7D0] pt-2.5">
                    <a
                      href={devResetUrl}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full justify-center bg-[#FFFFFF]",
                      )}
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>Buka Tautan Reset (Mode Dev)</span>
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-sm font-medium text-[#0A0A0A]"
              >
                Email
              </label>
              <Input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" isLoading={submitting}>
              Kirim Tautan
            </Button>

            <p className="pt-1 text-center text-sm text-[#525252]">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 rounded-[4px]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kembali ke Masuk</span>
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default ForgotPasswordPage;
