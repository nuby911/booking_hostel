import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  CreateReservationPayload,
  CreateReservationResponse,
  PaymentSummary,
  ReservationCore,
  ReservationDetail,
  ReservationItem,
  ReservationStatus,
  SyncPaymentResponse,
} from "@/types";

export function useMyReservations(status?: ReservationStatus) {
  return useQuery({
    queryKey: ["my-reservations", status ?? "all"],
    queryFn: async () => {
      const res = await api.get<ReservationItem[]>("/reservations/my", {
        params: status ? { status } : undefined,
      });
      return res.data;
    },
  });
}

export function useReservationDetail(bookingCode?: string) {
  return useQuery({
    queryKey: ["reservation-detail", bookingCode],
    enabled: Boolean(bookingCode),
    queryFn: async () => {
      const res = await api.get<ReservationDetail>(
        `/reservations/${encodeURIComponent(bookingCode ?? "")}`,
      );
      return res.data;
    },
  });
}

export function useCreateReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CreateReservationPayload) => {
      const { idempotencyKey, ...body } = payload;
      const key =
        idempotencyKey ??
        (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `idem-${Date.now()}`);
      const res = await api.post<CreateReservationResponse>("/reservations", body, {
        headers: { "Idempotency-Key": key },
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["my-reservations"] });
      queryClient.invalidateQueries({ queryKey: ["room-availability"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({
        queryKey: ["reservation-detail", data.reservation.bookingCode],
      });
    },
  });
}

export function useCancelReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (reservationId: number) => {
      const res = await api.post<ReservationCore>(
        `/reservations/${reservationId}/cancel`,
      );
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["my-reservations"] });
      queryClient.invalidateQueries({
        queryKey: ["reservation-detail", data.bookingCode],
      });
      queryClient.invalidateQueries({ queryKey: ["room-availability"] });
    },
  });
}

export function usePayReservation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (reservationId: number) => {
      const res = await api.post<PaymentSummary>(
        `/reservations/${reservationId}/pay`,
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reservation-detail"] });
      queryClient.invalidateQueries({ queryKey: ["my-reservations"] });
    },
  });
}

export function useSyncPayment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderId: string) => {
      const res = await api.post<SyncPaymentResponse>(
        `/payments/${encodeURIComponent(orderId)}/sync`,
      );
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["my-reservations"] });
      queryClient.invalidateQueries({
        queryKey: ["reservation-detail", data.bookingCode],
      });
    },
  });
}

export interface ResendEmailResponse {
  sentTo: string;
  delivered: boolean;
  provider: string;
}

export function useResendETicketEmail() {
  return useMutation({
    mutationFn: async (bookingCode: string) => {
      const res = await api.post<ResendEmailResponse>(
        `/reservations/${encodeURIComponent(bookingCode)}/resend-email`,
      );
      return res.data;
    },
  });
}
