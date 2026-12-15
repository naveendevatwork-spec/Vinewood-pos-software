import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Plus,
  Users,
  Calendar,
  Clock,
  Medal,
  Award,
  CheckCircle,
  X,
  UserPlus,
  Trash2,
  Archive,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  Info,
  RefreshCw,
  Tag,
  Search,
  Activity,
  ArrowRight,
  DollarSign,
  ShieldAlert,
  Sliders,
  Check,
  Camera,
  Upload,
  Image as ImageIcon,
  Eye,
  FileText,
  Sparkles,
  Maximize2
} from 'lucide-react';
import { apiFetch } from '../../utils/api';

interface Prize {
  id?: number;
  position: number;
  prize_amount: number;
  prize_description?: string;
  is_cash?: boolean;
  custom_note?: string;
}

interface Teammate {
  name: string;
  phone: string;
}

interface Participant {
  id: number;
  tournament_id: number;
  team_name: string;
  customer_name: string;
  phone: string;
  player_count: number;
  team_members?: (string | { name: string; phone?: string })[];
  entry_fee_paid: number;
  payment_status: string;
  score_rank?: number | null;
  notes?: string;
}

interface TournamentResult {
  id: number;
  tournament_id: number;
  participant_id?: number | null;
  team_name: string;
  customer_name: string;
  rank: number;
  score_result?: string;
  notes?: string;
  created_at?: string;
}

interface TournamentScreenshot {
  id: number;
  tournament_id: number;
  file_name: string;
  file_path: string;
  file_size?: number;
  mime_type?: string;
  caption?: string;
  created_at?: string;
}

interface Tournament {
  id: number;
  name: string;
  game: string;
  tournament_date: string;
  start_time: string;
  entry_fee: number;
  prize_pool: number;
  max_players?: number | null;
  team_size_type: string;
  custom_team_size?: number | null;
  status: string;
  notes?: string;
  is_active?: number;
  is_archived?: number;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
  participant_count?: number;
  total_revenue?: number;
  prizes?: Prize[];
  participants?: Participant[];
  results?: TournamentResult[];
  screenshots?: TournamentScreenshot[];
}

interface TournamentsViewProps {
  initialTab?: 'CREATE' | 'MANAGE' | 'OPERATIONS';
  onNavigateTab?: (tab: string) => void;
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  initialTab = 'MANAGE',
  onNavigateTab
}) => {
  // Sub-tabs navigation state: CREATE | MANAGE | OPERATIONS
  const [activeSubTab, setActiveSubTab] = useState<'CREATE' | 'MANAGE' | 'OPERATIONS'>(initialTab);

  // Sync when initialTab prop changes
  useEffect(() => {
    if (initialTab) {
      setActiveSubTab(initialTab);
    }
  }, [initialTab]);

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [allTournamentsRaw, setAllTournamentsRaw] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected tournament for Operations view
  const [operationsTournamentId, setOperationsTournamentId] = useState<number | null>(null);

  // Feedback toast
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals state
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);

  // Archive modal state
  const [archiveCandidate, setArchiveCandidate] = useState<Tournament | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Delete modal state
  const [deleteCandidate, setDeleteCandidate] = useState<Tournament | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [blockedHistoricalNotice, setBlockedHistoricalNotice] = useState<string | null>(null);

  // Restore action loading state
  const [restoringId, setRestoringId] = useState<number | null>(null);

  // Post-Tournament Results Modal State
  const [resultsModalTournament, setResultsModalTournament] = useState<Tournament | null>(null);
  const [isResultsModalOpen, setIsResultsModalOpen] = useState(false);
  const [isSavingResults, setIsSavingResults] = useState(false);
  const [resultsFormData, setResultsFormData] = useState<Array<{
    participant_id: number | null;
    rank: number;
    score_result: string;
    notes: string;
    team_name: string;
    customer_name: string;
  }>>([]);

  // Post-Tournament Screenshots State
  const [screenshotModalTournament, setScreenshotModalTournament] = useState<Tournament | null>(null);
  const [isScreenshotModalOpen, setIsScreenshotModalOpen] = useState(false);
  const [isUploadingScreenshot, setIsUploadingScreenshot] = useState(false);
  const [previewScreenshot, setPreviewScreenshot] = useState<TournamentScreenshot | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Completed Tournament Summary Detail Modal
  const [completedDetailTournament, setCompletedDetailTournament] = useState<Tournament | null>(null);

  // Form State for Tournament Creation
  const [formData, setFormData] = useState({
    name: '',
    game: 'F1 RC Racing',
    tournament_date: new Date().toISOString().split('T')[0],
    start_time: '17:00',
    entry_fee: 500,
    prize_pool: 10000,
    max_players: 16,
    team_size_type: 'SOLO',
    custom_team_size: 5,
    status: 'REGISTRATION_OPEN',
    notes: '',
    prizes: [
      { position: 1, prize_amount: 6000, prize_description: '1st Place Champion Trophy + Cash', is_cash: true, custom_note: 'Gold Trophy' },
      { position: 2, prize_amount: 3000, prize_description: '2nd Place Runner-up Silver Plaque', is_cash: true, custom_note: 'Silver Plaque' },
      { position: 3, prize_amount: 1000, prize_description: '3rd Place Bronze Plaque', is_cash: true, custom_note: 'Bronze Plaque' }
    ]
  });

  // Participant Registration Form State
  const [participantForm, setParticipantForm] = useState<{
    team_name: string;
    customer_name: string;
    phone: string;
    player_count: number;
    entry_fee_paid: number;
    payment_status: string;
    notes: string;
    teammates: Teammate[];
  }>({
    team_name: '',
    customer_name: '',
    phone: '',
    player_count: 1,
    entry_fee_paid: 500,
    payment_status: 'PAID',
    notes: '',
    teammates: []
  });

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const fetchTournaments = async () => {
    try {
      setLoading(true);
      const resAll = await apiFetch('/api/tournaments?includeArchived=true');
      const dataAll = await resAll.json();
      if (dataAll.success && dataAll.tournaments) {
        setAllTournamentsRaw(dataAll.tournaments);
        // If operationsTournamentId is null, pick first active tournament
        if (!operationsTournamentId) {
          const firstActive = dataAll.tournaments.find((t: Tournament) => !t.is_archived);
          if (firstActive) setOperationsTournamentId(firstActive.id);
        }
      }

      const url = filterStatus === 'ARCHIVED'
        ? '/api/tournaments?status=ARCHIVED'
        : (filterStatus === 'ALL' ? '/api/tournaments' : `/api/tournaments?status=${filterStatus}`);
      const res = await apiFetch(url);
      const data = await res.json();
      if (data.success) {
        setTournaments(data.tournaments);
      }
    } catch (err) {
      console.error('[TOURNAMENTS FETCH ERROR]', err);
      showToast('error', 'Failed to load tournaments list.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTournaments();
  }, [filterStatus]);

  useEffect(() => {
    if (allTournamentsRaw.length > 0) {
      if (window.location.hash.includes('register=true')) {
        const target = allTournamentsRaw.find(t => !t.is_archived) || allTournamentsRaw[0];
        if (target) handleOpenRegister(target);
      } else if (window.location.hash.includes('results=true')) {
        const target = allTournamentsRaw.find(t => t.status === 'COMPLETED') || allTournamentsRaw[0];
        if (target) handleOpenResultsModal(target);
      } else if (window.location.hash.includes('screenshots=true')) {
        const target = allTournamentsRaw.find(t => t.status === 'COMPLETED') || allTournamentsRaw[0];
        if (target) handleOpenScreenshotModal(target);
      }
    }
  }, [allTournamentsRaw]);

  // Handle Create Tournament Submit
  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/tournaments', {
        method: 'POST',
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', `Tournament "${formData.name}" created successfully.`);
        // Reset form
        setFormData({
          name: '',
          game: 'F1 RC Racing',
          tournament_date: new Date().toISOString().split('T')[0],
          start_time: '17:00',
          entry_fee: 500,
          prize_pool: 10000,
          max_players: 16,
          team_size_type: 'SOLO',
          custom_team_size: 5,
          status: 'REGISTRATION_OPEN',
          notes: '',
          prizes: [
            { position: 1, prize_amount: 6000, prize_description: '1st Place Champion Trophy + Cash', is_cash: true, custom_note: 'Gold Trophy' },
            { position: 2, prize_amount: 3000, prize_description: '2nd Place Runner-up Silver Plaque', is_cash: true, custom_note: 'Silver Plaque' },
            { position: 3, prize_amount: 1000, prize_description: '3rd Place Bronze Plaque', is_cash: true, custom_note: 'Bronze Plaque' }
          ]
        });
        if (data.tournamentId) {
          setOperationsTournamentId(data.tournamentId);
        }
        await fetchTournaments();
        setActiveSubTab('MANAGE');
      } else {
        alert(data.error || 'Failed to create tournament');
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error saving tournament.');
    }
  };

  // Open Registration Modal with Dynamic Teammate Fields
  const handleOpenRegister = (t: Tournament) => {
    setSelectedTournament(t);

    let teammateSlots = 0;
    if (t.team_size_type === 'DUO') teammateSlots = 1;
    else if (t.team_size_type === 'TRIO') teammateSlots = 2;
    else if (t.team_size_type === 'FOUR') teammateSlots = 3;
    else if (t.team_size_type === 'CUSTOM') {
      teammateSlots = Math.max(1, (t.custom_team_size || 5) - 1);
    }

    const initialTeammates: Teammate[] = [];
    for (let i = 0; i < teammateSlots; i++) {
      initialTeammates.push({ name: '', phone: '' });
    }

    setParticipantForm({
      team_name: '',
      customer_name: '',
      phone: '',
      player_count: teammateSlots + 1,
      entry_fee_paid: t.entry_fee,
      payment_status: 'PAID',
      notes: '',
      teammates: initialTeammates
    });
    setIsRegisterModalOpen(true);
  };

  // Submit Participant Registration
  const handleSubmitParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTournament) return;
    try {
      // Filter non-empty teammates
      const cleanedTeammates = participantForm.teammates
        .filter(tm => tm.name.trim() !== '')
        .map(tm => ({ name: tm.name.trim(), phone: tm.phone.trim() }));

      const payload = {
        team_name: participantForm.team_name.trim() || participantForm.customer_name.trim(),
        customer_name: participantForm.customer_name.trim(),
        phone: participantForm.phone.trim(),
        player_count: 1 + cleanedTeammates.length,
        team_members: cleanedTeammates,
        entry_fee_paid: Number(participantForm.entry_fee_paid) || 0,
        payment_status: participantForm.payment_status,
        notes: participantForm.notes
      };

      const res = await apiFetch(`/api/tournaments/${selectedTournament.id}/participants`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setIsRegisterModalOpen(false);
        showToast('success', `Participant registered for "${selectedTournament.name}".`);
        fetchTournaments();
      } else {
        alert(data.error || 'Failed to register participant');
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error registering participant.');
    }
  };

  // Update Tournament Status in Operations
  const handleUpdateTournamentStatus = async (id: number, newStatus: string) => {
    try {
      const res = await apiFetch(`/api/tournaments/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', `Tournament status changed to ${newStatus.replace(/_/g, ' ')}.`);
        fetchTournaments();
      } else {
        showToast('error', data.error || 'Failed to update tournament status.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error updating status.');
    }
  };

  // Update Participant Payment Status in Operations
  const handleUpdatePaymentStatus = async (tournamentId: number, participantId: number, status: string) => {
    try {
      const res = await apiFetch(`/api/tournaments/${tournamentId}/participants/${participantId}`, {
        method: 'PUT',
        body: JSON.stringify({ payment_status: status })
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'Payment status updated.');
        fetchTournaments();
      } else {
        showToast('error', data.error || 'Failed to update payment.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error updating payment.');
    }
  };

  // Update Participant Rank in Operations
  const handleUpdateRank = async (tournamentId: number, participantId: number, rank: number | null) => {
    try {
      const res = await apiFetch(`/api/tournaments/${tournamentId}/participants/${participantId}`, {
        method: 'PUT',
        body: JSON.stringify({ score_rank: rank })
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', rank ? `Position #${rank} assigned.` : 'Rank cleared.');
        fetchTournaments();
      } else {
        showToast('error', data.error || 'Failed to update rank.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error updating rank.');
    }
  };

  // Remove Participant with confirmation
  const handleRemoveParticipant = async (tournamentId: number, participantId: number, name: string) => {
    if (!window.confirm(`Are you sure you want to remove "${name}" from this tournament?`)) return;
    try {
      const res = await apiFetch(`/api/tournaments/${tournamentId}/participants/${participantId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'Participant removed.');
        fetchTournaments();
      } else {
        showToast('error', data.error || 'Failed to remove participant.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error removing participant.');
    }
  };

  // Archive Tournament
  const handleConfirmArchive = async () => {
    if (!archiveCandidate) return;
    setIsArchiving(true);
    setArchiveError(null);
    try {
      const res = await apiFetch(`/api/tournaments/${archiveCandidate.id}/archive`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to archive tournament.');

      showToast('success', `Tournament "${archiveCandidate.name}" archived successfully.`);
      setArchiveCandidate(null);
      fetchTournaments();
    } catch (err: any) {
      setArchiveError(err.message || 'Error archiving tournament.');
    } finally {
      setIsArchiving(false);
    }
  };

  // Restore Archived Tournament
  const handleRestoreTournament = async (t: Tournament) => {
    setRestoringId(t.id);
    try {
      const res = await apiFetch(`/api/tournaments/${t.id}/unarchive`, {
        method: 'PUT'
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to restore tournament.');

      showToast('success', `Tournament "${t.name}" restored to Active.`);
      fetchTournaments();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to restore tournament.');
    } finally {
      setRestoringId(null);
    }
  };

  // Delete Tournament with Historical Safe Checks
  const handleConfirmDelete = async (forceRetire = false) => {
    if (!deleteCandidate) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const url = forceRetire
        ? `/api/tournaments/${deleteCandidate.id}?retire=true`
        : `/api/tournaments/${deleteCandidate.id}`;

      const res = await apiFetch(url, {
        method: 'DELETE'
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.hasHistoricalRecords) {
          setBlockedHistoricalNotice(data.error);
          return;
        }
        throw new Error(data.error || 'Failed to delete tournament.');
      }

      showToast('success', data.message || `Tournament "${deleteCandidate.name}" deleted.`);
      setDeleteCandidate(null);
      setBlockedHistoricalNotice(null);
      fetchTournaments();
    } catch (err: any) {
      setDeleteError(err.message || 'Error deleting tournament.');
    } finally {
      setIsDeleting(false);
    }
  };

  // ==================== POST-TOURNAMENT RESULTS & SCREENSHOTS HANDLERS ====================

  // Open Results Modal (Strictly for Completed Tournaments)
  const handleOpenResultsModal = (t: Tournament) => {
    if (t.status !== 'COMPLETED') {
      showToast('error', 'Results are only available after the tournament has completed.');
      return;
    }
    setResultsModalTournament(t);

    if (t.results && t.results.length > 0) {
      setResultsFormData(t.results.map(r => ({
        participant_id: r.participant_id || null,
        rank: r.rank,
        score_result: r.score_result || '',
        notes: r.notes || '',
        team_name: r.team_name || '',
        customer_name: r.customer_name || ''
      })));
    } else {
      const parts = t.participants || [];
      if (parts.length > 0) {
        setResultsFormData(parts.map((p, idx) => ({
          participant_id: p.id,
          rank: p.score_rank || idx + 1,
          score_result: '',
          notes: '',
          team_name: p.team_name || p.customer_name,
          customer_name: p.customer_name
        })));
      } else {
        setResultsFormData([
          { participant_id: null, rank: 1, score_result: '', notes: '', team_name: '', customer_name: '' },
          { participant_id: null, rank: 2, score_result: '', notes: '', team_name: '', customer_name: '' },
          { participant_id: null, rank: 3, score_result: '', notes: '', team_name: '', customer_name: '' }
        ]);
      }
    }
    setIsResultsModalOpen(true);
  };

  // Save / Update Results
  const handleSaveResults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultsModalTournament) return;
    try {
      setIsSavingResults(true);
      const res = await apiFetch(`/api/tournaments/${resultsModalTournament.id}/results`, {
        method: 'POST',
        body: JSON.stringify({ results: resultsFormData })
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'Tournament results saved successfully.');
        setIsResultsModalOpen(false);
        await fetchTournaments();
      } else {
        showToast('error', data.error || 'Failed to save tournament results.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error saving results.');
    } finally {
      setIsSavingResults(false);
    }
  };

  // Open Screenshots Modal (Strictly for Completed Tournaments)
  const handleOpenScreenshotModal = (t: Tournament) => {
    if (t.status !== 'COMPLETED') {
      showToast('error', 'Screenshots can only be uploaded after the tournament has completed.');
      return;
    }
    setScreenshotModalTournament(t);
    setUploadCaption('');
    setIsScreenshotModalOpen(true);
  };

  // Upload screenshot via Base64 JSON
  const uploadScreenshotData = async (tournamentId: number, fileName: string, fileData: string, mimeType: string) => {
    try {
      setIsUploadingScreenshot(true);
      const res = await apiFetch(`/api/tournaments/${tournamentId}/screenshots`, {
        method: 'POST',
        body: JSON.stringify({
          fileName,
          fileData,
          mimeType,
          caption: uploadCaption
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'Screenshot uploaded successfully.');
        setUploadCaption('');
        await fetchTournaments();
        // Update local modal tournament reference
        if (screenshotModalTournament && screenshotModalTournament.id === tournamentId) {
          setScreenshotModalTournament(prev => prev ? {
            ...prev,
            screenshots: [...(prev.screenshots || []), data.screenshot]
          } : null);
        }
      } else {
        showToast('error', data.error || 'Failed to upload screenshot.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Screenshot upload error.');
    } finally {
      setIsUploadingScreenshot(false);
    }
  };

  // Handle File Input Change
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, tournamentId?: number) => {
    const targetId = tournamentId || screenshotModalTournament?.id || operationsTournamentId;
    const file = e.target.files?.[0];
    if (!file || !targetId) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast('error', 'File size exceeds 8MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      await uploadScreenshotData(targetId, file.name, base64, file.type);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Delete Individual Screenshot
  const handleDeleteScreenshot = async (tournamentId: number, screenshotId: number) => {
    if (!window.confirm('Delete this screenshot? Tournament and results will remain intact.')) {
      return;
    }
    try {
      const res = await apiFetch(`/api/tournaments/${tournamentId}/screenshots/${screenshotId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'Screenshot removed.');
        if (previewScreenshot?.id === screenshotId) setPreviewScreenshot(null);
        await fetchTournaments();
        if (screenshotModalTournament && screenshotModalTournament.id === tournamentId) {
          setScreenshotModalTournament(prev => prev ? {
            ...prev,
            screenshots: (prev.screenshots || []).filter(s => s.id !== screenshotId)
          } : null);
        }
      } else {
        showToast('error', data.error || 'Failed to delete screenshot.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error deleting screenshot.');
    }
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  // Helper to parse teammates nicely
  const getTeammatesList = (pt: Participant) => {
    if (!pt.team_members || !Array.isArray(pt.team_members) || pt.team_members.length === 0) {
      return [];
    }
    return pt.team_members.map((m: any) => {
      if (typeof m === 'string') return { name: m, phone: '' };
      return { name: m.name || '', phone: m.phone || '' };
    });
  };

  // Metrics for filter tabs
  const activeCount = allTournamentsRaw.filter((t) => !t.is_archived).length;
  const openCount = allTournamentsRaw.filter((t) => !t.is_archived && t.status === 'REGISTRATION_OPEN').length;
  const liveCount = allTournamentsRaw.filter((t) => !t.is_archived && t.status === 'IN_PROGRESS').length;
  const endedCount = allTournamentsRaw.filter((t) => !t.is_archived && t.status === 'COMPLETED').length;
  const archivedCount = allTournamentsRaw.filter((t) => Boolean(t.is_archived)).length;

  // Filtered tournament list for Manage view
  const displayedTournaments = tournaments.filter(t => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return t.name.toLowerCase().includes(q) || t.game.toLowerCase().includes(q);
  });

  // Current tournament for Operations view
  const currentOpsTournament = allTournamentsRaw.find(t => t.id === operationsTournamentId) ||
    allTournamentsRaw.find(t => !t.is_archived) ||
    allTournamentsRaw[0] ||
    null;

  return (
    <div className="space-y-6 select-none font-sans">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-bold shadow-md transition-all animate-in fade-in ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-stone-400 hover:text-stone-600 text-xs px-2 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Header & Sub-Navigation Pills (Master Cafe POS Style) */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FAF7F7] to-[#E5DFDF] text-[#420D16] font-black flex items-center justify-center shadow-sm border border-stone-200">
              <Trophy className="w-5 h-5 text-[#84353F]" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#2E070F] tracking-tight">Tournaments Console</h1>
              <p className="text-xs text-stone-500 font-medium">
                Create brackets, manage rosters, and oversee live championship operations
              </p>
            </div>
          </div>
        </div>

        {/* 3 Dedicated Sub-Tabs */}
        <div className="flex items-center space-x-2 bg-stone-100 p-1.5 rounded-2xl border border-stone-200">
          <button
            onClick={() => setActiveSubTab('CREATE')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center space-x-1.5 transition-all cursor-pointer ${
              activeSubTab === 'CREATE'
                ? 'bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white shadow-sm border border-white/20'
                : 'text-[#380B12] hover:bg-white hover:text-black font-bold'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Create Tournament</span>
          </button>

          <button
            onClick={() => setActiveSubTab('MANAGE')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center space-x-1.5 transition-all cursor-pointer ${
              activeSubTab === 'MANAGE'
                ? 'bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white shadow-sm border border-white/20'
                : 'text-[#380B12] hover:bg-white hover:text-black font-bold'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Manage Tournaments</span>
            {activeCount > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                activeSubTab === 'MANAGE' ? 'bg-white/20 text-white' : 'bg-black/10 text-stone-700'
              }`}>
                {activeCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab('OPERATIONS')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center space-x-1.5 transition-all cursor-pointer ${
              activeSubTab === 'OPERATIONS'
                ? 'bg-gradient-to-r from-[#84353F] to-[#9C414B] text-white shadow-sm border border-white/20'
                : 'text-[#380B12] hover:bg-white hover:text-black font-bold'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Tournament Operations</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: CREATE TOURNAMENT (Spacious, Crisp High-Contrast Form)         */}
      {/* ========================================================================= */}
      {activeSubTab === 'CREATE' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header Banner - High contrast text */}
          <div className="bg-gradient-to-r from-[#20050A] to-[#3B0A14] text-white p-5 rounded-2xl shadow-md border border-rose-950/40 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 text-amber-400 flex items-center justify-center border border-white/10">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-white">Create New Tournament</h2>
                <p className="text-xs text-rose-200/80 font-medium">
                  Configure title, game format, entry tariffs, and position prize pools
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveSubTab('MANAGE')}
              className="text-xs text-rose-200 hover:text-white font-bold underline cursor-pointer"
            >
              Back to Catalog
            </button>
          </div>

          {/* Form Container (Clean white card with bold high-contrast labels and inputs) */}
          <form onSubmit={handleSaveTournament} className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-sm space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* Tournament Title */}
              <div className="lg:col-span-2">
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Tournament Title *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Vinewood F1 Grand Prix 2026"
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                />
              </div>

              {/* Game / Service */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Game / Service *
                </label>
                <select
                  value={formData.game}
                  onChange={(e) => setFormData({ ...formData, game: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                >
                  <option value="F1 RC Racing">F1 RC Racing</option>
                  <option value="PS5 FC 24">PS5 FC 24</option>
                  <option value="Pool / Billiards">Pool / Billiards</option>
                  <option value="Sim Racing GT3">Sim Racing GT3</option>
                  <option value="RC Soccer">RC Soccer</option>
                  <option value="Custom Esports">Custom Esports</option>
                </select>
              </div>

              {/* Tournament Date */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Tournament Date *
                </label>
                <input
                  type="date"
                  required
                  value={formData.tournament_date}
                  onChange={(e) => setFormData({ ...formData, tournament_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                />
              </div>

              {/* Start Time */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Start Time *
                </label>
                <input
                  type="time"
                  required
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                />
              </div>

              {/* Entry Fee */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Entry Fee (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.entry_fee}
                  onChange={(e) => setFormData({ ...formData, entry_fee: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-mono font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                />
              </div>

              {/* Total Prize Pool */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Total Prize Pool (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.prize_pool}
                  onChange={(e) => setFormData({ ...formData, prize_pool: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-mono font-bold text-[#84353F] focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                />
              </div>

              {/* Team Format */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Team Format
                </label>
                <select
                  value={formData.team_size_type}
                  onChange={(e) => setFormData({ ...formData, team_size_type: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
                >
                  <option value="SOLO">Solo (1 Player)</option>
                  <option value="DUO">Duo (2 Players: Captain + 1 Teammate)</option>
                  <option value="TRIO">Trio (3 Players: Captain + 2 Teammates)</option>
                  <option value="FOUR">Four (Squad of 4: Captain + 3 Teammates)</option>
                  <option value="CUSTOM">Custom Team Size</option>
                </select>
              </div>

              {/* Custom Team Size (if CUSTOM selected) */}
              {formData.team_size_type === 'CUSTOM' ? (
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                    Players Per Team
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="10"
                    value={formData.custom_team_size}
                    onChange={(e) => setFormData({ ...formData, custom_team_size: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                    Max Teams / Players
                  </label>
                  <input
                    type="number"
                    min="2"
                    value={formData.max_players}
                    onChange={(e) => setFormData({ ...formData, max_players: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900"
                  />
                </div>
              )}

              {/* Initial Status */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                  Initial Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900"
                >
                  <option value="REGISTRATION_OPEN">Registration Open</option>
                  <option value="UPCOMING">Upcoming (Announced)</option>
                  <option value="IN_PROGRESS">In Progress (Live)</option>
                </select>
              </div>
            </div>

            {/* Description & Rules */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-[#2E070F] mb-1.5">
                Description, Format &amp; House Rules
              </label>
              <textarea
                rows={3}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Knockout brackets, double elimination, laps/duration, vehicle/controller restrictions..."
                className="w-full px-3.5 py-2.5 bg-white border border-stone-300 rounded-xl text-xs font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#84353F] focus:border-[#84353F]"
              />
            </div>

            {/* Prize Structure Configuration */}
            <div className="border-t border-stone-200 pt-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#2E070F]">
                    Prize Pool Breakdown (1st through 10th Place)
                  </h3>
                  <p className="text-[11px] text-stone-500 font-medium">
                    Configure cash amounts and trophy titles for podium finishers
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextPos = formData.prizes.length + 1;
                    if (nextPos <= 10) {
                      setFormData({
                        ...formData,
                        prizes: [
                          ...formData.prizes,
                          {
                            position: nextPos,
                            prize_amount: 500,
                            prize_description: `${nextPos}th Place Prize`,
                            is_cash: true,
                            custom_note: ''
                          }
                        ]
                      });
                    }
                  }}
                  disabled={formData.prizes.length >= 10}
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#84353F] hover:text-[#9C414B] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Position Tier</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {formData.prizes.map((p, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-3 bg-stone-50 rounded-2xl border border-stone-200">
                    <span className="w-12 text-xs font-black text-[#84353F] shrink-0">
                      {p.position === 1 ? '🥇 1st' : p.position === 2 ? '🥈 2nd' : p.position === 3 ? '🥉 3rd' : `#${p.position}`}
                    </span>
                    <input
                      type="text"
                      placeholder="Title / Trophy Description"
                      value={p.prize_description}
                      onChange={(e) => {
                        const updated = [...formData.prizes];
                        updated[idx].prize_description = e.target.value;
                        setFormData({ ...formData, prizes: updated });
                      }}
                      className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-xl text-stone-900"
                    />
                    <div className="relative w-36">
                      <span className="absolute left-3 top-2 text-xs font-bold text-stone-400">₹</span>
                      <input
                        type="number"
                        placeholder="Amount"
                        value={p.prize_amount}
                        onChange={(e) => {
                          const updated = [...formData.prizes];
                          updated[idx].prize_amount = Number(e.target.value);
                          setFormData({ ...formData, prizes: updated });
                        }}
                        className="w-full pl-7 pr-3 py-2 text-xs font-mono font-bold bg-white border border-stone-300 rounded-xl text-[#84353F]"
                      />
                    </div>
                    {formData.prizes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = formData.prizes.filter((_, i) => i !== idx);
                          setFormData({ ...formData, prizes: updated });
                        }}
                        className="text-stone-400 hover:text-rose-600 p-1.5 rounded-lg"
                        title="Remove tier"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Actions Bar */}
            <div className="flex items-center justify-end space-x-3 pt-5 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setActiveSubTab('MANAGE')}
                className="px-5 py-2.5 rounded-xl border border-stone-300 text-xs font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow-md transition-all cursor-pointer flex items-center space-x-2"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Create Tournament</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: MANAGE TOURNAMENTS (List, Cards, Search, Roster & Delete)      */}
      {/* ========================================================================= */}
      {activeSubTab === 'MANAGE' && (
        <div className="space-y-5 animate-in fade-in">
          {/* Filter Pills & Search Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Status Pills */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 custom-scroll">
              {[
                { id: 'ALL', label: 'All', count: activeCount },
                { id: 'REGISTRATION_OPEN', label: 'Open', count: openCount },
                { id: 'IN_PROGRESS', label: 'In Progress', count: liveCount },
                { id: 'COMPLETED', label: 'Completed', count: endedCount },
                { id: 'ARCHIVED', label: 'Archived', count: archivedCount }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFilterStatus(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center space-x-1.5 ${
                    filterStatus === f.id
                      ? 'bg-[#84353F] text-white shadow-xs'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    filterStatus === f.id ? 'bg-white/20 text-white' : 'bg-black/10 text-stone-700'
                  }`}>
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search Input & Action */}
            <div className="flex items-center space-x-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search tournaments..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 bg-white border border-stone-300 rounded-xl text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                />
              </div>

              <button
                onClick={() => setActiveSubTab('CREATE')}
                className="px-3.5 py-1.5 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-xs flex items-center space-x-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Tournament</span>
              </button>
            </div>
          </div>

          {/* Cards Grid */}
          {loading ? (
            <div className="p-12 text-center text-stone-500 font-bold text-xs bg-white rounded-3xl border border-stone-200">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#84353F] mb-2 opacity-60" />
              Loading tournament catalog...
            </div>
          ) : displayedTournaments.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-stone-200 shadow-sm space-y-3">
              <Trophy className="w-12 h-12 text-stone-300 mx-auto" />
              <h3 className="text-base font-bold text-stone-800">No Tournaments Found</h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                {filterStatus === 'ARCHIVED'
                  ? 'There are no archived tournaments in history.'
                  : 'Get started by creating your first club gaming championship.'}
              </p>
              {filterStatus !== 'ARCHIVED' && (
                <button
                  onClick={() => setActiveSubTab('CREATE')}
                  className="px-4 py-2 rounded-xl bg-[#84353F] text-white text-xs font-black hover:bg-[#9C414B] cursor-pointer inline-flex items-center space-x-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Tournament</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {displayedTournaments.map(t => {
                const isArchived = Boolean(t.is_archived);
                const participantCount = t.participant_count || (t.participants ? t.participants.length : 0);
                const revenue = t.total_revenue || 0;
                const isUnused = participantCount === 0 && revenue === 0;

                return (
                  <div
                    key={t.id}
                    className={`rounded-3xl border transition-all flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
                      isArchived
                        ? 'bg-stone-50/80 border-stone-200 opacity-90'
                        : 'bg-white border-stone-200'
                    }`}
                  >
                    {/* Card Header Banner */}
                    <div className="p-5 pb-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-stone-100 text-stone-800 border border-stone-200">
                          {t.game}
                        </span>

                        {isArchived ? (
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black bg-stone-200 text-stone-700">
                            Archived
                          </span>
                        ) : t.status === 'REGISTRATION_OPEN' ? (
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black bg-emerald-100 text-emerald-800">
                            Registration Open
                          </span>
                        ) : t.status === 'IN_PROGRESS' ? (
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black bg-amber-100 text-amber-800 flex items-center space-x-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            <span>In Progress</span>
                          </span>
                        ) : t.status === 'COMPLETED' ? (
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black bg-stone-100 text-stone-600">
                            Completed
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black bg-stone-100 text-stone-600">
                            {t.status}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-black text-[#2E070F] tracking-tight">{t.name}</h3>

                      <div className="mt-2.5 flex items-center space-x-4 text-xs text-stone-500 font-medium">
                        <span className="flex items-center space-x-1">
                          <Calendar className="w-3.5 h-3.5 text-stone-400" />
                          <span>{formatDate(t.tournament_date)}</span>
                        </span>
                        <span className="flex items-center space-x-1">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          <span>{t.start_time}</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-black text-stone-700">
                          {t.team_size_type}
                        </span>
                      </div>
                    </div>

                    {/* Metrics Box */}
                    <div className="px-5 py-3 bg-stone-50/70 border-y border-stone-100 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Entry</span>
                        <span className="text-xs font-mono font-black text-stone-800">
                          {t.entry_fee > 0 ? `₹${t.entry_fee}` : 'Free'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Prize Pool</span>
                        <span className="text-xs font-mono font-black text-[#84353F]">
                          ₹{t.prize_pool.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Registered</span>
                        <span className="text-xs font-mono font-black text-stone-800">
                          {participantCount} {t.max_players ? `/ ${t.max_players}` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="p-4 bg-white flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-1.5">
                        <button
                          onClick={() => {
                            setSelectedTournament(t);
                            setIsRosterModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition-all cursor-pointer flex items-center space-x-1"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Roster ({participantCount})</span>
                        </button>

                        {!isArchived && t.status !== 'COMPLETED' && (
                          <button
                            onClick={() => handleOpenRegister(t)}
                            className="px-3 py-1.5 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-bold transition-all cursor-pointer flex items-center space-x-1 shadow-xs"
                          >
                            <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                            <span>Register</span>
                          </button>
                        )}

                        {/* State-Driven Post-Tournament Actions: ONLY available when COMPLETED */}
                        {t.status === 'COMPLETED' && (
                          <>
                            <button
                              onClick={() => handleOpenResultsModal(t)}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 border border-amber-300 text-xs font-black transition-all cursor-pointer flex items-center space-x-1"
                              title="Add or Edit Post-Tournament Results"
                            >
                              <Trophy className="w-3.5 h-3.5 text-amber-600" />
                              <span>Results ({t.results?.length || 0})</span>
                            </button>

                            <button
                              onClick={() => handleOpenScreenshotModal(t)}
                              className="px-2.5 py-1.5 rounded-xl bg-[#84353F]/10 hover:bg-[#84353F]/20 text-[#84353F] border border-[#84353F]/30 text-xs font-black transition-all cursor-pointer flex items-center space-x-1"
                              title="Upload or View Screenshots"
                            >
                              <Camera className="w-3.5 h-3.5 text-[#84353F]" />
                              <span>Screenshots ({t.screenshots?.length || 0})</span>
                            </button>

                            <button
                              onClick={() => setCompletedDetailTournament(t)}
                              className="px-2 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition-all cursor-pointer flex items-center space-x-1"
                              title="View Completed Tournament Summary"
                            >
                              <Eye className="w-3.5 h-3.5 text-stone-600" />
                            </button>
                          </>
                        )}

                        <button
                          onClick={() => {
                            setOperationsTournamentId(t.id);
                            setActiveSubTab('OPERATIONS');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition-all cursor-pointer flex items-center space-x-1"
                          title="Open Live Operations Console"
                        >
                          <Activity className="w-3.5 h-3.5 text-amber-700" />
                          <span>Run</span>
                        </button>
                      </div>

                      {/* Archive / Delete Controls */}
                      <div className="flex items-center space-x-1">
                        {isArchived ? (
                          <>
                            <button
                              onClick={() => handleRestoreTournament(t)}
                              disabled={restoringId === t.id}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition border border-emerald-200 flex items-center gap-1 cursor-pointer"
                              title="Restore Tournament"
                            >
                              <RotateCcw className={`w-3.5 h-3.5 ${restoringId === t.id ? 'animate-spin' : ''}`} />
                              <span>Restore</span>
                            </button>
                            <button
                              onClick={() => setDeleteCandidate(t)}
                              className="p-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs transition cursor-pointer"
                              title="Permanently Delete Tournament"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => setArchiveCandidate(t)}
                              className="p-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-500 hover:text-stone-800 text-xs transition cursor-pointer"
                              title="Archive Tournament"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                            {isUnused && (
                              <button
                                onClick={() => setDeleteCandidate(t)}
                                className="p-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs transition cursor-pointer"
                                title="Delete Unused Tournament"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: TOURNAMENT OPERATIONS (Live Management Console)               */}
      {/* ========================================================================= */}
      {activeSubTab === 'OPERATIONS' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Tournament Selector Header */}
          <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-stone-400 block mb-1">
                  Active Championship
                </span>
                <div className="flex items-center space-x-3">
                  <select
                    value={currentOpsTournament?.id || ''}
                    onChange={(e) => setOperationsTournamentId(Number(e.target.value))}
                    className="px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 text-sm font-black text-[#2E070F] focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                  >
                    {allTournamentsRaw
                      .filter(t => !t.is_archived)
                      .map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.game} — {formatDate(t.tournament_date)})
                        </option>
                      ))}
                  </select>

                  {currentOpsTournament && (
                    <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-stone-100 text-stone-700 border border-stone-200">
                      {currentOpsTournament.game} • {currentOpsTournament.team_size_type}
                    </span>
                  )}
                </div>
              </div>

              {currentOpsTournament && (
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => handleOpenRegister(currentOpsTournament)}
                    className="px-4 py-2 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow-xs flex items-center space-x-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>Register Participant</span>
                  </button>
                  <button
                    onClick={fetchTournaments}
                    className="p-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-600 cursor-pointer"
                    title="Refresh Operations Data"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Status Progression Workflow Bar */}
            {currentOpsTournament && (
              <div className="pt-3 border-t border-stone-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-stone-500">Current Phase:</span>
                  <span className={`px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider ${
                    currentOpsTournament.status === 'REGISTRATION_OPEN'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : currentOpsTournament.status === 'IN_PROGRESS'
                      ? 'bg-amber-100 text-amber-800 border border-amber-200 animate-pulse'
                      : currentOpsTournament.status === 'COMPLETED'
                      ? 'bg-stone-100 text-stone-700 border border-stone-200'
                      : 'bg-stone-100 text-stone-600'
                  }`}>
                    {currentOpsTournament.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Workflow Transitions */}
                <div className="flex items-center space-x-2">
                  {currentOpsTournament.status === 'UPCOMING' && (
                    <button
                      onClick={() => handleUpdateTournamentStatus(currentOpsTournament.id, 'REGISTRATION_OPEN')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Open Registrations
                    </button>
                  )}

                  {currentOpsTournament.status === 'REGISTRATION_OPEN' && (
                    <button
                      onClick={() => handleUpdateTournamentStatus(currentOpsTournament.id, 'IN_PROGRESS')}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Start Tournament (Live)</span>
                    </button>
                  )}

                  {currentOpsTournament.status === 'IN_PROGRESS' && (
                    <button
                      onClick={() => handleUpdateTournamentStatus(currentOpsTournament.id, 'COMPLETED')}
                      className="px-3.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Finalize &amp; Conclude</span>
                    </button>
                  )}

                  {currentOpsTournament.status === 'COMPLETED' && (
                    <button
                      onClick={() => handleUpdateTournamentStatus(currentOpsTournament.id, 'IN_PROGRESS')}
                      className="px-3 py-1.5 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                    >
                      Re-open Tournament
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ========================================================================= */}
          {/* POST-TOURNAMENT COMPLETION SECTION (State-Driven: Only when COMPLETED)   */}
          {/* ========================================================================= */}
          {currentOpsTournament && currentOpsTournament.status === 'COMPLETED' && (
            <div className="space-y-6">
              {/* Completed Tournament Leaderboard & Final Standings Card */}
              <div className="bg-white rounded-3xl p-6 border border-amber-200/80 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shadow-sm">
                      <Trophy className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="text-base font-black text-[#2E070F]">
                          Official Final Results &amp; Podium
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                          COMPLETED
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 font-medium">
                        Verified final standings and scores for {currentOpsTournament.name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleOpenResultsModal(currentOpsTournament)}
                      className="px-4 py-2 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      <span>{currentOpsTournament.results && currentOpsTournament.results.length > 0 ? 'Edit Results' : '+ Add Results'}</span>
                    </button>
                    <button
                      onClick={() => handleOpenScreenshotModal(currentOpsTournament)}
                      className="px-4 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-rose-200" />
                      <span>Upload Screenshot</span>
                    </button>
                  </div>
                </div>

                {/* Results Standings Table or Empty State */}
                {currentOpsTournament.results && currentOpsTournament.results.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-stone-200 text-[10px] font-black uppercase text-stone-400">
                          <th className="pb-2.5">Standing</th>
                          <th className="pb-2.5">Player / Team</th>
                          <th className="pb-2.5">Score / Result</th>
                          <th className="pb-2.5">Prize Awarded</th>
                          <th className="pb-2.5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {currentOpsTournament.results.map((res) => {
                          const matchedPrize = currentOpsTournament.prizes?.find(p => p.position === res.rank);
                          return (
                            <tr key={res.id} className="hover:bg-stone-50/60 transition-colors">
                              <td className="py-3">
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-black font-mono ${
                                  res.rank === 1
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : res.rank === 2
                                    ? 'bg-slate-200 text-slate-800 border border-slate-300'
                                    : res.rank === 3
                                    ? 'bg-amber-700/10 text-amber-800 border border-amber-700/30'
                                    : 'bg-stone-100 text-stone-700'
                                }`}>
                                  {res.rank === 1 ? '🥇 1st Place' : res.rank === 2 ? '🥈 2nd Place' : res.rank === 3 ? '🥉 3rd Place' : `#${res.rank}`}
                                </span>
                              </td>
                              <td className="py-3">
                                <span className="font-black text-stone-900 block text-xs">
                                  {res.team_name}
                                </span>
                                {res.customer_name && res.customer_name !== res.team_name && (
                                  <span className="text-[11px] text-stone-500 font-medium">
                                    Captain: {res.customer_name}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 font-mono font-bold text-stone-800">
                                {res.score_result ? (
                                  <span className="px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-xs">
                                    {res.score_result}
                                  </span>
                                ) : (
                                  <span className="text-stone-400 italic">None</span>
                                )}
                              </td>
                              <td className="py-3">
                                {matchedPrize ? (
                                  <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-mono font-bold text-xs">
                                    <Sparkles className="w-3 h-3 text-amber-500" />
                                    <span>₹{matchedPrize.prize_amount.toLocaleString()}</span>
                                    {matchedPrize.prize_description && (
                                      <span className="text-[10px] text-amber-700 font-normal">({matchedPrize.prize_description})</span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-stone-400 text-xs">—</span>
                                )}
                              </td>
                              <td className="py-3 text-stone-500 text-xs font-medium">
                                {res.notes || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center bg-amber-50/50 rounded-2xl border border-dashed border-amber-200 text-amber-900 space-y-2">
                    <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
                    <h4 className="font-black text-sm text-[#2E070F]">No Results Recorded Yet</h4>
                    <p className="text-xs text-stone-500 max-w-sm mx-auto">
                      This tournament has ended. Record the official placement rankings, scores, and participant achievements.
                    </p>
                    <button
                      onClick={() => handleOpenResultsModal(currentOpsTournament)}
                      className="px-4 py-2 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow-xs cursor-pointer inline-flex items-center space-x-1.5"
                    >
                      <Plus className="w-4 h-4 text-amber-400" />
                      <span>Record Final Results</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Tournament Verification Screenshots Gallery Card */}
              <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-9 h-9 rounded-2xl bg-rose-50 text-[#84353F] flex items-center justify-center border border-rose-100">
                      <Camera className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="text-base font-black text-[#2E070F]">
                          Tournament Screenshots &amp; Media
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-stone-100 text-stone-700">
                          {currentOpsTournament.screenshots?.length || 0}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 font-medium">
                        Scoreboard verification photos, winner podium moments, and leaderboard records
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleOpenScreenshotModal(currentOpsTournament)}
                    className="px-3.5 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-xs flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Screenshot</span>
                  </button>
                </div>

                {/* Screenshots Thumbnails Grid */}
                {currentOpsTournament.screenshots && currentOpsTournament.screenshots.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                    {currentOpsTournament.screenshots.map((sc) => (
                      <div
                        key={sc.id}
                        className="group relative rounded-2xl overflow-hidden border border-stone-200 bg-stone-50 hover:shadow-md transition-all flex flex-col"
                      >
                        <div
                          className="w-full h-32 bg-stone-900 cursor-pointer overflow-hidden relative"
                          onClick={() => setPreviewScreenshot(sc)}
                        >
                          <img
                            src={sc.file_path}
                            alt={sc.caption || sc.file_name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-2">
                            <span className="p-1.5 rounded-xl bg-white/90 text-stone-900 shadow-sm">
                              <Maximize2 className="w-4 h-4" />
                            </span>
                          </div>
                        </div>

                        <div className="p-2.5 flex items-center justify-between gap-1 text-[11px] bg-white border-t border-stone-100">
                          <span className="truncate font-bold text-stone-800" title={sc.caption || sc.file_name}>
                            {sc.caption || sc.file_name}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteScreenshot(currentOpsTournament.id, sc.id);
                            }}
                            className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Delete Screenshot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 text-stone-500 space-y-2">
                    <ImageIcon className="w-7 h-7 text-stone-300 mx-auto" />
                    <p className="text-xs">No verification screenshots uploaded yet.</p>
                    <button
                      onClick={() => handleOpenScreenshotModal(currentOpsTournament)}
                      className="px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-bold cursor-pointer"
                    >
                      + Upload First Screenshot
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Roster, Fee Check-in & Live Standings Table */}
          {currentOpsTournament ? (
            <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div className="flex items-center space-x-2">
                  <Users className="w-5 h-5 text-[#84353F]" />
                  <h3 className="text-base font-black text-[#2E070F]">
                    Live Roster &amp; Podium Assignments
                  </h3>
                </div>
                <span className="text-xs text-stone-500 font-bold">
                  {currentOpsTournament.participants?.length || 0} teams registered
                </span>
              </div>

              {!currentOpsTournament.participants || currentOpsTournament.participants.length === 0 ? (
                <div className="p-8 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 text-stone-500 text-xs font-medium space-y-2">
                  <Users className="w-8 h-8 text-stone-300 mx-auto" />
                  <p>No teams registered for this tournament yet.</p>
                  <button
                    onClick={() => handleOpenRegister(currentOpsTournament)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#84353F] text-white text-xs font-bold cursor-pointer"
                  >
                    + Register First Participant
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 text-[10px] font-black uppercase text-stone-400">
                        <th className="pb-2.5">#</th>
                        <th className="pb-2.5">Team / Captain</th>
                        <th className="pb-2.5">Teammates</th>
                        <th className="pb-2.5">Fee &amp; Payment</th>
                        <th className="pb-2.5">Podium Standing / Rank</th>
                        <th className="pb-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {currentOpsTournament.participants.map((pt, idx) => {
                        const teammates = getTeammatesList(pt);
                        const matchedPrize = currentOpsTournament.prizes?.find(p => p.position === pt.score_rank);

                        return (
                          <tr key={pt.id} className="hover:bg-stone-50/60 transition-colors">
                            <td className="py-3 font-mono font-bold text-stone-400">
                              {idx + 1}
                            </td>

                            <td className="py-3">
                              <span className="font-black text-stone-900 block text-xs">
                                {pt.team_name}
                              </span>
                              <span className="text-[11px] text-stone-500 font-medium">
                                Captain: {pt.customer_name} ({pt.phone})
                              </span>
                            </td>

                            <td className="py-3 max-w-xs">
                              {teammates.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {teammates.map((tm, tmIdx) => (
                                    <span
                                      key={tmIdx}
                                      className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700 text-[10px] font-bold border border-stone-200"
                                    >
                                      <span>{tm.name}</span>
                                      {tm.phone && <span className="text-stone-400 font-normal">({tm.phone})</span>}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-stone-400 text-[11px] italic font-medium">
                                  Solo Participant
                                </span>
                              )}
                            </td>

                            <td className="py-3">
                              <div className="flex items-center space-x-2">
                                <span className="font-mono font-bold text-stone-800">
                                  ₹{pt.entry_fee_paid}
                                </span>
                                <select
                                  value={pt.payment_status}
                                  onChange={(e) => handleUpdatePaymentStatus(currentOpsTournament.id, pt.id, e.target.value)}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border ${
                                    pt.payment_status === 'PAID'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : pt.payment_status === 'PENDING'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}
                                >
                                  <option value="PAID">PAID</option>
                                  <option value="PENDING">PENDING</option>
                                  <option value="WAIVED">WAIVED</option>
                                </select>
                              </div>
                            </td>

                            <td className="py-3">
                              <div className="flex items-center space-x-2">
                                <select
                                  value={pt.score_rank || ''}
                                  onChange={(e) => handleUpdateRank(currentOpsTournament.id, pt.id, e.target.value ? Number(e.target.value) : null)}
                                  className="px-2.5 py-1 text-xs font-bold rounded-xl border border-stone-300 bg-white cursor-pointer"
                                >
                                  <option value="">Unranked</option>
                                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(rank => (
                                    <option key={rank} value={rank}>
                                      {rank === 1 ? '🥇 1st Place' : rank === 2 ? '🥈 2nd Place' : rank === 3 ? '🥉 3rd Place' : `#${rank} Place`}
                                    </option>
                                  ))}
                                </select>

                                {matchedPrize && (
                                  <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-black">
                                    ₹{matchedPrize.prize_amount.toLocaleString()} ({matchedPrize.prize_description || 'Prize'})
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3 text-right">
                              <button
                                onClick={() => handleRemoveParticipant(currentOpsTournament.id, pt.id, pt.team_name || pt.customer_name)}
                                className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Remove participant"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="p-12 text-center bg-white rounded-3xl border border-stone-200">
              <p className="text-xs text-stone-500">No active tournament available for operations.</p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: PARTICIPANT REGISTRATION (Dynamic Teammate Fields)               */}
      {/* ========================================================================= */}
      {isRegisterModalOpen && selectedTournament && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl border border-stone-200 shadow-2xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 mb-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#2E070F]">
                    Register for {selectedTournament.name}
                  </h3>
                  <p className="text-[11px] text-stone-500 font-medium">
                    Format: {selectedTournament.team_size_type} • Entry: ₹{selectedTournament.entry_fee}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRegisterModalOpen(false)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitParticipant} className="space-y-4">
              {/* Captain / Primary Player Section */}
              <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#84353F] block">
                  Primary Participant / Team Captain *
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Captain / Player Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={participantForm.customer_name}
                      onChange={(e) => setParticipantForm({ ...participantForm, customer_name: e.target.value })}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 text-xs font-bold bg-white border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={participantForm.phone}
                      onChange={(e) => setParticipantForm({ ...participantForm, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 text-xs font-bold bg-white border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Team Name / Gamertag
                  </label>
                  <input
                    type="text"
                    value={participantForm.team_name}
                    onChange={(e) => setParticipantForm({ ...participantForm, team_name: e.target.value })}
                    placeholder="e.g. Apex Predators (defaults to Captain Name)"
                    className="w-full px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-xl text-stone-900"
                  />
                </div>
              </div>

              {/* Dynamic Teammates Section */}
              {participantForm.teammates.length > 0 && (
                <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#84353F]">
                      Teammate Details (Optional)
                    </span>
                    <span className="text-[10px] text-stone-500 font-bold">
                      {participantForm.teammates.length} Teammate Slot(s)
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {participantForm.teammates.map((tm, idx) => (
                      <div key={idx} className="p-3 bg-white rounded-xl border border-stone-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-600 mb-0.5">
                            Teammate {idx + 1} Name
                          </label>
                          <input
                            type="text"
                            placeholder="Teammate Full Name"
                            value={tm.name}
                            onChange={(e) => {
                              const updated = [...participantForm.teammates];
                              updated[idx].name = e.target.value;
                              setParticipantForm({ ...participantForm, teammates: updated });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-medium border border-stone-300 rounded-lg text-stone-800"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-stone-600 mb-0.5">
                            Teammate {idx + 1} Phone
                          </label>
                          <input
                            type="tel"
                            placeholder="+91..."
                            value={tm.phone}
                            onChange={(e) => {
                              const updated = [...participantForm.teammates];
                              updated[idx].phone = e.target.value;
                              setParticipantForm({ ...participantForm, teammates: updated });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-medium border border-stone-300 rounded-lg text-stone-800"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Fee & Payment Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Entry Fee (₹)</label>
                  <input
                    type="number"
                    value={participantForm.entry_fee_paid}
                    onChange={(e) => setParticipantForm({ ...participantForm, entry_fee_paid: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs font-mono font-bold border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Payment Status</label>
                  <select
                    value={participantForm.payment_status}
                    onChange={(e) => setParticipantForm({ ...participantForm, payment_status: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-bold border border-stone-300 rounded-xl bg-white text-stone-900"
                  >
                    <option value="PAID">PAID</option>
                    <option value="PENDING">PENDING</option>
                    <option value="WAIVED">WAIVED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Notes / Preferences</label>
                <input
                  type="text"
                  value={participantForm.notes}
                  onChange={(e) => setParticipantForm({ ...participantForm, notes: e.target.value })}
                  placeholder="Seeding preferences, controller notes, etc."
                  className="w-full px-3 py-2 text-xs font-medium border border-stone-300 rounded-xl bg-white text-stone-900"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow-md cursor-pointer"
                >
                  Confirm Registration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ROSTER DETAILS MODAL                                             */}
      {/* ========================================================================= */}
      {isRosterModalOpen && selectedTournament && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl border border-stone-200 shadow-2xl max-w-2xl w-full p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-black text-[#2E070F]">
                  {selectedTournament.name} — Full Roster
                </h3>
                <p className="text-xs text-stone-500">
                  {selectedTournament.game} • {selectedTournament.team_size_type}
                </p>
              </div>
              <button
                onClick={() => setIsRosterModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedTournament.participants && selectedTournament.participants.length > 0 ? (
              <div className="space-y-3">
                {selectedTournament.participants.map((pt, idx) => {
                  const teammates = getTeammatesList(pt);
                  return (
                    <div
                      key={pt.id}
                      className="p-4 rounded-2xl bg-[#FAF7F7] border border-stone-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="font-mono text-xs font-bold text-stone-400">#{idx + 1}</span>
                          <span className="font-black text-sm text-[#2E070F]">{pt.team_name}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            pt.payment_status === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {pt.payment_status} (₹{pt.entry_fee_paid})
                          </span>
                        </div>

                        {pt.score_rank && (
                          <span className="px-2.5 py-0.5 rounded-xl bg-amber-100 text-amber-900 font-black text-xs">
                            {pt.score_rank === 1 ? '🥇 Champion' : pt.score_rank === 2 ? '🥈 Runner-Up' : pt.score_rank === 3 ? '🥉 3rd Place' : `Rank #${pt.score_rank}`}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-stone-600">
                        <span className="font-bold">Captain:</span> {pt.customer_name} ({pt.phone})
                      </div>

                      {teammates.length > 0 && (
                        <div className="pt-2 border-t border-stone-200/60 flex flex-wrap gap-1.5 items-center">
                          <span className="text-[10px] font-bold text-stone-500 uppercase">Teammates:</span>
                          {teammates.map((tm, tmIdx) => (
                            <span
                              key={tmIdx}
                              className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700 text-xs font-semibold"
                            >
                              {tm.name} {tm.phone ? `(${tm.phone})` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-stone-400 text-xs font-medium">
                No participants registered yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: ARCHIVE CONFIRMATION MODAL                                       */}
      {/* ========================================================================= */}
      {archiveCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center flex-shrink-0">
                <Archive className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base text-[#2E070F]">Archive Tournament?</h3>
                <p className="text-xs font-semibold text-stone-500">
                  {archiveCandidate.name} <span className="text-stone-400">({archiveCandidate.game})</span>
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-900 leading-relaxed font-medium">
              It will be removed from active tournaments but preserved in history.
            </div>

            <div className="space-y-1.5 text-[11px] text-stone-500 px-1">
              <p className="flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
                <span>All {archiveCandidate.participant_count || 0} participant(s), entry fees, prize details, and results will remain fully intact.</span>
              </p>
              <p className="flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
                <span>You can view and restore this tournament at any time from the Archived tab.</span>
              </p>
            </div>

            {archiveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{archiveError}</span>
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setArchiveCandidate(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-50 transition cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmArchive}
                disabled={isArchiving}
                className="flex-1 py-2.5 rounded-xl bg-[#20050A] hover:bg-[#350812] text-white text-xs font-black shadow transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-amber-400" />
                <span>{isArchiving ? 'Archiving...' : 'ARCHIVE'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: DELETE CONFIRMATION MODAL (Historical Safe Protection)           */}
      {/* ========================================================================= */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700 flex-shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base text-[#2E070F]">Delete Tournament?</h3>
                <p className="text-xs font-semibold text-stone-500">
                  Tournament: <span className="font-bold text-stone-900">{deleteCandidate.name}</span>
                </p>
              </div>
            </div>

            {/* Historical data check */}
            {(deleteCandidate.participant_count || 0) > 0 || (deleteCandidate.total_revenue || 0) > 0 || blockedHistoricalNotice ? (
              <div className="space-y-3">
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 leading-relaxed font-medium space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>Historical Records Detected ({deleteCandidate.participant_count || 0} participants, ₹{(deleteCandidate.total_revenue || 0).toLocaleString()} revenue)</span>
                  </div>
                  <p>
                    This tournament contains historical records and cannot be permanently deleted without affecting history. It has been archived instead.
                  </p>
                </div>

                <div className="p-3 bg-stone-100/80 rounded-2xl text-[11px] text-stone-600 leading-relaxed">
                  If you wish to completely remove this tournament from catalog views while safely preserving financial ledgers and participant history, you can safely retire it.
                </div>

                <div className="flex gap-2 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteCandidate(null);
                      setBlockedHistoricalNotice(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-50 transition cursor-pointer"
                  >
                    Keep in Archive
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmDelete(true)}
                    disabled={isDeleting}
                    className="flex-1 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold shadow transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <span>{isDeleting ? 'Retiring...' : 'Retire Safely'}</span>
                  </button>
                </div>
              </div>
            ) : (
              /* If tournament is unused (0 participants, 0 revenue) */
              <div className="space-y-4">
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 leading-relaxed font-medium">
                  This action cannot be undone. All prize tiers and settings for this unused tournament will be permanently removed.
                </div>

                {deleteError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{deleteError}</span>
                  </div>
                )}

                <div className="flex gap-2 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteCandidate(null);
                      setDeleteError(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold hover:bg-stone-50 transition cursor-pointer"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmDelete(false)}
                    disabled={isDeleting}
                    className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black shadow transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isDeleting ? 'Deleting...' : 'DELETE PERMANENTLY'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: POST-TOURNAMENT RESULTS ENTRY / EDITING MODAL                    */}
      {/* ========================================================================= */}
      {isResultsModalOpen && resultsModalTournament && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl border border-stone-200 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shadow-sm">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#2E070F]">
                    {resultsModalTournament.results && resultsModalTournament.results.length > 0 ? 'Edit Final Results' : 'Add Final Results'}
                  </h3>
                  <p className="text-xs font-semibold text-stone-500">
                    {resultsModalTournament.name} ({resultsModalTournament.game} — {formatDate(resultsModalTournament.tournament_date)})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsResultsModalOpen(false)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveResults} className="space-y-4">
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl text-xs text-stone-600 leading-relaxed">
                Select registered participants/teams and enter official podium ranks, finish times, points or match scores.
              </div>

              {/* Dynamic Results Rows */}
              <div className="space-y-3">
                {resultsFormData.map((row, idx) => {
                  const matchedPrize = resultsModalTournament.prizes?.find(p => p.position === row.rank);

                  return (
                    <div
                      key={idx}
                      className="p-3.5 bg-stone-50/70 rounded-2xl border border-stone-200 space-y-2.5 transition-all hover:border-stone-300"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black font-mono ${
                            row.rank === 1
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : row.rank === 2
                              ? 'bg-slate-200 text-slate-800 border border-slate-300'
                              : row.rank === 3
                              ? 'bg-amber-700/10 text-amber-800 border border-amber-700/30'
                              : 'bg-stone-200 text-stone-700'
                          }`}>
                            {row.rank === 1 ? '🥇 1st Place' : row.rank === 2 ? '🥈 2nd Place' : row.rank === 3 ? '🥉 3rd Place' : `#${row.rank} Place`}
                          </span>

                          {matchedPrize && (
                            <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                              Prize: ₹{matchedPrize.prize_amount.toLocaleString()} ({matchedPrize.prize_description || 'Award'})
                            </span>
                          )}
                        </div>

                        {resultsFormData.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setResultsFormData(resultsFormData.filter((_, i) => i !== idx));
                            }}
                            className="p-1 text-stone-400 hover:text-rose-600 transition cursor-pointer"
                            title="Remove position row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        {/* Rank selector */}
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">
                            Rank
                          </label>
                          <select
                            value={row.rank}
                            onChange={(e) => {
                              const updated = [...resultsFormData];
                              updated[idx].rank = Number(e.target.value);
                              setResultsFormData(updated);
                            }}
                            className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(r => (
                              <option key={r} value={r}>Rank {r}</option>
                            ))}
                          </select>
                        </div>

                        {/* Participant / Team selection */}
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">
                            Player / Team
                          </label>
                          <select
                            value={row.participant_id || ''}
                            onChange={(e) => {
                              const pId = e.target.value ? Number(e.target.value) : null;
                              const selectedPart = resultsModalTournament.participants?.find(p => p.id === pId);
                              const updated = [...resultsFormData];
                              updated[idx].participant_id = pId;
                              if (selectedPart) {
                                updated[idx].team_name = selectedPart.team_name;
                                updated[idx].customer_name = selectedPart.customer_name;
                              }
                              setResultsFormData(updated);
                            }}
                            className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                          >
                            <option value="">— Select Registered Team —</option>
                            {resultsModalTournament.participants?.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.team_name} ({p.customer_name})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Score / Result */}
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">
                            Result / Score
                          </label>
                          <input
                            type="text"
                            value={row.score_result}
                            onChange={(e) => {
                              const updated = [...resultsFormData];
                              updated[idx].score_result = e.target.value;
                              setResultsFormData(updated);
                            }}
                            placeholder="e.g. 15 pts, 1:24.4s"
                            className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                          />
                        </div>

                        {/* Notes */}
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-stone-500 uppercase mb-1">
                            Notes
                          </label>
                          <input
                            type="text"
                            value={row.notes}
                            onChange={(e) => {
                              const updated = [...resultsFormData];
                              updated[idx].notes = e.target.value;
                              setResultsFormData(updated);
                            }}
                            placeholder="Optional"
                            className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-xl text-xs font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add row button */}
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={() => {
                    const nextRank = resultsFormData.length + 1;
                    setResultsFormData([
                      ...resultsFormData,
                      { participant_id: null, rank: nextRank, score_result: '', notes: '', team_name: '', customer_name: '' }
                    ]);
                  }}
                  className="px-3.5 py-1.5 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Placement Rank</span>
                </button>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsResultsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-bold hover:bg-stone-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingResults}
                  className="px-5 py-2 rounded-xl bg-[#20050A] hover:bg-[#320812] text-white text-xs font-black shadow-md transition flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isSavingResults ? 'Saving Results...' : 'Save Results'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 6: SCREENSHOT UPLOAD & MANAGEMENT MODAL                             */}
      {/* ========================================================================= */}
      {isScreenshotModalOpen && screenshotModalTournament && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl border border-stone-200 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-[#84353F] flex items-center justify-center border border-rose-100 shadow-sm">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#2E070F]">
                    Upload &amp; Manage Screenshots
                  </h3>
                  <p className="text-xs font-semibold text-stone-500">
                    {screenshotModalTournament.name} ({screenshotModalTournament.game})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsScreenshotModalOpen(false)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Upload Area */}
            <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#84353F] block">
                Upload New Verification Screenshot
              </span>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <input
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Optional caption (e.g. Final Scoreboard, Winner Podium)"
                  className="flex-1 px-3 py-2 bg-white border border-stone-300 rounded-xl text-xs font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#84353F]"
                />

                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={(e) => handleFileSelect(e, screenshotModalTournament.id)}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingScreenshot}
                  className="px-4 py-2 rounded-xl bg-[#84353F] hover:bg-[#9C414B] text-white text-xs font-black shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploadingScreenshot ? 'Uploading...' : 'Choose Image File'}</span>
                </button>
              </div>

              <p className="text-[11px] text-stone-400">
                Supports PNG, JPG, JPEG, WEBP up to 8MB. Stored persistently on server.
              </p>
            </div>

            {/* Existing Uploads List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-stone-700">
                  Uploaded Screenshots ({screenshotModalTournament.screenshots?.length || 0})
                </h4>
              </div>

              {screenshotModalTournament.screenshots && screenshotModalTournament.screenshots.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {screenshotModalTournament.screenshots.map((sc) => (
                    <div
                      key={sc.id}
                      className="group relative rounded-2xl overflow-hidden border border-stone-200 bg-stone-50 flex flex-col"
                    >
                      <div
                        className="w-full h-28 bg-stone-900 cursor-pointer overflow-hidden relative"
                        onClick={() => setPreviewScreenshot(sc)}
                      >
                        <img
                          src={sc.file_path}
                          alt={sc.caption || sc.file_name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="p-1 rounded-lg bg-white/90 text-stone-900 text-xs font-bold">
                            View Full
                          </span>
                        </div>
                      </div>

                      <div className="p-2 flex items-center justify-between gap-1 text-[11px] bg-white border-t border-stone-100">
                        <span className="truncate font-bold text-stone-800" title={sc.caption || sc.file_name}>
                          {sc.caption || sc.file_name}
                        </span>
                        <button
                          onClick={() => handleDeleteScreenshot(screenshotModalTournament.id, sc.id)}
                          className="p-1 text-stone-400 hover:text-rose-600 transition cursor-pointer"
                          title="Delete Screenshot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 text-stone-400 text-xs">
                  No screenshots uploaded yet for this tournament.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setIsScreenshotModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-stone-800 text-white text-xs font-bold hover:bg-stone-900 transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 7: FULL SCREEN IMAGE LIGHTBOX PREVIEW MODAL                         */}
      {/* ========================================================================= */}
      {previewScreenshot && (
        <div
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in"
          onClick={() => setPreviewScreenshot(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[90vh] flex flex-col items-center justify-center space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white px-2">
              <div className="truncate">
                <h4 className="font-black text-sm">{previewScreenshot.caption || previewScreenshot.file_name}</h4>
                <p className="text-[11px] text-stone-400">{previewScreenshot.created_at ? formatDate(previewScreenshot.created_at) : 'Official Screenshot'}</p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    handleDeleteScreenshot(previewScreenshot.tournament_id, previewScreenshot.id);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-700 text-white text-xs font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  onClick={() => setPreviewScreenshot(null)}
                  className="p-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="w-full max-h-[80vh] overflow-hidden rounded-2xl border border-white/20 bg-stone-950 flex items-center justify-center">
              <img
                src={previewScreenshot.file_path}
                alt={previewScreenshot.caption || previewScreenshot.file_name}
                className="max-h-[78vh] max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 8: COMPLETED TOURNAMENT SUMMARY DETAIL MODAL (Clean & Minimalist)   */}
      {/* ========================================================================= */}
      {completedDetailTournament && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-3xl bg-white rounded-3xl p-6 shadow-2xl border border-stone-200 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#20050A] to-[#350812] text-amber-400 flex items-center justify-center shadow-sm">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="font-black text-lg text-[#2E070F]">
                      {completedDetailTournament.name}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                      COMPLETED
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-stone-500">
                    {completedDetailTournament.game} • {formatDate(completedDetailTournament.tournament_date)} at {completedDetailTournament.start_time}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCompletedDetailTournament(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-3 gap-3 p-3.5 bg-stone-50 rounded-2xl border border-stone-200 text-center text-xs">
              <div>
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Format</span>
                <span className="font-black text-stone-800">{completedDetailTournament.team_size_type}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Prize Pool</span>
                <span className="font-mono font-black text-[#84353F]">₹{completedDetailTournament.prize_pool.toLocaleString()}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Participants</span>
                <span className="font-bold text-stone-800">{completedDetailTournament.participants?.length || 0} teams</span>
              </div>
            </div>

            {/* Results Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-stone-700">
                    Official Results Leaderboard
                  </h4>
                </div>
                <button
                  onClick={() => {
                    setCompletedDetailTournament(null);
                    handleOpenResultsModal(completedDetailTournament);
                  }}
                  className="px-3 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                >
                  Edit Results
                </button>
              </div>

              {completedDetailTournament.results && completedDetailTournament.results.length > 0 ? (
                <div className="overflow-x-auto rounded-2xl border border-stone-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 border-b border-stone-200 text-[10px] font-black uppercase text-stone-400">
                      <tr>
                        <th className="p-3">Rank</th>
                        <th className="p-3">Team / Captain</th>
                        <th className="p-3">Score / Result</th>
                        <th className="p-3">Prize</th>
                        <th className="p-3">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {completedDetailTournament.results.map((res) => {
                        const matchedPrize = completedDetailTournament.prizes?.find(p => p.position === res.rank);
                        return (
                          <tr key={res.id} className="hover:bg-stone-50/60">
                            <td className="p-3">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-black font-mono ${
                                res.rank === 1
                                  ? 'bg-amber-100 text-amber-900'
                                  : res.rank === 2
                                  ? 'bg-slate-200 text-slate-800'
                                  : res.rank === 3
                                  ? 'bg-amber-700/10 text-amber-800'
                                  : 'bg-stone-100 text-stone-700'
                              }`}>
                                {res.rank === 1 ? '🥇 1st' : res.rank === 2 ? '🥈 2nd' : res.rank === 3 ? '🥉 3rd' : `#${res.rank}`}
                              </span>
                            </td>
                            <td className="p-3 font-bold text-stone-900">{res.team_name}</td>
                            <td className="p-3 font-mono font-bold text-stone-800">{res.score_result || '—'}</td>
                            <td className="p-3">
                              {matchedPrize ? (
                                <span className="font-mono font-bold text-amber-800">
                                  ₹{matchedPrize.prize_amount.toLocaleString()}
                                </span>
                              ) : '—'}
                            </td>
                            <td className="p-3 text-stone-500">{res.notes || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 text-stone-400 text-xs">
                  No results recorded yet for this tournament.
                </div>
              )}
            </div>

            {/* Screenshots Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Camera className="w-4 h-4 text-[#84353F]" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-stone-700">
                    Verification Screenshots ({completedDetailTournament.screenshots?.length || 0})
                  </h4>
                </div>
                <button
                  onClick={() => {
                    setCompletedDetailTournament(null);
                    handleOpenScreenshotModal(completedDetailTournament);
                  }}
                  className="px-3 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#84353F] text-xs font-bold cursor-pointer"
                >
                  Upload Screenshot
                </button>
              </div>

              {completedDetailTournament.screenshots && completedDetailTournament.screenshots.length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                  {completedDetailTournament.screenshots.map((sc) => (
                    <div
                      key={sc.id}
                      className="rounded-xl overflow-hidden border border-stone-200 bg-stone-50 cursor-pointer hover:shadow-md transition"
                      onClick={() => setPreviewScreenshot(sc)}
                    >
                      <img src={sc.file_path} alt={sc.caption || sc.file_name} className="w-full h-24 object-cover" />
                      <div className="p-1.5 text-[10px] truncate font-bold text-stone-700 text-center">
                        {sc.caption || sc.file_name}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 text-stone-400 text-xs">
                  No verification screenshots uploaded yet.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setCompletedDetailTournament(null)}
                className="px-5 py-2 rounded-xl bg-stone-800 text-white text-xs font-bold hover:bg-stone-900 transition cursor-pointer"
              >
                Close Summary
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
