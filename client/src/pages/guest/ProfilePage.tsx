import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Download,
  Lock,
  Shield,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { formatDateTimeId } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  LoginHistoryItem,
  NotificationPreferences,
  UserSessionItem,
} from "@/types";

type ProfileTab = "profile" | "security" | "notifications" | "privacy";

export function ProfilePage() {
  const { user, updateProfile, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Security states
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sessions, setSessions] = useState<UserSessionItem[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryItem[]>([]);
  const [loadingSecurity, setLoadingSecurity] = useState(false);

  // Notifications states
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);

  // Privacy states
  const [deleteReason, setDeleteReason] = useState("");

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone ?? "");
    }
  }, [user]);

  const loadSecurityData = async () => {
    setLoadingSecurity(true);
    try {
      const [sessRes, histRes] = await Promise.all([
        api.get<UserSessionItem[]>("/auth/sessions"),
        api.get<LoginHistoryItem[]>("/auth/login-history"),
      ]);
      setSessions(sessRes.data);
      setLoginHistory(histRes.data);
    } catch {
      // Ignore silent fetch error
    } finally {
      setLoadingSecurity(false);
    }
  };

  const loadPreferences = async () => {
    try {
      const res = await api.get<NotificationPreferences>("/notifications/preferences");
      setPrefs(res.data);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (activeTab === "security") {
      void loadSecurityData();
    } else if (activeTab === "notifications") {
      void loadPreferences();
    }
  }, [activeTab]);

  const handleSubmitProfile = async (e: FormEvent<HTMLFormElement>) => {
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
      setErrorMessage(
        err instanceof ApiError
          ? err.errors?.[0]?.message || err.message
          : "Gagal memperbarui profil"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      await api.post("/auth/change-password", { oldPassword, newPassword });
      setOldPassword("");
      setNewPassword("");
      setSuccessMessage("Password berhasil diubah dan sesi perangkat lain telah dicabut.");
      void loadSecurityData();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.errors?.[0]?.message || err.message
          : "Gagal mengubah password"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle2FA = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const enabled = Boolean(user?.twoFactorEnabled);
    try {
      await api.post(enabled ? "/auth/2fa/disable" : "/auth/2fa/enable");
      await refreshUser();
      setSuccessMessage(
        enabled
          ? "Verifikasi 2 langkah dinonaktifkan."
          : "Verifikasi 2 langkah (OTP Email) diaktifkan."
      );
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal memperbarui 2FA");
    }
  };

  const handleRevokeSession = async (id: number) => {
    try {
      await api.post(`/auth/sessions/${id}/revoke`);
      setSuccessMessage("Sesi perangkat berhasil dicabut.");
      void loadSecurityData();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal mencabut sesi");
    }
  };

  const handleLogoutAllDevices = async () => {
    try {
      await api.post("/auth/logout-all");
      logout();
      navigate("/login");
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal mengakhiri semua sesi");
    }
  };

  const handleTogglePref = async (key: keyof Omit<NotificationPreferences, "userId">) => {
    if (!prefs) return;
    const nextVal = !prefs[key];
    try {
      const res = await api.patch<NotificationPreferences>("/notifications/preferences", {
        [key]: nextVal,
      });
      setPrefs(res.data);
      setSuccessMessage("Preferensi notifikasi disimpan.");
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal menyimpan preferensi");
    }
  };

  const handleExportPersonalData = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await api.get<Record<string, unknown>>("/auth/privacy/export");
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hostelia-data-pribadi-${user?.id ?? "user"}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSuccessMessage("Salinan data pribadi berhasil diunduh.");
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal mengekspor data pribadi");
    }
  };

  const handleRequestDeletion = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await api.post<{ scheduledFor: string }>("/auth/privacy/delete-request", {
        reason: deleteReason.trim() || undefined,
      });
      setDeleteReason("");
      setSuccessMessage(
        `Permintaan penghapusan data tercatat (dijadwalkan: ${formatDateTimeId(res.data.scheduledFor)}).`
      );
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal mengajukan penghapusan");
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const tabs: Array<{ id: ProfileTab; label: string; icon: typeof UserIcon }> = [
    { id: "profile", label: "Profil", icon: UserIcon },
    { id: "security", label: "Keamanan & Sesi", icon: Shield },
    { id: "notifications", label: "Notifikasi", icon: Bell },
    { id: "privacy", label: "Privasi Data", icon: Lock },
  ];

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[780px] space-y-5">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#EFF6FF] text-[#2563EB] font-semibold"
                    : "text-[#525252] hover:bg-[#F8FAFC] hover:text-[#0A0A0A]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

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

        {activeTab === "profile" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl font-semibold tracking-tight">Profil</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitProfile} className="space-y-4" noValidate>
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
        ) : null}

        {activeTab === "security" ? (
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Ubah Password</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="old-pw" className="block text-sm font-medium text-[#0A0A0A]">
                        Password Lama
                      </label>
                      <Input
                        id="old-pw"
                        type="password"
                        value={oldPassword}
                        onChange={(e) => setOldPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="new-pw" className="block text-sm font-medium text-[#0A0A0A]">
                        Password Baru (min. 8 karakter, huruf & angka)
                      </label>
                      <Input
                        id="new-pw"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <Button type="submit" isLoading={submitting}>
                    Perbarui Password
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg font-semibold">Verifikasi 2 Langkah (2FA OTP)</CardTitle>
                  <p className="mt-1 text-xs text-[#525252]">
                    Kirim kode OTP 6 digit ke email setiap kali masuk dari perangkat baru.
                  </p>
                </div>
                <Button
                  type="button"
                  variant={user?.twoFactorEnabled ? "destructive" : "primary"}
                  size="sm"
                  onClick={() => void handleToggle2FA()}
                >
                  {user?.twoFactorEnabled ? "Nonaktifkan 2FA" : "Aktifkan 2FA"}
                </Button>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="text-lg font-semibold">Sesi Perangkat Aktif</CardTitle>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => void handleLogoutAllDevices()}
                >
                  Keluar Semua Perangkat
                </Button>
              </CardHeader>
              <CardContent>
                {loadingSecurity ? (
                  <p className="text-sm text-[#525252]">Memuat sesi...</p>
                ) : sessions.length === 0 ? (
                  <p className="text-sm text-[#525252]">Tidak ada sesi aktif tercatat.</p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {sessions.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <div>
                          <p className="font-medium text-[#0A0A0A]">
                            {s.deviceName}{" "}
                            {s.isCurrent ? (
                              <span className="ml-1 rounded bg-[#EFF6FF] px-1.5 py-0.5 text-xs font-semibold text-[#2563EB]">
                                Perangkat ini
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-[#525252] tabular-nums">
                            IP: {s.ipAddress ?? "-"} · Aktif: {formatDateTimeId(s.lastActiveAt)}
                          </p>
                        </div>
                        {!s.isCurrent ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleRevokeSession(s.id)}
                          >
                            Cabut
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Riwayat Login Terbaru</CardTitle>
              </CardHeader>
              <CardContent>
                {loginHistory.length === 0 ? (
                  <p className="text-sm text-[#525252]">Belum ada riwayat login.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-[#525252]">
                          <th className="px-3 py-2">Waktu</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">IP</th>
                          <th className="px-3 py-2">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                        {loginHistory.slice(0, 15).map((h) => (
                          <tr key={h.id}>
                            <td className="px-3 py-2 text-[#525252]">{formatDateTimeId(h.createdAt)}</td>
                            <td className="px-3 py-2 font-medium">
                              <span className={h.success ? "text-[#15803D]" : "text-[#B91C1C]"}>
                                {h.success ? "Berhasil" : "Gagal"}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[#525252]">{h.ipAddress ?? "-"}</td>
                            <td className="px-3 py-2 text-[#525252]">{h.reason ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeTab === "notifications" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Preferensi Notifikasi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!prefs ? (
                <p className="text-sm text-[#525252]">Memuat preferensi...</p>
              ) : (
                (
                  [
                    { key: "enableBooking", label: "Pembaruan Reservasi & Pembayaran" },
                    { key: "enableSecurity", label: "Peringatan Keamanan & Login Perangkat Baru" },
                    { key: "enablePromo", label: "Penawaran & Kode Promo Aktif" },
                    { key: "enableReport", label: "Ringkasan Laporan Terjadwal" },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between rounded-[8px] border border-[#E5E7EB] px-4 py-3"
                  >
                    <span className="text-sm font-medium text-[#0A0A0A]">{item.label}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant={prefs[item.key] ? "primary" : "outline"}
                      onClick={() => void handleTogglePref(item.key)}
                    >
                      {prefs[item.key] ? "Aktif" : "Nonaktif"}
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "privacy" ? (
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Ekspor Data Pribadi</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-[#525252]">
                  Unduh seluruh data profil, riwayat reservasi, ulasan, dan persetujuan privasi Anda dalam format JSON.
                </p>
                <Button type="button" variant="outline" onClick={() => void handleExportPersonalData()}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Unduh Data Pribadi (JSON)</span>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-[#B91C1C]">
                  Permintaan Penghapusan Data
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRequestDeletion} className="space-y-3">
                  <p className="text-sm text-[#525252]">
                    Ajukan penghapusan/anonimisasi data pribadi Anda. Permintaan diproses dalam 7 hari kerja setelah verifikasi.
                  </p>
                  <Input
                    type="text"
                    maxLength={500}
                    placeholder="Alasan permintaan penghapusan (opsional)"
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                  />
                  <Button type="submit" variant="destructive">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Ajukan Penghapusan Data</span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default ProfilePage;
