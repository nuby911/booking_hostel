import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function ProfilePage() {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone ?? "");
    }
  }, [user]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage("Nama minimal 2 karakter");
      return;
    }

    setSubmitting(true);
    try {
      await updateProfile({
        name: name.trim(),
        phone: phone.trim() ? phone.trim() : null,
      });
      setSuccessMessage("Profil diperbarui");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.errors?.[0]?.message || err.message);
      } else {
        setErrorMessage("Gagal memperbarui profil");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[480px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-semibold tracking-tight">Profil</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {errorMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-sm text-[#B91C1C]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              {successMessage ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-[8px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2.5 text-sm text-[#15803D]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{successMessage}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="profile-name" className="block text-sm font-medium text-[#0A0A0A]">
                  Nama
                </label>
                <Input
                  id="profile-name"
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-email" className="block text-sm font-medium text-[#0A0A0A]">
                  Email
                </label>
                <Input
                  id="profile-email"
                  name="email"
                  type="email"
                  value={user?.email ?? ""}
                  readOnly
                  disabled
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-phone" className="block text-sm font-medium text-[#0A0A0A]">
                  Telepon
                </label>
                <Input
                  id="profile-phone"
                  name="phone"
                  type="tel"
                  placeholder="081234567890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <Button type="submit" isLoading={submitting} className="sm:min-w-[140px]">
                  Simpan
                </Button>
                <Button type="button" variant="destructive" onClick={handleLogout}>
                  Keluar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default ProfilePage;
