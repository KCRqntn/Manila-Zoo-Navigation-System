import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/adminApi";

/**
 * Facilities: types, labels and the data hook shared by the admin Facilities page and the maps.
 * Data comes from the API (routes/facilities.ts); the map polls it so admin changes show up within
 * 30 seconds.
 */

export type FacilityType = "enclosure" | "building" | "water_feature" | "landscape" | "parking" | "security" | "restroom" | "medical" | "utility" | "other";
export type FacilityStatus = "open" | "maintenance" | "closed";

export type Facility = {
  id: number; name: string; type: FacilityType; description: string | null; status: FacilityStatus;
  photo_url: string | null; lat: number; lng: number; created_at: string; updated_at: string;
  /** Published: drafts are only listed for staff (visitors' maps never get them) */
  is_active?: boolean;
};
export const FACILITY_TYPES: { value: FacilityType; label: string; emoji: string }[] = [
  { value: "enclosure", label: "Enclosure", emoji: "🐾" },
  { value: "building", label: "Building", emoji: "🏛️" },
  { value: "water_feature", label: "Water feature", emoji: "⛲" },
  { value: "landscape", label: "Landscape", emoji: "🌴" },
  { value: "parking", label: "Parking", emoji: "🅿️" },
  { value: "security", label: "Security", emoji: "🛡️" },
  { value: "restroom", label: "Restroom", emoji: "🚻" },
  { value: "medical", label: "Medical", emoji: "⚕️" },
  { value: "utility", label: "Utility", emoji: "♻️" },
  { value: "other", label: "Other", emoji: "📍" },
];
export const facilityType = (t: string) => FACILITY_TYPES.find(x => x.value === t) ?? FACILITY_TYPES[FACILITY_TYPES.length - 1]!;

export const FACILITY_STATUSES: { value: FacilityStatus; label: string; color: string; badge: string }[] = [
  { value: "open", label: "Open", color: "#16a34a", badge: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200" },
  { value: "maintenance", label: "Under Maintenance", color: "#d97706", badge: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  { value: "closed", label: "Closed", color: "#dc2626", badge: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
];
export const facilityStatus = (s: string) => FACILITY_STATUSES.find(x => x.value === s) ?? FACILITY_STATUSES[0]!;

export const FACILITIES_KEY = ["/api/facilities"] as const;

/** Facilities for the map and the admin page (refreshed every 30 s on the map) */
export function useFacilities(pollMs?: number) {
  return useQuery({ queryKey: FACILITIES_KEY, queryFn: () => api<Facility[]>("/api/facilities"), refetchInterval: pollMs, staleTime: 15_000 });
}
