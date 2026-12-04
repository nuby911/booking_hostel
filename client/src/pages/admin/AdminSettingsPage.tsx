import { useEffect, useState, type FormEvent } from "react";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAdminSettings, useUpdateAdminSettings } from "@/hooks/useAdmin";
import { ApiError } from "@/lib/api";

export function AdminSettingsPage() {
  const { data, isLoading, isError, refetch } = useAdminSettings();
  const updateMutation = useUpdateAdminSettings();

  const [hostelName, setHostelName] = useState("HOSTELIA");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [checkinTime, setCheckinTime] = useState("14:00");
  const [checkoutTime, setCheckoutTime] = useState("12:00");
  const [description, setDescription] = useState("");
  const [policies, setPolicies] = useState("");
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!data) return;
    setHostelName(data.hostelName);
    setAddress(data.address);
    setPhone(data.phone);
    setEmail(data.email);
    setCheckinTime(data.checkinTime);
    setCheckoutTime(data.checkoutTime);
    setDescription(data.description ?? "");
    setPolicies(data.policies ?? "");
  }, [data]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await updateMutation.mutateAsync({
        hostelName: hostelName.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        checkinTime: checkinTime.trim(),
        checkoutTime: checkoutTime.trim(),
        description: description.trim() || null,
        policies: policies.trim() || null,
      });
      setStatusMsg({ type: "ok", text: "Pengaturan disimpan" });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Gagal menyimpan pengaturan",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-[680px] space-y-6">
        <SkeletonBox className="h-8 w-40" />
        <Card className="space-y-4 p-6">
          <SkeletonBox className="h-10 w-full" />
          <SkeletonBox className="h-10 w-full" />
          <SkeletonBox className="h-24 w-full" />
        </Card>
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <p className="text-sm text-[#0A0A0A]">Gagal memuat pengaturan</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Coba Lagi
        </Button>
      </Card>
    );
  }

  return (
    <div className="max-w-[680px] space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
        Pengaturan
      </h1>

      <Card className="p-5 sm:p-6">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {statusMsg ? (
            <div
              role={statusMsg.type === "err" ? "alert" : "status"}
              className={`rounded-[8px] border px-4 py-2.5 text-sm ${
                statusMsg.type === "err"
                  ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                  : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
              }`}
            >
              {statusMsg.text}
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">Nama</label>
            <Input
              required
              value={hostelName}
              onChange={(e) => setHostelName(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">Alamat</label>
            <Input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Telepon
              </label>
              <Input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Email
              </label>
              <Input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Check-in
              </label>
              <Input
                required
                type="time"
                value={checkinTime}
                onChange={(e) => setCheckinTime(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Check-out
              </label>
              <Input
                required
                type="time"
                value={checkoutTime}
                onChange={(e) => setCheckoutTime(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">
              Deskripsi
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">
              Kebijakan
            </label>
            <textarea
              rows={4}
              value={policies}
              onChange={(e) => setPolicies(e.target.value)}
              className="w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex justify-end border-t border-[#E5E7EB] pt-4">
            <Button type="submit" isLoading={updateMutation.isPending}>
              Simpan
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
