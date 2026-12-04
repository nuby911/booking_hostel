import { useState, type ChangeEvent, type FormEvent } from "react";
import { Images, Pencil, Plus, Star, Trash2, Upload } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminModal";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useAdminFacilities,
  useAdminRooms,
  useCreateAdminRoom,
  useDeleteAdminRoom,
  useDeleteRoomImage,
  useSetPrimaryRoomImage,
  useUpdateAdminRoom,
  useUploadRoomImage,
} from "@/hooks/useAdmin";
import { ApiError } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import type { AdminRoomItem, RoomStatus } from "@/types";

interface RoomFormState {
  roomNumber: string;
  name: string;
  description: string;
  capacity: string;
  pricePerNight: string;
  status: RoomStatus;
  facilityIds: number[];
}

const EMPTY_FORM: RoomFormState = {
  roomNumber: "",
  name: "",
  description: "",
  capacity: "2",
  pricePerNight: "200000",
  status: "active",
  facilityIds: [],
};

export function AdminRoomsPage() {
  const { data: rooms, isLoading, isError, refetch } = useAdminRooms();
  const { data: facilities } = useAdminFacilities();

  const createMutation = useCreateAdminRoom();
  const updateMutation = useUpdateAdminRoom();
  const deleteMutation = useDeleteAdminRoom();
  const uploadImageMutation = useUploadRoomImage();
  const setPrimaryMutation = useSetPrimaryRoomImage();
  const deleteImageMutation = useDeleteRoomImage();

  const [formOpen, setFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<AdminRoomItem | null>(null);
  const [form, setForm] = useState<RoomFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const [galleryRoomId, setGalleryRoomId] = useState<number | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const galleryRoom =
    rooms?.find((r) => r.id === galleryRoomId) ?? null;

  const openCreate = () => {
    setEditingRoom(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (room: AdminRoomItem) => {
    setEditingRoom(room);
    setForm({
      roomNumber: room.roomNumber,
      name: room.name,
      description: room.description ?? "",
      capacity: String(room.capacity),
      pricePerNight: String(room.pricePerNight),
      status: room.status,
      facilityIds: room.facilities.map((f) => f.id),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const toggleFacility = (id: number) => {
    setForm((prev) => ({
      ...prev,
      facilityIds: prev.facilityIds.includes(id)
        ? prev.facilityIds.filter((f) => f !== id)
        : [...prev.facilityIds, id],
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      roomNumber: form.roomNumber.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      capacity: Number(form.capacity),
      pricePerNight: Number(form.pricePerNight),
      status: form.status,
      facilityIds: form.facilityIds,
    };

    try {
      if (editingRoom) {
        await updateMutation.mutateAsync({ id: editingRoom.id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menyimpan kamar",
      );
    }
  };

  const handleDeleteRoom = async (room: AdminRoomItem) => {
    setPageError(null);
    if (!window.confirm(`Hapus kamar ${room.roomNumber} - ${room.name}?`)) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(room.id);
    } catch (err) {
      setPageError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menghapus kamar",
      );
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !galleryRoom) return;
    setGalleryError(null);

    if (file.size > 2 * 1024 * 1024) {
      setGalleryError("Ukuran file maksimal 2 MB");
      return;
    }

    try {
      await uploadImageMutation.mutateAsync({
        roomId: galleryRoom.id,
        file,
        isPrimary: galleryRoom.images.length === 0,
      });
    } catch (err) {
      setGalleryError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal mengunggah foto",
      );
    }
  };

  const handleSetPrimary = async (imageId: number) => {
    if (!galleryRoom) return;
    setGalleryError(null);
    try {
      await setPrimaryMutation.mutateAsync({ roomId: galleryRoom.id, imageId });
    } catch (err) {
      setGalleryError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal mengubah foto utama",
      );
    }
  };

  const handleDeleteImage = async (imageId: number) => {
    if (!galleryRoom) return;
    setGalleryError(null);
    try {
      await deleteImageMutation.mutateAsync({ roomId: galleryRoom.id, imageId });
    } catch (err) {
      setGalleryError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menghapus foto",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
          Kamar
        </h1>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah</span>
        </Button>
      </div>

      {pageError ? (
        <div
          role="alert"
          className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          {pageError}
        </div>
      ) : null}

      {isLoading ? (
        <Card className="space-y-3 p-5">
          <SkeletonBox className="h-12 w-full" />
          <SkeletonBox className="h-12 w-full" />
          <SkeletonBox className="h-12 w-full" />
        </Card>
      ) : isError || !rooms ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-[#0A0A0A]">Gagal memuat kamar</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-left text-xs font-semibold text-[#525252]">
                  <th className="px-5 py-3">Kamar</th>
                  <th className="px-4 py-3">Kapasitas</th>
                  <th className="px-4 py-3 text-right">Harga</th>
                  <th className="px-4 py-3">Foto</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] tabular-nums">
                {rooms.map((room) => (
                  <tr key={room.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-16 shrink-0 overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC]">
                          {room.primaryImage ? (
                            <img
                              src={room.primaryImage}
                              alt={room.name}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div>
                          <p className="font-semibold text-[#0A0A0A]">
                            {room.name}
                          </p>
                          <p className="text-xs text-[#525252]">
                            #{room.roomNumber}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#525252]">
                      {room.capacity} Orang
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0A0A0A]">
                      {formatRupiah(room.pricePerNight)}
                    </td>
                    <td className="px-4 py-3 text-[#525252]">
                      {room.images.length}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={room.status} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setGalleryError(null);
                            setGalleryRoomId(room.id);
                          }}
                        >
                          <Images className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Foto</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(room)}
                          aria-label={`Edit ${room.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => void handleDeleteRoom(room)}
                          aria-label={`Hapus ${room.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-[#E5E7EB] md:hidden">
            {rooms.map((room) => (
              <div key={room.id} className="space-y-3 p-4">
                <div className="flex items-start gap-3">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC]">
                    {room.primaryImage ? (
                      <img
                        src={room.primaryImage}
                        alt={room.name}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#0A0A0A]">{room.name}</p>
                      <StatusBadge status={room.status} />
                    </div>
                    <p className="text-xs text-[#525252] tabular-nums">
                      #{room.roomNumber} · {room.capacity} Orang ·{" "}
                      {room.images.length} foto
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#0A0A0A] tabular-nums">
                      {formatRupiah(room.pricePerNight)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setGalleryError(null);
                      setGalleryRoomId(room.id);
                    }}
                  >
                    Foto
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(room)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void handleDeleteRoom(room)}
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Create / Edit Room Modal */}
      <AdminModal
        open={formOpen}
        title={editingRoom ? "Edit Kamar" : "Tambah Kamar"}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Nomor
              </label>
              <Input
                required
                value={form.roomNumber}
                onChange={(e) =>
                  setForm((p) => ({ ...p, roomNumber: e.target.value }))
                }
                placeholder="101"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    status: e.target.value as RoomStatus,
                  }))
                }
                className="flex h-10 w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="active">Aktif</option>
                <option value="maintenance">Perbaikan</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">Nama</label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Deluxe Queen"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Kapasitas
              </label>
              <Input
                required
                type="number"
                min={1}
                max={20}
                value={form.capacity}
                onChange={(e) =>
                  setForm((p) => ({ ...p, capacity: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Harga / Malam
              </label>
              <Input
                required
                type="number"
                min={1000}
                step={1000}
                value={form.pricePerNight}
                onChange={(e) =>
                  setForm((p) => ({ ...p, pricePerNight: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">
              Deskripsi
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              className="w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {facilities && facilities.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#525252]">Fasilitas</p>
              <div className="grid grid-cols-2 gap-2">
                {facilities.map((fac) => {
                  const checked = form.facilityIds.includes(fac.id);
                  return (
                    <label
                      key={fac.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-[8px] border px-3 py-2 text-xs font-medium ${
                        checked
                          ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                          : "border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFacility(fac.id)}
                        className="accent-[#2563EB]"
                      />
                      <span className="truncate">{fac.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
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

      {/* Gallery Modal */}
      <AdminModal
        open={Boolean(galleryRoom)}
        title={galleryRoom ? `Foto · ${galleryRoom.name}` : "Foto"}
        onClose={() => setGalleryRoomId(null)}
        maxWidthClass="max-w-[640px]"
      >
        {galleryRoom ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <span className="text-xs text-[#525252]">
                JPG / PNG / WebP · Maks. 2 MB
              </span>
              <label className="btn-tactile inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] bg-[#2563EB] px-3 text-xs font-semibold text-[#FFFFFF] hover:bg-[#1D4ED8]">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {uploadImageMutation.isPending ? "Mengunggah..." : "Upload"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadImageMutation.isPending}
                  onChange={(e) => void handleFileChange(e)}
                />
              </label>
            </div>

            {galleryError ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
              >
                {galleryError}
              </div>
            ) : null}

            {galleryRoom.images.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#525252]">
                Belum ada foto
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {galleryRoom.images.map((img) => (
                  <div
                    key={img.id}
                    className="overflow-hidden rounded-[8px] border border-[#E5E7EB]"
                  >
                    <div className="aspect-[16/10] bg-[#F8FAFC]">
                      <img
                        src={img.imageUrl}
                        alt={galleryRoom.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 p-2.5">
                      {img.isPrimary ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          <span>Utama</span>
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={setPrimaryMutation.isPending}
                          onClick={() => void handleSetPrimary(img.id)}
                        >
                          Utama
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={deleteImageMutation.isPending}
                        onClick={() => void handleDeleteImage(img.id)}
                      >
                        Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </AdminModal>
    </div>
  );
}
