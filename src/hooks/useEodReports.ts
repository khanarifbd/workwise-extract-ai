import { useEffect } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getActiveContract } from '@/lib/contract';
import type { EodReport } from '@/lib/eodReport';

const WINDOW_DAYS = 30;
const COLUMNS = 'id, team_id, team_name, report_date, operative_name, job_notes, general_notes, productivity_ideas, signed_off_by, submitted_at, read_at, read_by';

const dayString = (d: Date) => d.toISOString().slice(0, 10);
const daysBefore = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return dayString(d);
};

/** Keeps every End of Day list and count fresh as reports arrive or are read. */
function useEodLive() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`eod-reports-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'eod_reports' }, () => {
        queryClient.invalidateQueries({ queryKey: ['eod'] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);
}

/** The contract's reports, newest first, loaded a month at a time. */
export function useEodReports() {
  const contract = getActiveContract();
  useEodLive();

  const oldest = useQuery({
    queryKey: ['eod', contract, 'oldest'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('eod_reports').select('report_date').eq('contract', contract)
        .order('report_date', { ascending: true }).limit(1);
      if (error) throw error;
      return data?.[0]?.report_date ?? null;
    },
  });

  const pages = useInfiniteQuery({
    queryKey: ['eod', contract, 'reports'],
    initialPageParam: dayString(new Date()),
    queryFn: async ({ pageParam }) => {
      const from = daysBefore(pageParam, WINDOW_DAYS - 1);
      const rows: EodReport[] = [];
      // A month of reports can exceed one response, so read it in parts.
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('eod_reports').select(COLUMNS).eq('contract', contract)
          .gte('report_date', from).lte('report_date', pageParam)
          .order('report_date', { ascending: false }).order('submitted_at', { ascending: false }).order('id')
          .range(offset, offset + 999);
        if (error) throw error;
        rows.push(...((data || []) as unknown as EodReport[]));
        if (!data || data.length < 1000) break;
      }
      return { from, rows };
    },
    getNextPageParam: (last) => (oldest.data && oldest.data < last.from ? daysBefore(last.from, 1) : undefined),
  });

  return {
    reports: (pages.data?.pages || []).flatMap((p) => p.rows),
    loadedFrom: pages.data?.pages[pages.data.pages.length - 1]?.from ?? null,
    isLoading: pages.isLoading,
    error: pages.error || oldest.error,
    hasOlder: !!pages.hasNextPage,
    loadOlder: () => pages.fetchNextPage(),
    isLoadingOlder: pages.isFetchingNextPage,
    refresh: () => pages.refetch(),
    isRefreshing: pages.isRefetching,
  };
}

/** How many reports the office has not read yet. */
export function useUnreadEodCount() {
  const contract = getActiveContract();
  useEodLive();
  const { data } = useQuery({
    queryKey: ['eod', contract, 'unread'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('eod_reports').select('id', { count: 'exact', head: true })
        .eq('contract', contract).is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  return data ?? 0;
}

/** Teams with a phone that should send a report, one per team name. */
export function useEodTeams() {
  return useQuery({
    queryKey: ['eod', 'teams'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('team_access_codes').select('team_id, team_name')
        .eq('is_active', true).eq('is_ops_manager', false).order('team_name');
      if (error) throw error;
      const byName = new Map<string, { name: string; ids: string[] }>();
      for (const t of data || []) {
        const team = byName.get(t.team_name);
        if (team) team.ids.push(t.team_id);
        else byName.set(t.team_name, { name: t.team_name, ids: [t.team_id] });
      }
      return [...byName.values()];
    },
  });
}

/** Marks a report read (or unread again) by the person signed in. */
export async function setEodRead(id: string, read: boolean) {
  const { data: { session } } = await supabase.auth.getSession();
  const { error } = await supabase
    .from('eod_reports')
    .update({ read_at: read ? new Date().toISOString() : null, read_by: read ? session?.user?.email ?? null : null })
    .eq('id', id);
  if (error) throw error;
}
