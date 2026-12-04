import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminModal";
import { SkeletonBox } from "@/components/common/LoadingSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useAdminFaqs,
  useCreateFaq,
  useDeleteFaq,
  useUpdateFaq,
} from "@/hooks/useAdmin";
import { ApiError } from "@/lib/api";
import type { HostelFaq } from "@/types";

export function AdminFaqsPage() {
  const { data: faqs, isLoading, isError, refetch } = useAdminFaqs();
  const createMutation = useCreateFaq();
  const updateMutation = useUpdateFaq();
  const deleteMutation = useDeleteFaq();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<HostelFaq | null>(null);
  const [category, setCategory] = useState("Umum");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setCategory("Umum");
    setQuestion("");
    setAnswer("");
    setSortOrder(String((faqs?.length ?? 0) + 1));
    setIsActive(true);
    setError(null);
    setOpen(true);
  };

  const openEdit = (faq: HostelFaq) => {
    setEditing(faq);
    setCategory(faq.category);
    setQuestion(faq.question);
    setAnswer(faq.answer);
    setSortOrder(String(faq.sortOrder));
    setIsActive(faq.isActive);
    setError(null);
    setOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      category: category.trim() || "Umum",
      question: question.trim(),
      answer: answer.trim(),
      sortOrder: Number(sortOrder) || 0,
      isActive,
    };
    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menyimpan FAQ",
      );
    }
  };

  const handleToggle = async (faq: HostelFaq) => {
    await updateMutation.mutateAsync({
      id: faq.id,
      payload: { isActive: !faq.isActive },
    });
  };

  const handleDelete = async (faq: HostelFaq) => {
    if (!window.confirm(`Hapus FAQ "${faq.question}"?`)) return;
    await deleteMutation.mutateAsync(faq.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0A]">
          FAQ
        </h1>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-2 p-4">
              <SkeletonBox className="h-4 w-48" />
              <SkeletonBox className="h-4 w-full" />
            </Card>
          ))}
        </div>
      ) : isError || !faqs ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-[#0A0A0A]">Gagal memuat FAQ</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </Card>
      ) : faqs.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[#525252]">
          Belum ada data
        </Card>
      ) : (
        <div className="space-y-3">
          {faqs.map((faq) => (
            <Card key={faq.id} className="p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default">{faq.category}</Badge>
                    <Badge variant={faq.isActive ? "success" : "danger"}>
                      {faq.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                  <h2 className="text-sm font-semibold text-[#0A0A0A]">
                    {faq.question}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#525252]">
                    {faq.answer}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleToggle(faq)}
                  >
                    {faq.isActive ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(faq)}
                    aria-label="Edit FAQ"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void handleDelete(faq)}
                    aria-label="Hapus FAQ"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <AdminModal
        open={open}
        title={editing ? "Edit FAQ" : "Tambah FAQ"}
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Kategori
              </label>
              <Input
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Umum"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#525252]">
                Urutan
              </label>
              <Input
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">
              Pertanyaan
            </label>
            <Input
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">
              Jawaban
            </label>
            <textarea
              required
              rows={4}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="w-full rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0A0A0A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A0A0A]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#2563EB]"
            />
            <span>Aktif</span>
          </label>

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
