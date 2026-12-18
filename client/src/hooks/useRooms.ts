import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { diffNights } from "@/lib/format";
import type {
  Facility,
  Room,
  RoomAvailability,
  RoomCalendar,
  RoomDetail,
  RoomFilterParams,
} from "@/types";

function buildRoomQueryParams(filters?: RoomFilterParams) {
  if (!filters) return undefined;

  const params: Record<string, string | number | undefined> = {};

  if (
    filters.checkIn &&
    filters.checkOut &&
    diffNights(filters.checkIn, filters.checkOut) > 0
  ) {
    params.checkIn = filters.checkIn;
    params.checkOut = filters.checkOut;
  }

  if (filters.guests !== undefined && filters.guests >= 1) {
    params.guests = filters.guests;
  }

  if (filters.minPrice !== undefined && filters.minPrice >= 0) {
    params.minPrice = filters.minPrice;
  }

  if (filters.maxPrice !== undefined && filters.maxPrice >= 0) {
    params.maxPrice = filters.maxPrice;
  }

  if (filters.facilities && filters.facilities.length > 0) {
    const uniqueIds = [...new Set(filters.facilities.filter((id) => id > 0))];
    if (uniqueIds.length > 0) {
      params.facilities = uniqueIds.join(",");
    }
  }

  if (filters.sort) {
    params.sort = filters.sort;
  }

  return params;
}

export function useRooms(filters?: RoomFilterParams) {
  const params = buildRoomQueryParams(filters);

  return useQuery({
    queryKey: ["rooms", params ?? {}],
    queryFn: async () => {
      const res = await api.get<Room[]>("/rooms", { params });
      return res.data;
    },
  });
}

export function useRoomDetail(id: number | string | undefined) {
  const numericId = typeof id === "string" ? Number(id) : id;
  const isValidId =
    numericId !== undefined && Number.isInteger(numericId) && numericId > 0;

  return useQuery({
    queryKey: ["room", numericId],
    queryFn: async () => {
      const res = await api.get<RoomDetail>(`/rooms/${numericId}`);
      return res.data;
    },
    enabled: isValidId,
  });
}

export function useRoomAvailability(
  id: number | string | undefined,
  checkIn: string,
  checkOut: string,
) {
  const numericId = typeof id === "string" ? Number(id) : id;
  const isValidId =
    numericId !== undefined && Number.isInteger(numericId) && numericId > 0;
  const validRange = diffNights(checkIn, checkOut) > 0;

  return useQuery({
    queryKey: ["room-availability", numericId, checkIn, checkOut],
    queryFn: async () => {
      const res = await api.get<RoomAvailability>(
        `/rooms/${numericId}/availability`,
        {
          params: { checkIn, checkOut },
        },
      );
      return res.data;
    },
    enabled: isValidId && validRange,
  });
}

const MONTH_PARAM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export function useRoomCalendar(
  id: number | string | undefined,
  month: string,
) {
  const numericId = typeof id === "string" ? Number(id) : id;
  const isValidId =
    numericId !== undefined && Number.isInteger(numericId) && numericId > 0;
  const isValidMonth = MONTH_PARAM_REGEX.test(month);

  return useQuery({
    queryKey: ["room-calendar", numericId, month],
    queryFn: async () => {
      const res = await api.get<RoomCalendar>(`/rooms/${numericId}/calendar`, {
        params: { month },
      });
      return res.data;
    },
    enabled: isValidId && isValidMonth,
    staleTime: 60 * 1000,
  });
}

export function useFacilities() {
  return useQuery({
    queryKey: ["facilities"],
    queryFn: async () => {
      const res = await api.get<Facility[]>("/facilities");
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });
}
