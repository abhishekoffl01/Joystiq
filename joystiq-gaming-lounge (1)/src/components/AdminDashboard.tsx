import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Gamepad2,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Minus,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  adminAddStaffEmail,
  adminCreateBlock,
  adminCreateDeal,
  adminCreateStaffUser,
  adminCreateWalkInBooking,
  adminDeleteBlock,
  adminDeleteBooking,
  adminDeleteDeal,
  adminDeleteStaffUser,
  adminRemoveStaffEmail,
  adminResetLogo,
  adminToggleDeal,
  adminToggleStaffUser,
  adminUpdateBooking,
  adminUpdatePricing,
  adminUpdateSettings,
  adminUploadLogo,
  fetchAdminDashboard,
} from '../lib/api';
import type { AdminDashboardData } from '../lib/api';
import {
  PRIMARY_ADMIN_EMAIL,
  STAFF_ID_EMAIL_DOMAIN,
  signInWithGoogleAdmin,
  signInWithStaffCredentials,
  signOutAdmin,
} from '../lib/firebase';
import {
  formatCompactHourLabel,
  formatHourLabel,
  formatHourRange,
  formatINR,
  generateHalfHourSteps,
} from '../shared/types';
import type {
  BookingStatus,
  EquipmentConfig,
  EquipmentId,
  ExtendedPricingRule,
  FreePlayCycleLength,
  PaymentStatus,
} from '../shared/types';
import { JoystiqLogo } from './JoystiqLogo';
import { LogoLoader } from './LogoLoader';

interface AdminDashboardProps {
  authReady: boolean;
  adminUser: User | null;
  realtimeVersion: number;
  onConfigUpdated: () => void;
}

type AdminTab = 'overview' | 'bookings' | 'blocks' | 'pricing' | 'timings' | 'brand' | 'security';

function getTodayDateString(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function generateStrongStaffPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%&';
  const all = upper + lower + digits + symbols;
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < 10; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = bytes[i % bytes.length] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function formatSignedInIdentity(email?: string | null): string {
  if (!email) return 'Unknown account';
  const suffix = `@${STAFF_ID_EMAIL_DOMAIN}`;
  return email.toLowerCase().endsWith(suffix)
    ? email.slice(0, -suffix.length)
    : email;
}

export function AdminDashboard({
  authReady,
  adminUser,
  realtimeVersion,
  onConfigUpdated,
}: AdminDashboardProps) {
  const [authMode, setAuthMode] = useState<'owner' | 'employee'>('owner');
  const [empLoginId, setEmpLoginId] = useState('');
  const [empLoginPassword, setEmpLoginPassword] = useState('');
  const [showEmpLoginPassword, setShowEmpLoginPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [focusDate, setFocusDate] = useState<string>(getTodayDateString());
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Booking Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [equipFilter, setEquipFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Walk-in form
  const [showWalkIn, setShowWalkIn] = useState(false);
  const [walkInEquip, setWalkInEquip] = useState<EquipmentId>('ps5');
  const [walkInDate, setWalkInDate] = useState(getTodayDateString());
  const [walkInHour, setWalkInHour] = useState(14);
  const [walkInDuration, setWalkInDuration] = useState(1);
  const [walkInPlayers, setWalkInPlayers] = useState(1);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInPayment, setWalkInPayment] = useState<PaymentStatus>('paid');

  // Block slot form
  const [blockEquip, setBlockEquip] = useState<EquipmentId>('ps4');
  const [blockDate, setBlockDate] = useState(getTodayDateString());
  const [blockStart, setBlockStart] = useState(12);
  const [blockEnd, setBlockEnd] = useState(14);
  const [blockUnits, setBlockUnits] = useState(2);
  const [blockReason, setBlockReason] = useState('Controller charging / maintenance');

  // Pricing & Joystick / Console edits
  const [pricingDrafts, setPricingDrafts] = useState<
    Record<
      EquipmentId,
      {
        hourlyRate: number;
        offer2h: number;
        offer3h: number;
        offer4h: number;
        extendedRule: ExtendedPricingRule;
        consolesCount: number;
        maxCapacity: number;
      }
    >
  >({
    ps5: {
      hourlyRate: 149,
      offer2h: 249,
      offer3h: 349,
      offer4h: 449,
      extendedRule: 'regular_hourly',
      consolesCount: 1,
      maxCapacity: 2,
    },
    ps4: {
      hourlyRate: 99,
      offer2h: 179,
      offer3h: 249,
      offer4h: 329,
      extendedRule: 'regular_hourly',
      consolesCount: 2,
      maxCapacity: 4,
    },
  });
  const [savingEquipmentId, setSavingEquipmentId] = useState<EquipmentId | null>(null);
  const [dealPriceDrafts, setDealPriceDrafts] = useState<Record<string, number>>({});
  const [dealsSectionTitle, setDealsSectionTitle] = useState('Special Group Deals');

  // Operating Timings & Daily Time Slots edits (Owner-only)
  const [openHourDraft, setOpenHourDraft] = useState(9);
  const [closeHourDraft, setCloseHourDraft] = useState(22);
  const [operatingHoursLabelDraft, setOperatingHoursLabelDraft] = useState('9:00 AM to 10:00 PM');
  const [disabledHoursDraft, setDisabledHoursDraft] = useState<number[]>([]);
  const [savingTimings, setSavingTimings] = useState(false);

  // New group deal form
  const [newDealTitle, setNewDealTitle] = useState('');
  const [newDealSubtitle, setNewDealSubtitle] = useState('');
  const [newDealEquip, setNewDealEquip] = useState<EquipmentId>('ps4');
  const [newDealPlayers, setNewDealPlayers] = useState(4);
  const [newDealHours, setNewDealHours] = useState(2);
  const [newDealRegular, setNewDealRegular] = useState(792);
  const [newDealPrice, setNewDealPrice] = useState(649);

  // Cafe Open / Closed toggle & closure reason
  const [cafeOpenDraft, setCafeOpenDraft] = useState(true);
  const [closureReasonDraft, setClosureReasonDraft] = useState('');
  const [savingCafeStatus, setSavingCafeStatus] = useState(false);

  // Free Play button ON/OFF & 5-play / 10-play cycle control
  const [savingFreePlay, setSavingFreePlay] = useState(false);

  // Brand logo upload
  const [logoUploading, setLogoUploading] = useState(false);

  // Employee ID & Password account creation (Owner-only)
  const [newUserFullName, setNewUserFullName] = useState('');
  const [newUserLoginId, setNewUserLoginId] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [savingStaffUser, setSavingStaffUser] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    loginId: string;
    password: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Employee Google Mail access form (Owner-only)
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const loadDashboard = useCallback(async () => {
    if (!authReady || !adminUser) return;
    setLoading(true);
    setErrorMsg(null);
    setAccessDenied(false);
    try {
      const data = await fetchAdminDashboard(focusDate);
      setDashboard(data);
      const nextDrafts = { ...pricingDrafts };
      for (const eq of data.equipment) {
        nextDrafts[eq.id] = {
          hourlyRate: eq.hourlyRate,
          offer2h: eq.offer2h,
          offer3h: eq.offer3h,
          offer4h: eq.offer4h,
          extendedRule: eq.extendedRule,
          consolesCount: eq.consolesCount,
          maxCapacity: eq.maxCapacity,
        };
      }
      setPricingDrafts(nextDrafts);
      const nextDealPrices: Record<string, number> = {};
      for (const d of data.groupDeals) {
        nextDealPrices[d.id] = d.dealPrice;
      }
      setDealPriceDrafts(nextDealPrices);
      setDealsSectionTitle(data.settings.groupDealsTitle);
      setCafeOpenDraft(data.settings.isCafeOpen);
      setClosureReasonDraft(data.settings.closureReason || '');
      setOpenHourDraft(data.settings.openHour);
      setCloseHourDraft(data.settings.closeHour);
      setOperatingHoursLabelDraft(data.settings.operatingHoursLabel);
      setDisabledHoursDraft(data.settings.disabledHours ?? []);
      setWalkInHour((prev) =>
        prev < data.settings.openHour || prev >= data.settings.closeHour
          ? data.settings.openHour
          : prev
      );
      setBlockStart((prev) =>
        prev < data.settings.openHour || prev >= data.settings.closeHour
          ? data.settings.openHour
          : prev
      );
      setBlockEnd((prev) =>
        prev <= data.settings.openHour || prev > data.settings.closeHour
          ? Math.min(data.settings.closeHour, data.settings.openHour + 2)
          : prev
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load dashboard.';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        setAccessDenied(true);
        setDashboard(null);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, adminUser, focusDate]);

  useEffect(() => {
    if (authReady && adminUser) {
      void loadDashboard();
    } else {
      setDashboard(null);
      setAccessDenied(false);
    }
  }, [authReady, adminUser, loadDashboard, realtimeVersion]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAccessDenied(false);
    setAuthSubmitting(true);
    try {
      await signInWithGoogleAdmin();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleEmployeePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAccessDenied(false);
    setAuthSubmitting(true);
    try {
      await signInWithStaffCredentials(empLoginId, empLoginPassword);
      setEmpLoginPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Employee sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin().catch(() => {});
    setDashboard(null);
    setAccessDenied(false);
    setCreatedCreds(null);
    setEmpLoginPassword('');
    setAuthError(null);
  };

  const filteredBookings = useMemo(() => {
    if (!dashboard) return [];
    const q = searchQuery.trim().toLowerCase();
    return dashboard.bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (equipFilter !== 'all' && b.equipmentId !== equipFilter) return false;
      if (
        q &&
        !b.id.toLowerCase().includes(q) &&
        !b.customerName.toLowerCase().includes(q) &&
        !b.customerPhone.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [dashboard, statusFilter, equipFilter, searchQuery]);

  const handleStatusChange = async (bookingId: string, status: BookingStatus) => {
    if (!adminUser) return;
    try {
      await adminUpdateBooking(bookingId, { status });
      await loadDashboard();
      showToast(`Booking ${bookingId} marked as ${status.replace('_', ' ')}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handlePaymentChange = async (bookingId: string, paymentStatus: PaymentStatus) => {
    if (!adminUser) return;
    try {
      await adminUpdateBooking(bookingId, { paymentStatus });
      await loadDashboard();
      showToast(`Payment status updated for ${bookingId}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    if (!adminUser) return;
    try {
      await adminDeleteBooking(bookingId);
      await loadDashboard();
      showToast(`Deleted booking ${bookingId}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    setErrorMsg(null);
    try {
      await adminCreateWalkInBooking({
        equipmentId: walkInEquip,
        bookingDate: walkInDate,
        startHour: walkInHour,
        durationHours: walkInDuration,
        playersCount: walkInPlayers,
        customerName: walkInName.trim(),
        customerPhone: walkInPhone.trim() || 'Walk-in',
        paymentStatus: walkInPayment,
      });
      setWalkInName('');
      setWalkInPhone('');
      setShowWalkIn(false);
      await loadDashboard();
      showToast('Walk-in booking created and slot capacity updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create walk-in.');
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    setErrorMsg(null);
    try {
      await adminCreateBlock({
        equipmentId: blockEquip,
        blockDate,
        startHour: blockStart,
        endHour: blockEnd,
        unitsBlocked: blockUnits,
        reason: blockReason.trim() || 'Maintenance hold',
      });
      await loadDashboard();
      showToast('Capacity block added.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to block slot.');
    }
  };

  const handleDeleteBlock = async (id: string) => {
    if (!adminUser) return;
    try {
      await adminDeleteBlock(id);
      await loadDashboard();
      showToast('Capacity block removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove block.');
    }
  };

  const handleSavePricing = async (eqId: EquipmentId) => {
    if (!adminUser || savingEquipmentId) return;
    setErrorMsg(null);
    setSavingEquipmentId(eqId);
    try {
      const draft = pricingDrafts[eqId];
      await adminUpdatePricing(eqId, {
        hourlyRate: draft.hourlyRate,
        offer2h: draft.offer2h,
        offer3h: draft.offer3h,
        offer4h: draft.offer4h,
        extendedRule: draft.extendedRule,
        consolesCount: draft.consolesCount,
        maxCapacity: draft.maxCapacity,
      });
      onConfigUpdated();
      await loadDashboard();
      showToast(
        `Saved ${eqId.toUpperCase()} prices & ${draft.maxCapacity} ${
          draft.maxCapacity === 1 ? 'joystick' : 'joysticks'
        } (${draft.consolesCount} ${draft.consolesCount === 1 ? 'console' : 'consoles'}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update pricing & joysticks.');
    } finally {
      setSavingEquipmentId(null);
    }
  };

  const handleToggleTimeSlotHour = (hour: number) => {
    setDisabledHoursDraft((prev) =>
      prev.includes(hour) ? prev.filter((h) => h !== hour) : [...prev, hour].sort((a, b) => a - b)
    );
  };

  const handleApplyTimingPreset = (openH: number, closeH: number) => {
    setOpenHourDraft(openH);
    setCloseHourDraft(closeH);
    setOperatingHoursLabelDraft(`${formatHourLabel(openH)} to ${formatHourLabel(closeH)}`);
    setDisabledHoursDraft((prev) => prev.filter((h) => h >= openH && h < closeH));
  };

  const handleSaveTimings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || savingTimings) return;
    setErrorMsg(null);

    const slotStarts: number[] = [];
    for (let h = openHourDraft; h < closeHourDraft - 1e-9; h = Math.round((h + 1) * 2) / 2) {
      slotStarts.push(h);
    }
    const cleanedDisabled = disabledHoursDraft.filter((h) =>
      slotStarts.some((s) => Math.abs(s - h) < 1e-6)
    );
    if (slotStarts.length <= 0 || cleanedDisabled.length >= slotStarts.length) {
      setErrorMsg('Keep at least one bookable time slot enabled within your operating hours.');
      return;
    }

    setSavingTimings(true);
    try {
      const label =
        operatingHoursLabelDraft.trim() ||
        `${formatHourLabel(openHourDraft)} to ${formatHourLabel(closeHourDraft)}`;
      await adminUpdateSettings({
        openHour: openHourDraft,
        closeHour: closeHourDraft,
        operatingHoursLabel: label,
        disabledHours: cleanedDisabled,
      });
      onConfigUpdated();
      await loadDashboard();
      showToast(
        `Timings (${label}) & ${slotStarts.length - cleanedDisabled.length} active hourly windows saved.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save timings & slots.');
    } finally {
      setSavingTimings(false);
    }
  };

  const handleSaveDealsTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    try {
      await adminUpdateSettings({ groupDealsTitle: dealsSectionTitle });
      onConfigUpdated();
      await loadDashboard();
      showToast('Group deals section heading updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update title.');
    }
  };

  const handleToggleCafeSwitch = async () => {
    if (!adminUser || !dashboard || savingCafeStatus) return;
    setErrorMsg(null);

    // Switching OFF -> ON: immediately reopen the cafe in 1 tap
    if (!cafeOpenDraft) {
      setCafeOpenDraft(true);
      if (!dashboard.settings.isCafeOpen) {
        setSavingCafeStatus(true);
        try {
          await adminUpdateSettings({ isCafeOpen: true, closureReason: '' });
          setClosureReasonDraft('');
          onConfigUpdated();
          await loadDashboard();
          showToast('JOYSTIQ is now OPEN (ON) — online bookings are live.');
        } catch (err) {
          setCafeOpenDraft(false);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to reopen cafe.');
        } finally {
          setSavingCafeStatus(false);
        }
      }
      return;
    }

    // Switching ON -> OFF: enter closure reason mode so owner specifies why/when it closes
    setCafeOpenDraft(false);
  };

  const handleSaveCafeClosed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || savingCafeStatus) return;
    const trimmedReason = closureReasonDraft.trim();
    if (trimmedReason.length < 3) {
      setErrorMsg('Please enter a short reason or reopening time for customers before turning the cafe OFF.');
      return;
    }

    setSavingCafeStatus(true);
    setErrorMsg(null);
    try {
      await adminUpdateSettings({
        isCafeOpen: false,
        closureReason: trimmedReason,
      });
      onConfigUpdated();
      await loadDashboard();
      showToast('JOYSTIQ is now marked CLOSED (OFF) with your notice live on the website.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update cafe status.');
    } finally {
      setSavingCafeStatus(false);
    }
  };

  const handleToggleFreePlay = async () => {
    if (!adminUser || !dashboard || !isOwner || savingFreePlay) return;
    const nextEnabled = !dashboard.settings.freePlayEnabled;
    setSavingFreePlay(true);
    setErrorMsg(null);
    try {
      await adminUpdateSettings({ freePlayEnabled: nextEnabled });
      onConfigUpdated();
      await loadDashboard();
      showToast(
        nextEnabled
          ? `Free Play button turned ON (Every ${dashboard.settings.freePlayCycleLength}th play FREE).`
          : 'Free Play button & rewards turned OFF across the website.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update Free Play setting.');
    } finally {
      setSavingFreePlay(false);
    }
  };

  const handleSelectFreePlayCycle = async (cycleLength: FreePlayCycleLength) => {
    if (!adminUser || !dashboard || !isOwner || savingFreePlay) return;
    if (
      dashboard.settings.freePlayEnabled &&
      dashboard.settings.freePlayCycleLength === cycleLength
    ) {
      return;
    }
    setSavingFreePlay(true);
    setErrorMsg(null);
    try {
      await adminUpdateSettings({
        freePlayEnabled: true,
        freePlayCycleLength: cycleLength,
      });
      onConfigUpdated();
      await loadDashboard();
      showToast(
        `Free Play updated: Play ${cycleLength - 1}, get every ${cycleLength}th session FREE.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to switch Free Play cycle.');
    } finally {
      setSavingFreePlay(false);
    }
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    setErrorMsg(null);
    try {
      await adminCreateDeal({
        title: newDealTitle.trim(),
        subtitle: newDealSubtitle.trim(),
        equipmentId: newDealEquip,
        playersCount: newDealPlayers,
        durationHours: newDealHours,
        regularPrice: newDealRegular,
        dealPrice: newDealPrice,
        highlights: [
          `${newDealPlayers} players on ${newDealEquip.toUpperCase()} for ${newDealHours} hours`,
          'Guaranteed slot allocation upon online booking',
        ],
      });
      setNewDealTitle('');
      setNewDealSubtitle('');
      onConfigUpdated();
      await loadDashboard();
      showToast('New group deal published.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create group deal.');
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminUser) return;
    if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type)) {
      setErrorMsg('Please upload a transparent PNG, WebP, or JPEG image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('Logo file must be smaller than 2 MB.');
      return;
    }

    setLogoUploading(true);
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        await adminUploadLogo(dataUrl);
        onConfigUpdated();
        await loadDashboard();
        showToast('Official JOYSTIQ logo updated across the website.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Logo upload failed.');
      } finally {
        setLogoUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = async () => {
    if (!adminUser) return;
    try {
      await adminResetLogo();
      onConfigUpdated();
      await loadDashboard();
      showToast('Reverted to default transparent vector mark.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset logo.');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || savingStaff) return;
    setErrorMsg(null);
    setSavingStaff(true);
    try {
      await adminAddStaffEmail({
        email: newStaffEmail.trim(),
        name: newStaffName.trim() || 'Lounge Staff',
      });
      setNewStaffEmail('');
      setNewStaffName('');
      await loadDashboard();
      showToast('Employee Google login added — they can now sign in to the dashboard.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add employee email.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleRemoveStaff = async (email: string) => {
    if (!adminUser || savingStaff) return;
    setErrorMsg(null);
    setSavingStaff(true);
    try {
      await adminRemoveStaffEmail(email);
      await loadDashboard();
      showToast(`Revoked dashboard access for ${email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove employee.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleCreateStaffUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || savingStaffUser) return;
    setErrorMsg(null);
    setSavingStaffUser(true);
    try {
      const created = await adminCreateStaffUser({
        name: newUserFullName.trim(),
        loginId: newUserLoginId.trim(),
        password: newUserPassword,
      });
      setCreatedCreds({
        name: created.name,
        loginId: created.loginId,
        password: newUserPassword,
      });
      setCopiedCreds(false);
      setNewUserFullName('');
      setNewUserLoginId('');
      setNewUserPassword('');
      await loadDashboard();
      showToast(`Created employee login "${created.loginId}" — share the credentials once below.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create employee login.');
    } finally {
      setSavingStaffUser(false);
    }
  };

  const handleToggleStaffUser = async (uid: string, nextActive: boolean, label: string) => {
    if (!adminUser || savingStaffUser) return;
    setErrorMsg(null);
    setSavingStaffUser(true);
    try {
      await adminToggleStaffUser(uid, nextActive);
      await loadDashboard();
      showToast(
        nextActive
          ? `Re-enabled employee login "${label}".`
          : `Disabled employee login "${label}" — access blocked immediately.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update employee status.');
    } finally {
      setSavingStaffUser(false);
    }
  };

  const handleDeleteStaffUser = async (uid: string, label: string) => {
    if (!adminUser || savingStaffUser) return;
    setErrorMsg(null);
    setSavingStaffUser(true);
    try {
      await adminDeleteStaffUser(uid);
      await loadDashboard();
      showToast(`Removed employee login "${label}" from JOYSTIQ dashboard.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove employee login.');
    } finally {
      setSavingStaffUser(false);
    }
  };

  const handleCopyCreatedCreds = async () => {
    if (!createdCreds) return;
    const text = `JOYSTIQ Employee Dashboard Login\nName: ${createdCreds.name}\nLogin ID: ${createdCreds.loginId}\nPassword: ${createdCreds.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  // --- AUTH GATE VIEW ---
  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LogoLoader variant="inline" />
      </div>
    );
  }

  if (!adminUser || accessDenied) {
    return (
      <div className="mx-auto max-w-md px-6 py-16 sm:py-20">
        <div className="rounded-2xl border border-white/[0.1] bg-[#11131C] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-[#38BDF8]">
            <Lock className="w-5 h-5" />
            <span className="text-xs font-semibold tracking-wide">JOYSTIQ Lounge Admin</span>
          </div>

          {accessDenied && adminUser ? (
            <>
              <h1 className="text-2xl font-bold text-white">Staff Access Required</h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                Signed in as{' '}
                <span className="font-mono text-white">
                  {formatSignedInIdentity(adminUser.email)}
                </span>
                , which is either disabled or not authorized for JOYSTIQ operations. Ask the café
                owner to activate your account under{' '}
                <strong className="text-white">Staff &amp; Access</strong>, or sign in with another
                account.
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full rounded-xl bg-[#00D4FF] px-4 py-2.5 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer"
                >
                  Sign Out &amp; Switch Account
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <h1 className="text-2xl font-bold text-white">Sign In to Dashboard</h1>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                  Owner signs in with Google Mail to manage the lounge &amp; create employee logins.
                  Employees sign in with their assigned ID &amp; password.
                </p>
              </div>

              {/* Owner vs Employee Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#090A12] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('owner');
                    setAuthError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    authMode === 'owner'
                      ? 'bg-[#00D4FF] text-[#06111A]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>Owner (Mail ID)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('employee');
                    setAuthError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    authMode === 'employee'
                      ? 'bg-[#00D4FF] text-[#06111A]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Employee (ID &amp; Pass)</span>
                </button>
              </div>

              {authError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 leading-relaxed">
                  {authError}
                </div>
              )}

              {authMode === 'owner' ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-white/[0.08] bg-[#0B0D16] p-3.5 text-xs text-slate-300 leading-relaxed">
                    Sign in with your verified Owner Google Mail to access full café settings,
                    pricing, joysticks, timings, and create new Employee ID &amp; password logins.
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={authSubmitting}
                    className="w-full rounded-xl bg-[#00D4FF] px-4 py-3 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {authSubmitting ? 'Connecting Google...' : 'Sign In with Google (Owner Mail)'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleEmployeePasswordSignIn} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="emp-login-id"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Employee Login ID
                    </label>
                    <input
                      id="emp-login-id"
                      type="text"
                      required
                      autoComplete="username"
                      maxLength={120}
                      value={empLoginId}
                      onChange={(e) => setEmpLoginId(e.target.value)}
                      placeholder="e.g. rahul01 or staff@email.com"
                      className="w-full rounded-xl border border-white/[0.12] bg-[#090A12] px-3.5 py-2.5 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="emp-login-password"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="emp-login-password"
                        type={showEmpLoginPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        maxLength={72}
                        value={empLoginPassword}
                        onChange={(e) => setEmpLoginPassword(e.target.value)}
                        placeholder="Enter your staff password"
                        className="w-full rounded-xl border border-white/[0.12] bg-[#090A12] pl-3.5 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmpLoginPassword((v) => !v)}
                        aria-label={showEmpLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {showEmpLoginPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full rounded-xl bg-[#00D4FF] px-4 py-3 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {authSubmitting ? 'Signing In...' : 'Sign In as Employee'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED DASHBOARD ---
  if (loading && !dashboard) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LogoLoader variant="inline" />
      </div>
    );
  }

  const isOwner = dashboard?.role === 'owner';

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = isOwner
    ? [
        { id: 'overview', label: 'Floor Overview', icon: LayoutDashboard },
        { id: 'bookings', label: 'Bookings', icon: ListChecks },
        { id: 'blocks', label: 'Slot Blocks', icon: Ban },
        { id: 'pricing', label: 'Rates & Joysticks', icon: Gamepad2 },
        { id: 'timings', label: 'Timings & Slots', icon: Clock },
        { id: 'brand', label: 'Brand Logo', icon: ImageIcon },
        { id: 'security', label: 'Staff & Access', icon: Users },
      ]
    : [
        { id: 'overview', label: 'Floor Overview', icon: LayoutDashboard },
        { id: 'bookings', label: 'Bookings', icon: ListChecks },
        { id: 'blocks', label: 'Slot Blocks', icon: Ban },
        { id: 'security', label: 'Account', icon: ShieldCheck },
      ];

  const maxWalkInCapacity =
    dashboard?.equipment.find((e) => e.id === walkInEquip)?.maxCapacity ?? 1;
  const maxBlockCapacity =
    dashboard?.equipment.find((e) => e.id === blockEquip)?.maxCapacity ?? 1;
  const maxNewDealCapacity =
    dashboard?.equipment.find((e) => e.id === newDealEquip)?.maxCapacity ?? 4;
  const openHalfHoursList = dashboard
    ? generateHalfHourSteps(dashboard.settings.openHour, dashboard.settings.closeHour, false)
    : [];
  const walkInHourChoices = dashboard
    ? Array.from(
        {
          length: Math.max(
            1,
            Math.ceil(dashboard.settings.closeHour) - Math.floor(dashboard.settings.openHour)
          ),
        },
        (_, i) => Math.floor(dashboard.settings.openHour) + i
      )
    : [];
  const walkInSelectedHourInt = Math.floor(walkInHour);
  const walkInSelectedMin = Math.round(((walkInHour % 1) + 1) % 1 * 60) % 60;

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 xl:col-span-2 rounded-2xl border border-white/[0.08] bg-[#10121B] p-4">
          <div className="px-3 mb-3 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">JOYSTIQ Ops</p>
            {dashboard && (
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                  isOwner
                    ? 'bg-[#00D4FF]/15 text-[#38BDF8] border border-[#00D4FF]/30'
                    : 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                }`}
              >
                {isOwner ? 'Owner' : 'Staff'}
              </span>
            )}
          </div>
          {dashboard && (
            <div className="mb-3 space-y-2">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  dashboard.settings.isCafeOpen
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/20'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Power className="w-3.5 h-3.5 shrink-0" />
                  <span>{dashboard.settings.isCafeOpen ? 'Café ON' : 'Café OFF'}</span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider opacity-90">
                  {dashboard.settings.isCafeOpen ? 'Open' : 'Closed'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  dashboard.settings.freePlayEnabled
                    ? 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
                    : 'border-white/[0.1] bg-white/[0.03] text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>Free Play</span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider">
                  {dashboard.settings.freePlayEnabled
                    ? `${dashboard.settings.freePlayCycleLength}th FREE`
                    : 'OFF'}
                </span>
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab('timings')}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#00D4FF]/25 bg-[#00D4FF]/[0.07] px-3 py-2 text-xs font-medium text-sky-200 hover:bg-[#00D4FF]/15 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Clock className="w-3.5 h-3.5 shrink-0 text-[#38BDF8]" />
                    <span className="truncate">{dashboard.settings.operatingHoursLabel}</span>
                  </span>
                </button>
              )}
            </div>
          )}
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#00D4FF]/15 text-[#38BDF8]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-4 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="lg:col-span-9 xl:col-span-10 space-y-6">
          {/* Top Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
            <div>
              <p className="text-xs text-slate-400">
                Admin / {navItems.find((n) => n.id === activeTab)?.label}
              </p>
              <h1 className="mt-1 text-2xl font-bold text-white">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#10121B] px-3 py-1.5">
                <Calendar className="w-4 h-4 text-[#38BDF8]" />
                <input
                  type="date"
                  value={focusDate}
                  onChange={(e) => setFocusDate(e.target.value)}
                  className="bg-transparent text-xs font-mono text-white tabular-nums focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void loadDashboard()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#10121B] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('bookings');
                  setShowWalkIn(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00D4FF] px-3.5 py-2 text-xs font-semibold text-[#06111A] hover:bg-[#38E2FF] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Walk-In</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {errorMsg}
            </div>
          )}

          {feedbackMsg && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && dashboard && (
            <div className="space-y-6">
              {/* Cafe ON / OFF Live Status Control */}
              <div
                className={`rounded-2xl border p-5 sm:p-6 transition-colors ${
                  !dashboard.settings.isCafeOpen || !cafeOpenDraft
                    ? 'border-rose-500/40 bg-gradient-to-br from-rose-500/[0.12] via-[#13111E] to-[#11131C]'
                    : 'border-emerald-400/25 bg-[#11131C]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${
                        !dashboard.settings.isCafeOpen
                          ? 'border-rose-400/40 bg-rose-500/20 text-rose-300'
                          : !cafeOpenDraft
                            ? 'border-amber-400/40 bg-amber-500/20 text-amber-300'
                            : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      <Power className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-white">Café Open / Closed Control</h2>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider ${
                            !dashboard.settings.isCafeOpen
                              ? 'bg-rose-500/25 text-rose-200 border border-rose-400/35'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                          }`}
                        >
                          {dashboard.settings.isCafeOpen ? 'Live: ON (Open)' : 'Live: OFF (Closed)'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {dashboard.settings.isCafeOpen
                          ? 'Toggle OFF to temporarily close JOYSTIQ, pause online bookings, and display a closure reason on the website.'
                          : 'Online bookings are currently paused. Flip the switch back ON anytime to reopen immediately.'}
                      </p>
                    </div>
                  </div>

                  {/* Tactile ON / OFF Switch */}
                  <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                    <span
                      className={`font-mono text-xs font-bold uppercase ${
                        !cafeOpenDraft ? 'text-rose-300' : 'text-slate-500'
                      }`}
                    >
                      OFF
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cafeOpenDraft}
                      aria-label={cafeOpenDraft ? 'Turn cafe OFF (Close cafe)' : 'Turn cafe ON (Open cafe)'}
                      disabled={savingCafeStatus}
                      onClick={() => void handleToggleCafeSwitch()}
                      className={`relative inline-flex h-8 w-16 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60 ${
                        cafeOpenDraft
                          ? 'border-emerald-300/60 bg-emerald-500'
                          : 'border-rose-400/60 bg-rose-600/80'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-white shadow-md transition-transform ${
                          cafeOpenDraft ? 'translate-x-9' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <span
                      className={`font-mono text-xs font-bold uppercase ${
                        cafeOpenDraft ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      ON
                    </span>
                  </div>
                </div>

                {/* Closure Reason Form (Visible when switched OFF or already live CLOSED) */}
                {(!cafeOpenDraft || !dashboard.settings.isCafeOpen) && (
                  <form
                    onSubmit={handleSaveCafeClosed}
                    className="mt-5 pt-5 border-t border-white/[0.1] space-y-3.5"
                  >
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-rose-200 mb-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
                        <span>Reason for Closing / Reopening Note (Shown to Customers) *</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={closureReasonDraft}
                        onChange={(e) => setClosureReasonDraft(e.target.value)}
                        placeholder="e.g. Closed today for a private tournament — reopening tomorrow at 9:00 AM"
                        className="w-full rounded-xl border border-rose-400/35 bg-[#090A12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                      />
                    </div>

                    {/* Quick 1-Tap Preset Reasons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-slate-400">Quick reasons:</span>
                      {[
                        `Closed for today — reopening tomorrow at ${formatHourLabel(dashboard.settings.openHour)}`,
                        'Private tournament in progress',
                        'Power / console maintenance — back shortly',
                        'Closed today for holiday',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setClosureReasonDraft(preset)}
                          className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 hover:border-rose-400/40 hover:text-white transition-colors cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="submit"
                        disabled={savingCafeStatus}
                        className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-400 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>
                          {savingCafeStatus
                            ? 'Saving...'
                            : dashboard.settings.isCafeOpen
                              ? 'Confirm & Close Café'
                              : 'Update Closure Notice'}
                        </span>
                      </button>

                      {dashboard.settings.isCafeOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setCafeOpenDraft(true);
                            setClosureReasonDraft(dashboard.settings.closureReason || '');
                            setErrorMsg(null);
                          }}
                          className="rounded-xl border border-white/[0.12] px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                        >
                          Cancel (Keep Open)
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              {/* Free Play Button & Milestone Cycle Control */}
              <div
                className={`rounded-2xl border p-5 sm:p-6 transition-colors ${
                  dashboard.settings.freePlayEnabled
                    ? 'border-amber-400/30 bg-gradient-to-br from-amber-500/[0.08] via-[#131422] to-[#11131C]'
                    : 'border-white/[0.09] bg-[#11131C]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${
                        dashboard.settings.freePlayEnabled
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                          : 'border-white/[0.12] bg-white/[0.04] text-slate-400'
                      }`}
                    >
                      <Crown className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-white">
                          Free Play Button &amp; Loyalty Control
                        </h2>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider ${
                            dashboard.settings.freePlayEnabled
                              ? 'bg-amber-400/20 text-amber-200 border border-amber-400/35'
                              : 'bg-white/[0.06] text-slate-400 border border-white/[0.1]'
                          }`}
                        >
                          {dashboard.settings.freePlayEnabled
                            ? `Live: Every ${dashboard.settings.freePlayCycleLength}th Play FREE`
                            : 'Live: OFF (Hidden)'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {dashboard.settings.freePlayEnabled
                          ? `The floating "Want FREE Play?" button is active on the website. Customers play ${
                              dashboard.settings.freePlayCycleLength - 1
                            } sessions and get their ${
                              dashboard.settings.freePlayCycleLength
                            }th session ₹0 FREE (repeating).`
                          : 'Free Play buttons, milestone popups, and automatic ₹0 loyalty discounts are currently hidden from visitors.'}
                      </p>
                    </div>
                  </div>

                  {/* Master ON / OFF Switch (Owner editable; Employee read-only) */}
                  {isOwner ? (
                    <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                      <span
                        className={`font-mono text-xs font-bold uppercase ${
                          !dashboard.settings.freePlayEnabled ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        OFF
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={dashboard.settings.freePlayEnabled}
                        aria-label={
                          dashboard.settings.freePlayEnabled
                            ? 'Turn Free Play OFF'
                            : 'Turn Free Play ON'
                        }
                        disabled={savingFreePlay}
                        onClick={() => void handleToggleFreePlay()}
                        className={`relative inline-flex h-8 w-16 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60 ${
                          dashboard.settings.freePlayEnabled
                            ? 'border-amber-300/70 bg-gradient-to-r from-amber-400 to-orange-400'
                            : 'border-white/20 bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-6 w-6 rounded-full bg-white shadow-md transition-transform ${
                            dashboard.settings.freePlayEnabled ? 'translate-x-9' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <span
                        className={`font-mono text-xs font-bold uppercase ${
                          dashboard.settings.freePlayEnabled ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        ON
                      </span>
                    </div>
                  ) : (
                    <span className="self-start sm:self-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-slate-400 shrink-0">
                      Managed by Owner
                    </span>
                  )}
                </div>

                {/* 5-Play vs 10-Play Mode Selector */}
                <div className="mt-5 pt-5 border-t border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-200">
                      Choose Free Play Cycle Mode
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {isOwner
                        ? 'Switch anytime — updates the dancing button, popup guide, and ₹0 checkout instantly.'
                        : 'Current active reward rule shown below.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {([5, 10] as FreePlayCycleLength[]).map((cycleOption) => {
                      const isSelected =
                        dashboard.settings.freePlayEnabled &&
                        dashboard.settings.freePlayCycleLength === cycleOption;
                      const isSavedCycle = dashboard.settings.freePlayCycleLength === cycleOption;
                      const paidRounds = cycleOption - 1;

                      return (
                        <button
                          key={cycleOption}
                          type="button"
                          disabled={!isOwner || savingFreePlay}
                          onClick={() => void handleSelectFreePlayCycle(cycleOption)}
                          className={`rounded-xl border p-4 text-left transition-all flex items-start justify-between gap-3 ${
                            isOwner ? 'cursor-pointer' : 'cursor-default'
                          } disabled:opacity-70 ${
                            isSelected
                              ? 'border-amber-300 bg-amber-400/15 shadow-[0_0_24px_rgba(251,191,36,0.16)]'
                              : isSavedCycle && !dashboard.settings.freePlayEnabled
                                ? 'border-white/20 bg-white/[0.04]'
                                : 'border-white/[0.08] bg-[#0B0D16] hover:border-amber-400/40'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-white">
                                Every {cycleOption}th Play FREE
                              </span>
                              {isSelected && (
                                <span className="rounded-md bg-amber-300 px-1.5 py-0.5 font-mono text-[10px] font-black uppercase text-[#0B0912]">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-300">
                              Play <strong className="text-white">{paidRounds}</strong> paid sessions
                              → <strong className="text-amber-300">{cycleOption}th session ₹0</strong>
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {cycleOption === 5
                                ? 'Fast repeat loop (5th, 10th, 15th… FREE) — high engagement'
                                : 'Classic loyalty loop (10th, 20th, 30th… FREE) — higher margin'}
                            </p>
                          </div>

                          <div
                            className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                              isSelected
                                ? 'border-amber-300 bg-amber-300 text-[#0B0912]'
                                : 'border-white/25 bg-transparent'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Metrics Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#11131C] p-5">
                  <p className="text-xs text-slate-400">Bookings ({focusDate})</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                    {dashboard.metrics.todayBookingsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#11131C] p-5">
                  <p className="text-xs text-slate-400">Revenue ({focusDate})</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-[#00D4FF] tabular-nums">
                    {formatINR(dashboard.metrics.todayRevenue)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#11131C] p-5">
                  <p className="text-xs text-slate-400">Active Upcoming</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                    {dashboard.metrics.totalActiveBookings}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#11131C] p-5">
                  <p className="text-xs text-slate-400">Collected (Paid)</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-emerald-400 tabular-nums">
                    {formatINR(dashboard.metrics.paidRevenue)}
                  </p>
                </div>
              </div>

              {/* Live Hourly Utilization Grid */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Hourly Equipment Capacity — {focusDate}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {dashboard.equipment
                        .map(
                          (eq) =>
                            `${eq.shortName} (${eq.maxCapacity} ${
                              eq.maxCapacity === 1 ? 'joystick' : 'joysticks'
                            } · ${eq.consolesCount} ${
                              eq.consolesCount === 1 ? 'console' : 'consoles'
                            })`
                        )
                        .join(' · ')}{' '}
                      · {dashboard.settings.operatingHoursLabel}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-slate-400">
                        <th className="py-2.5 pr-4 font-sans font-medium">Station</th>
                        {dashboard.availability.slots.ps5.map((slot) => (
                          <th key={slot.hour} className="py-2.5 px-1.5 text-center font-normal whitespace-nowrap">
                            {formatCompactHourLabel(slot.hour)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {(['ps5', 'ps4'] as EquipmentId[]).map((eqId) => {
                        const eq = dashboard.equipment.find((e) => e.id === eqId);
                        const rowSlots = dashboard.availability.slots[eqId] ?? [];
                        return (
                          <tr key={eqId}>
                            <td className="py-3 pr-4 font-sans font-medium text-white whitespace-nowrap">
                              {eq?.name}
                            </td>
                            {rowSlots.map((slot) => {
                              const occupied = slot.used + slot.blocked;
                              const isFull = slot.available === 0;
                              const isPartial = occupied > 0 && !isFull;
                              return (
                                <td key={slot.hour} className="py-2 px-1 text-center">
                                  <div
                                    title={`${formatHourLabel(slot.hour)}: ${slot.used} booked, ${slot.blocked} blocked, ${slot.available} free`}
                                    className={`rounded-md py-1.5 px-1 border ${
                                      isFull
                                        ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                                        : isPartial
                                          ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                                          : 'border-white/[0.06] bg-[#0B0D14] text-slate-400'
                                    }`}
                                  >
                                    {occupied}/{slot.maxCapacity}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BOOKINGS LEDGER */}
          {activeTab === 'bookings' && dashboard && (
            <div className="space-y-6">
              {showWalkIn && (
                <form
                  onSubmit={handleCreateWalkIn}
                  className="rounded-2xl border border-[#00D4FF]/30 bg-[#111420] p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-white">Record Walk-In Booking</h2>
                    <button
                      type="button"
                      onClick={() => setShowWalkIn(false)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Equipment</label>
                      <select
                        value={walkInEquip}
                        onChange={(e) => {
                          const next = e.target.value as EquipmentId;
                          setWalkInEquip(next);
                          const cap = dashboard.equipment.find((eq) => eq.id === next)?.maxCapacity ?? 1;
                          if (walkInPlayers > cap) setWalkInPlayers(cap);
                        }}
                        className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                      >
                        {dashboard.equipment.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.name} (max {eq.maxCapacity} {eq.maxCapacity === 1 ? 'joystick' : 'joysticks'})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Date</label>
                      <input
                        type="date"
                        value={walkInDate}
                        onChange={(e) => setWalkInDate(e.target.value)}
                        className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Start Time ({formatHourLabel(walkInHour)})
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Walk-in start hour"
                          value={walkInSelectedHourInt}
                          onChange={(e) => {
                            const h = Number(e.target.value);
                            setWalkInHour(Math.round((h + walkInSelectedMin / 60) * 4) / 4);
                          }}
                          className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2.5 py-2 text-sm text-white font-mono"
                        >
                          {walkInHourChoices.map((h) => {
                            const period = h >= 12 ? 'PM' : 'AM';
                            const h12 = h % 12 === 0 ? 12 : h % 12;
                            return (
                              <option key={h} value={h}>
                                {h12} {period}
                              </option>
                            );
                          })}
                        </select>
                        <select
                          aria-label="Walk-in start minute"
                          value={walkInSelectedMin}
                          onChange={(e) => {
                            const m = Number(e.target.value);
                            setWalkInHour(Math.round((walkInSelectedHourInt + m / 60) * 4) / 4);
                          }}
                          className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2.5 py-2 text-sm text-white font-mono"
                        >
                          {[0, 15, 30, 45].map((m) => (
                            <option key={m} value={m}>
                              :{String(m).padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Duration &amp; Players</label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={walkInDuration}
                          onChange={(e) => setWalkInDuration(Number(e.target.value))}
                          className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2.5 py-2 text-sm text-white"
                        >
                          {[1, 2, 3, 4, 5, 6].map((d) => (
                            <option key={d} value={d}>
                              {d} hr{d > 1 ? 's' : ''}
                            </option>
                          ))}
                        </select>
                        <select
                          value={walkInPlayers}
                          onChange={(e) => setWalkInPlayers(Number(e.target.value))}
                          className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2.5 py-2 text-sm text-white"
                        >
                          {Array.from({ length: maxWalkInCapacity }, (_, i) => i + 1).map((p) => (
                            <option key={p} value={p}>
                              {p}P
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Customer Name *</label>
                      <input
                        type="text"
                        required
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder="Player name"
                        className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Mobile (Optional)</label>
                      <input
                        type="tel"
                        value={walkInPhone}
                        onChange={(e) => setWalkInPhone(e.target.value)}
                        placeholder="10-digit number"
                        className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Payment</label>
                      <select
                        value={walkInPayment}
                        onChange={(e) => setWalkInPayment(e.target.value as PaymentStatus)}
                        className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                      >
                        <option value="paid">Paid</option>
                        <option value="pay_at_venue">Pay at Venue</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        type="submit"
                        className="w-full rounded-lg bg-[#00D4FF] px-4 py-2 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] cursor-pointer"
                      >
                        Save Walk-In
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Filters */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#11131C] border border-white/[0.08]">
                  {['all', 'confirmed', 'checked_in', 'completed', 'cancelled'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-[#00D4FF] text-[#06111A]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2.5">
                  <select
                    value={equipFilter}
                    onChange={(e) => setEquipFilter(e.target.value)}
                    className="rounded-lg border border-white/[0.1] bg-[#11131C] px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="all">All Equipment</option>
                    <option value="ps5">PlayStation 5</option>
                    <option value="ps4">PlayStation 4</option>
                  </select>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search ref, name, phone..."
                      className="rounded-lg border border-white/[0.1] bg-[#11131C] pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] overflow-hidden">
                {filteredBookings.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="text-sm text-slate-300 font-medium">No bookings match your filters</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Customer online reservations and walk-in sessions appear here in real time.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-slate-400">
                          <th className="py-3 px-4 font-medium">Ref &amp; Customer</th>
                          <th className="py-3 px-4 font-medium">Station</th>
                          <th className="py-3 px-4 font-medium">Schedule</th>
                          <th className="py-3 px-4 font-medium text-right">Amount</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium">Payment</th>
                          {isOwner && <th className="py-3 px-4 font-medium text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-white/[0.02]">
                            <td className="py-3.5 px-4">
                              <p className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                                {b.id}
                              </p>
                              <p className="mt-0.5 font-medium text-white">{b.customerName}</p>
                              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {b.customerPhone}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-medium text-white uppercase">{b.equipmentId}</p>
                              <p className="text-slate-400 tabular-nums">
                                {b.playersCount} {b.playersCount === 1 ? 'Player' : 'Players'} ·{' '}
                                {b.durationHours}h
                              </p>
                              {b.dealTitle && (
                                <p className="text-[11px] text-emerald-400">{b.dealTitle}</p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-mono whitespace-nowrap tabular-nums">
                              <p className="text-white">{b.bookingDate}</p>
                              <p className="text-slate-400">
                                {formatHourRange(b.startHour, b.durationHours)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono whitespace-nowrap tabular-nums">
                              <p className="font-semibold text-white">
                                {formatINR(b.finalAmount)}
                              </p>
                              {b.savingsAmount > 0 && (
                                <p className="text-[11px] text-emerald-400">
                                  -{formatINR(b.savingsAmount)}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <select
                                value={b.status}
                                onChange={(e) =>
                                  void handleStatusChange(b.id, e.target.value as BookingStatus)
                                }
                                className="rounded-md border border-white/[0.12] bg-[#0B0D14] px-2 py-1 text-xs text-white capitalize"
                              >
                                <option value="confirmed">Confirmed</option>
                                <option value="checked_in">Checked In</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <select
                                value={b.paymentStatus}
                                onChange={(e) =>
                                  void handlePaymentChange(b.id, e.target.value as PaymentStatus)
                                }
                                className="rounded-md border border-white/[0.12] bg-[#0B0D14] px-2 py-1 text-xs text-white"
                              >
                                <option value="pay_at_venue">Pay at Venue</option>
                                <option value="paid">Paid</option>
                                <option value="refunded">Refunded</option>
                              </select>
                            </td>
                            {isOwner && (
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteBooking(b.id)}
                                  title="Delete booking record"
                                  className="inline-flex items-center justify-center rounded-md border border-white/[0.08] p-1.5 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SLOT BLOCKS */}
          {activeTab === 'blocks' && dashboard && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateBlock}
                className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#11131C] p-6 space-y-4"
              >
                <h2 className="text-base font-semibold text-white">Hold / Block Capacity</h2>
                <p className="text-xs text-slate-400">
                  Temporarily remove consoles or controllers from live online booking for
                  maintenance or private events.
                </p>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Equipment</label>
                  <select
                    value={blockEquip}
                    onChange={(e) => {
                      const next = e.target.value as EquipmentId;
                      setBlockEquip(next);
                      const cap = dashboard.equipment.find((eq) => eq.id === next)?.maxCapacity ?? 1;
                      if (blockUnits > cap) setBlockUnits(cap);
                    }}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                  >
                    {dashboard.equipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} (max {eq.maxCapacity} {eq.maxCapacity === 1 ? 'joystick' : 'joysticks'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Date</label>
                  <input
                    type="date"
                    value={blockDate}
                    onChange={(e) => setBlockDate(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">From</label>
                    <select
                      value={blockStart}
                      onChange={(e) => {
                        const nextStart = Number(e.target.value);
                        setBlockStart(nextStart);
                        if (blockEnd <= nextStart) {
                          setBlockEnd(Math.min(dashboard.settings.closeHour, nextStart + 1));
                        }
                      }}
                      className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono"
                    >
                      {openHalfHoursList.map((h) => (
                        <option key={h} value={h}>
                          {formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">To</label>
                    <select
                      value={blockEnd}
                      onChange={(e) => setBlockEnd(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono"
                    >
                      {generateHalfHourSteps(
                        Math.min(dashboard.settings.closeHour, blockStart + 0.5),
                        dashboard.settings.closeHour,
                        true
                      ).map((h) => (
                        <option key={h} value={h}>
                          {h === 24 ? '12:00 AM' : formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Controllers / Units Blocked (1–{maxBlockCapacity})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={maxBlockCapacity}
                    value={blockUnits}
                    onChange={(e) => setBlockUnits(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Reason</label>
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#00D4FF] px-4 py-2.5 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] cursor-pointer"
                >
                  Apply Capacity Block
                </button>
              </form>

              <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#11131C] p-6">
                <h2 className="text-base font-semibold text-white mb-4">Active Capacity Blocks</h2>
                {dashboard.blocks.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No maintenance or tournament blocks currently scheduled.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {dashboard.blocks.map((bl) => (
                      <div
                        key={bl.id}
                        className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0B0D14] px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium text-white uppercase">
                            {bl.equipmentId} · {bl.unitsBlocked} unit{bl.unitsBlocked > 1 ? 's' : ''} blocked
                          </p>
                          <p className="text-xs font-mono text-slate-400 tabular-nums mt-0.5">
                            {bl.blockDate} · {formatHourLabel(bl.startHour)} –{' '}
                            {formatHourLabel(bl.endHour)}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5">{bl.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBlock(bl.id)}
                          className="rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: RATES, JOYSTICKS & GROUP DEALS (Owner-only) */}
          {activeTab === 'pricing' && dashboard && isOwner && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {dashboard.equipment.map((eq: EquipmentConfig) => {
                  const draft = pricingDrafts[eq.id];
                  const isSaving = savingEquipmentId === eq.id;
                  return (
                    <div
                      key={eq.id}
                      className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-5 sm:p-6 space-y-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-semibold text-white">{eq.name}</h3>
                            <span className="rounded-md bg-[#00D4FF]/15 border border-[#00D4FF]/30 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#38BDF8]">
                              {eq.shortName}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1">{eq.capacityLabel}</p>
                        </div>
                        <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
                          <span className="text-[#38BDF8] font-semibold">
                            {draft.maxCapacity} {draft.maxCapacity === 1 ? 'Joystick' : 'Joysticks'}
                          </span>
                          <span className="block text-[11px] text-slate-400">
                            {draft.consolesCount} {draft.consolesCount === 1 ? 'Console' : 'Consoles'}
                          </span>
                        </div>
                      </div>

                      {/* Joysticks & Consoles Add / Remove Controls */}
                      <div className="rounded-xl border border-white/[0.08] bg-[#0B0D16] p-4 space-y-3.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                          <Gamepad2 className="w-4 h-4 text-[#38BDF8]" />
                          <span>Joysticks &amp; Consoles Capacity</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Joysticks / Controllers Stepper */}
                          <div className="rounded-xl border border-white/[0.08] bg-[#111422] p-3">
                            <p className="text-[11px] font-medium text-slate-300">
                              No. of Joysticks (Controllers)
                            </p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Max simultaneous players per slot
                            </p>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                aria-label={`Remove one ${eq.shortName} joystick`}
                                disabled={draft.maxCapacity <= 1}
                                onClick={() =>
                                  setPricingDrafts((prev) => ({
                                    ...prev,
                                    [eq.id]: {
                                      ...prev[eq.id],
                                      maxCapacity: Math.max(1, prev[eq.id].maxCapacity - 1),
                                    },
                                  }))
                                }
                                className="h-9 w-9 rounded-lg border border-white/[0.12] bg-[#090A12] text-white flex items-center justify-center hover:border-rose-400/50 hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <Minus className="w-4 h-4" />
                              </button>

                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={draft.maxCapacity}
                                onChange={(e) => {
                                  const val = Math.max(1, Math.min(20, Math.floor(Number(e.target.value) || 1)));
                                  setPricingDrafts((prev) => ({
                                    ...prev,
                                    [eq.id]: { ...prev[eq.id], maxCapacity: val },
                                  }));
                                }}
                                className="w-16 rounded-lg border border-white/[0.1] bg-[#090A12] py-1.5 text-center font-mono text-base font-bold text-[#38BDF8] tabular-nums focus:border-[#00D4FF] focus:outline-none"
                              />

                              <button
                                type="button"
                                aria-label={`Add one ${eq.shortName} joystick`}
                                disabled={draft.maxCapacity >= 20}
                                onClick={() =>
                                  setPricingDrafts((prev) => ({
                                    ...prev,
                                    [eq.id]: {
                                      ...prev[eq.id],
                                      maxCapacity: Math.min(20, prev[eq.id].maxCapacity + 1),
                                    },
                                  }))
                                }
                                className="h-9 w-9 rounded-lg border border-white/[0.12] bg-[#090A12] text-white flex items-center justify-center hover:border-emerald-400/50 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Consoles Stepper */}
                          <div className="rounded-xl border border-white/[0.08] bg-[#111422] p-3">
                            <p className="text-[11px] font-medium text-slate-300">
                              No. of {eq.shortName} Consoles
                            </p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Displayed on lounge &amp; booking cards
                            </p>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                aria-label={`Remove one ${eq.shortName} console`}
                                disabled={draft.consolesCount <= 1}
                                onClick={() =>
                                  setPricingDrafts((prev) => ({
                                    ...prev,
                                    [eq.id]: {
                                      ...prev[eq.id],
                                      consolesCount: Math.max(1, prev[eq.id].consolesCount - 1),
                                    },
                                  }))
                                }
                                className="h-9 w-9 rounded-lg border border-white/[0.12] bg-[#090A12] text-white flex items-center justify-center hover:border-rose-400/50 hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <Minus className="w-4 h-4" />
                              </button>

                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={draft.consolesCount}
                                onChange={(e) => {
                                  const val = Math.max(1, Math.min(20, Math.floor(Number(e.target.value) || 1)));
                                  setPricingDrafts((prev) => ({
                                    ...prev,
                                    [eq.id]: { ...prev[eq.id], consolesCount: val },
                                  }));
                                }}
                                className="w-16 rounded-lg border border-white/[0.1] bg-[#090A12] py-1.5 text-center font-mono text-base font-bold text-white tabular-nums focus:border-[#00D4FF] focus:outline-none"
                              />

                              <button
                                type="button"
                                aria-label={`Add one ${eq.shortName} console`}
                                disabled={draft.consolesCount >= 20}
                                onClick={() =>
                                  setPricingDrafts((prev) => ({
                                    ...prev,
                                    [eq.id]: {
                                      ...prev[eq.id],
                                      consolesCount: Math.min(20, prev[eq.id].consolesCount + 1),
                                    },
                                  }))
                                }
                                className="h-9 w-9 rounded-lg border border-white/[0.12] bg-[#090A12] text-white flex items-center justify-center hover:border-emerald-400/50 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Hourly & Multi-Hour Prices */}
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                          <Tag className="w-3.5 h-3.5 text-[#38BDF8]" />
                          <span>Per-Player Session Rates (₹)</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div>
                            <label className="block text-slate-400 mb-1">1 hr Regular (₹)</label>
                            <input
                              type="number"
                              min={10}
                              value={draft.hourlyRate}
                              onChange={(e) =>
                                setPricingDrafts((prev) => ({
                                  ...prev,
                                  [eq.id]: { ...prev[eq.id], hourlyRate: Number(e.target.value) },
                                }))
                              }
                              className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#00D4FF] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">2 hr Offer (₹)</label>
                            <input
                              type="number"
                              min={10}
                              value={draft.offer2h}
                              onChange={(e) =>
                                setPricingDrafts((prev) => ({
                                  ...prev,
                                  [eq.id]: { ...prev[eq.id], offer2h: Number(e.target.value) },
                                }))
                              }
                              className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#00D4FF] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">3 hr Offer (₹)</label>
                            <input
                              type="number"
                              min={10}
                              value={draft.offer3h}
                              onChange={(e) =>
                                setPricingDrafts((prev) => ({
                                  ...prev,
                                  [eq.id]: { ...prev[eq.id], offer3h: Number(e.target.value) },
                                }))
                              }
                              className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#00D4FF] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">4 hr Offer (₹)</label>
                            <input
                              type="number"
                              min={10}
                              value={draft.offer4h}
                              onChange={(e) =>
                                setPricingDrafts((prev) => ({
                                  ...prev,
                                  [eq.id]: { ...prev[eq.id], offer4h: Number(e.target.value) },
                                }))
                              }
                              className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#00D4FF] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-400 mb-1">
                          Sessions Over 4 Hours Rule
                        </label>
                        <select
                          value={draft.extendedRule}
                          onChange={(e) =>
                            setPricingDrafts((prev) => ({
                              ...prev,
                              [eq.id]: {
                                ...prev[eq.id],
                                extendedRule: e.target.value as ExtendedPricingRule,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-xs text-white"
                        >
                          <option value="regular_hourly">Standard hourly rate × total hours</option>
                          <option value="four_hour_plus_regular">
                            4-hr offer + regular hourly per extra hr
                          </option>
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSavePricing(eq.id)}
                        className="w-full rounded-xl bg-[#00D4FF] px-4 py-2.5 text-xs font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isSaving
                          ? `Saving ${eq.shortName}...`
                          : `Save ${eq.shortName} Prices & Joysticks`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Group Deals Section Manager */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-6 space-y-6">
                <form
                  onSubmit={handleSaveDealsTitle}
                  className="flex flex-col sm:flex-row sm:items-end gap-3 pb-5 border-b border-white/[0.08]"
                >
                  <div className="flex-1">
                    <label className="block text-xs text-slate-400 mb-1">
                      Group Deals Section Title
                    </label>
                    <input
                      type="text"
                      value={dealsSectionTitle}
                      onChange={(e) => setDealsSectionTitle(e.target.value)}
                      className="w-full rounded-lg border border-white/[0.12] bg-[#090A0F] px-3.5 py-2 text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg border border-white/[0.14] bg-white/[0.06] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                  >
                    Update Heading
                  </button>
                </form>

                <div className="space-y-3">
                  {dashboard.groupDeals.map((deal) => {
                    const draftDealPrice = dealPriceDrafts[deal.id] ?? deal.dealPrice;
                    const priceDirty = draftDealPrice !== deal.dealPrice;
                    return (
                      <div
                        key={deal.id}
                        className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0B0D14] px-4 py-3.5 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-white">{deal.title}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {deal.equipmentId.toUpperCase()} · {deal.playersCount}P · {deal.durationHours}h ·{' '}
                            <span className="line-through text-slate-500 font-mono">
                              {formatINR(deal.regularPrice)}
                            </span>{' '}
                            <span className="font-mono text-[#00D4FF] font-semibold">
                              {formatINR(deal.dealPrice)}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#090A12] px-2.5 py-1">
                            <span className="text-[11px] text-slate-400">Deal ₹</span>
                            <input
                              type="number"
                              min={0}
                              value={draftDealPrice}
                              onChange={(e) =>
                                setDealPriceDrafts((prev) => ({
                                  ...prev,
                                  [deal.id]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-16 bg-transparent font-mono text-xs font-semibold text-white tabular-nums focus:outline-none"
                            />
                            {priceDirty && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminToggleDeal(deal.id, { dealPrice: draftDealPrice });
                                  onConfigUpdated();
                                  await loadDashboard();
                                  showToast(`Updated price for "${deal.title}".`);
                                }}
                                className="rounded bg-[#00D4FF] px-2 py-0.5 text-[10px] font-bold text-[#06111A] hover:bg-[#38E2FF] cursor-pointer"
                              >
                                Save
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              await adminToggleDeal(deal.id, { active: !deal.active });
                              onConfigUpdated();
                              await loadDashboard();
                            }}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                              deal.active
                                ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                                : 'border-white/[0.1] bg-white/[0.03] text-slate-400'
                            }`}
                          >
                            {deal.active ? 'Visible' : 'Hidden'}
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              await adminDeleteDeal(deal.id);
                              onConfigUpdated();
                              await loadDashboard();
                            }}
                            className="rounded-lg border border-white/[0.1] p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                            aria-label="Delete group deal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleCreateDeal}
                  className="pt-5 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Deal title"
                    value={newDealTitle}
                    onChange={(e) => setNewDealTitle(e.target.value)}
                    className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                  />
                  <input
                    type="text"
                    placeholder="Short subtitle"
                    value={newDealSubtitle}
                    onChange={(e) => setNewDealSubtitle(e.target.value)}
                    className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-3 py-2 text-sm text-white"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newDealEquip}
                      onChange={(e) => {
                        const nextEq = e.target.value as EquipmentId;
                        setNewDealEquip(nextEq);
                        const cap = dashboard.equipment.find((eq) => eq.id === nextEq)?.maxCapacity ?? 2;
                        if (newDealPlayers > cap) setNewDealPlayers(cap);
                      }}
                      className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2 py-2 text-xs text-white"
                    >
                      <option value="ps5">PS5</option>
                      <option value="ps4">PS4</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={maxNewDealCapacity}
                      value={newDealPlayers}
                      onChange={(e) => setNewDealPlayers(Number(e.target.value))}
                      title={`Players (max ${maxNewDealCapacity})`}
                      className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2 py-2 text-xs text-white font-mono"
                    />
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, dashboard.settings.closeHour - dashboard.settings.openHour)}
                      value={newDealHours}
                      onChange={(e) => setNewDealHours(Number(e.target.value))}
                      title="Hours"
                      className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2 py-2 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      placeholder="Reg ₹"
                      value={newDealRegular}
                      onChange={(e) => setNewDealRegular(Number(e.target.value))}
                      className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2 py-2 text-xs text-white font-mono"
                    />
                    <input
                      type="number"
                      placeholder="Deal ₹"
                      value={newDealPrice}
                      onChange={(e) => setNewDealPrice(Number(e.target.value))}
                      className="rounded-lg border border-white/[0.12] bg-[#090A0F] px-2 py-2 text-xs text-white font-mono"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#00D4FF] px-3 py-2 text-xs font-semibold text-[#06111A] hover:bg-[#38E2FF] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 5: TIMINGS & DAILY TIME SLOTS (Owner-only) */}
          {activeTab === 'timings' && dashboard && isOwner && (
            <form onSubmit={handleSaveTimings} className="space-y-6">
              {/* Operating Hours Card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 text-[#38BDF8] flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-white">
                        Café Operating Timings
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Set daily opening and closing hours. Updates the booking page, footer, and
                        live hourly floor schedule immediately.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3 py-1.5 font-mono text-xs font-semibold text-[#38BDF8] tabular-nums">
                    {formatHourLabel(openHourDraft)} – {formatHourLabel(closeHourDraft)} (
                    {Math.max(0, closeHourDraft - openHourDraft)} hrs)
                  </span>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400">Quick timings:</span>
                  {[
                    { label: '9 AM – 10 PM', open: 9, close: 22 },
                    { label: '9 AM – 9 PM', open: 9, close: 21 },
                    { label: '9:30 AM – 10 PM', open: 9.5, close: 22 },
                    { label: '10 AM – 10 PM', open: 10, close: 22 },
                    { label: '9 AM – 11 PM', open: 9, close: 23 },
                  ].map((preset) => {
                    const active = openHourDraft === preset.open && closeHourDraft === preset.close;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleApplyTimingPreset(preset.open, preset.close)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#38BDF8]'
                            : 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Opening Time</label>
                    <select
                      value={openHourDraft}
                      onChange={(e) => {
                        const nextOpen = Number(e.target.value);
                        const nextClose =
                          closeHourDraft <= nextOpen ? Math.min(24, nextOpen + 1) : closeHourDraft;
                        setOpenHourDraft(nextOpen);
                        setCloseHourDraft(nextClose);
                        setOperatingHoursLabelDraft(
                          `${formatHourLabel(nextOpen)} to ${formatHourLabel(nextClose)}`
                        );
                        setDisabledHoursDraft((prev) =>
                          prev.filter((h) => h >= nextOpen && h < nextClose)
                        );
                      }}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#090A12] px-3.5 py-2.5 text-sm text-white font-mono focus:border-[#00D4FF] focus:outline-none"
                    >
                      {generateHalfHourSteps(0, 23.5, true).map((h) => (
                        <option key={h} value={h}>
                          {formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Closing Time</label>
                    <select
                      value={closeHourDraft}
                      onChange={(e) => {
                        const nextClose = Number(e.target.value);
                        setCloseHourDraft(nextClose);
                        setOperatingHoursLabelDraft(
                          `${formatHourLabel(openHourDraft)} to ${formatHourLabel(nextClose)}`
                        );
                        setDisabledHoursDraft((prev) =>
                          prev.filter((h) => h >= openHourDraft && h < nextClose)
                        );
                      }}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#090A12] px-3.5 py-2.5 text-sm text-white font-mono focus:border-[#00D4FF] focus:outline-none"
                    >
                      {generateHalfHourSteps(Math.min(24, openHourDraft + 0.5), 24, true).map((h) => (
                        <option key={h} value={h}>
                          {h === 24 ? '12:00 AM (Midnight)' : formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">
                      Display Timings Label
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={operatingHoursLabelDraft}
                      onChange={(e) => setOperatingHoursLabelDraft(e.target.value)}
                      placeholder="e.g. 9:30 AM to 9:30 PM"
                      className="w-full rounded-xl border border-white/[0.12] bg-[#090A12] px-3.5 py-2.5 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Daily Time Slots Manager */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-5 sm:p-6 space-y-5">
                {(() => {
                  const rangeHours: number[] = [];
                  for (
                    let h = openHourDraft;
                    h < closeHourDraft - 1e-9;
                    h = Math.round((h + 1) * 2) / 2
                  ) {
                    rangeHours.push(h);
                  }
                  const activeCount = rangeHours.filter((h) => !disabledHoursDraft.includes(h)).length;
                  const disabledCount = rangeHours.length - activeCount;

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-base font-semibold text-white">
                            Daily Bookable Time Windows
                          </h2>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Tap any window to turn it <strong className="text-rose-300">OFF</strong>{' '}
                            (e.g., lunch break or cleaning hour) or{' '}
                            <strong className="text-emerald-300">OPEN</strong>. Customers can book
                            both sharp (:00) and odd (:15, :30, :45) timings in open windows.
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-lg border border-white/[0.1] bg-[#0B0D14] px-3 py-1.5 font-mono text-xs text-slate-300 tabular-nums">
                            <span className="text-emerald-400 font-semibold">{activeCount}</span> /{' '}
                            {rangeHours.length} active
                          </span>
                          {disabledCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setDisabledHoursDraft([])}
                              className="rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] cursor-pointer"
                            >
                              Enable All
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                        {rangeHours.map((h) => {
                          const isDisabled = disabledHoursDraft.includes(h);
                          const windowEnd = Math.min(closeHourDraft, h + 1);
                          return (
                            <button
                              key={h}
                              type="button"
                              onClick={() => handleToggleTimeSlotHour(h)}
                              className={`rounded-xl border px-3 py-3 text-left transition-all cursor-pointer ${
                                isDisabled
                                  ? 'border-rose-500/35 bg-rose-500/[0.09] text-slate-400 hover:border-rose-400/60'
                                  : 'border-emerald-400/30 bg-[#0B0E18] text-white hover:border-[#00D4FF]/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-xs font-bold tabular-nums">
                                  {formatHourLabel(h)}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                    isDisabled
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                  }`}
                                >
                                  {isDisabled ? 'OFF' : 'OPEN'}
                                </span>
                              </div>
                              <p className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
                                to {windowEnd === 24 ? '12:00 AM' : formatHourLabel(windowEnd)}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}

                <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingTimings}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00D4FF] px-5 py-2.5 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingTimings ? 'Saving Timings...' : 'Save Timings & Time Slots'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenHourDraft(dashboard.settings.openHour);
                      setCloseHourDraft(dashboard.settings.closeHour);
                      setOperatingHoursLabelDraft(dashboard.settings.operatingHoursLabel);
                      setDisabledHoursDraft(dashboard.settings.disabledHours ?? []);
                      setErrorMsg(null);
                    }}
                    className="rounded-xl border border-white/[0.12] px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                  >
                    Reset Unsaved Changes
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 5: OFFICIAL BRAND LOGO (Owner-only) */}
          {activeTab === 'brand' && dashboard && isOwner && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-6 sm:p-8 max-w-2xl">
              <h2 className="text-lg font-semibold text-white">Official JOYSTIQ Logo</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Upload your official transparent-background JOYSTIQ PNG or WebP logo. Once uploaded,
                it immediately replaces the header and footer mark across the entire website while
                preserving its exact original proportions and colors.
              </p>

              <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#090A0F] p-8 flex flex-col items-center justify-center gap-4">
                <JoystiqLogo
                  hasCustomLogo={dashboard.settings.hasCustomLogo}
                  logoVersion={dashboard.settings.logoVersion}
                  customLogoDataUrl={dashboard.settings.customLogoDataUrl}
                  size="xl"
                />
                <p className="text-xs text-slate-500">
                  {dashboard.settings.hasCustomLogo
                    ? 'Custom uploaded logo override active'
                    : 'Official transparent JOYSTIQ logo active'}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg bg-[#00D4FF] px-5 py-2.5 text-sm font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{logoUploading ? 'Uploading...' : 'Upload Transparent PNG / WebP'}</span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    onChange={handleLogoFileChange}
                    disabled={logoUploading}
                    className="sr-only"
                  />
                </label>

                {dashboard.settings.hasCustomLogo && (
                  <button
                    type="button"
                    onClick={() => void handleResetLogo()}
                    className="rounded-lg border border-white/[0.12] px-4 py-2.5 text-sm text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
                  >
                    Remove Uploaded Logo
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: STAFF ACCESS & SECURITY */}
          {activeTab === 'security' && (
            <div className="space-y-6 max-w-3xl">
              {isOwner && dashboard && (
                <>
                  {/* PRIMARY: Employee ID & Password Accounts */}
                  <div className="rounded-2xl border border-[#00D4FF]/25 bg-[#11131C] p-6 sm:p-8 space-y-5">
                    <div className="flex items-center gap-2.5">
                      <KeyRound className="w-5 h-5 text-[#38BDF8]" />
                      <h2 className="text-lg font-semibold text-white">
                        Create Employee Login (ID &amp; Password)
                      </h2>
                    </div>

                    <p className="text-sm text-slate-400 leading-relaxed">
                      Create an employee Login ID and password so your staff can enter the Admin
                      Dashboard directly without needing Gmail. Employees can manage{' '}
                      <strong className="text-slate-200">
                        Floor Overview, Café ON/OFF, Bookings &amp; Walk-Ins, and Slot Blocks
                      </strong>
                      , while Rates &amp; Joysticks, Timings &amp; Slots, Group Deals, Brand Logo,
                      Permanent Delete, and Staff Access stay Owner-only.
                    </p>

                    <form onSubmit={handleCreateStaffUser} className="space-y-3.5 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">
                            Employee Name *
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={60}
                            placeholder="e.g. Rahul"
                            value={newUserFullName}
                            onChange={(e) => setNewUserFullName(e.target.value)}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-slate-400 mb-1">
                            Login ID (username or email) *
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={120}
                            placeholder="e.g. rahul01 or desk1"
                            value={newUserLoginId}
                            onChange={(e) => setNewUserLoginId(e.target.value)}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-7">
                          <label className="block text-xs text-slate-400 mb-1">
                            Password (min 8 characters) *
                          </label>
                          <div className="relative">
                            <input
                              type={showNewUserPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              maxLength={72}
                              placeholder="Set employee password"
                              value={newUserPassword}
                              onChange={(e) => setNewUserPassword(e.target.value)}
                              className="w-full rounded-xl border border-white/[0.12] bg-[#090A0F] pl-3.5 pr-10 py-2.5 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewUserPassword((v) => !v)}
                              aria-label={showNewUserPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                            >
                              {showNewUserPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setNewUserPassword(generateStrongStaffPassword());
                            setShowNewUserPassword(true);
                          }}
                          className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                          <span>Auto</span>
                        </button>

                        <button
                          type="submit"
                          disabled={savingStaffUser}
                          className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2.5 text-xs font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          <span>{savingStaffUser ? 'Creating...' : 'Create Login'}</span>
                        </button>
                      </div>
                    </form>

                    {/* One-time credentials card after creating a new user */}
                    {createdCreds && (
                      <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/[0.08] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                            <Check className="w-4 h-4" />
                            <span>
                              Employee Login Created for {createdCreds.name} — Save or Share Now
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCreatedCreds(null)}
                            className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg border border-white/[0.08] bg-[#090A12] p-3 font-mono text-xs">
                          <div>
                            <span className="text-[10px] font-sans text-slate-400 block">
                              Login ID
                            </span>
                            <span className="text-white font-semibold">{createdCreds.loginId}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-sans text-slate-400 block">
                              Password (shown once)
                            </span>
                            <span className="text-emerald-300 font-semibold">
                              {createdCreds.password}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] text-slate-400">
                            For security, passwords are stored securely in Firebase Authentication
                            and cannot be viewed again after dismissing.
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleCopyCreatedCreds()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer shrink-0"
                          >
                            {copiedCreds ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Credentials</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Active & Disabled ID/Password Staff List */}
                    <div className="pt-2 space-y-2.5">
                      <p className="text-xs font-medium text-slate-400">
                        Employee ID &amp; Password Accounts ({dashboard.staffUsers.length})
                      </p>
                      {dashboard.staffUsers.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#090A0F]/60 px-4 py-4 text-xs text-slate-400">
                          No employee ID &amp; password logins created yet. Use the form above to
                          create your first staff account.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dashboard.staffUsers.map((staff) => (
                            <div
                              key={staff.uid}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090A0F] px-4 py-3"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-semibold text-white truncate">
                                    {staff.name}
                                  </p>
                                  <span
                                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                      staff.active
                                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                                        : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                                    }`}
                                  >
                                    {staff.active ? 'Active' : 'Disabled'}
                                  </span>
                                </div>
                                <p className="mt-0.5 font-mono text-xs text-slate-400 truncate">
                                  Login ID: <span className="text-slate-200">{staff.loginId}</span>
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={savingStaffUser}
                                  onClick={() =>
                                    void handleToggleStaffUser(
                                      staff.uid,
                                      !staff.active,
                                      staff.loginId
                                    )
                                  }
                                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                    staff.active
                                      ? 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                                      : 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                                  }`}
                                >
                                  {staff.active ? 'Disable' : 'Enable'}
                                </button>

                                <button
                                  type="button"
                                  disabled={savingStaffUser}
                                  onClick={() =>
                                    void handleDeleteStaffUser(staff.uid, staff.loginId)
                                  }
                                  aria-label={`Remove ${staff.loginId}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* SECONDARY: Optional Google Email Staff Allowlist */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-6 sm:p-8 space-y-5">
                    <div className="flex items-center gap-2.5">
                      <Users className="w-5 h-5 text-slate-300" />
                      <h2 className="text-base font-semibold text-white">
                        Employee Google Mail Logins (Optional)
                      </h2>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      Prefer letting an employee sign in with their own Gmail? Add their Google
                      email below.
                    </p>

                    <form
                      onSubmit={handleAddStaff}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1"
                    >
                      <input
                        type="text"
                        maxLength={60}
                        placeholder="Employee Name (e.g. Kiran)"
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        className="sm:col-span-4 rounded-xl border border-white/[0.12] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                      />
                      <input
                        type="email"
                        required
                        maxLength={120}
                        placeholder="employee@gmail.com *"
                        value={newStaffEmail}
                        onChange={(e) => setNewStaffEmail(e.target.value)}
                        className="sm:col-span-5 rounded-xl border border-white/[0.12] bg-[#090A0F] px-3.5 py-2.5 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingStaff}
                        className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.12] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                        <span>{savingStaff ? 'Adding...' : 'Add Gmail'}</span>
                      </button>
                    </form>

                    {dashboard.staffMembers.length > 0 && (
                      <div className="pt-1 space-y-2">
                        {dashboard.staffMembers.map((member) => (
                          <div
                            key={member.email}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090A0F] px-4 py-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-white truncate">
                                  {member.name}
                                </p>
                                <span className="rounded-md bg-amber-400/15 border border-amber-400/30 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                                  Google Mail
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono text-xs text-slate-400 truncate">
                                {member.email}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={savingStaff}
                              onClick={() => void handleRemoveStaff(member.email)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Revoke</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="rounded-2xl border border-white/[0.08] bg-[#11131C] p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-lg font-semibold text-white">Account &amp; Security</h2>
                </div>

                <p className="text-sm text-slate-400 leading-relaxed">
                  Dashboard access is protected by Firebase Authentication (Owner Google Mail +
                  Employee ID &amp; Password credentials) and role-based Firestore security rules.
                </p>

                <div className="rounded-xl border border-white/[0.08] bg-[#090A0F] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Signed-in Account</span>
                    <span className="font-mono text-white">
                      {dashboard?.currentStaffProfile
                        ? `${dashboard.currentStaffProfile.name} (${dashboard.currentStaffProfile.loginId})`
                        : formatSignedInIdentity(adminUser.email)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Role</span>
                    <span
                      className={`font-mono font-semibold uppercase ${
                        isOwner ? 'text-[#38BDF8]' : 'text-amber-300'
                      }`}
                    >
                      {isOwner ? 'Owner (Full Access)' : 'Employee (Desk Access)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Primary Owner</span>
                    <span className="font-mono text-[#38BDF8]">{PRIMARY_ADMIN_EMAIL}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-400">Cloud Storage</span>
                    <span className="text-emerald-400 font-medium">Firebase Firestore Connected</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
