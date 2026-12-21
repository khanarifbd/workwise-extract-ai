import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { getActiveContract } from '@/lib/contract';
import { analysisState, type EodAnalysis } from '@/lib/eodAnalysis';
import type { EodReport } from '@/lib/eodReport';

const REPORT_COLUMNS = 'id, team_id, team_name, report_date, operative_name, job_notes, general_notes, productivity_ideas, signed_off_by, submitted_at, read_at, read_by';

/** The contract's analyses, newest first; refreshes itself while one is being written. */
export function useEodAnalyses() {
  const contract = getActiveContract();
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`eod-analyses-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'eod_analyses' }, () => {
        queryClient.invalidateQueries({ queryKey: ['eod-analyses'] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);

  return useQuery({
    queryKey: ['eod-analyses', contract],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('eod_analyses').select('*').eq('contract', contract)
        .order('created_at', { ascending: false }).order('id').limit(100);
      if (error) throw error;
      return (data || []) as unknown as EodAnalysis[];
    },
    refetchInterval: (query) => (query.state.data?.some((a) => analysisState(a) === 'running') ? 4000 : false),
  });
}

/** Every report of the contract between two days (inclusive), for choosing what to analyse. */
export function useEodReportsBetween(from: string, to: string, enabled: boolean) {
  const contract = getActiveContract();
  return useQuery({
    queryKey: ['eod', contract, 'between', from, to],
    enabled: enabled && !!from && !!to && from <= to,
    queryFn: async () => {
      const rows: EodReport[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('eod_reports').select(REPORT_COLUMNS).eq('contract', contract)
          .gte('report_date', from).lte('report_date', to)
          .order('report_date', { ascending: false }).order('submitted_at', { ascending: false }).order('id')
          .range(offset, offset + 999);
        if (error) throw error;
        rows.push(...((data || []) as unknown as EodReport[]));
        if (!data || data.length < 1000) break;
      }
      return rows;
    },
  });
}

/** Asks the analyst to read these reports. Returns the new analysis id; the report arrives a little later. */
export async function startEodAnalysis(reportIds: string[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke('analyse-eod-reports', {
    body: { contract: getActiveContract(), reportIds },
  });
  if (error) {
    let message = 'The analysis could not be started. Please try again.';
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      if (body?.error) message = body.error;
    }
    throw new Error(message);
  }
  return data.id as string;
}

export async function deleteEodAnalysis(id: string) {
  const { error } = await supabase.from('eod_analyses').delete().eq('id', id);
  if (error) throw error;
}
