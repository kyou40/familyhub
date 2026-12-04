import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { invokeFunction, rpc, unwrap } from '@/lib/rpc';

// Find my device (DEC-29).

export type FindableDevice = {
  id: string;
  user_id: string;
  label: string;
  kind: 'phone' | 'tablet' | 'computer' | null;
  last_lat: number | null;
  last_lng: number | null;
  last_accuracy_m: number | null;
  last_seen_at: string | null;
};

export type DeviceFind = {
  id: string;
  family_id: string;
  device_id: string;
  owner_id: string;
  requested_by: string | null;
  created_at: string;
  rang_at: string | null;
  answered_at: string | null;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  stopped_at: string | null;
};

/** A find is live for 15 minutes; after that the device no longer answers it. */
export const FIND_WINDOW_MS = 15 * 60_000;

export function useFindableDevices(enabled = true) {
  return useQuery({
    queryKey: ['findable_devices'],
    enabled,
    refetchInterval: 30_000,
    queryFn: () => rpc<FindableDevice[]>('family_findable_devices'),
  });
}

/** Finds from the last 15 minutes in my family, newest first (live through signals). */
export function useRecentFinds(enabled = true) {
  return useQuery({
    queryKey: ['device_finds'],
    enabled,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('device_finds')
          .select('*')
          .gte('created_at', new Date(Date.now() - FIND_WINDOW_MS).toISOString())
          .order('created_at', { ascending: false }),
      ) as DeviceFind[],
  });
}

/** Each family member's login email (DEC-30): devices are found by the account they use. */
export function useMemberEmails() {
  return useQuery({
    queryKey: ['member_emails'],
    queryFn: () => rpc<{ user_id: string; email: string }[]>('family_member_emails'),
    staleTime: 5 * 60_000,
  });
}

export const requestFind = (deviceId: string) =>
  invokeFunction<{ find: DeviceFind; pushed: boolean }>('find-device', { device_id: deviceId });

export const setFindable = (endpoint: string, on: boolean) =>
  rpc<void>('set_device_findable', { p_endpoint: endpoint, p_on: on });

export const reportLocation = (endpoint: string, pos: GeolocationPosition) =>
  rpc<void>('report_device_location', {
    p_endpoint: endpoint,
    p_lat: pos.coords.latitude,
    p_lng: pos.coords.longitude,
    p_accuracy: Math.round(pos.coords.accuracy),
  });

/** Names one of my devices, e.g. "Work laptop" (DEC-32). */
export const renameDevice = (id: string, label: string) => rpc<void>('rename_my_device', { p_id: id, p_label: label });

export const markFind = (endpoint: string, stopped: boolean) =>
  rpc<void>('mark_device_find', { p_endpoint: endpoint, p_stopped: stopped });

/** True when the site may already read the position, so asking shows no browser prompt. */
export async function locationAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    return status?.state === 'granted';
  } catch {
    return false;
  }
}
