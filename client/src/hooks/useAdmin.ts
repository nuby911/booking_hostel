import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  AdminDashboardData,
  AdminPaymentItem,
  AdminReportData,
  AdminReservationItem,
  AdminReviewItem,
  AdminRoomImage,
  AdminRoomItem,
  Facility,
  HostelFaq,
  HostelSetting,
  PaymentStatus,
  ReservationStatus,
  RoomStatus,
} from "@/types";

export function useAdminDashboard() {
  return useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: async () => (await api.get<AdminDashboardData>("/admin/dashboard")).data,
  });
}

// ==================== ROOMS ====================
export function useAdminRooms() {
  return useQuery({
    queryKey: ["admin", "rooms"],
    queryFn: async () => (await api.get<AdminRoomItem[]>("/admin/rooms")).data,
  });
}

export interface SaveRoomPayload {
  roomNumber: string;
  name: string;
  description?: string | null;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  facilityIds: number[];
}

export function useCreateAdminRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SaveRoomPayload) =>
      (await api.post<AdminRoomItem>("/admin/rooms", payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

export function useUpdateAdminRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<SaveRoomPayload>;
    }) => (await api.patch<AdminRoomItem>(`/admin/rooms/${id}`, payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

export function useDeleteAdminRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      (await api.delete<{ id: number }>(`/admin/rooms/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

export function useUploadRoomImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      roomId,
      file,
      isPrimary,
    }: {
      roomId: number;
      file: File;
      isPrimary?: boolean;
    }) => {
      const formData = new FormData();
      formData.append("image", file);
      if (isPrimary) formData.append("isPrimary", "true");
      return (
        await api.post<AdminRoomImage>(`/admin/rooms/${roomId}/images`, formData)
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

export function useSetPrimaryRoomImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      roomId,
      imageId,
    }: {
      roomId: number;
      imageId: number;
    }) =>
      (
        await api.patch<AdminRoomItem>(
          `/admin/rooms/${roomId}/images/${imageId}/primary`,
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

export function useDeleteRoomImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      roomId,
      imageId,
    }: {
      roomId: number;
      imageId: number;
    }) =>
      (
        await api.delete<{ id: number }>(
          `/admin/rooms/${roomId}/images/${imageId}`,
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
  });
}

// ==================== FACILITIES ====================
export function useAdminFacilities() {
  return useQuery({
    queryKey: ["admin", "facilities"],
    queryFn: async () => (await api.get<Facility[]>("/admin/facilities")).data,
  });
}

export function useCreateFacility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { name: string; icon: string }) =>
      (await api.post<Facility>("/admin/facilities", payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "facilities"] });
      qc.invalidateQueries({ queryKey: ["facilities"] });
    },
  });
}

export function useUpdateFacility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: { name?: string; icon?: string };
    }) => (await api.patch<Facility>(`/admin/facilities/${id}`, payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "facilities"] });
      qc.invalidateQueries({ queryKey: ["facilities"] });
    },
  });
}

export function useDeleteFacility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      (await api.delete<{ id: number }>(`/admin/facilities/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "facilities"] });
      qc.invalidateQueries({ queryKey: ["admin", "rooms"] });
      qc.invalidateQueries({ queryKey: ["facilities"] });
    },
  });
}

// ==================== RESERVATIONS ====================
export function useAdminReservations(filters: {
  status?: ReservationStatus | "";
  search?: string;
}) {
  return useQuery({
    queryKey: ["admin", "reservations", filters.status ?? "", filters.search ?? ""],
    queryFn: async () =>
      (
        await api.get<AdminReservationItem[]>("/admin/reservations", {
          params: {
            status: filters.status || undefined,
            search: filters.search?.trim() || undefined,
          },
        })
      ).data,
  });
}

export function useCheckinReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      identityNumber,
    }: {
      id: number;
      identityNumber: string;
    }) =>
      (
        await api.patch(`/admin/reservations/${id}/checkin`, {
          identityNumber,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "reservations"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
  });
}

export function useCheckoutReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      (await api.patch(`/admin/reservations/${id}/checkout`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "reservations"] });
      qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    },
  });
}

// ==================== PAYMENTS ====================
export function useAdminPayments(filters: {
  status?: PaymentStatus | "";
  search?: string;
}) {
  return useQuery({
    queryKey: ["admin", "payments", filters.status ?? "", filters.search ?? ""],
    queryFn: async () =>
      (
        await api.get<AdminPaymentItem[]>("/admin/payments", {
          params: {
            status: filters.status || undefined,
            search: filters.search?.trim() || undefined,
          },
        })
      ).data,
  });
}

// ==================== FAQS ====================
export function useAdminFaqs() {
  return useQuery({
    queryKey: ["admin", "faqs"],
    queryFn: async () => (await api.get<HostelFaq[]>("/admin/faqs")).data,
  });
}

export interface SaveFaqPayload {
  category: string;
  question: string;
  answer: string;
  isActive: boolean;
  sortOrder: number;
}

export function useCreateFaq() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SaveFaqPayload) =>
      (await api.post<HostelFaq>("/admin/faqs", payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "faqs"] });
      qc.invalidateQueries({ queryKey: ["hostel-info"] });
    },
  });
}

export function useUpdateFaq() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<SaveFaqPayload>;
    }) => (await api.patch<HostelFaq>(`/admin/faqs/${id}`, payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "faqs"] });
      qc.invalidateQueries({ queryKey: ["hostel-info"] });
    },
  });
}

export function useDeleteFaq() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      (await api.delete<{ id: number }>(`/admin/faqs/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "faqs"] });
      qc.invalidateQueries({ queryKey: ["hostel-info"] });
    },
  });
}

// ==================== SETTINGS ====================
export function useAdminSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () =>
      (await api.get<HostelSetting | null>("/admin/settings")).data,
  });
}

export function useUpdateAdminSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Omit<HostelSetting, "id">) =>
      (await api.patch<HostelSetting>("/admin/settings", payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      qc.invalidateQueries({ queryKey: ["hostel-info"] });
    },
  });
}

// ==================== REPORTS ====================
export function useAdminReports(range: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["admin", "reports", range.from ?? "", range.to ?? ""],
    queryFn: async () =>
      (
        await api.get<AdminReportData>("/admin/reports", {
          params: {
            from: range.from || undefined,
            to: range.to || undefined,
          },
        })
      ).data,
  });
}

// ==================== REVIEWS ====================
export function useAdminReviews() {
  return useQuery({
    queryKey: ["admin", "reviews"],
    queryFn: async () =>
      (await api.get<AdminReviewItem[]>("/admin/reviews")).data,
  });
}

export function useToggleReviewVisibility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      isVisible,
    }: {
      id: number;
      isVisible: boolean;
    }) =>
      (
        await api.patch<{ id: number; isVisible: boolean }>(
          `/admin/reviews/${id}/visibility`,
          { isVisible },
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "reviews"] });
      qc.invalidateQueries({ queryKey: ["room-reviews"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
      qc.invalidateQueries({ queryKey: ["room"] });
    },
  });
}

export function useDeleteReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      (await api.delete<{ id: number }>(`/admin/reviews/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "reviews"] });
      qc.invalidateQueries({ queryKey: ["room-reviews"] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
      qc.invalidateQueries({ queryKey: ["room"] });
    },
  });
}
