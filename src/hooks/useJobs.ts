import { useState, useEffect, useCallback, useRef, createElement } from 'react';
import { getActiveContract, isInActiveContract } from '@/lib/contract';
import { Job, FanInfo, RoofingInfo, FlooringInfo, InsulationInfo, FireDoorInfo } from '@/types/job';
import {
  fetchJobs, createJob, updateJob, deleteJob, restoreJob, invalidateJobsCache,
  extractFansWithAI, extractRoofingWithAI, extractFlooringWithAI, extractInsulationWithAI, extractFireDoorsWithAI,
  createLinkedFanJob, createLinkedRoofingJob, createLinkedFlooringJob, createLinkedInsulationJob, createLinkedFireDoorJob,
  mapDatabaseJobToJob,
} from '@/lib/api';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { summariseTeamChanges, teamAlertText, type TeamChange } from '@/lib/teamAlerts';

const hydrateCachedJob = (job: Job): Job => ({
  ...job,
  createdAt: job.createdAt ? new Date(job.createdAt) : new Date(),
  dateIssued: job.dateIssued ? new Date(job.dateIssued) : new Date(),
  bookedDate: job.bookedDate ? new Date(job.bookedDate) : null,
  completionDate: job.completionDate ? new Date(job.completionDate) : null,
  referBackDate: job.referBackDate ? new Date(job.referBackDate) : null,
  expectedCompletionDate: job.expectedCompletionDate ? new Date(job.expectedCompletionDate) : null,
  blockerSetAt: job.blockerSetAt ? new Date(job.blockerSetAt) : null,
  blockerChaseDate: job.blockerChaseDate ? new Date(job.blockerChaseDate) : null,
});

export const useJobs = (categoryId?: string, options?: { enabled?: boolean }) => {
  const enabled = options?.enabled ?? true;
  const cacheKey = `genie_jobs_cache_${categoryId || 'all'}`;
  const [jobs, setJobs] = useState<Job[]>(() => {
    if (!enabled) return [];
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < 10 * 60 * 1000) return (data || []).map(hydrateCachedJob);
      }
    } catch {}
    return [];
  });
  const [isLoading, setIsLoading] = useState(() => {
    if (!enabled) return false;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const { timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < 10 * 60 * 1000) return false;
      }
    } catch {}
    return true;
  });
  const { toast } = useToast();
  
  // Refs to prevent race conditions
  const loadingRef = useRef(false);
  const jobsLengthRef = useRef(0);
  const realtimeInstanceRef = useRef(Math.random().toString(36).slice(2));
  const pendingUpdatesRef = useRef<Set<string>>(new Set());
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastFetchRef = useRef<number>(0);
  const freshnessIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const persistTimerRef = useRef<number | null>(null);

  useEffect(() => {
    jobsLengthRef.current = jobs.length;
  }, [jobs.length]);

  const activeCategoryRef = useRef<string | undefined>(categoryId);

  const loadJobs = useCallback(async (force = false, background = false) => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    // Prevent concurrent fetches unless forced
    if (loadingRef.current && !force) {
      console.log('Skipping fetch - already loading');
      return;
    }
    
    // Debounce rapid fetches (minimum 500ms between fetches)
    const now = Date.now();
    if (!force && now - lastFetchRef.current < 500) {
      console.log('Skipping fetch - too soon since last fetch');
      return;
    }

    try {
      loadingRef.current = true;
      if (!background) setIsLoading(true);
      lastFetchRef.current = Date.now();
      
      if (force) {
        invalidateJobsCache(categoryId);
        try { sessionStorage.removeItem(cacheKey); } catch {}
      }

      const requestedFor = categoryId;
      activeCategoryRef.current = categoryId;
      const data = await fetchJobs(categoryId, { force });
      // The stream changed while this was loading: drop the stale result.
      if (activeCategoryRef.current !== requestedFor) return;
      
      // Only update state if no pending optimistic updates
      // This prevents overwriting optimistic updates with stale server data
      setJobs(prevJobs => {
        if (pendingUpdatesRef.current.size > 0) {
          console.log('Merging with pending optimistic updates:', pendingUpdatesRef.current.size);
          // Merge: keep optimistic updates for pending IDs, use server data for others
          const serverJobsMap = new Map(data.map(j => [j.id, j]));
          const prevJobsMap = new Map(prevJobs.map(j => [j.id, j]));
          
          return data.map(serverJob => {
            if (pendingUpdatesRef.current.has(serverJob.id)) {
              // Keep the optimistic version for pending updates
              return prevJobsMap.get(serverJob.id) || serverJob;
            }
            return serverJob;
          });
        }
        return data;
      });
      // Cache for instant restore
      try {
        if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = window.setTimeout(() => {
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ data, timestamp: Date.now() })); } catch {}
        }, 0);
      } catch {}
    } catch (error) {
      console.error('Error loading jobs:', error);
      // Only show the toast on the initial foreground load when we have nothing
      // to render. Background polls / realtime refreshes must never flash a
      // "Failed to load" toast — stale cache keeps the UI usable.
      if (!background && jobsLengthRef.current === 0) {
        toast({
          title: "Error",
          description: "Failed to load jobs from database",
          variant: "destructive",
        });
      }
    } finally {
      loadingRef.current = false;
      if (!background) setIsLoading(false);
    }
  }, [categoryId, cacheKey, enabled, toast]);

  // Debounced reload for realtime events
  const debouncedReload = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    
    debounceTimerRef.current = setTimeout(() => {
      // Only reload if no pending updates (to prevent overwriting optimistic state)
      if (pendingUpdatesRef.current.size === 0) {
        loadJobs(false, true);
      } else {
        console.log('Skipping realtime reload - pending updates exist');
      }
    }, 1000); // 1 second debounce for realtime events
  }, [loadJobs]);

  useEffect(() => {
    if (!enabled) {
      setJobs([]);
      setIsLoading(false);
      return;
    }
    // Do not force-clear the warm session/in-memory cache on mount. Forcing a
    // full jobs reload immediately after sign-in was causing avoidable timeout
    // toasts when the Command app opened alongside the main Genie data layer.
    // A change of stream must always load: never let the in-flight / debounce
    // guards from the previous stream swallow it.
    loadingRef.current = false;
    lastFetchRef.current = 0;
    loadJobs(false);

    // Set up realtime subscription with debounced reload
    const channel = supabase
      .channel(`jobs-changes-${categoryId || 'all'}-${realtimeInstanceRef.current}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'jobs'
        },
        (payload) => {
          const newRecord = payload.new as Record<string, unknown> | null;
          const oldRecord = payload.old as Record<string, unknown> | null;

          // Never let a job from the other contract into this list.
          if (newRecord && Object.keys(newRecord).length > 0 && !isInActiveContract(newRecord as any)) {
            const otherId = newRecord.id as string | undefined;
            if (otherId) setJobs(prev => prev.some(j => j.id === otherId) ? prev.filter(j => j.id !== otherId) : prev);
            return;
          }

          const newCategoryId = (newRecord?.category_id as string | null | undefined) ?? null;
          const oldCategoryId = (oldRecord?.category_id as string | null | undefined) ?? null;
          const isRelevantToCurrentCategory = !categoryId || newCategoryId === categoryId || oldCategoryId === categoryId;

          if (!isRelevantToCurrentCategory) return;

          console.log('Realtime update received:', payload.eventType, newRecord?.id || oldRecord?.id);
          
          // For DELETE events, update state immediately
          if (payload.eventType === 'DELETE' && oldRecord) {
            const deletedId = oldRecord.id as string;
            if (deletedId) {
              setJobs(prev => prev.filter(j => j.id !== deletedId));
            }
            return;
          }
          
          // For INSERT/UPDATE, check if this is our own optimistic update
          if (newRecord) {
            const newJobId = newRecord.id as string;

            // Soft-deleted or moved to another category: drop it from this list
            if (newJobId && (newRecord.deleted_at || (categoryId && newCategoryId !== categoryId))) {
              setJobs(prev => prev.filter(j => j.id !== newJobId));
              return;
            }

            // If this update was from our optimistic update, ignore it
            if (newJobId && pendingUpdatesRef.current.has(newJobId)) {
              console.log('Ignoring realtime update for pending optimistic job:', newJobId);
              return;
            }

            // Apply the payload directly — avoids a full 1000+ row refetch on
            // every single edit (was the main source of perceived slowness).
            try {
              const mapped = mapDatabaseJobToJob(newRecord as any);
              setJobs(prev => {
                const idx = prev.findIndex(j => j.id === mapped.id);
                if (idx === -1) {
                  // INSERT: prepend
                  return [mapped, ...prev];
                }
                if (prev[idx] === mapped) return prev;
                const next = prev.slice();
                next[idx] = { ...prev[idx], ...mapped };
                return next;
              });
              return;
            } catch (e) {
              console.warn('Realtime patch failed, falling back to reload', e);
            }
          }

          // Fallback: debounced full reload
          debouncedReload();

        }
      )
      .subscribe();

    // Periodic freshness check: avoid expensive exact count queries. Realtime
    // patches handle normal changes; this only performs a quiet reload when the
    // visible page has been idle long enough to risk staleness.
    const runFreshnessCheck = async () => {
      if (document.visibilityState !== 'visible') return;
      if (loadingRef.current || pendingUpdatesRef.current.size > 0) return;
      if (Date.now() - lastFetchRef.current < 5 * 60 * 1000) return;
      loadJobs(false, true);
    };

    freshnessIntervalRef.current = setInterval(runFreshnessCheck, 300000);

    // Re-check when the tab regains focus without blocking the UI.
    const onVisible = () => {
      if (document.visibilityState === 'visible') runFreshnessCheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (freshnessIntervalRef.current) {
        clearInterval(freshnessIntervalRef.current);
        freshnessIntervalRef.current = null;
      }
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      supabase.removeChannel(channel);
    };
  }, [categoryId, enabled, loadJobs, debouncedReload]);

  const addJob = async (job: Omit<Job, 'id'>, options?: { skipTradeScans?: boolean }) => {
    try {
      const newJob = await createJob(job, categoryId);
      // The live feed may already have added it a moment earlier.
      setJobs(prev => prev.some(j => j.id === newJob.id) ? prev : [newJob, ...prev]);
      // Fire-and-forget automatic trade scans (Fan / Roof / Floor / Loft-Insulation).
      // Reports findings on the job row; no folder/linked-job creation.
      // A bulk upload skips them for its sub-jobs so it does not fire hundreds at once.
      if (!options?.skipTradeScans) runAutoTradeScans(newJob).catch(err => console.warn('auto-scan failed', err));
      return newJob;
    } catch (error) {
      console.error('Error adding job:', error);
      throw error;
    }
  };

  // Retry a rejected scan once after a short delay
  const retryScan = async <T,>(fn: () => Promise<T>, delayMs = 2500): Promise<T> => {
    await new Promise(r => setTimeout(r, delayMs));
    return fn();
  };

  // Run all five trade scanners in parallel on a newly added job and persist
  // findings (or "scanned, none found" markers) to the *Info columns.
  // Any rejected scan is retried once; if it still fails, a toast is shown.
  const runAutoTradeScans = async (newJob: Job) => {
    const desc = newJob.description || newJob.summaryOfWorks || '';
    if (!desc.trim()) return;
    const works = newJob.workItems || [];
    const updates: Partial<Job> = {};
    const failures: string[] = [];

    const runScan = async <T,>(label: string, hasExisting: boolean, fn: () => Promise<T>): Promise<T | null> => {
      if (hasExisting) return null;
      try {
        return await fn();
      } catch (e) {
        console.warn(`[auto-scan] ${label} failed once, retrying...`, e);
        try {
          return await retryScan(fn);
        } catch (e2) {
          console.error(`[auto-scan] ${label} failed after retry`, e2);
          failures.push(label);
          return null;
        }
      }
    };

    const [fansVal, roofVal, floorVal, insulVal, doorsVal] = await Promise.all([
      runScan('fans', !!(newJob.fanInfo && newJob.fanInfo.length), () => extractFansWithAI(desc, works)),
      runScan('roofing', !!(newJob.roofingInfo && newJob.roofingInfo.length), () => extractRoofingWithAI(desc, works)),
      runScan('flooring', !!(newJob.flooringInfo && newJob.flooringInfo.length), () => extractFlooringWithAI(desc, works)),
      runScan('insulation', !!(newJob.insulationInfo && newJob.insulationInfo.length), () => extractInsulationWithAI(desc, works)),
      runScan('fire doors', !!(newJob.fireDoorInfo && newJob.fireDoorInfo.length), () => extractFireDoorsWithAI(desc, works)),
    ]);

    if (fansVal) {
      const r: any = fansVal;
      updates.fanInfo = (r.hasFans && r.fans.length > 0)
        ? r.fans
        : [{ type: '__SCANNED_NO_FANS__', quantity: 0, location: '' } as FanInfo];
    }
    if (roofVal) {
      const r: any = roofVal;
      updates.roofingInfo = (r.hasRoofing && r.roofing.length > 0)
        ? r.roofing
        : [{ type: '__SCANNED_NO_ROOFING__', quantity: 0, location: '' } as RoofingInfo];
    }
    if (floorVal) {
      const r: any = floorVal;
      updates.flooringInfo = (r.hasFlooring && r.flooring.length > 0)
        ? r.flooring
        : [{ type: '__SCANNED_NO_FLOORING__', quantity: 0, location: '' } as FlooringInfo];
    }
    if (insulVal) {
      const r: any = insulVal;
      updates.insulationInfo = (r.hasInsulation && r.insulation.length > 0)
        ? r.insulation
        : [{ type: '__SCANNED_NO_INSULATION__', quantity: 0, location: '' } as InsulationInfo];
    }
    if (doorsVal) {
      const r: any = doorsVal;
      updates.fireDoorInfo = (r.hasFireDoors && r.fireDoors.length > 0)
        ? r.fireDoors
        : [{ type: '__NO_FIRE_DOORS__', quantity: 0, location: '' } as FireDoorInfo];
    }

    if (failures.length > 0) {
      toast({
        title: `Auto-scan partially failed: ${newJob.jobNumber || 'job'}`,
        description: `Could not scan: ${failures.join(', ')}. Use "Backfill Trade Scans" later to retry.`,
        variant: 'destructive',
      });
    }

    if (Object.keys(updates).length === 0) return;
    try {
      const saved = await updateJob(newJob.id, updates);
      setJobs(prev => prev.map(j => j.id === newJob.id ? { ...j, ...saved } : j));
      const summary: string[] = [];
      if (updates.fanInfo && updates.fanInfo[0]?.type !== '__SCANNED_NO_FANS__') {
        const total = updates.fanInfo.reduce((s, f: any) => s + (f.quantity || 0), 0);
        summary.push(`${total} fan${total === 1 ? '' : 's'}`);
      }
      if (updates.roofingInfo && updates.roofingInfo[0]?.type !== '__SCANNED_NO_ROOFING__') {
        summary.push(`${updates.roofingInfo.length} roof item${updates.roofingInfo.length === 1 ? '' : 's'}`);
      }
      if (updates.flooringInfo && updates.flooringInfo[0]?.type !== '__SCANNED_NO_FLOORING__') {
        summary.push(`${updates.flooringInfo.length} floor item${updates.flooringInfo.length === 1 ? '' : 's'}`);
      }
      if (updates.insulationInfo && updates.insulationInfo[0]?.type !== '__SCANNED_NO_INSULATION__') {
        summary.push(`${updates.insulationInfo.length} loft/insulation`);
      }
      if (updates.fireDoorInfo && updates.fireDoorInfo[0]?.type !== '__NO_FIRE_DOORS__') {
        const total = updates.fireDoorInfo.reduce((s, f: any) => s + (f.quantity || 0), 0);
        summary.push(`${total} fire door${total === 1 ? '' : 's'}`);
      }
      if (summary.length > 0) {
        toast({
          title: `Auto-scan: ${newJob.jobNumber || 'job'}`,
          description: `Trades requiring booking — ${summary.join(', ')}.`,
        });
      }

      // Auto-create linked trade folders so detected fans/roof/floor/loft
      // appear as linked child jobs under their respective trade categories.
      try {
        const slugsNeeded: string[] = [];
        if (updates.fanInfo && updates.fanInfo[0]?.type !== '__SCANNED_NO_FANS__') slugsNeeded.push('fans');
        if (updates.roofingInfo && updates.roofingInfo[0]?.type !== '__SCANNED_NO_ROOFING__') slugsNeeded.push('roofing');
        if (updates.flooringInfo && updates.flooringInfo[0]?.type !== '__SCANNED_NO_FLOORING__') slugsNeeded.push('flooring');
        if (updates.insulationInfo && updates.insulationInfo[0]?.type !== '__SCANNED_NO_INSULATION__') slugsNeeded.push('insulation');
        if (updates.fireDoorInfo && updates.fireDoorInfo[0]?.type !== '__NO_FIRE_DOORS__') slugsNeeded.push('firedoor');
        if (slugsNeeded.length > 0) {
          const { data: cats } = await supabase.from('categories').select('id, slug').eq('contract', getActiveContract()).in('slug', slugsNeeded);
          const bySlug = new Map((cats || []).map((c: any) => [c.slug, c.id as string]));
          const parentJob: Job = { ...newJob, ...saved } as Job;
          const linkOps: Promise<unknown>[] = [];
          const fanCatId = bySlug.get('fans');
          if (fanCatId && updates.fanInfo && updates.fanInfo[0]?.type !== '__SCANNED_NO_FANS__' && !parentJob.linkedFanJobId) {
            linkOps.push(createLinkedFanJob(parentJob, updates.fanInfo, fanCatId, null));
          }
          const roofCatId = bySlug.get('roofing');
          if (roofCatId && updates.roofingInfo && updates.roofingInfo[0]?.type !== '__SCANNED_NO_ROOFING__' && !parentJob.linkedRoofingJobId) {
            linkOps.push(createLinkedRoofingJob(parentJob, updates.roofingInfo, roofCatId, null));
          }
          const floorCatId = bySlug.get('flooring');
          if (floorCatId && updates.flooringInfo && updates.flooringInfo[0]?.type !== '__SCANNED_NO_FLOORING__' && !parentJob.linkedFlooringJobId) {
            linkOps.push(createLinkedFlooringJob(parentJob, updates.flooringInfo, floorCatId, null));
          }
          const insCatId = bySlug.get('insulation');
          if (insCatId && updates.insulationInfo && updates.insulationInfo[0]?.type !== '__SCANNED_NO_INSULATION__' && !parentJob.linkedInsulationJobId) {
            linkOps.push(createLinkedInsulationJob(parentJob, updates.insulationInfo, insCatId, null));
          }
          const doorCatId = bySlug.get('firedoor');
          if (doorCatId && updates.fireDoorInfo && updates.fireDoorInfo[0]?.type !== '__NO_FIRE_DOORS__' && !parentJob.linkedFireDoorJobId) {
            linkOps.push(createLinkedFireDoorJob(parentJob, updates.fireDoorInfo, doorCatId, null));
          }
          if (linkOps.length > 0) await Promise.allSettled(linkOps);
        }
      } catch (linkErr) {
        console.warn('Auto-link creation failed', linkErr);
      }
    } catch (e) {
      console.warn('Failed to persist auto-scan results', e);
    }
  };


  const editJob = async (id: string, updates: Partial<Job>, options?: { skipTeamAlerts?: boolean }) => {
    const alertTeams = !options?.skipTeamAlerts;
    try {
      const currentJob = jobs.find(j => j.id === id);
      if (!currentJob) {
        throw new Error('Job not found in local state');
      }
      
      const previousTeam = currentJob?.team;
      const previousTeam2 = currentJob?.team2;
      const newTeam = updates.team;
      const newTeam2 = updates.team2;
      const previousStatus = currentJob?.status;
      const newStatus = updates.status;
      const wasAlreadyComplete = currentJob.status === 'complete' || currentJob.isCompleted === true;

      // CRITICAL: Booking a job should always bring it back into active booked flow
      // Clear refer-back flags when a new booking date is set
      if (updates.bookedDate) {
        updates.referBack = false;
        updates.referBackDate = null;
        if (updates.referBackReason === undefined && currentJob.referBack) {
          updates.referBackReason = '';
        }
      }

      // CRITICAL: Booked date overrides completion status
      // When a booked date is set on a completed job, un-complete it
      if (updates.bookedDate && (currentJob.isCompleted || currentJob.status === 'complete')) {
        updates.isCompleted = false;
        updates.status = 'started' as any;
        updates.completionDate = null;
        updates.progress = 50;
      }

      // CRITICAL: Enforce completion flag consistency
      // When status changes to 'complete', sync all completion fields
      if (newStatus === 'complete') {
        updates.isCompleted = true;
        updates.progress = 100;
        if (!updates.completionDate && !wasAlreadyComplete) {
          updates.completionDate = new Date();
        }
      }
      // When status changes FROM 'complete' to something else, reset completion
      if (newStatus && newStatus !== 'complete' && (currentJob.status === 'complete' || currentJob.isCompleted)) {
        updates.isCompleted = false;
        updates.completionDate = null;
        if (updates.progress === undefined || updates.progress === 100) {
          updates.progress = 0;
        }
      }
      // When isCompleted is set directly, sync status too
      if ('isCompleted' in updates) {
        if (updates.isCompleted) {
          updates.status = 'complete';
          updates.progress = 100;
          if (!updates.completionDate && !wasAlreadyComplete) updates.completionDate = new Date();
        } else if (currentJob.isCompleted || currentJob.status === 'complete') {
          // Un-completing: revert to 'started' if booked, else 'pending'
          if (!newStatus && currentJob.status === 'complete') {
            const hasBooking = updates.bookedDate !== undefined
              ? !!updates.bookedDate
              : !!currentJob.bookedDate;
            updates.status = hasBooking ? ('started' as any) : 'pending';
          }
          updates.completionDate = null;
          if (updates.progress === undefined || updates.progress === 100) {
            const hasBooking = updates.bookedDate !== undefined ? !!updates.bookedDate : !!currentJob.bookedDate;
            updates.progress = hasBooking ? 50 : 0;
          }
        }
      }
      
      // Check if primary team is being assigned or unassigned
      const isNewTeam1Assignment = newTeam && newTeam !== previousTeam;
      const isTeam1Unassigned = 'team' in updates && !newTeam && previousTeam;
      
      // Check if secondary team is being assigned or unassigned
      const isNewTeam2Assignment = newTeam2 && newTeam2 !== previousTeam2;
      const isTeam2Unassigned = 'team2' in updates && !newTeam2 && previousTeam2;
      
      // Check if status changed
      const isStatusChanged = 'status' in updates && newStatus && newStatus !== previousStatus;
      
      // Mark this job as having a pending update to prevent realtime overwrite
      pendingUpdatesRef.current.add(id);
      
      // Optimistic update - immediately update local state for responsive UI
      const optimisticJob = { ...currentJob, ...updates };
      setJobs(prev => prev.map(j => j.id === id ? optimisticJob : j));
      
      try {
        const updated = await updateJob(id, updates);
        
        // Clear pending flag after successful server update
        pendingUpdatesRef.current.delete(id);
        
        // Replace optimistic update with server response
        setJobs(prev => prev.map(j => j.id === id ? updated : j));
      
        // Send push notification if primary team was just assigned
        if (alertTeams && isNewTeam1Assignment && newTeam) {
          sendTeamNotification(newTeam, updated, 'assigned');
        }
        
        // Send push notification if secondary team was just assigned
        if (alertTeams && isNewTeam2Assignment && newTeam2) {
          sendTeamNotification(newTeam2, updated, 'assigned');
        }
        
        // Send push notification if primary team was unassigned
        if (alertTeams && isTeam1Unassigned && previousTeam) {
          sendTeamNotification(previousTeam, { ...updated, team: previousTeam }, 'unassigned');
        }
        
        // Send push notification if secondary team was unassigned
        if (alertTeams && isTeam2Unassigned && previousTeam2) {
          sendTeamNotification(previousTeam2, { ...updated, team: previousTeam2 }, 'unassigned');
        }
        
        // Send push notification if status changed (to both assigned teams)
        if (isStatusChanged) {
          if (updated.team) {
            sendTeamNotification(updated.team, updated, 'status_changed', newStatus);
          }
          if (updated.team2) {
            sendTeamNotification(updated.team2, updated, 'status_changed', newStatus);
          }
        }
        
        return updated;
      } catch (serverError) {
        // Clear pending flag and rollback optimistic update on server error
        pendingUpdatesRef.current.delete(id);
        setJobs(prev => prev.map(j => j.id === id ? currentJob : j));
        throw serverError;
      }
    } catch (error: any) {
      console.error('Error updating job:', error);
      // Re-throw with preserved error details
      const errorMessage = error?.message || 'Failed to update job';
      const detailedError = new Error(errorMessage);
      (detailedError as any).details = error?.details;
      (detailedError as any).code = error?.code;
      throw detailedError;
    }
  };

  /** Push one alert to every phone of a team (native app and installed web app). */
  const pushToTeam = async (teamName: string, title: string, body: string, data: Record<string, unknown>) => {
    try {
      // A team can hold more than one active phone code; alert the phones of each.
      // A team without a code has no phones to alert.
      const { data: codes } = await supabase
        .from('team_access_codes')
        .select('team_id')
        .eq('team_name', teamName)
        .eq('is_active', true);
      const teamIds = [...new Set((codes || []).map(c => c.team_id).filter(Boolean))];

      if (teamIds.length === 0) {
        console.log('No active team found for:', teamName);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        console.log('No auth session for push notification');
        return;
      }

      // Team changes are also kept in the team's phone app, under Alerts & messages,
      // so they can be read later even when the phone alert was missed.
      if (data.type === 'assigned' || data.type === 'unassigned') {
        const { error: alertError } = await supabase.from('team_messages').insert(
          teamIds.map((teamId) => ({
            team_id: teamId,
            team_name: teamName,
            sender_name: 'Genie',
            message_type: 'alert',
            message_text: `${title}\n${body}`,
          })),
        );
        if (alertError) console.error('Could not save the team alert:', alertError);
      }

      for (const teamId of teamIds) {
        const request = {
          body: { teamId, title, body, data },
          headers: { Authorization: `Bearer ${session.access_token}` },
        };
        // Native push (Android/iOS) via FCM, then web push (PWA) if any subscriptions exist
        const fcmRes = await supabase.functions.invoke('send-fcm-notification', request);
        console.log('FCM send result:', fcmRes);
        const webRes = await supabase.functions.invoke('send-push-notification', request);
        console.log('Web push send result:', webRes);
      }
    } catch (error) {
      console.error('Error sending push notification:', error);
      // Don't throw - notification failure shouldn't block job update
    }
  };

  const sendTeamNotification = async (teamName: string, job: Job, type: 'assigned' | 'unassigned' | 'status_changed' = 'assigned', newStatus?: string) => {
    let title: string;
    let body: string;
    if (type === 'status_changed') {
      const statusLabel = newStatus?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Updated';
      title = `Job Status: ${statusLabel}`;
      body = `Job #${job.jobNumber} - ${job.name} status changed to ${statusLabel}`;
    } else {
      ({ title, body } = teamAlertText({ teamName, type, jobs: [job] }));
    }
    await pushToTeam(teamName, title, body, { jobId: job.id, jobNumber: job.jobNumber, type });
  };

  /**
   * After a team change made to several jobs with `skipTeamAlerts`: one alert
   * per team saying how many jobs it gained or lost.
   */
  const notifyTeamChanges = async (changes: TeamChange[], subJobWord?: string) => {
    for (const alert of summariseTeamChanges(changes)) {
      const { title, body } = teamAlertText(alert, subJobWord);
      await pushToTeam(alert.teamName, title, body, {
        jobId: alert.jobs[0].id, jobNumber: alert.jobs[0].jobNumber, type: alert.type, count: alert.jobs.length,
      });
    }
  };

  const removeJob = async (id: string) => {
    // Store the job for undo
    const deletedJob = jobs.find(j => j.id === id);
    
    try {
      // Optimistic delete from UI
      setJobs(prev => prev.filter(j => j.id !== id));
      
      await deleteJob(id);

      // Cascade: delete linked child jobs and unlink from parent
      if (deletedJob) {
        const linkedIds = [
          deletedJob.linkedFanJobId,
          deletedJob.linkedRoofingJobId,
          deletedJob.linkedFlooringJobId,
          deletedJob.linkedFireDoorJobId,
        ].filter(Boolean) as string[];

        for (const linkedId of linkedIds) {
          try {
            await supabase.from('jobs').update({ deleted_at: new Date().toISOString() }).eq('id', linkedId);
          } catch { /* silent */ }
        }

        // If this IS a linked child, unlink from parent
        const unlinkUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
        const linkFields = ['linked_fan_job_id', 'linked_roofing_job_id', 'linked_flooring_job_id', 'linked_fire_door_job_id'];
        for (const field of linkFields) {
          try {
            unlinkUpdates[field] = null;
            await (supabase.from('jobs').update(unlinkUpdates as any) as any).eq(field, id);
          } catch { /* silent */ }
        }
      }

      // Show undo toast
      if (deletedJob) {
        toast({
          title: "Job deleted",
          description: `${deletedJob.jobNumber} - ${deletedJob.name}`,
          action: createElement(ToastAction, {
            altText: 'Undo delete',
            onClick: async () => {
              try {
                await restoreJob(id);
                setJobs(prev => [deletedJob, ...prev]);
                toast({ title: "Job restored", description: `${deletedJob.jobNumber} has been restored` });
              } catch (err) {
                console.error('Error restoring job:', err);
                toast({ title: "Error", description: "Failed to restore job", variant: "destructive" });
              }
            }
          } as any, 'Undo') as any,
          duration: 10000,
        });
      }
    } catch (error) {
      // Rollback on error
      if (deletedJob) {
        setJobs(prev => [deletedJob, ...prev]);
      }
      console.error('Error deleting job:', error);
      throw error;
    }
  };

  const toggleComplete = async (job: Job) => {
    const newCompleted = !(job.isCompleted || job.progress === 100);
    await editJob(job.id, {
      isCompleted: newCompleted,
      // editJob will auto-sync status, progress, and completionDate
    });
  };

  const refreshJobs = useCallback(() => loadJobs(true, false), [loadJobs]);

  return {
    jobs,
    isLoading,
    addJob,
    editJob,
    notifyTeamChanges,
    removeJob,
    toggleComplete,
    refreshJobs,
  };
};
