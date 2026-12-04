import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminModal";
import {
  FACILITY_ICON_OPTIONS,
  FacilityIcon,
} from "@/components/admin/FacilityIcon";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useAdminFacilities,
  useCreateFacility,
  useDeleteFacility,
  useUpdateFacility,
} from "@/hooks/useAdmin";
import { ApiError } from "@/lib/api";
import type { Facility } from "@/types";

export function AdminFacilitiesPage() {
  const { data: facilities, isLoading, isError, refetch } = useAdminFacilities();
  const createMutation = useCreateFacility();
  const updateMutation = useUpdateFacility();
  const deleteMutation = useDeleteFacility();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Facility | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("wifi");
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setIcon("wifi");
    setError(null);
    setOpen(true);
  };

  const openEdit = (fac: Facility) => {
    setEditing(fac);
    setName(fac.name);
    setIcon(fac.icon);
    setError(null);
    setOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          payload: { name: name.trim(), icon },
        });
      } else {
        await createMutation.mutateAsync({ name: name.trim(), icon });
      }
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menyimpan",
      );
    }
  };

  const handleDelete = async (fac: Facility) => {
    if (!window.confirm(`Hapus fasilitas "${fac.name}"?`)) return;
    try {
      await deleteMutation.mutateAsync(fac.id);
    } catch {
      // handled silently / kept simple
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
          Fasilitas
        </h1>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="p-4">
              <SkeletonBox className="h-6 w-36" />
            </Card>
          ))}
        </div>
      ) : isError || !facilities ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-[#0A0A0A]">Gagal memuat fasilitas</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {facilities.map((fac) => (
            <Card
              key={fac.id}
              className="flex items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] text-[#2563EB]">
                  <FacilityIcon name={fac.icon} className="h-4 w-4" />
                </div>
                <span className="truncate text-sm font-semibold text-[#0A0A0A]">
                  {fac.name}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openEdit(fac)}
                  aria-label={`Edit ${fac.name}`}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleDelete(fac)}
                  aria-label={`Hapus ${fac.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <AdminModal
        open={open}
        title={editing ? "Edit Fasilitas" : "Tambah Fasilitas"}
        onClose={() => setOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">Nama</label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Wi-Fi"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#525252]">Ikon</p>
            <div className="grid grid-cols-5 gap-2">
              {FACILITY_ICON_OPTIONS.map((key) => {
                const selected = icon === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIcon(key)}
                    className={`flex h-11 flex-col items-center justify-center rounded-[8px] border text-[10px] ${
                      selected
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                        : "border-[#E5E7EB] bg-[#FFFFFF] text-[#525252] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <FacilityIcon name={key} className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              isLoading={createMutation.isPending || updateMutation.isPending}
            >
              Simpan
            </Button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
