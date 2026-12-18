import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { CreateReviewPayload, RoomReviewsResponse } from "@/types";

export function useRoomReviews(roomId: number | string | undefined) {
  const numericId = typeof roomId === "string" ? Number(roomId) : roomId;
  const isValidId =
    numericId !== undefined && Number.isInteger(numericId) && numericId > 0;

  return useQuery({
    queryKey: ["room-reviews", numericId],
    queryFn: async () => {
      const res = await api.get<RoomReviewsResponse>(
        `/reviews/room/${numericId}`,
      );
      return res.data;
    },
    enabled: isValidId,
    staleTime: 60 * 1000,
  });
}

export function useCreateReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateReviewPayload) => {
      const res = await api.post<{
        id: number;
        reservationId: number;
        roomId: number;
        rating: number;
        comment: string | null;
        createdAt: string;
      }>("/reviews", payload);
      return res.data;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ["room-reviews", created.roomId] });
      qc.invalidateQueries({ queryKey: ["room", created.roomId] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
      qc.invalidateQueries({ queryKey: ["my-reservations"] });
    },
  });
}
