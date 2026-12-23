import { useState, useMemo, useEffect, forwardRef, useCallback, Fragment } from 'react';
import { BulkTeamAssignModal } from './BulkTeamAssignModal';
import { isNonAccessJob, nonAccessReasonOf } from '@/lib/nonAccess';
import { Job, JobStatus, FanInfo, RoofingInfo, FlooringInfo, FireDoorInfo, Team } from '@/types/job';
import { InsulationInfo } from '@/types/insulation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { format } from 'date-fns';
import { 
  Users, 
  Edit2, 
  Trash2, 
  MapPin,
  FileText,
  MoreVertical,
  Paperclip,
  X,
  Fan,
  Loader2,
  Wand2,
  AlertTriangle,
  Copy,
  ArrowRightLeft,
  Clock,
  CheckCircle2,
  RotateCcw,
  FileDown,
  Wrench,
  StickyNote,
  ChevronRight,
  DoorClosed,
  ChevronLeft,
  ChevronDown,
  CornerDownRight,
  Plus,
  Camera,
  Award,
  FolderInput,
  History,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { groupSubJobs, jobsToAssign, jobsToMove, summariseSubJobs } from '@/lib/subJobs';
import { MoveToFolderDialog } from './MoveToFolderDialog';
import type { MoveTarget } from '@/lib/jobUploads';
import { SubJobPanel } from './SubJobPanel';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { downloadReferBackJobPDF } from './ReferBackJobPDF';
import { TeamSelector } from './TeamSelector';
import { JobDetailsModal, type JobDetailsTab } from './JobDetailsModal';
import { certificatesOf, withoutCertificates } from '@/lib/certificates';
import { InlineDescriptionEditor } from './InlineDescriptionEditor';

import { FanEditor } from './FanEditor';
import { FanBookingDateDialog } from './FanBookingDateDialog';
import { RoofingEditor } from './RoofingEditor';
import { RoofingBookingDateDialog } from './RoofingBookingDateDialog';
import { FlooringEditor } from './FlooringEditor';
import { FlooringBookingDateDialog } from './FlooringBookingDateDialog';
import { FireDoorEditor } from './FireDoorEditor';
import { InsulationEditor } from './InsulationEditor';
import { InsulationBookingDateDialog } from './InsulationBookingDateDialog';
import { OngoingNotesEditor } from './OngoingNotesEditor';
import { SecureJobNotes } from './SecureJobNotes';
import { ContactCell } from './ContactCell';
import { BookedDateCell } from './BookedDateCell';
import { SignOffStatusIndicator } from './SignOffStatusIndicator';
import { SignOffStatusPanel } from './SignOffStatusPanel';
import { SignOffHistoryModal } from './SignOffHistoryModal';
import { ExternalAssigneesPanel } from './ExternalAssigneesPanel';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Briefcase, UserPlus } from 'lucide-react';
import type { BulkExternalAssignee } from '@/hooks/useJobsExternalAssigneesBulk';
import type { SignOffRow } from '@/hooks/useSignOffStatus';
import { extractFansWithAI, createLinkedFanJob, syncLinkedFanJob, extractRoofingWithAI, createLinkedRoofingJob, syncLinkedRoofingJob, extractFlooringWithAI, createLinkedFlooringJob, syncLinkedFlooringJob, extractInsulationWithAI, createLinkedInsulationJob, syncLinkedInsulationJob, deleteLinkedJob } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { useTeamSettings } from '@/hooks/useTeamSettings';
import { useTeamAvailability } from '@/hooks/useTeamAvailability';
import { useAllContactHistory } from '@/hooks/useContactHistory';
// useSignOffStatus passed as prop from parent to avoid duplicate calls
import { shouldShowOngoingAlert } from '@/hooks/useJobAlerts';
import { AwabsComplianceBadge } from './AwabsComplianceBadge';
import { JobAgeGauge } from './JobAgeGauge';
import { HighlightText } from './HighlightText';
import { CONTACT_OUTCOMES, determineNextAction, NextAction } from '@/types/contactHistory';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface TradeBookingInfo {
  jobId: string;
  effectiveBookedDate: Date;
  totalTrades: number;
  completedTrades: number;
  pendingTrades: { trade: string; bookedDate: Date }[];
  isTradeBooked: true;
}

interface JobTableProps {
  jobs: Job[];
  onUpdateJob?: (job: Job) => void;
  onDeleteJob?: (jobId: string) => void;
  onToggleComplete?: (job: Job) => void;
  onBatchUpdateTeam?: (jobIds: string[], team1: string | null, team2: string | null, replaceExisting: boolean) => void;
  onTransferJob?: (jobId: string, targetCategoryId: string) => void;
  /** Move ticked jobs to another category and/or month folder. */
  onMoveJobs?: (jobIds: string[], target: MoveTarget) => Promise<void>;
  /** Open the list of uploads (undo or move an upload). */
  onOpenUploads?: () => void;
  onDuplicateToCategory?: (jobId: string, targetCategoryId: string, teamId: string) => void;
  onReferBack?: (job: Job, reason?: string) => void;
  fanCategoryId?: string;
  onFanJobCreated?: () => void;
  roofingCategoryId?: string;
  onRoofingJobCreated?: () => void;
  flooringCategoryId?: string;
  onFlooringJobCreated?: () => void;
  fireDoorCategoryId?: string;
  onFireDoorJobCreated?: () => void;
  insulationCategoryId?: string;
  onInsulationJobCreated?: () => void;
  isFanCategory?: boolean;
  currentCategoryId?: string;
  categories?: { id: string; name: string; color: string }[];
  readOnly?: boolean;
  searchTerm?: string;
  tradeBookings?: Map<string, TradeBookingInfo>;
  onOpenAdminNotes?: (jobId: string) => void;
  getSignOffStatus?: (jobId: string, team1?: string | null, team2?: string | null) => {
    signedOffTeams: string[];
    totalAssigned: number;
    totalSignedOff: number;
    allSignedOff: boolean;
    pending: boolean;
  };
  getSignOffRows?: (jobId: string) => SignOffRow[];
  getExternalAssignees?: (jobId: string) => BulkExternalAssignee[];
  /** Jobs in this category can hold sub-jobs: show the add button. */
  allowSubJobs?: boolean;
  /** What a sub-job is called here, e.g. "door". */
  subJobLabel?: string;
  onAddSubJob?: (parent: Job, details: { name: string; description: string }) => Promise<unknown>;
}

const ROWS_PER_PAGE = 50;

// Helper to find duplicate job numbers
const findDuplicates = (jobs: Job[]): Set<string> => {
  const jobNumberCounts = new Map<string, number>();
  jobs.forEach(job => {
    const key = job.jobNumber.toLowerCase();
    jobNumberCounts.set(key, (jobNumberCounts.get(key) || 0) + 1);
  });
  const duplicates = new Set<string>();
  jobs.forEach(job => {
    if ((jobNumberCounts.get(job.jobNumber.toLowerCase()) || 0) > 1) {
      duplicates.add(job.id);
    }
  });
  return duplicates;
};

export const JobTable = forwardRef<HTMLDivElement, JobTableProps>(({ jobs, onUpdateJob, onDeleteJob, onToggleComplete, onBatchUpdateTeam, onTransferJob, onMoveJobs, onOpenUploads, onDuplicateToCategory, onReferBack, fanCategoryId, onFanJobCreated, roofingCategoryId, onRoofingJobCreated, flooringCategoryId, onFlooringJobCreated, fireDoorCategoryId, onFireDoorJobCreated, insulationCategoryId, onInsulationJobCreated, isFanCategory = false, currentCategoryId, categories = [], readOnly = false, searchTerm, tradeBookings = new Map(), onOpenAdminNotes, getSignOffStatus: getSignOffStatusProp, getSignOffRows: getSignOffRowsProp, getExternalAssignees: getExternalAssigneesProp, allowSubJobs = false, subJobLabel = 'sub-job', onAddSubJob }, ref) => {
  const [showTeamSelector, setShowTeamSelector] = useState<string | null>(null);
  const [showTransferModal, setShowTransferModal] = useState<Job | null>(null);
  const [showJobDetails, setShowJobDetailsState] = useState<Job | null>(null);
  const [jobDetailsTab, setJobDetailsTab] = useState<JobDetailsTab>('details');
  const [panelTeamJob, setPanelTeamJob] = useState<Job | null>(null);
  const setShowJobDetails = (job: Job | null, tab: JobDetailsTab = 'details') => {
    setJobDetailsTab(tab);
    setShowJobDetailsState(job);
  };
  const [expandedDescriptions, setExpandedDescriptions] = useState<Set<string>>(new Set());
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());
  const [showBatchTeamSelector, setShowBatchTeamSelector] = useState(false);
  const [showBulkMove, setShowBulkMove] = useState(false);
  const [scanningFanJobId, setScanningFanJobId] = useState<string | null>(null);
  const [scanningRoofingJobId, setScanningRoofingJobId] = useState<string | null>(null);
  const [scanningFlooringJobId, setScanningFlooringJobId] = useState<string | null>(null);
  const [scanningInsulationJobId, setScanningInsulationJobId] = useState<string | null>(null);
  const [isBulkScanning, setIsBulkScanning] = useState(false);
  const [duplicateActionJob, setDuplicateActionJob] = useState<Job | null>(null);
  const [signOffHistoryJob, setSignOffHistoryJob] = useState<Job | null>(null);
  const [showExtraColumns, setShowExtraColumns] = useState(false);
  // Fan booking date dialog state
  const [fanBookingDialogData, setFanBookingDialogData] = useState<{
    job: Job;
    fanInfo: FanInfo[];
    totalFanCount: number;
    isUpdate: boolean;
  } | null>(null);
  // Roofing booking date dialog state
  const [roofingBookingDialogData, setRoofingBookingDialogData] = useState<{
    job: Job;
    roofingInfo: RoofingInfo[];
    totalRoofingCount: number;
    isUpdate: boolean;
  } | null>(null);
  // Flooring booking date dialog state
  const [flooringBookingDialogData, setFlooringBookingDialogData] = useState<{
    job: Job;
    flooringInfo: FlooringInfo[];
    totalFlooringCount: number;
    isUpdate: boolean;
  } | null>(null);
  // Insulation booking date dialog state
  const [insulationBookingDialogData, setInsulationBookingDialogData] = useState<{
    job: Job;
    insulationInfo: InsulationInfo[];
    totalInsulationCount: number;
    isUpdate: boolean;
  } | null>(null);
  const { toast } = useToast();
  const { settings: teamSettings } = useTeamSettings();
  const { hasAvailabilityConflict } = useTeamAvailability();
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(0);
  
  // Sort jobs once, then paginate
  // Preserve parent sort order (e.g. completion date sort) when all jobs share the same status
  const sortedJobs = useMemo(() => {
    const allSameCompletion = jobs.length > 0 && jobs.every(j => 
      j.status === 'complete' || j.isCompleted || j.progress === 100
    );
    if (allSameCompletion) return jobs; // Already sorted by parent (completion date)
    
    return [...jobs].sort((a, b) => {
      const aCompleted = a.status === 'complete' || a.isCompleted || a.progress === 100;
      const bCompleted = b.status === 'complete' || b.isCompleted || b.progress === 100;
      if (aCompleted && !bCompleted) return 1;
      if (!aCompleted && bCompleted) return -1;
      return 0;
    });
  }, [jobs]);
  
  // Sub-jobs sit under their main job: only main jobs are rows of the table,
  // and a main job's sub-jobs are listed in a compact panel under it while it is open.
  const { topLevel: topLevelJobs, childrenOf: subJobsOf } = useMemo(() => groupSubJobs(sortedJobs), [sortedJobs]);
  const expandedStorageKey = `genie_subjobs_open_${currentCategoryId || 'all'}`;
  const [expandedParents, setExpandedParents] = useState<Set<string>>(() => {
    try {
      return new Set<string>(JSON.parse(sessionStorage.getItem(expandedStorageKey) || '[]'));
    } catch {
      return new Set<string>();
    }
  });
  useEffect(() => {
    try { sessionStorage.setItem(expandedStorageKey, JSON.stringify([...expandedParents])); } catch { /* ignore */ }
  }, [expandedParents, expandedStorageKey]);
  const toggleParent = (jobId: string) => {
    setExpandedParents(prev => {
      const next = new Set(prev);
      if (next.has(jobId)) next.delete(jobId); else next.add(jobId);
      return next;
    });
  };
  // While searching, matching sub-jobs are always shown under their main job.
  const isSearching = !!(searchTerm && searchTerm.trim());
  const [addSubJobParent, setAddSubJobParent] = useState<Job | null>(null);
  const [subJobName, setSubJobName] = useState('');
  const [subJobDescription, setSubJobDescription] = useState('');
  const [isSavingSubJob, setIsSavingSubJob] = useState(false);
  const subJobLabelTitle = subJobLabel.charAt(0).toUpperCase() + subJobLabel.slice(1);
  const openAddSubJob = (parent: Job) => {
    const count = jobs.filter(j => j.parentJobId === parent.id).length;
    setSubJobName(`${subJobLabelTitle} ${count + 1}`);
    setSubJobDescription('');
    setAddSubJobParent(parent);
  };
  const saveSubJob = async () => {
    if (!addSubJobParent || !onAddSubJob || isSavingSubJob) return;
    setIsSavingSubJob(true);
    try {
      await onAddSubJob(addSubJobParent, { name: subJobName.trim() || subJobLabelTitle, description: subJobDescription.trim() });
      setExpandedParents(prev => new Set(prev).add(addSubJobParent.id));
      setAddSubJobParent(null);
    } catch (err) {
      toast({ title: `Could not add the ${subJobLabel}`, description: err instanceof Error ? err.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setIsSavingSubJob(false);
    }
  };

  // Paginate
  const totalPages = Math.ceil(topLevelJobs.length / ROWS_PER_PAGE);
  const paginatedJobs = useMemo(() => {
    const start = currentPage * ROWS_PER_PAGE;
    return topLevelJobs.slice(start, start + ROWS_PER_PAGE);
  }, [topLevelJobs, currentPage]);
  
  // Reset page when jobs change
  useEffect(() => {
    setCurrentPage(0);
  }, [topLevelJobs.length]);
  
  // Load contact history only for VISIBLE (paginated) jobs
  const visibleJobIds = useMemo(() => paginatedJobs.map(j => j.id), [paginatedJobs]);
  const { historyMap: contactHistoryMap, refreshAllHistory } = useAllContactHistory(visibleJobIds);
  
  // Use prop or fallback for sign-off status (avoid duplicate hook)
  const getSignOffStatus = getSignOffStatusProp || ((jobId: string) => ({
    signedOffTeams: [] as string[],
    totalAssigned: 0,
    totalSignedOff: 0,
    allSignedOff: false,
    pending: false,
  }));
  const getSignOffRows = getSignOffRowsProp || ((_jobId: string) => [] as SignOffRow[]);
  const getExternalAssignees = getExternalAssigneesProp || ((_jobId: string) => [] as BulkExternalAssignee[]);

  // Inline external-assignee picker popover state (Assign column)
  const [externalPickerJobId, setExternalPickerJobId] = useState<string | null>(null);
  
  // Build dynamic teams list from settings - include ALL teams for bulk assign
  // All teams should be available for assignment regardless of category
  const teams: Team[] = useMemo(() => {
    // Include all teams from team settings for bulk assignment
    // This ensures every team is available in the dropdown
    return teamSettings.map(s => ({
      id: s.teamId,
      name: s.teamName,
      color: s.color || '#3B82F6',
      whatsappGroup: s.whatsappGroup || undefined,
    }));
  }, [teamSettings]);
  
  // Find all duplicate job numbers (memoized so it doesn't recompute on every render)
  const duplicateJobIds = useMemo(() => findDuplicates(jobs), [jobs]);

  // Keep action badges in sync when a contact attempt is logged in the modal
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ jobId?: string }>).detail;
      if (!detail?.jobId || visibleJobIds.includes(detail.jobId)) {
        refreshAllHistory();
      }
    };
    window.addEventListener('contact-history-updated', handler as EventListener);
    return () => window.removeEventListener('contact-history-updated', handler as EventListener);
  }, [visibleJobIds, refreshAllHistory]);

  const handleTeamSelect = (jobId: string, teamSelection: string | null) => {
    const job = jobs.find(j => j.id === jobId);
    if (job) {
      // Handle dual team selection (format: "Team1|Team2" or single team name)
      if (teamSelection && teamSelection.includes('|')) {
        const [team1, team2] = teamSelection.split('|');
        onUpdateJob({ ...job, team: team1 || null, team2: team2 || null });
      } else {
        // Single team or unassign
        const team = teamSelection ? teams.find(t => t.id === teamSelection || t.name === teamSelection) : null;
        onUpdateJob({ ...job, team: team?.name || teamSelection || null, team2: null });
      }
    }
    setShowTeamSelector(null);
  };

  // Sub-jobs ticked inside one main job's panel, waiting for a team
  const [panelBulkIds, setPanelBulkIds] = useState<string[] | null>(null);

  // A ticked main job stands for its sub-jobs when a team is given; sub-jobs
  // travel with their main job when jobs are moved.
  const bulkAssignJobs = useMemo(() => {
    const ids = new Set(jobsToAssign(selectedJobs, jobs));
    return jobs.filter(j => ids.has(j.id));
  }, [selectedJobs, jobs]);
  const bulkMove = useMemo(() => jobsToMove(selectedJobs, jobs), [selectedJobs, jobs]);

  const tickFirst = () => toast({
    title: 'Tick the jobs first',
    description: 'Tick the box at the start of each job, or the box at the top of the list for all of them. Then choose what to do with them.',
  });

  const handleBulkAssign = useCallback((jobIds: string[], team1: string | null, team2: string | null, replaceExisting: boolean) => {
    if (onBatchUpdateTeam) {
      onBatchUpdateTeam(jobIds, team1, team2, replaceExisting);
      setSelectedJobs(new Set());
    }
    setShowBatchTeamSelector(false);
    setPanelBulkIds(null);
  }, [onBatchUpdateTeam]);

  const handleStatusProgressUpdate = (jobId: string, updates: { status?: JobStatus; progress?: number; progressNotes?: string; isCompleted?: boolean }) => {
    const job = jobs.find(j => j.id === jobId);
    if (job) {
      onUpdateJob({ ...job, ...updates });
    }
  };

  const toggleDescription = (jobId: string) => {
    setExpandedDescriptions(prev => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  };

  const toggleJobSelection = (jobId: string) => {
    setSelectedJobs(prev => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedJobs.size === jobs.length) {
      setSelectedJobs(new Set());
    } else {
      setSelectedJobs(new Set(jobs.map(j => j.id)));
    }
  };

  const getTeamColor = (teamName: string | null) => {
    if (!teamName) return undefined;
    const team = teams.find(t => t.name === teamName);
    return team?.color;
  };

  // Check if job was scanned but no fans were found
  const wasScannedNoFans = (fanInfo: FanInfo[] | null): boolean => {
    if (!fanInfo || fanInfo.length === 0) return false;
    return fanInfo.length === 1 && fanInfo[0].type === '__SCANNED_NO_FANS__';
  };

  // Check if job has actual fans (not just the "no fans" marker)
  const hasActualFans = (fanInfo: FanInfo[] | null): boolean => {
    if (!fanInfo || fanInfo.length === 0) return false;
    return !wasScannedNoFans(fanInfo);
  };

  // Roofing scan helpers
  const wasScannedNoRoofing = (roofingInfo: RoofingInfo[] | null): boolean => {
    if (!roofingInfo || roofingInfo.length === 0) return false;
    return roofingInfo.length === 1 && roofingInfo[0].type === '__SCANNED_NO_ROOFING__';
  };

  const hasActualRoofing = (roofingInfo: RoofingInfo[] | null): boolean => {
    if (!roofingInfo || roofingInfo.length === 0) return false;
    return !wasScannedNoRoofing(roofingInfo);
  };

  // Flooring scan helpers
  const wasScannedNoFlooring = (flooringInfo: FlooringInfo[] | null): boolean => {
    if (!flooringInfo || flooringInfo.length === 0) return false;
    return flooringInfo.length === 1 && flooringInfo[0].type === '__SCANNED_NO_FLOORING__';
  };

  const hasActualFlooring = (flooringInfo: FlooringInfo[] | null): boolean => {
    if (!flooringInfo || flooringInfo.length === 0) return false;
    return !wasScannedNoFlooring(flooringInfo);
  };

  // Insulation scan helpers
  const wasScannedNoInsulation = (insulationInfo: InsulationInfo[] | null): boolean => {
    if (!insulationInfo || insulationInfo.length === 0) return false;
    return insulationInfo.length === 1 && insulationInfo[0].type === '__SCANNED_NO_INSULATION__';
  };

  const hasActualInsulation = (insulationInfo: InsulationInfo[] | null): boolean => {
    if (!insulationInfo || insulationInfo.length === 0) return false;
    return !wasScannedNoInsulation(insulationInfo);
  };

  const handleScanForInsulation = async (jobId: string, forceOverride: boolean = false) => {
    const job = jobs.find(j => j.id === jobId);
    if (!job) return;
    const hasManualOverride = job.insulationInfo?.some(i => i.manualOverride);
    if (hasManualOverride && !forceOverride) {
      toast({ title: 'Manual Override Active', description: 'This job has a manually set insulation count.' });
      return;
    }
    setScanningInsulationJobId(jobId);
    try {
      const result = await extractInsulationWithAI(job.description || job.summaryOfWorks || '', job.workItems);
      if (result) {
        const insulationInfoToSave: InsulationInfo[] = result.hasInsulation && result.insulation.length > 0
          ? result.insulation
          : [{ type: '__SCANNED_NO_INSULATION__', quantity: 0, location: '' }];
        onUpdateJob({ ...job, insulationInfo: insulationInfoToSave });
        if (result.hasInsulation && result.insulation.length > 0) {
          setInsulationBookingDialogData({
            job,
            insulationInfo: result.insulation,
            totalInsulationCount: result.totalInsulationCount,
            isUpdate: !!job.linkedInsulationJobId,
          });
        } else {
          toast({ title: 'No Insulation Found', description: 'Scan complete - no insulation detected.' });
        }
      } else {
        onUpdateJob({ ...job, insulationInfo: [{ type: '__SCANNED_NO_INSULATION__', quantity: 0, location: '' }] });
        toast({ title: 'No Insulation Found', description: 'Scan complete - no insulation detected.' });
      }
    } catch (error) {
      console.error('Error scanning for insulation:', error);
      toast({ title: 'Scan Failed', description: 'Could not scan for insulation.', variant: 'destructive' });
    } finally {
      setScanningInsulationJobId(null);
    }
  };

  const handleInsulationBookingConfirm = async (bookedDate: Date | null) => {
    if (!insulationBookingDialogData || !insulationCategoryId) return;
    const { job, insulationInfo, totalInsulationCount, isUpdate } = insulationBookingDialogData;
    try {
      if (isUpdate && job.linkedInsulationJobId) {
        await syncLinkedInsulationJob(job, insulationInfo, insulationCategoryId, bookedDate);
        onInsulationJobCreated?.();
        toast({ title: 'Insulation Job Updated!', description: `${totalInsulationCount} unit(s) updated${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.` });
      } else {
        await createLinkedInsulationJob(job, insulationInfo, insulationCategoryId, bookedDate);
        onInsulationJobCreated?.();
        toast({ title: 'Insulation Job Created!', description: `${totalInsulationCount} unit(s) linked${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.` });
      }
    } catch (error) {
      console.error('Failed to create/update linked insulation job:', error);
      toast({ title: 'Error', description: 'Failed to create/update insulation job.', variant: 'destructive' });
      throw error;
    }
  };



  const handleStatusChange = (jobId: string, status: JobStatus, isComplete: boolean) => {
    const job = jobs.find(j => j.id === jobId);
    if (job) {
      const updates: Partial<Job> = { 
        status,
        isCompleted: isComplete,
        progress: isComplete ? 100 : (job.progress === 100 ? 0 : job.progress),
        completionDate: isComplete ? new Date() : null
      };
      onUpdateJob({ ...job, ...updates });
    }
  };

  const handleBookedDateChange = (jobId: string, bookedDate: Date | null, isFlexible: boolean = false) => {
    const job = jobs.find(j => j.id === jobId);
    if (job) {
      const updates: Partial<Job> = {
        bookedDate,
        isFlexibleBooking: isFlexible,
        ...(bookedDate ? { referBack: false, referBackDate: null, referBackReason: '' } : {}),
      };
      // Booked date overrides completion - if setting a new booked date on a completed job,
      // un-complete it so it moves to the booked tab
      if (bookedDate && (job.isCompleted || job.status === 'complete')) {
        updates.isCompleted = false;
        updates.status = 'started' as JobStatus;
        updates.completionDate = null;
        if (job.progress === 100) {
          updates.progress = 50;
        }
        toast({
          title: 'Job Rebooked',
          description: `${job.name} has been moved from Completed to Booked on ${format(bookedDate, 'dd/MM/yyyy')}.`,
        });
      }
      onUpdateJob({ ...job, ...updates });
    }
  };

  const handleScanForFans = async (jobId: string, forceOverride: boolean = false) => {
    const job = jobs.find(j => j.id === jobId);
    if (!job) return;

    // Check if manual override is set (unless force override is requested)
    const hasManualOverride = job.fanInfo?.some(f => f.manualOverride);
    if (hasManualOverride && !forceOverride) {
      toast({
        title: "Manual Override Active",
        description: "This job has a manually set fan count. Use the editor to change it.",
      });
      return;
    }

    setScanningFanJobId(jobId);
    try {
      const result = await extractFansWithAI(job.description || job.summaryOfWorks || '', job.workItems);
      
      if (result) {
        const fanInfoToSave: FanInfo[] = result.hasFans && result.fans.length > 0 
          ? result.fans 
          : [{ type: '__SCANNED_NO_FANS__', quantity: 0, location: '' }];
        
        onUpdateJob({ ...job, fanInfo: fanInfoToSave });
        
        if (result.hasFans && result.fans.length > 0) {
          // Open booking dialog so user can pick a date and a linked Fan folder is created.
          setFanBookingDialogData({
            job,
            fanInfo: result.fans,
            totalFanCount: result.totalFanCount,
            isUpdate: !!job.linkedFanJobId,
          });
        } else {
          toast({ title: "No Fans Found", description: "Scan complete - no fans detected in this job." });
        }
      } else {
        onUpdateJob({ ...job, fanInfo: [{ type: '__SCANNED_NO_FANS__', quantity: 0, location: '' }] });
        toast({ title: "No Fans Found", description: "Scan complete - no fans detected in this job." });
      }
    } catch (error) {
      console.error('Error scanning for fans:', error);
      toast({
        title: "Scan Failed",
        description: "Could not scan for fans.",
        variant: "destructive",
      });
    } finally {
      setScanningFanJobId(null);
    }
  };

  // Handle fan booking date confirmation from dialog
  const handleFanBookingConfirm = async (bookedDate: Date | null) => {
    if (!fanBookingDialogData || !fanCategoryId) return;

    const { job, fanInfo, totalFanCount, isUpdate } = fanBookingDialogData;

    try {
      if (isUpdate && job.linkedFanJobId) {
        // Update existing linked fan job
        await syncLinkedFanJob(job, fanInfo, fanCategoryId, bookedDate);
        onFanJobCreated?.();
        toast({
          title: "Fan Job Updated!",
          description: `${totalFanCount} fan(s) updated${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.`,
        });
      } else {
        // Create new linked fan job
        await createLinkedFanJob(job, fanInfo, fanCategoryId, bookedDate);
        onFanJobCreated?.();
        toast({
          title: "Fan Job Created!",
          description: `${totalFanCount} fan(s) linked${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.`,
        });
      }
    } catch (error) {
      console.error('Failed to create/update linked fan job:', error);
      toast({
        title: "Error",
        description: "Failed to create/update fan job. Please try again.",
        variant: "destructive",
      });
      throw error;
    }
  };

  // Handle roofing scan for a single job
  const handleScanForRoofing = async (jobId: string, forceOverride: boolean = false) => {
    const job = jobs.find(j => j.id === jobId);
    if (!job) return;

    const hasManualOverride = job.roofingInfo?.some(r => r.manualOverride);
    if (hasManualOverride && !forceOverride) {
      toast({
        title: "Manual Override Active",
        description: "This job has a manually set roofing count. Use the editor to change it.",
      });
      return;
    }

    setScanningRoofingJobId(jobId);
    try {
      const result = await extractRoofingWithAI(job.description || job.summaryOfWorks || '', job.workItems);
      
      if (result) {
        const roofingInfoToSave: RoofingInfo[] = result.hasRoofing && result.roofing.length > 0 
          ? result.roofing 
          : [{ type: '__SCANNED_NO_ROOFING__', quantity: 0, location: '' }];
        
        onUpdateJob({ ...job, roofingInfo: roofingInfoToSave });
        
        if (result.hasRoofing && result.roofing.length > 0) {
          setRoofingBookingDialogData({
            job,
            roofingInfo: result.roofing,
            totalRoofingCount: result.totalRoofingCount,
            isUpdate: !!job.linkedRoofingJobId,
          });
        } else {
          toast({ title: "No Roofing Found", description: "Scan complete - no roofing work detected in this job." });
        }
      } else {
        onUpdateJob({ ...job, roofingInfo: [{ type: '__SCANNED_NO_ROOFING__', quantity: 0, location: '' }] });
        toast({
          title: "No Roofing Found",
          description: "Scan complete - no roofing work detected in this job.",
        });
      }
    } catch (error) {
      console.error('Error scanning for roofing:', error);
      toast({
        title: "Scan Failed",
        description: "Could not scan for roofing.",
        variant: "destructive",
      });
    } finally {
      setScanningRoofingJobId(null);
    }
  };

  // Handle roofing booking date confirmation from dialog
  const handleRoofingBookingConfirm = async (bookedDate: Date | null) => {
    if (!roofingBookingDialogData || !roofingCategoryId) return;

    const { job, roofingInfo, totalRoofingCount, isUpdate } = roofingBookingDialogData;

    try {
      if (isUpdate && job.linkedRoofingJobId) {
        await syncLinkedRoofingJob(job, roofingInfo, roofingCategoryId, bookedDate);
        onRoofingJobCreated?.();
        toast({
          title: "Roofing Job Updated!",
          description: `${totalRoofingCount} roofing item(s) updated${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.`,
        });
      } else {
        await createLinkedRoofingJob(job, roofingInfo, roofingCategoryId, bookedDate);
        onRoofingJobCreated?.();
        toast({
          title: "Roofing Job Created!",
          description: `${totalRoofingCount} roofing item(s) linked${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.`,
        });
      }
    } catch (error) {
      console.error('Failed to create/update linked roofing job:', error);
      toast({
        title: "Error",
        description: "Failed to create/update roofing job. Please try again.",
        variant: "destructive",
      });
      throw error;
    }
  };

  // Handle flooring scan for a single job
  const handleScanForFlooring = async (jobId: string, forceOverride: boolean = false) => {
    const job = jobs.find(j => j.id === jobId);
    if (!job) return;

    const hasManualOverride = job.flooringInfo?.some(f => f.manualOverride);
    if (hasManualOverride && !forceOverride) {
      toast({
        title: "Manual Override Active",
        description: "This job has a manually set flooring count. Use the editor to change it.",
      });
      return;
    }

    setScanningFlooringJobId(jobId);
    try {
      const result = await extractFlooringWithAI(job.description || job.summaryOfWorks || '', job.workItems);
      
      if (result) {
        const flooringInfoToSave: FlooringInfo[] = result.hasFlooring && result.flooring.length > 0 
          ? result.flooring 
          : [{ type: '__SCANNED_NO_FLOORING__', quantity: 0, location: '' }];
        
        onUpdateJob({ ...job, flooringInfo: flooringInfoToSave });
        
        if (result.hasFlooring && result.flooring.length > 0) {
          setFlooringBookingDialogData({
            job,
            flooringInfo: result.flooring,
            totalFlooringCount: result.totalFlooringCount,
            isUpdate: !!job.linkedFlooringJobId,
          });
        } else {
          toast({ title: "No Flooring Found", description: "Scan complete - no flooring work detected in this job." });
        }
      } else {
        onUpdateJob({ ...job, flooringInfo: [{ type: '__SCANNED_NO_FLOORING__', quantity: 0, location: '' }] });
        toast({
          title: "No Flooring Found",
          description: "Scan complete - no flooring work detected in this job.",
        });
      }
    } catch (error) {
      console.error('Error scanning for flooring:', error);
      toast({
        title: "Scan Failed",
        description: "Could not scan for flooring.",
        variant: "destructive",
      });
    } finally {
      setScanningFlooringJobId(null);
    }
  };

  // Handle flooring booking date confirmation from dialog
  const handleFlooringBookingConfirm = async (bookedDate: Date | null) => {
    if (!flooringBookingDialogData || !flooringCategoryId) return;

    const { job, flooringInfo, totalFlooringCount, isUpdate } = flooringBookingDialogData;

    try {
      if (isUpdate && job.linkedFlooringJobId) {
        await syncLinkedFlooringJob(job, flooringInfo, flooringCategoryId, bookedDate);
        onFlooringJobCreated?.();
        toast({
          title: "Flooring Job Updated!",
          description: `${totalFlooringCount} flooring item(s) updated${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.`,
        });
      } else {
        await createLinkedFlooringJob(job, flooringInfo, flooringCategoryId, bookedDate);
        onFlooringJobCreated?.();
        toast({
          title: "Flooring Job Created!",
          description: `${totalFlooringCount} flooring item(s) linked${bookedDate ? ` - booked for ${bookedDate.toLocaleDateString()}` : ''}.`,
        });
      }
    } catch (error) {
      console.error('Failed to create/update linked flooring job:', error);
      toast({
        title: "Error",
        description: "Failed to create/update flooring job. Please try again.",
        variant: "destructive",
      });
      throw error;
    }
  };

  // Bulk fan scanning for selected jobs (includes re-scanning jobs with NONE)
  const handleBulkFanScan = async (forceRescan: boolean = false) => {
    if (selectedJobs.size === 0) return;
    
    setIsBulkScanning(true);
    let scannedCount = 0;
    let fansFoundCount = 0;
    
    try {
      const jobsToScan = jobs.filter(j => {
        if (!selectedJobs.has(j.id)) return false;
        // Skip jobs with manual override unless force rescan
        const hasManualOverride = j.fanInfo?.some(f => f.manualOverride);
        if (hasManualOverride && !forceRescan) return false;
        if (forceRescan) return true; // Re-scan all selected (including overridden if forced)
        // Only scan jobs without results or with NONE marker
        return !j.fanInfo || j.fanInfo.length === 0 || wasScannedNoFans(j.fanInfo);
      });
      
      let linkedCreated = 0;
      for (const job of jobsToScan) {
        try {
          const result = await extractFansWithAI(job.description || job.summaryOfWorks || '', job.workItems);
          if (result && result.hasFans) {
            onUpdateJob({ ...job, fanInfo: result.fans });
            fansFoundCount += result.totalFanCount;

            // Auto-create / sync linked Fan folder so the parent job is linked to a Fan job.
            if (fanCategoryId) {
              try {
                if (job.linkedFanJobId) {
                  await syncLinkedFanJob(job, result.fans, fanCategoryId, null);
                } else {
                  await createLinkedFanJob(job, result.fans, fanCategoryId, null);
                  linkedCreated++;
                }
              } catch (linkErr) {
                console.error(`Failed to create linked Fan job for ${job.jobNumber}:`, linkErr);
              }
            }
          } else {
            // Mark as scanned with no fans
            onUpdateJob({ ...job, fanInfo: [{ type: '__SCANNED_NO_FANS__', quantity: 0, location: '' }] });
          }
          scannedCount++;
        } catch (error) {
          console.error(`Failed to scan job ${job.jobNumber}:`, error);
        }
      }
      if (linkedCreated > 0) onFanJobCreated?.();
      
      toast({
        title: "Bulk Scan Complete",
        description: `Scanned ${scannedCount} jobs. Found ${fansFoundCount} fans total.`,
      });
      setSelectedJobs(new Set());
    } catch (error) {
      toast({
        title: "Bulk Scan Failed",
        description: "Some jobs could not be scanned.",
        variant: "destructive",
      });
    } finally {
      setIsBulkScanning(false);
    }
  };

  // Clear fan scan results for selected jobs
  const handleClearFanResults = () => {
    const jobsToClear = jobs.filter(j => selectedJobs.has(j.id) && j.fanInfo && j.fanInfo.length > 0);
    
    for (const job of jobsToClear) {
      onUpdateJob({ ...job, fanInfo: [] });
    }
    
    toast({
      title: "Fan Results Cleared",
      description: `Cleared fan scan results from ${jobsToClear.length} jobs.`,
    });
    setSelectedJobs(new Set());
  };

  const handleDescriptionSave = (jobId: string, newDescription: string) => {
    const job = jobs.find(j => j.id === jobId);
    if (job) {
      onUpdateJob({ ...job, description: newDescription });
      toast({
        title: "Description Updated",
        description: "Job description has been saved.",
      });
    }
  };

  const getTotalFanCount = (fanInfo: FanInfo[] | null): number => {
    if (!fanInfo || fanInfo.length === 0) return 0;
    return fanInfo.reduce((sum, fan) => sum + fan.quantity, 0);
  };

  if (jobs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-3">
          <FileText className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-base font-semibold text-foreground">No jobs yet</h3>
        <p className="text-sm text-muted-foreground mt-1">Upload a PDF to extract job details</p>
      </div>
    );
  }

  return (
    <>
      {/* Batch Action Bar: stays in view while the list scrolls */}
      {selectedJobs.size > 0 && (
        <div data-testid="bulk-action-bar" className="sticky top-0 z-30 mb-3 p-3 bg-card border border-primary/40 shadow-md rounded-lg flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">{selectedJobs.size} {selectedJobs.size === 1 ? 'job' : 'jobs'} ticked</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedJobs(new Set())}
            >
              <X className="w-3.5 h-3.5 mr-1" />
              Clear
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 relative">
            {(
              <>
                <Button variant="outline" size="sm" onClick={handleClearFanResults} disabled={isBulkScanning}>
                  <X className="w-3.5 h-3.5 mr-1" />
                  Clear Fans
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleBulkFanScan(false)} disabled={isBulkScanning}>
                  {isBulkScanning ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Fan className="w-3.5 h-3.5 mr-1" />}
                  Scan Fans
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleBulkFanScan(true)} disabled={isBulkScanning}>
                  {isBulkScanning ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Wand2 className="w-3.5 h-3.5 mr-1" />}
                  Re-scan All
                </Button>
              </>
            )}
            {onMoveJobs && (
              <Button variant="outline" size="sm" onClick={() => setShowBulkMove(true)}>
                <FolderInput className="w-3.5 h-3.5 mr-1" />
                Move to folder
              </Button>
            )}
            {onBatchUpdateTeam && (
              <Button variant="default" size="sm" onClick={() => setShowBatchTeamSelector(true)}>
                <Users className="w-3.5 h-3.5 mr-1" />
                Assign team
              </Button>
            )}
            {showBatchTeamSelector && (
              <BulkTeamAssignModal
                selectedJobs={bulkAssignJobs}
                onAssign={handleBulkAssign}
                onClose={() => setShowBatchTeamSelector(false)}
              />
            )}
          </div>
        </div>
      )}

      {onMoveJobs && (
        <MoveToFolderDialog
          open={showBulkMove}
          what={`${bulkMove.move.length} ticked ${bulkMove.move.length === 1 ? 'job' : 'jobs'}${bulkMove.leftBehind.length ? ` (${bulkMove.leftBehind.length} ${subJobLabel}${bulkMove.leftBehind.length === 1 ? '' : 's'} ticked without the main job stay where they are)` : ''}`}
          categories={categories}
          currentCategoryId={currentCategoryId}
          onClose={() => setShowBulkMove(false)}
          onMove={async (target) => {
            if (!bulkMove.move.length) throw new Error(`A ${subJobLabel} moves with its main job. Tick the main job to move it.`);
            await onMoveJobs(bulkMove.move, target);
            setSelectedJobs(new Set());
          }}
        />
      )}

      {panelBulkIds && (
        <BulkTeamAssignModal
          selectedJobs={jobs.filter(j => panelBulkIds.includes(j.id))}
          onAssign={handleBulkAssign}
          onClose={() => setPanelBulkIds(null)}
        />
      )}

      <div data-job-list-scroll className="overflow-x-auto rounded-lg border border-border bg-card">
        {/* Column expand toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-muted/30 border-b border-border">
          <div className="flex flex-wrap items-center gap-1.5">
            {!readOnly && onBatchUpdateTeam && (
              <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => (selectedJobs.size ? setShowBatchTeamSelector(true) : tickFirst())}>
                <Users className="w-3.5 h-3.5" /> Bulk assign
              </Button>
            )}
            {!readOnly && onMoveJobs && (
              <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => (selectedJobs.size ? setShowBulkMove(true) : tickFirst())}>
                <FolderInput className="w-3.5 h-3.5" /> Move to folder
              </Button>
            )}
            {!readOnly && onOpenUploads && (
              <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={onOpenUploads}>
                <History className="w-3.5 h-3.5" /> Undo an upload
              </Button>
            )}
          </div>
          <button
            onClick={() => setShowExtraColumns(!showExtraColumns)}
            className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-md hover:bg-muted"
          >
            {showExtraColumns ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            {showExtraColumns ? 'Hide columns' : 'More columns'}
          </button>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              {!readOnly && (
                <th className="w-10" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedJobs.size === jobs.length && jobs.length > 0}
                    onCheckedChange={toggleSelectAll}
                  />
                </th>
              )}
              {showExtraColumns && <th className="w-28">Uploaded</th>}
              {showExtraColumns && <th className="w-28">Job #</th>}
              <th className="w-40">Name / Address</th>
              <th className="w-32">Action</th>
              <th className="w-28">Assigned</th>
              <th className="w-28">Status</th>
              <th className="min-w-[200px]">Description</th>
              <th className="w-24">Fan</th>
              <th className="w-24">Roof</th>
              <th className="w-24">Floor</th>
              <th className="w-24">Insul</th>
              <th className="w-40">Ongoing Notes</th>
              {showExtraColumns && <th className="w-36">Booked/Compl</th>}
              {showExtraColumns && <th className="w-20">Files</th>}
              {showExtraColumns && <th className="w-20">Sign-Off</th>}
              <th className="w-12" title="Secure admin notes"></th>
              {!readOnly && <th className="w-12"></th>}
            </tr>
          </thead>
          <tbody>
            {/* Use pre-sorted, paginated jobs */}
            {paginatedJobs.map((job) => {
              const isExpanded = expandedDescriptions.has(job.id);
              const description = job.description || job.summaryOfWorks;
              const shouldTruncate = description.length > 100;
              const isCompleted = job.status === 'complete' || job.isCompleted || job.progress === 100;
              const isDuplicate = duplicateJobIds.has(job.id);
              const rowSubJobs = subJobsOf.get(job.id) || [];
              // A job whose only sub-jobs are variations from the phone calls them variations
              const rowSubJobLabel = rowSubJobs.length > 0 && rowSubJobs.every(j => j.isVariation) ? 'variation' : subJobLabel;
              // only reached when the main job is not in this list (a tab or filter hid it)
              const isSubJobRow = !!job.parentJobId;
              const isParentOpen = isSearching || expandedParents.has(job.id);
              
              // Determine next action for row coloring
              const jobContactHistory = contactHistoryMap[job.id] || [];
              const nextAction: NextAction = determineNextAction(jobContactHistory, { bookedDate: job.bookedDate, status: job.status });
              
              // Check if this is a trade-booked job (no own bookedDate, but has trade bookings)
              const isTradeBookedJob = !job.bookedDate && tradeBookings.has(job.id);
              const tradeInfo = tradeBookings.get(job.id);

              // Traffic-light sign-off progress across teams AND external sub-contractors
              const rowExternals = getExternalAssignees(job.id);
              const rowSignOffRows = getSignOffRows(job.id);
              const assignedTeams = [job.team, job.team2].filter(Boolean) as string[];
              const teamSignedNames = new Set(
                rowSignOffRows
                  .filter(r => (r.on_behalf_of ?? 'team') === 'team' && r.team_name)
                  .map(r => r.team_name as string)
              );
              const teamsSignedCount = assignedTeams.filter(t => teamSignedNames.has(t)).length;
              const signedExternalIds = new Set(
                rowSignOffRows
                  .filter(r => r.on_behalf_of === 'external' && r.external_assignee_id)
                  .map(r => r.external_assignee_id as string)
              );
              const externalsSignedCount = rowExternals.filter(e => signedExternalIds.has(e.id)).length;
              const totalExpected = assignedTeams.length + rowExternals.length;
              const totalSigned = teamsSignedCount + externalsSignedCount;
              const allSignedTrafficLight = totalExpected > 0 && totalSigned === totalExpected;
              const partialSigned = totalExpected > 0 && totalSigned > 0 && totalSigned < totalExpected;
              
              // Get row background class based on action urgency
              const getActionRowClass = (): string => {
                if (isDuplicate) return "bg-red-500/30 dark:bg-red-900/50 border-l-8 border-l-red-600 hover:bg-red-500/40 dark:hover:bg-red-800/60 ring-2 ring-red-500 animate-pulse";
                if (isCompleted || allSignedTrafficLight) return "bg-emerald-200/80 dark:bg-emerald-800/60 border-l-4 border-l-emerald-500 hover:bg-emerald-300/80 dark:hover:bg-emerald-700/60 ring-1 ring-emerald-300 dark:ring-emerald-600";
                if (partialSigned) return "bg-orange-200/80 dark:bg-orange-900/50 border-l-4 border-l-orange-500 hover:bg-orange-300/80 dark:hover:bg-orange-800/60 ring-1 ring-orange-300 dark:ring-orange-600";
                
                // Trade-booked jobs get a distinct violet/purple highlight
                if (isTradeBookedJob) return "bg-violet-100/90 dark:bg-violet-900/40 border-l-4 border-l-violet-600 hover:bg-violet-200/90 dark:hover:bg-violet-900/50 ring-1 ring-violet-300 dark:ring-violet-700";
                
                switch (nextAction) {
                  case 'call_now':
                    return "bg-red-100/80 dark:bg-red-900/40 border-l-4 border-l-red-500 hover:bg-red-200/80 dark:hover:bg-red-900/50";
                  case 'call_back':
                    return "bg-orange-100/80 dark:bg-orange-900/40 border-l-4 border-l-orange-500 hover:bg-orange-200/80 dark:hover:bg-orange-900/50";
                  case 'follow_up':
                    return "bg-purple-100/80 dark:bg-purple-900/40 border-l-4 border-l-purple-500 hover:bg-purple-200/80 dark:hover:bg-purple-900/50";
                  case 'await_callback':
                    return "bg-yellow-100/80 dark:bg-yellow-900/40 border-l-4 border-l-yellow-500 hover:bg-yellow-200/80 dark:hover:bg-yellow-900/50";
                  case 'booked':
                    return "bg-rose-100/80 dark:bg-rose-900/40 border-l-4 border-l-rose-500 hover:bg-rose-200/80 dark:hover:bg-rose-900/50";
                  case 'escalate_nph':
                    return "bg-pink-100/80 dark:bg-pink-900/40 border-l-4 border-l-pink-500 hover:bg-pink-200/80 dark:hover:bg-pink-900/50";
                  default:
                    return "hover:bg-muted/30";
                }
              };
              
              return (
                <Fragment key={job.id}>
                <tr 
                  className={cn(
                    "transition-colors cursor-pointer relative",
                    getActionRowClass(),
                    selectedJobs.has(job.id) && "bg-primary/5"
                  )}
                  onClick={() => isDuplicate ? setDuplicateActionJob(job) : setShowJobDetails(job)}
                >
                  {/* Duplicate Overlay */}
                  {isDuplicate && (
                    <td colSpan={1} className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
                      <div className="absolute inset-0 flex items-center">
                        <span className="text-red-700 dark:text-red-300 font-black text-4xl tracking-widest opacity-40 rotate-[-5deg] whitespace-nowrap ml-[200px]">
                          DUPLICATE
                        </span>
                      </div>
                    </td>
                  )}
                  {/* Checkbox Column - only for non-readonly */}
                  {!readOnly && (
                    <td className="text-center relative z-20" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedJobs.has(job.id)}
                        onCheckedChange={() => toggleJobSelection(job.id)}
                      />
                    </td>
                  )}
                  {/* Issued Column - When job was uploaded */}
                  {showExtraColumns && (
                  <td className="font-mono text-muted-foreground relative z-20">
                    {format(job.dateIssued, 'dd/MM/yy')}
                  </td>
                  )}
                  {showExtraColumns && (
                  <td className="relative z-20">
                    {(() => {
                      const signOffData = getSignOffStatus(job.id, job.team, job.team2);
                      const alertInfo = shouldShowOngoingAlert(job, signOffData.allSignedOff);
                      const showOngoingBadge = alertInfo.showAlert;
                      
                      return (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-semibold text-primary">
                            {job.jobNumber}
                          </span>
                          {isDuplicate && (
                            <Badge className="bg-red-600 text-white font-bold text-xs animate-pulse">
                              DUP
                            </Badge>
                          )}
                          {isNonAccessJob(job) && (
                            <Badge
                              className="bg-rose-600 text-white font-bold text-xs flex items-center gap-1"
                              title={nonAccessReasonOf(job) || 'Non-Access logged by team'}
                            >
                              <DoorClosed className="w-3 h-3" />
                              NON ACCESS
                            </Badge>
                          )}
                          {isTradeBookedJob && tradeInfo && (
                            <Badge className="bg-violet-600 text-white font-bold text-[10px] flex items-center gap-0.5">
                              <Wrench className="w-2.5 h-2.5" />
                              {tradeInfo.pendingTrades.length} Trade{tradeInfo.pendingTrades.length !== 1 ? 's' : ''} Booked
                            </Badge>
                          )}
                          {showOngoingBadge && (
                            <Badge 
                              className={cn(
                                "text-white font-bold text-xs animate-pulse shadow-md flex items-center gap-1",
                                alertInfo.isAutoTriggered ? "bg-orange-600" : "bg-amber-500"
                              )}
                              title={alertInfo.isAutoTriggered 
                                ? `Overdue: ${alertInfo.hoursOverdue}h past 24hr threshold` 
                                : 'Manually marked as ongoing'
                              }
                            >
                              <Clock className="w-3 h-3" />
                              {alertInfo.isAutoTriggered ? 'OVERDUE' : 'ONGOING'}
                            </Badge>
                          )}
                          <JobAgeGauge job={job} />
                          <AwabsComplianceBadge 
                            job={job} 
                            hasContactHistory={!!(contactHistoryMap[job.id] && contactHistoryMap[job.id].length > 0)}
                            compact
                          />
                        </div>
                      );
                    })()}
                  </td>
                  )}
                  <td className={cn("relative z-20", isSubJobRow && "border-l-4 border-l-amber-600/70")}>
                    <div className={cn("space-y-0.5", isSubJobRow && "pl-5 relative")}>
                      {isSubJobRow && (
                        <CornerDownRight className="w-3.5 h-3.5 absolute left-0 top-0.5 text-amber-700" aria-label={subJobLabelTitle} />
                      )}
                      {!showExtraColumns && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-primary">#{job.jobNumber}</span>
                          {isNonAccessJob(job) && (
                            <Badge
                              className="bg-rose-600 text-white font-bold text-[10px] px-1.5 py-0 h-[18px] flex items-center gap-1"
                              title={nonAccessReasonOf(job) || 'Non-Access logged by team'}
                            >
                              <DoorClosed className="w-2.5 h-2.5" />
                              NON ACCESS
                            </Badge>
                          )}
                        </div>
                      )}
                      <p className="font-medium text-foreground text-sm">
                        <HighlightText text={job.name} highlight={searchTerm || ''} />
                      </p>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate max-w-[120px]">
                          <HighlightText text={job.address} highlight={searchTerm || ''} />
                        </span>
                      </div>
                      {isNonAccessJob(job) && nonAccessReasonOf(job) && (
                        <p className="text-[11px] font-medium text-rose-700 dark:text-rose-400 truncate max-w-[220px]" title={nonAccessReasonOf(job)}>
                          Non-Access: {nonAccessReasonOf(job)}
                        </p>
                      )}
                      {!isSubJobRow && (rowSubJobs.length > 0 || (allowSubJobs && !readOnly && onAddSubJob)) && (
                        <div className="flex items-center gap-1 pt-1 flex-wrap" onClick={(e) => e.stopPropagation()}>
                          {rowSubJobs.length > 0 && (
                            <button
                              type="button"
                              aria-expanded={isParentOpen}
                              onClick={() => toggleParent(job.id)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-600/40 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                            >
                              {isParentOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                              {rowSubJobs.length} {rowSubJobLabel}{rowSubJobs.length === 1 ? '' : 's'}
                              <span className="font-normal opacity-80">
                                · {summariseSubJobs(rowSubJobs).done} done
                              </span>
                            </button>
                          )}
                          {allowSubJobs && !readOnly && onAddSubJob && (
                            <button
                              type="button"
                              onClick={() => openAddSubJob(job)}
                              className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-border px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40"
                            >
                              <Plus className="w-3 h-3" /> Add {subJobLabel}
                            </button>
                          )}
                        </div>
                      )}
                      {isSubJobRow && (() => {
                        const files = job.attachments || [];
                        const photoCount = withoutCertificates(files).filter(a => a.type === 'image').length;
                        const certCount = certificatesOf(files).length;
                        const sorCount = (job.workItems?.length || 0) + (job.additionalWorks?.length || 0);
                        const hasNotes = !!(job.privateNotes || job.progressNotes);
                        const chip = "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium hover:bg-muted";
                        const filled = "border-amber-600/40 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200";
                        const empty = "border-dashed border-border text-muted-foreground hover:text-foreground";
                        return (
                          <div className="flex items-center gap-1 pt-1 flex-wrap" onClick={(e) => e.stopPropagation()}>
                            <button type="button" className={cn(chip, photoCount ? filled : empty)} onClick={() => setShowJobDetails(job, 'attachments')} title="Before and after photos">
                              <Camera className="w-3 h-3" /> Photos{photoCount ? ` ${photoCount}` : ''}
                            </button>
                            <button type="button" className={cn(chip, certCount ? filled : empty)} onClick={() => setShowJobDetails(job, 'attachments')} title="Certificates">
                              <Award className="w-3 h-3" /> Certificates{certCount ? ` ${certCount}` : ''}
                            </button>
                            <button type="button" className={cn(chip, sorCount ? filled : empty)} onClick={() => setShowJobDetails(job, 'works')} title="Works and SOR codes">
                              <Wrench className="w-3 h-3" /> SOR codes{sorCount ? ` ${sorCount}` : ''}
                            </button>
                            <button type="button" className={cn(chip, hasNotes ? filled : empty)} onClick={() => setShowJobDetails(job, 'details')} title="Description and notes">
                              <StickyNote className="w-3 h-3" /> Notes
                            </button>
                          </div>
                        );
                      })()}
                      {/* Show matched field hint when keyword isn't in name/address/description */}
                      {searchTerm && searchTerm.trim().length >= 2 && (() => {
                        const term = searchTerm.trim().toLowerCase();
                        const visibleMatch = 
                          job.name?.toLowerCase().includes(term) ||
                          job.address?.toLowerCase().includes(term) ||
                          (job.description || job.summaryOfWorks || '').toLowerCase().includes(term);
                        if (visibleMatch) return null;
                        // Find which hidden field matched
                        const matchedFields: string[] = [];
                        if (job.workItems?.some(w => w.sorCode?.toLowerCase().includes(term) || w.description?.toLowerCase().includes(term) || w.variation?.toLowerCase().includes(term))) matchedFields.push('Work Items');
                        if (job.additionalWorks?.some(w => w.sorCode?.toLowerCase().includes(term) || w.description?.toLowerCase().includes(term) || w.variation?.toLowerCase().includes(term))) matchedFields.push('Additional Works');
                        if (job.summaryOfWorks?.toLowerCase().includes(term) && !(job.description || job.summaryOfWorks || '').toLowerCase().includes(term)) matchedFields.push('Summary');
                        if (job.bookingNotes?.toLowerCase().includes(term)) matchedFields.push('Booking Notes');
                        if (job.progressNotes?.toLowerCase().includes(term)) matchedFields.push('Progress Notes');
                        if (job.privateNotes?.toLowerCase().includes(term)) matchedFields.push('Private Notes');
                        if (job.ongoingReason?.toLowerCase().includes(term)) matchedFields.push('Ongoing Notes');
                        if (job.phoneNumber?.toLowerCase().includes(term)) matchedFields.push('Phone');
                        if (job.jobNumber?.toLowerCase().includes(term)) matchedFields.push('Job #');
                        if (matchedFields.length === 0) return null;
                        return (
                          <div className="mt-0.5">
                            <span className="text-xs bg-yellow-200 dark:bg-yellow-700/50 text-yellow-800 dark:text-yellow-200 rounded px-1 py-0.5 font-medium">
                              Found in: {matchedFields.join(', ')}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </td>
                  {/* Action Column */}
                  <td onClick={(e) => e.stopPropagation()} className="relative z-20">
                    <ContactCell
                      jobId={job.id}
                      jobNumber={job.jobNumber}
                      tenantName={job.name}
                      phoneNumber={job.phoneNumber}
                      description={job.description}
                      bookedDate={job.bookedDate}
                      status={job.status}
                      contactHistory={contactHistoryMap[job.id] || []}
                      onBookJob={(bookedDate, isFlexible) => handleBookedDateChange(job.id, bookedDate, isFlexible)}
                      onDescriptionChange={(newDesc) => handleDescriptionSave(job.id, newDesc)}
                      onReferBack={onReferBack ? (reason) => onReferBack(job, reason) : undefined}
                    />
                  </td>
                  {/* Assigned Column (teams + external sub-contractors) */}
                  <td onClick={(e) => e.stopPropagation()} className="relative z-20">
                    <div className="relative">
                      {(() => {
                        const bookedDateStr = job.bookedDate instanceof Date 
                          ? job.bookedDate.toISOString() 
                          : job.bookedDate;
                        const externals = getExternalAssignees(job.id);
                        const hasConflict = hasAvailabilityConflict(job.team, bookedDateStr) || 
                                           (job.team2 && hasAvailabilityConflict(job.team2, bookedDateStr));
                        const hasAnyAssignment = !!job.team || externals.length > 0;
                        
                        return (
                          <div className="flex flex-col gap-1">
                            {/* Team 1 */}
                            {job.team && (
                              <div className="flex items-center gap-1">
                                {hasConflict && (
                                  <AlertTriangle className="w-4 h-4 text-red-500 animate-pulse flex-shrink-0" />
                                )}
                                <Badge 
                                  className={cn(
                                    "cursor-pointer text-xs",
                                    hasAvailabilityConflict(job.team, bookedDateStr) && "animate-pulse ring-2 ring-red-500"
                                  )}
                                  style={{ backgroundColor: getTeamColor(job.team), color: 'white' }}
                                  onClick={() => setShowTeamSelector(job.id)}
                                  title={hasAvailabilityConflict(job.team, bookedDateStr) ? 'Team unavailable on booked date!' : undefined}
                                >
                                  <Users className="w-3.5 h-3.5 mr-1" />
                                  {job.team}
                                </Badge>
                              </div>
                            )}
                            {/* Team 2 */}
                            {job.team2 && (
                              <div className="flex items-center gap-1">
                                <Badge 
                                  className={cn(
                                    "cursor-pointer text-xs",
                                    hasAvailabilityConflict(job.team2, bookedDateStr) && "animate-pulse ring-2 ring-red-500"
                                  )}
                                  style={{ backgroundColor: getTeamColor(job.team2), color: 'white' }}
                                  onClick={() => setShowTeamSelector(job.id)}
                                  title={hasAvailabilityConflict(job.team2, bookedDateStr) ? 'Team unavailable on booked date!' : undefined}
                                >
                                  <Users className="w-3.5 h-3.5 mr-1" />
                                  {job.team2}
                                </Badge>
                              </div>
                            )}
                            {/* External sub-contractors */}
                            {externals.map(ext => {
                              const extSigned = signedExternalIds.has(ext.id);
                              return (
                                <div key={ext.id} className="flex items-center gap-1">
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "cursor-pointer text-xs",
                                      extSigned
                                        ? "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600 ring-2 ring-emerald-400 shadow-sm font-semibold"
                                        : "border-slate-400/60 bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    )}
                                    onClick={() => setExternalPickerJobId(job.id)}
                                    title={`External: ${ext.name}${ext.company ? ` · ${ext.company}` : ''}${ext.trade ? ` · ${ext.trade}` : ''}${ext.phone ? ` · ${ext.phone}` : ''}${extSigned ? ' · Signed off ✓' : ''}`}
                                  >
                                    {extSigned ? (
                                      <CheckCircle2 className="w-3 h-3 mr-1" />
                                    ) : (
                                      <Briefcase className="w-3 h-3 mr-1" />
                                    )}
                                    <span className="truncate max-w-[110px]">{ext.name}</span>
                                  </Badge>
                                </div>
                              );
                            })}
                            {/* Action buttons */}
                            <div className="flex items-center gap-1 flex-wrap">
                              {!hasAnyAssignment ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-6 text-xs px-2"
                                  onClick={() => setShowTeamSelector(job.id)}
                                >
                                  <Users className="w-3 h-3 mr-1" />
                                  Assign
                                </Button>
                              ) : null}
                              <Popover
                                open={externalPickerJobId === job.id}
                                onOpenChange={(o) => setExternalPickerJobId(o ? job.id : null)}
                              >
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-0.5 h-5 px-1.5 rounded text-[10px] font-medium border border-dashed border-slate-400/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                    title="Assign external sub-contractor"
                                  >
                                    <UserPlus className="h-2.5 w-2.5" />
                                    Ext
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-80 p-3" align="start">
                                  <ExternalAssigneesPanel jobId={job.id} />
                                </PopoverContent>
                              </Popover>
                            </div>
                          </div>
                        );
                      })()}
                      {showTeamSelector === job.id && (
                        <TeamSelector
                          job={job}
                          currentCategoryId={currentCategoryId}
                          onSelect={(teamId) => handleTeamSelect(job.id, teamId)}
                          onClose={() => setShowTeamSelector(null)}
                          onDuplicateToCategory={(jobId, targetCategoryId, teamId) => {
                            if (onDuplicateToCategory) {
                              onDuplicateToCategory(jobId, targetCategoryId, teamId);
                            }
                          }}
                        />
                      )}
                    </div>
                  </td>
                  {/* Status Column - Booked date / UnBooked + per-party sign-off state */}
                  <td onClick={(e) => e.stopPropagation()} className="relative z-20">
                    <div className="flex flex-col gap-0.5">
                      <BookedDateCell
                        bookedDate={job.bookedDate}
                        bookingNotes={job.bookingNotes || ''}
                        teamName={job.team}
                        isFlexible={job.isFlexibleBooking}
                        onDateChange={(date) => handleBookedDateChange(job.id, date)}
                        onNotesChange={(notes) => onUpdateJob({ ...job, bookingNotes: notes })}
                      />
                      <SignOffStatusPanel
                        team1={job.team}
                        team2={job.team2}
                        externals={getExternalAssignees(job.id)}
                        signOffRows={getSignOffRows(job.id)}
                        onClick={() => setSignOffHistoryJob(job)}
                      />
                    </div>
                  </td>

                  <td onClick={(e) => e.stopPropagation()} className="relative z-20">
                    <InlineDescriptionEditor
                      description={description}
                      onSave={(newDesc) => handleDescriptionSave(job.id, newDesc)}
                      isExpanded={isExpanded}
                      onToggleExpand={() => toggleDescription(job.id)}
                      shouldTruncate={shouldTruncate}
                      searchTerm={searchTerm}
                    />
                  </td>
                  {/* Fan Column */}
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-col gap-1">
                      <FanEditor
                        fanInfo={job.fanInfo}
                        onUpdate={(fanInfo) => onUpdateJob({ ...job, fanInfo })}
                        job={job}
                        fanCategoryId={fanCategoryId}
                        onJobUpdated={(updates) => {
                          onUpdateJob({ ...job, ...updates });
                          // Trigger fan category refresh when fan job is created/updated
                          if (updates.linkedFanJobId) {
                            onFanJobCreated?.();
                          }
                        }}
                      />
                      {job.linkedFanJobId && (
                        <Badge variant="outline" className="text-xs bg-green-500/10 text-green-700 dark:text-green-400">
                          Linked
                        </Badge>
                      )}
                      {!hasActualFans(job.fanInfo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                          onClick={() => handleScanForFans(job.id)}
                          disabled={scanningFanJobId === job.id}
                        >
                          {scanningFanJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Wand2 className="w-3 h-3 mr-0.5" />
                              Re-scan
                            </>
                          )}
                        </Button>
                      )}
                      {hasActualFans(job.fanInfo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                          onClick={() => handleScanForFans(job.id)}
                          disabled={scanningFanJobId === job.id}
                        >
                          {scanningFanJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Wand2 className="w-3 h-3 mr-0.5" />
                              Re-scan
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </td>
                  {/* Roofing Column */}
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-col gap-1">
                      <RoofingEditor
                        roofingInfo={job.roofingInfo}
                        onUpdate={(roofingInfo) => onUpdateJob({ ...job, roofingInfo })}
                        job={job}
                        roofingCategoryId={roofingCategoryId}
                        onJobUpdated={(updates) => {
                          onUpdateJob({ ...job, ...updates });
                          if (updates.linkedRoofingJobId) {
                            onRoofingJobCreated?.();
                          }
                        }}
                      />
                      {job.linkedRoofingJobId && (
                        <Badge variant="outline" className="text-xs bg-green-500/10 text-green-700 dark:text-green-400">
                          Linked
                        </Badge>
                      )}
                      {!hasActualRoofing(job.roofingInfo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                          onClick={() => handleScanForRoofing(job.id)}
                          disabled={scanningRoofingJobId === job.id}
                        >
                          {scanningRoofingJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Wand2 className="w-3 h-3 mr-0.5" />
                              Re-scan
                            </>
                          )}
                        </Button>
                      )}
                      {hasActualRoofing(job.roofingInfo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                          onClick={() => handleScanForRoofing(job.id)}
                          disabled={scanningRoofingJobId === job.id}
                        >
                          {scanningRoofingJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Wand2 className="w-3 h-3 mr-0.5" />
                              Re-scan
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </td>
                  {/* Flooring Column */}
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-col gap-1">
                      <FlooringEditor
                        flooringInfo={job.flooringInfo}
                        onUpdate={(flooringInfo) => onUpdateJob({ ...job, flooringInfo })}
                        job={job}
                        flooringCategoryId={flooringCategoryId}
                        onJobUpdated={(updates) => {
                          onUpdateJob({ ...job, ...updates });
                          if (updates.linkedFlooringJobId) {
                            onFlooringJobCreated?.();
                          }
                        }}
                      />
                      {job.linkedFlooringJobId && (
                        <Badge variant="outline" className="text-xs bg-green-500/10 text-green-700 dark:text-green-400">
                          Linked
                        </Badge>
                      )}
                      {!hasActualFlooring(job.flooringInfo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                          onClick={() => handleScanForFlooring(job.id)}
                          disabled={scanningFlooringJobId === job.id}
                        >
                          {scanningFlooringJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Wand2 className="w-3 h-3 mr-0.5" />
                              Re-scan
                            </>
                          )}
                        </Button>
                      )}
                      {hasActualFlooring(job.flooringInfo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                          onClick={() => handleScanForFlooring(job.id)}
                          disabled={scanningFlooringJobId === job.id}
                        >
                          {scanningFlooringJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Wand2 className="w-3 h-3 mr-0.5" />
                              Re-scan
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                   </td>
                   {/* Insulation Column */}
                   <td onClick={(e) => e.stopPropagation()}>
                     <div className="flex flex-col gap-1">
                       <InsulationEditor
                         insulationInfo={job.insulationInfo}
                         onUpdate={(insulationInfo) => onUpdateJob({ ...job, insulationInfo })}
                         job={job}
                         insulationCategoryId={insulationCategoryId}
                         onJobUpdated={(updates) => {
                           onUpdateJob({ ...job, ...updates });
                           if ((updates as any)?.linkedInsulationJobId) {
                             onInsulationJobCreated?.();
                           }
                         }}
                       />
                       {job.linkedInsulationJobId && (
                         <Badge variant="outline" className="text-xs bg-green-500/10 text-green-700 dark:text-green-400">
                           Linked
                         </Badge>
                       )}
                       {!hasActualInsulation(job.insulationInfo) && (
                         <Button
                           variant="ghost"
                           size="sm"
                           className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                           onClick={() => handleScanForInsulation(job.id)}
                           disabled={scanningInsulationJobId === job.id}
                         >
                           {scanningInsulationJobId === job.id ? (
                             <Loader2 className="w-3 h-3 animate-spin" />
                           ) : (
                             <>
                               <Wand2 className="w-3 h-3 mr-0.5" />
                               Re-scan
                             </>
                           )}
                         </Button>
                       )}
                       {hasActualInsulation(job.insulationInfo) && (
                         <Button
                           variant="ghost"
                           size="sm"
                           className="h-5 px-1.5 text-xs text-muted-foreground hover:text-primary"
                           onClick={() => handleScanForInsulation(job.id)}
                           disabled={scanningInsulationJobId === job.id}
                         >
                           {scanningInsulationJobId === job.id ? (
                             <Loader2 className="w-3 h-3 animate-spin" />
                           ) : (
                             <>
                               <Wand2 className="w-3 h-3 mr-0.5" />
                               Re-scan
                             </>
                           )}
                         </Button>
                       )}
                     </div>
                   </td>
                  {/* Ongoing Notes Column - illuminated when job is ongoing */}
                  <td 
                    onClick={(e) => e.stopPropagation()} 
                    className={cn(
                      "relative z-20 transition-all",
                      job.isOngoing && "bg-amber-100/50 dark:bg-amber-900/30"
                    )}
                  >
                    <div className="flex flex-col gap-1">
                      {onOpenAdminNotes ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className={cn(
                            "h-7 px-2 text-xs gap-1",
                            (job.privateNotes || job.progressNotes || job.isOngoing)
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-muted-foreground"
                          )}
                          onClick={() => onOpenAdminNotes(job.id)}
                        >
                          <StickyNote className="w-3.5 h-3.5" />
                          {(job.privateNotes || job.progressNotes) ? 'Notes' : 'Add Note'}
                        </Button>
                      ) : (
                        <OngoingNotesEditor
                          notes={job.privateNotes || ''}
                          progressNotes={job.progressNotes || ''}
                          ongoingReason={job.ongoingReason || ''}
                          scheduledTrades={job.scheduledTrades || []}
                          isOngoing={job.isOngoing || false}
                          onUpdate={(updates) => {
                            onUpdateJob({
                              ...job,
                              privateNotes: updates.privateNotes ?? job.privateNotes,
                              scheduledTrades: updates.scheduledTrades ?? job.scheduledTrades,
                            });
                          }}
                        />
                      )}
                    </div>
                  </td>
                  {showExtraColumns && (
                  <td title={`Booked: ${job.bookedDate ? format(job.bookedDate, 'EEE dd MMM yyyy') : 'not booked'} · Completed: ${job.completionDate ? format(job.completionDate, 'EEE dd MMM yyyy') : 'not completed'}`}>
                    <div className="text-xs space-y-0.5">
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground/70 font-semibold">B:</span>
                        <span className={job.bookedDate ? 'text-foreground font-mono' : 'text-muted-foreground'}>
                          {job.bookedDate instanceof Date && !isNaN(job.bookedDate.getTime())
                            ? format(job.bookedDate, 'dd/MM/yy')
                            : '-'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground/70 font-semibold">C:</span>
                        <span className={job.completionDate ? 'text-emerald-600 dark:text-emerald-400 font-mono' : 'text-muted-foreground'}>
                          {job.completionDate instanceof Date && !isNaN(job.completionDate.getTime())
                            ? format(job.completionDate, 'dd/MM/yy')
                            : '-'}
                        </span>
                      </div>
                    </div>
                  </td>
                  )}
                  {showExtraColumns && (
                  <td>
                    <div className="flex items-center gap-1">
                      <Paperclip className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">
                        {job.attachments.length}
                      </span>
                    </div>
                  </td>
                  )}
                  {showExtraColumns && (
                  <td onClick={(e) => e.stopPropagation()} className="relative z-20">
                    <div className="flex items-center gap-1.5">
                      <SignOffStatusIndicator
                        jobId={job.id}
                        team1={job.team}
                        team2={job.team2}
                        onClick={() => setSignOffHistoryJob(job)}
                      />
                      {!readOnly && !job.isCompleted && onUpdateJob && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-success hover:bg-success/10"
                          title="Mark as Complete"
                          onClick={() => {
                            if (window.confirm(`Mark job #${job.jobNumber} as complete?`)) {
                              onUpdateJob({
                                ...job,
                                isCompleted: true,
                                status: 'complete' as JobStatus,
                                progress: 100,
                                completionDate: new Date(),
                              });
                              toast({
                                title: "Job Completed",
                                description: `Job #${job.jobNumber} has been marked as complete.`,
                              });
                            }
                          }}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                  )}
                  {/* Secure admin notes — locked column, always rendered */}
                  <td onClick={(e) => e.stopPropagation()} className="relative z-20">
                    <SecureJobNotes
                      jobId={job.id}
                      jobNumber={job.jobNumber}
                      compact
                      context={{
                        description: job.description,
                        summaryOfWorks: job.summaryOfWorks,
                        workItems: job.workItems,
                        additionalWorks: job.additionalWorks,
                        ongoingReason: job.ongoingReason,
                        progressNotes: job.progressNotes,
                        privateNotes: job.privateNotes,
                        isOngoing: job.isOngoing,
                        scheduledTrades: job.scheduledTrades,
                      }}
                    />
                  </td>
                  {!readOnly && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <MoreVertical className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setShowJobDetails(job)}>
                              <Edit2 className="w-4 h-4 mr-2" />
                              Edit Details
                            </DropdownMenuItem>
                            {onTransferJob && categories.length > 1 && (
                              <DropdownMenuItem onClick={() => setShowTransferModal(job)}>
                                <ArrowRightLeft className="w-4 h-4 mr-2" />
                                Transfer to...
                              </DropdownMenuItem>
                            )}
                            {job.referBack && (
                              <DropdownMenuItem
                                onClick={() => {
                                  const history = contactHistoryMap[job.id] || [];
                                  downloadReferBackJobPDF(job, history);
                                  toast({ title: 'PDF Downloaded', description: `Refer back report for #${job.jobNumber}.` });
                                }}
                              >
                                <FileDown className="w-4 h-4 mr-2" />
                                Download Refer Back PDF
                              </DropdownMenuItem>
                            )}
                            {onReferBack && !job.referBack && (
                              <DropdownMenuItem 
                                className="text-red-600 dark:text-red-400"
                                onClick={() => {
                                  const reason = window.prompt('Reason for referring back to NPH:');
                                  if (reason !== null) {
                                    onReferBack(job, reason || 'Manual refer back');
                                  }
                                }}
                              >
                                <RotateCcw className="w-4 h-4 mr-2" />
                                Refer Back to NPH
                              </DropdownMenuItem>
                            )}
                            {onDeleteJob && (
                              <DropdownMenuItem 
                                className="text-destructive"
                                onClick={() => {
                                  if (window.confirm(`Delete job #${job.jobNumber}?`)) {
                                    onDeleteJob(job.id);
                                  }
                                }}
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete Job
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                        {onDeleteJob && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => {
                              if (window.confirm(`Delete job #${job.jobNumber}?`)) {
                                onDeleteJob(job.id);
                              }
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
                {rowSubJobs.length > 0 && isParentOpen && (
                  <tr className="hover:bg-transparent">
                    <td colSpan={40} className="!p-0">
                      <SubJobPanel
                        parent={job}
                        subJobs={rowSubJobs}
                        label={rowSubJobLabel}
                        readOnly={readOnly}
                        searchTerm={searchTerm}
                        selectedIds={selectedJobs}
                        onToggleSelect={toggleJobSelection}
                        onSelectMany={(ids, selected) => setSelectedJobs(prev => {
                          const next = new Set(prev);
                          ids.forEach(id => selected ? next.add(id) : next.delete(id));
                          return next;
                        })}
                        onOpen={(door, tab) => setShowJobDetails(door, tab)}
                        onAssignTeam={(door) => setPanelTeamJob(door)}
                        getTeamColor={getTeamColor}
                        onBookedDateChange={(door, date) => handleBookedDateChange(door.id, date)}
                        onBookingNotesChange={(door, notes) => onUpdateJob({ ...door, bookingNotes: notes })}
                        onAssignMany={onBatchUpdateTeam ? (ids) => setPanelBulkIds(ids) : undefined}
                        onAdd={allowSubJobs && onAddSubJob ? () => openAddSubJob(job) : undefined}
                        onCollapse={() => toggleParent(job.id)}
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      
      {/* Pagination controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-2 border-t border-border bg-muted/30">
          <span className="text-xs text-muted-foreground">
            Showing {currentPage * ROWS_PER_PAGE + 1}–{Math.min((currentPage + 1) * ROWS_PER_PAGE, topLevelJobs.length)} of {topLevelJobs.length}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" className="h-7 text-xs" disabled={currentPage === 0} onClick={() => setCurrentPage(p => p - 1)}>Previous</Button>
            <span className="text-xs px-2">{currentPage + 1} / {totalPages}</span>
            <Button variant="outline" size="sm" className="h-7 text-xs" disabled={currentPage >= totalPages - 1} onClick={() => setCurrentPage(p => p + 1)}>Next</Button>
          </div>
        </div>
      )}

      <Dialog open={!!addSubJobParent} onOpenChange={(open) => { if (!open && !isSavingSubJob) setAddSubJobParent(null); }}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add {subJobLabel}</DialogTitle>
            <DialogDescription>
              A new job under #{addSubJobParent?.jobNumber}, {addSubJobParent?.address || addSubJobParent?.name}. It keeps the same address and phone number, and once added, use its Photos, Certificates, SOR codes and Notes buttons to fill in the rest.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="sub-job-name">Name</Label>
              <Input id="sub-job-name" value={subJobName} onChange={(e) => setSubJobName(e.target.value)} maxLength={120} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sub-job-description">Description of works</Label>
              <Textarea id="sub-job-description" value={subJobDescription} onChange={(e) => setSubJobDescription(e.target.value)} rows={10} maxLength={20000} className="resize-y" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddSubJobParent(null)} disabled={isSavingSubJob}>Cancel</Button>
            <Button onClick={saveSubJob} disabled={isSavingSubJob}>
              {isSavingSubJob && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              Add {subJobLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {panelTeamJob && (
        <TeamSelector
          job={panelTeamJob}
          currentCategoryId={currentCategoryId}
          onSelect={(teamId) => { handleTeamSelect(panelTeamJob.id, teamId); setPanelTeamJob(null); }}
          onClose={() => setPanelTeamJob(null)}
          onDuplicateToCategory={(jobId, targetCategoryId, teamId) => onDuplicateToCategory?.(jobId, targetCategoryId, teamId)}
        />
      )}

      {showJobDetails && (
        <JobDetailsModal
          key={`${showJobDetails.id}:${jobDetailsTab}`}
          job={showJobDetails}
          initialTab={jobDetailsTab}
          onClose={() => setShowJobDetails(null)}
          onUpdate={onUpdateJob}
        />
      )}

      {/* Sign-Off History Modal */}
      {signOffHistoryJob && (
        <SignOffHistoryModal
          isOpen={true}
          onClose={() => setSignOffHistoryJob(null)}
          jobId={signOffHistoryJob.id}
          jobNumber={signOffHistoryJob.jobNumber}
          jobName={signOffHistoryJob.name}
          team1={signOffHistoryJob.team}
          team2={signOffHistoryJob.team2}
        />
      )}

      {/* Duplicate Action Modal — lists ALL copies of the duplicate job number */}
      {duplicateActionJob && (() => {
        const dupKey = duplicateActionJob.jobNumber.toLowerCase();
        const siblings = jobs
          .filter(j => j.jobNumber.toLowerCase() === dupKey)
          .sort((a, b) => a.dateIssued.getTime() - b.dateIssued.getTime());

        return (
          <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-card border-4 border-red-500 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col animate-scale-in">
              {/* Header */}
              <div className="flex items-center gap-3 px-5 py-4 border-b border-red-500 bg-red-500/20 shrink-0">
                <div className="p-2 rounded-full bg-red-500/30">
                  <AlertTriangle className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-red-700 dark:text-red-400">DUPLICATE JOB</h2>
                  <p className="text-sm text-muted-foreground">
                    Job <span className="font-mono font-bold">{duplicateActionJob.jobNumber}</span> appears{' '}
                    <span className="font-bold text-red-600">{siblings.length}×</span> — review each copy and delete the duplicates you don't need.
                  </p>
                </div>
                <button
                  onClick={() => setDuplicateActionJob(null)}
                  className="ml-auto p-2 hover:bg-muted rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Copies list */}
              <div className="p-4 space-y-3 overflow-y-auto">
                {siblings.map((copy, idx) => {
                  const isOldest = idx === 0;
                  return (
                    <div
                      key={copy.id}
                      className={cn(
                        "border rounded-lg p-3 bg-muted/10",
                        isOldest ? "border-emerald-500/50 bg-emerald-500/5" : "border-border"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Copy {idx + 1} of {siblings.length}
                            </span>
                            {isOldest && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                                ORIGINAL (oldest)
                              </span>
                            )}
                          </div>
                          <p className="font-semibold truncate">{copy.name}</p>
                          <p className="text-sm text-muted-foreground truncate">{copy.address}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <span className="text-xs bg-muted px-2 py-0.5 rounded">
                              {copy.workItems.length} items
                            </span>
                            <span className="text-xs bg-muted px-2 py-0.5 rounded">
                              {copy.progress}% complete
                            </span>
                            <span className="text-xs bg-muted px-2 py-0.5 rounded">
                              Added {format(copy.dateIssued, 'dd MMM yyyy')}
                            </span>
                            {copy.team && (
                              <span className="text-xs bg-muted px-2 py-0.5 rounded">
                                Team: {copy.team}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 shrink-0">
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 h-8"
                            onClick={() => {
                              setShowJobDetails(copy);
                              setDuplicateActionJob(null);
                            }}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Open
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 h-8"
                            onClick={() => {
                              const newJobNumber = `${copy.jobNumber}-${Date.now().toString().slice(-4)}`;
                              onUpdateJob({ ...copy, jobNumber: newJobNumber });
                              toast({
                                title: "Job number updated",
                                description: `Changed to ${newJobNumber}.`,
                              });
                              if (siblings.length <= 2) setDuplicateActionJob(null);
                            }}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Rename
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="gap-1.5 h-8"
                            onClick={() => {
                              onDeleteJob(copy.id);
                              toast({
                                title: "Duplicate deleted",
                                description: `Removed copy ${idx + 1} of ${siblings.length}.`,
                              });
                              if (siblings.length <= 2) setDuplicateActionJob(null);
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t bg-muted/20 flex items-center justify-between shrink-0">
                <p className="text-xs text-muted-foreground">
                  Tip: keep the most complete copy (highest progress / most items) and delete the rest.
                </p>
                <Button variant="ghost" size="sm" onClick={() => setDuplicateActionJob(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Transfer Job Modal */}
      {showTransferModal && onTransferJob && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-sm animate-scale-in">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-border bg-muted/30">
              <div className="p-2 rounded-full bg-primary/20">
                <ArrowRightLeft className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">Transfer Job</h2>
                <p className="text-sm text-muted-foreground">
                  Move <span className="font-mono font-medium">#{showTransferModal.jobNumber}</span> to another database
                </p>
              </div>
              <button 
                onClick={() => setShowTransferModal(null)} 
                className="ml-auto p-2 hover:bg-muted rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5">
              <p className="text-sm text-muted-foreground mb-3">Select destination:</p>
              <ScrollArea className="max-h-64">
                <div className="space-y-2 pr-2">
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border border-border hover:bg-muted transition-colors text-left"
                      onClick={() => {
                        onTransferJob(showTransferModal.id, cat.id);
                        toast({
                          title: "Job Transferred",
                          description: `Job #${showTransferModal.jobNumber} moved to ${cat.name}.`,
                        });
                        setShowTransferModal(null);
                      }}
                    >
                      <div 
                        className="w-3 h-3 rounded-full flex-shrink-0" 
                        style={{ backgroundColor: cat.color }} 
                      />
                      <span className="font-medium text-sm">{cat.name}</span>
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>

            <div className="flex justify-end gap-2 px-5 pb-5">
              <Button variant="outline" onClick={() => setShowTransferModal(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Fan Booking Date Dialog */}
      {fanBookingDialogData && (
        <FanBookingDateDialog
          open={!!fanBookingDialogData}
          onOpenChange={(open) => {
            if (!open) setFanBookingDialogData(null);
          }}
          job={fanBookingDialogData.job}
          fanInfo={fanBookingDialogData.fanInfo}
          totalFanCount={fanBookingDialogData.totalFanCount}
          onConfirm={handleFanBookingConfirm}
        />
      )}

      {/* Roofing Booking Date Dialog */}
      {roofingBookingDialogData && (
        <RoofingBookingDateDialog
          open={!!roofingBookingDialogData}
          onOpenChange={(open) => {
            if (!open) setRoofingBookingDialogData(null);
          }}
          job={roofingBookingDialogData.job}
          roofingInfo={roofingBookingDialogData.roofingInfo}
          totalRoofingCount={roofingBookingDialogData.totalRoofingCount}
          onConfirm={handleRoofingBookingConfirm}
        />
      )}

      {/* Flooring Booking Date Dialog */}
      {flooringBookingDialogData && (
        <FlooringBookingDateDialog
          open={!!flooringBookingDialogData}
          onOpenChange={(open) => {
            if (!open) setFlooringBookingDialogData(null);
          }}
          job={flooringBookingDialogData.job}
          flooringInfo={flooringBookingDialogData.flooringInfo}
          totalFlooringCount={flooringBookingDialogData.totalFlooringCount}
          onConfirm={handleFlooringBookingConfirm}
        />
      )}

      {/* Insulation Booking Date Dialog */}
      {insulationBookingDialogData && (
        <InsulationBookingDateDialog
          open={!!insulationBookingDialogData}
          onOpenChange={(open) => {
            if (!open) setInsulationBookingDialogData(null);
          }}
          job={insulationBookingDialogData.job}
          insulationInfo={insulationBookingDialogData.insulationInfo}
          totalInsulationCount={insulationBookingDialogData.totalInsulationCount}
          onConfirm={handleInsulationBookingConfirm}
        />
      )}
    </>
  );
});

JobTable.displayName = 'JobTable';
