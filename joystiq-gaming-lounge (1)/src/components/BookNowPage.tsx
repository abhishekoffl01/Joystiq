import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  createCustomerBooking,
  fetchAvailability,
  fetchLoyaltyStatus,
  lookupCustomerBooking,
} from '../lib/api';
import { readRememberedCustomer } from '../lib/firestoreStore';
import {
  getMilestoneForRound,
  getPaidRoundsForCycle,
} from '../shared/loyalty';
import {
  calculateSessionPrice,
  evaluateTimeWindowCapacity,
  formatHourLabel,
  formatHourRange,
  formatINR,
} from '../shared/types';
import type {
  AvailabilityResponse,
  BookingLoyaltySummary,
  BookingRecord,
  CafeSettings,
  EquipmentConfig,
  EquipmentId,
  GroupDeal,
} from '../shared/types';
import { JoystiqLogo } from './JoystiqLogo';
import { LogoLoader } from './LogoLoader';
import { PopperBlast } from './PopperBlast';

export interface BookNowPrefill {
  equipmentId: EquipmentId;
  durationHours?: number;
  playersCount?: number;
  dealId?: string | null;
  gameNote?: string;
  customerPhone?: string;
}

interface BookNowPageProps {
  settings: CafeSettings;
  equipment: EquipmentConfig[];
  groupDeals: GroupDeal[];
  prefill: BookNowPrefill | null;
  realtimeVersion: number;
  onClearPrefill: () => void;
  onBackHome: () => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function getMaxDateString(): string {
  const future = new Date();
  future.setDate(future.getDate() + 14);
  const offset = future.getTimezoneOffset() * 60000;
  return new Date(future.getTime() - offset).toISOString().slice(0, 10);
}

export function BookNowPage({
  settings,
  equipment,
  groupDeals,
  prefill,
  realtimeVersion,
  onClearPrefill,
  onBackHome,
}: BookNowPageProps) {
  const [equipmentId, setEquipmentId] = useState<EquipmentId>(prefill?.equipmentId ?? 'ps5');
  const [bookingDate, setBookingDate] = useState<string>(getTodayDateString());
  const [durationHours, setDurationHours] = useState<number>(prefill?.durationHours ?? 2);
  const [playersCount, setPlayersCount] = useState<number>(prefill?.playersCount ?? 1);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(prefill?.dealId ?? null);
  const [startHour, setStartHour] = useState<number | null>(null);
  const [slotFilter, setSlotFilter] = useState<'all' | 'sharp' | 'half'>('all');
  const [manualHour, setManualHour] = useState<number>(() => Math.floor(settings.openHour));
  const [manualMinute, setManualMinute] = useState<number>(() =>
    Math.round((settings.openHour % 1) * 60)
  );
  const [manualTouched, setManualTouched] = useState<boolean>(false);

  const remembered = useMemo(() => readRememberedCustomer(), []);
  const [customerName, setCustomerName] = useState(remembered.name);
  const [customerPhone, setCustomerPhone] = useState(
    prefill?.customerPhone ?? remembered.phone
  );
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState(prefill?.gameNote ?? '');
  const [loyaltyFreeUnlocked, setLoyaltyFreeUnlocked] = useState(false);

  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [confirmedLoyalty, setConfirmedLoyalty] = useState<BookingLoyaltySummary | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Booking lookup
  const [lookupRef, setLookupRef] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<BookingRecord | null>(null);

  useEffect(() => {
    if (prefill) {
      const targetEq = equipment.find((e) => e.id === prefill.equipmentId);
      const maxCap = targetEq?.maxCapacity ?? 1;
      setEquipmentId(prefill.equipmentId);
      setDurationHours(prefill.durationHours ?? 2);
      setPlayersCount(Math.min(prefill.playersCount ?? 1, maxCap));
      setSelectedDealId(prefill.dealId ?? null);
      if (prefill.gameNote) setNotes(prefill.gameNote);
      if (prefill.customerPhone) setCustomerPhone(prefill.customerPhone);
      setStartHour(null);
      setConfirmedBooking(null);
      setConfirmedLoyalty(null);
      onClearPrefill();
    }
  }, [prefill, equipment, onClearPrefill]);

  const activeEquipment = useMemo(
    () => equipment.find((e) => e.id === equipmentId) ?? equipment[0],
    [equipment, equipmentId]
  );

  const activeDeal = useMemo(
    () => (selectedDealId ? groupDeals.find((d) => d.id === selectedDealId) ?? null : null),
    [groupDeals, selectedDealId]
  );

  const loadAvailability = useCallback(async () => {
    setLoadingSlots(true);
    setSlotError(null);
    try {
      const data = await fetchAvailability(bookingDate);
      setAvailability(data);
    } catch (err) {
      setSlotError(err instanceof Error ? err.message : 'Unable to load slot availability.');
    } finally {
      setLoadingSlots(false);
    }
  }, [bookingDate]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability, realtimeVersion]);

  const manualHourOptions = useMemo(() => {
    const first = Math.floor(settings.openHour);
    const last = Math.max(first, Math.ceil(settings.closeHour) - 1);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  }, [settings.openHour, settings.closeHour]);

  useEffect(() => {
    if (!manualHourOptions.includes(manualHour) && manualHourOptions.length > 0) {
      setManualHour(manualHourOptions[0]);
      setManualMinute(Math.round((settings.openHour % 1) * 60));
    }
  }, [manualHourOptions, manualHour, settings.openHour]);

  const manualCandidateHour = useMemo(
    () => Math.round((manualHour + manualMinute / 60) * 4) / 4,
    [manualHour, manualMinute]
  );

  const manualEvaluation = useMemo(() => {
    if (!availability || !activeEquipment) return null;
    return evaluateTimeWindowCapacity({
      equipmentId: activeEquipment.id,
      maxCapacity: activeEquipment.maxCapacity,
      startHour: manualCandidateHour,
      durationHours,
      playersCount,
      openHour: settings.openHour,
      closeHour: settings.closeHour,
      disabledHours: settings.disabledHours,
      allocations: availability.allocations,
      blocks: availability.blocks,
    });
  }, [
    availability,
    activeEquipment,
    manualCandidateHour,
    durationHours,
    playersCount,
    settings.openHour,
    settings.closeHour,
    settings.disabledHours,
  ]);

  const slotChecks = useMemo(() => {
    if (!availability || !activeEquipment) return [];
    const eqSlots = availability.slots[activeEquipment.id] ?? [];

    return eqSlots.map((slot) => {
      const evaluation = evaluateTimeWindowCapacity({
        equipmentId: activeEquipment.id,
        maxCapacity: activeEquipment.maxCapacity,
        startHour: slot.hour,
        durationHours,
        playersCount,
        openHour: settings.openHour,
        closeHour: settings.closeHour,
        disabledHours: settings.disabledHours,
        allocations: availability.allocations,
        blocks: availability.blocks,
      });

      return {
        ...slot,
        exceedsClosing: evaluation.exceedsClosing,
        crossesClosedSlot: evaluation.crossesClosedSlot,
        minFreeAcrossSpan: evaluation.minFreeAcrossSpan,
        hasBlock: evaluation.hasBlock,
        canBook: evaluation.canBook,
      };
    });
  }, [
    availability,
    activeEquipment,
    durationHours,
    playersCount,
    settings.openHour,
    settings.closeHour,
    settings.disabledHours,
  ]);

  const filteredSlotChecks = useMemo(() => {
    if (slotFilter === 'sharp') {
      return slotChecks.filter((s) => Math.abs((s.hour % 1 + 1) % 1) < 1e-6);
    }
    if (slotFilter === 'half') {
      return slotChecks.filter((s) => Math.abs(((s.hour % 1) + 1) % 1 - 0.5) < 1e-6);
    }
    return slotChecks;
  }, [slotChecks, slotFilter]);

  useEffect(() => {
    if (activeEquipment && playersCount > activeEquipment.maxCapacity) {
      setPlayersCount(activeEquipment.maxCapacity);
    }
  }, [activeEquipment, playersCount]);

  useEffect(() => {
    if (startHour === null || !availability || !activeEquipment) return;
    const check = evaluateTimeWindowCapacity({
      equipmentId: activeEquipment.id,
      maxCapacity: activeEquipment.maxCapacity,
      startHour,
      durationHours,
      playersCount,
      openHour: settings.openHour,
      closeHour: settings.closeHour,
      disabledHours: settings.disabledHours,
      allocations: availability.allocations,
      blocks: availability.blocks,
    });
    if (!check.canBook) {
      setStartHour(null);
    }
  }, [
    availability,
    activeEquipment,
    startHour,
    durationHours,
    playersCount,
    settings.openHour,
    settings.closeHour,
    settings.disabledHours,
  ]);

  const handleManualTimePick = (nextHour: number, nextMinute: number) => {
    setManualHour(nextHour);
    setManualMinute(nextMinute);
    setManualTouched(true);
    setSubmitError(null);
    const candidate = Math.round((nextHour + nextMinute / 60) * 4) / 4;
    if (!availability || !activeEquipment) {
      setStartHour(null);
      return;
    }
    const check = evaluateTimeWindowCapacity({
      equipmentId: activeEquipment.id,
      maxCapacity: activeEquipment.maxCapacity,
      startHour: candidate,
      durationHours,
      playersCount,
      openHour: settings.openHour,
      closeHour: settings.closeHour,
      disabledHours: settings.disabledHours,
      allocations: availability.allocations,
      blocks: availability.blocks,
    });
    setStartHour(check.canBook ? candidate : null);
  };

  useEffect(() => {
    if (!settings.freePlayEnabled) {
      setLoyaltyFreeUnlocked(false);
      return;
    }
    const digits = customerPhone.replace(/\D/g, '').slice(-10);
    if (digits.length < 10) {
      setLoyaltyFreeUnlocked(false);
      return;
    }
    let cancelled = false;
    fetchLoyaltyStatus(digits, {
      cycleLength: settings.freePlayCycleLength,
      freePlayEnabled: settings.freePlayEnabled,
    })
      .then((res) => {
        if (!cancelled) setLoyaltyFreeUnlocked(res.freeBookingUnlocked);
      })
      .catch(() => {
        if (!cancelled) setLoyaltyFreeUnlocked(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customerPhone, realtimeVersion, settings.freePlayEnabled, settings.freePlayCycleLength]);

  const pricing = useMemo(() => {
    if (!activeEquipment) return null;
    const base = activeDeal
      ? {
          regularTotal: activeDeal.regularPrice,
          finalTotal: activeDeal.dealPrice,
          savings: Math.max(0, activeDeal.regularPrice - activeDeal.dealPrice),
          hasDiscount: activeDeal.regularPrice > activeDeal.dealPrice,
          isExtendedDuration: false,
          extendedRuleLabel: `Group Deal applied: ${activeDeal.title}`,
        }
      : calculateSessionPrice(activeEquipment, durationHours, playersCount);

    if (settings.freePlayEnabled && loyaltyFreeUnlocked) {
      return {
        ...base,
        finalTotal: 0,
        savings: base.regularTotal,
        hasDiscount: true,
        extendedRuleLabel: `${settings.freePlayCycleLength}th Booking FREE — Loyalty Reward automatically applied!`,
      };
    }

    return base;
  }, [
    activeEquipment,
    activeDeal,
    durationHours,
    playersCount,
    loyaltyFreeUnlocked,
    settings.freePlayEnabled,
    settings.freePlayCycleLength,
  ]);

  const handleSelectEquipment = (id: EquipmentId) => {
    setSelectedDealId(null);
    setEquipmentId(id);
    const eq = equipment.find((e) => e.id === id);
    if (eq && playersCount > eq.maxCapacity) {
      setPlayersCount(eq.maxCapacity);
    }
    setStartHour(null);
    setSubmitError(null);
  };

  const handleSelectDeal = (deal: GroupDeal) => {
    setEquipmentId(deal.equipmentId);
    setDurationHours(deal.durationHours);
    setPlayersCount(deal.playersCount);
    setSelectedDealId(deal.id);
    setStartHour(null);
    setSubmitError(null);
    document.getElementById('booking-form-top')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!settings.isCafeOpen) {
      setSubmitError(
        settings.closureReason.trim()
          ? `JOYSTIQ is currently closed: ${settings.closureReason.trim()}`
          : 'JOYSTIQ is currently closed and not accepting online bookings right now.'
      );
      return;
    }

    if (startHour === null) {
      setSubmitError('Please pick an available start time slot.');
      return;
    }
    if (customerName.trim().length < 2) {
      setSubmitError('Please enter your name.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 10) {
      setSubmitError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const { booking, loyalty } = await createCustomerBooking({
        equipmentId,
        bookingDate,
        startHour,
        durationHours,
        playersCount,
        dealId: selectedDealId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setConfirmedBooking(booking);
      setConfirmedLoyalty(loyalty);
      setLoyaltyFreeUnlocked(loyalty.freeBookingUnlocked);
      setStartHour(null);
      await loadAvailability();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to confirm booking.');
      await loadAvailability();
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const { booking } = await lookupCustomerBooking(lookupRef.trim(), lookupPhone.trim());
      setLookupResult(booking);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Booking lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCopyRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-0 lg:px-5 pt-0 lg:pt-4 pb-24 lg:pb-10">
      <div className="rounded-none lg:rounded-[24px] border-0 lg:border lg:border-white/[0.08] bg-[#0D0E19]/95 lg:shadow-[0_30px_90px_rgba(0,0,0,0.65)] lg:overflow-hidden">
        {/* Sticky Top bar */}
        <div className="sticky top-0 z-40 flex items-center justify-between gap-3 px-4 sm:px-8 py-2.5 sm:py-4 border-b border-white/[0.08] bg-[#0B0C16]/92 backdrop-blur-xl">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-3 sm:px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white hover:border-[#00D4FF]/50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Lounge</span>
              <span className="sm:hidden">Back</span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="cursor-pointer shrink-0"
              aria-label="JOYSTIQ Home"
            >
              <JoystiqLogo
                hasCustomLogo={settings.hasCustomLogo}
                logoVersion={settings.logoVersion}
                customLogoDataUrl={settings.customLogoDataUrl}
                size="sm"
              />
            </button>
          </div>

          <p
            className={`hidden sm:block text-xs font-mono tabular-nums whitespace-nowrap ${
              settings.isCafeOpen ? 'text-slate-400' : 'text-rose-300 font-semibold'
            }`}
          >
            {settings.isCafeOpen
              ? `Open Daily · ${settings.operatingHoursLabel}`
              : 'Currently Closed · Online Bookings Paused'}
          </p>
        </div>

        <div className="px-3.5 py-5 sm:p-8 space-y-6 sm:space-y-10">
          {/* Header */}
          <div id="booking-form-top" className="flex flex-col md:flex-row md:items-end justify-between gap-4 scroll-mt-20">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold tracking-wider text-[#38BDF8] mb-1.5">
                PRICING, PACKAGES &amp; LIVE SLOTS
              </p>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
                Book Your JOYSTIQ Session
              </h1>
              <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-400">
                Choose your setup, unlock discounted multi-hour rates automatically, and lock your
                time slot in real time.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadAvailability()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#131425] px-3.5 py-2.5 sm:py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer self-start md:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSlots ? 'animate-spin' : ''}`} />
              <span>Sync Live Availability</span>
            </button>
          </div>

          {/* Café Closed Notice Banner */}
          {!settings.isCafeOpen && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/45 bg-gradient-to-r from-rose-500/[0.16] via-[#1B1222] to-rose-500/[0.08] p-5 flex items-start gap-3.5"
            >
              <div className="h-10 w-10 rounded-xl border border-rose-400/40 bg-rose-500/20 flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="w-5 h-5 text-rose-300" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-rose-200">
                  JOYSTIQ is Currently Closed — Online Bookings Paused
                </h2>
                <p className="text-sm text-white leading-relaxed">
                  {settings.closureReason.trim() ||
                    'We are temporarily closed right now. Please check back once we reopen.'}
                </p>
                <p className="text-xs text-slate-400">
                  You can still browse rates, group deals, and check any existing bookings below.
                </p>
              </div>
            </div>
          )}

          {/* Celebratory Popper Blast on Booking Confirmed */}
          <PopperBlast triggerKey={confirmedBooking?.id ?? null} intensity="grand" />

          {/* Confirmed Receipt */}
          {confirmedBooking && (
            <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-500/[0.1] via-[#0D111D] to-[#00D4FF]/[0.06] p-6 space-y-5 shadow-[0_20px_60px_rgba(16,185,129,0.12)]">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="rounded-2xl border border-emerald-400/30 bg-[#090B15]/90 p-2 shadow-[0_0_28px_rgba(0,212,255,0.22)] shrink-0">
                    <JoystiqLogo
                      hasCustomLogo={settings.hasCustomLogo}
                      logoVersion={settings.logoVersion}
                      customLogoDataUrl={settings.customLogoDataUrl}
                      size="md"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>Booking Confirmed — Pay at Venue</span>
                    </div>
                    <h2 className="mt-1.5 text-xl font-bold text-white">
                      Your seat is locked at JOYSTIQ
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">
                      Share your reference ID at the desk upon arrival.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.1] bg-[#090912] px-4 py-3 shrink-0">
                  <p className="text-[11px] text-slate-400">Booking Reference</p>
                  <div className="mt-1 flex items-center gap-2.5">
                    <span className="font-mono text-lg font-bold text-[#00D4FF] tabular-nums">
                      {confirmedBooking.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyRef(confirmedBooking.id)}
                      aria-label="Copy reference ID"
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  {copiedRef && <p className="text-[11px] text-emerald-400 mt-0.5">Copied</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-white/[0.08] text-sm">
                <div>
                  <p className="text-xs text-slate-400">Equipment</p>
                  <p className="mt-1 font-semibold text-white">
                    {equipment.find((e) => e.id === confirmedBooking.equipmentId)?.name}
                  </p>
                  <p className="text-xs text-slate-400">
                    {confirmedBooking.playersCount}{' '}
                    {confirmedBooking.playersCount === 1 ? 'Player' : 'Players'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Schedule</p>
                  <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                    {confirmedBooking.bookingDate}
                  </p>
                  <p className="text-xs font-mono text-slate-300 tabular-nums">
                    {formatHourRange(confirmedBooking.startHour, confirmedBooking.durationHours)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Player</p>
                  <p className="mt-1 font-semibold text-white">{confirmedBooking.customerName}</p>
                  <p className="text-xs font-mono text-slate-400 tabular-nums">
                    {confirmedBooking.customerPhone}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Final Amount</p>
                  <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                    {confirmedBooking.savingsAmount > 0 && (
                      <span className="text-xs text-slate-500 line-through">
                        {formatINR(confirmedBooking.regularAmount)}
                      </span>
                    )}
                    <span className="text-lg font-bold text-white">
                      {formatINR(confirmedBooking.finalAmount)}
                    </span>
                  </div>
                  {confirmedBooking.savingsAmount > 0 && (
                    <p className="text-xs text-emerald-400 font-mono tabular-nums">
                      Saved {formatINR(confirmedBooking.savingsAmount)}
                    </p>
                  )}
                </div>
              </div>

              {/* Milestone Progress Banner (Highlighted when Free Play is ON and player has played previously) */}
              {confirmedLoyalty &&
                confirmedLoyalty.freePlayEnabled &&
                confirmedLoyalty.playedPreviously &&
                (() => {
                  const activeCycle = confirmedLoyalty.cycleLength;
                  const paidRounds = getPaidRoundsForCycle(activeCycle);
                  const displayRound = confirmedLoyalty.wasFreeReward
                    ? activeCycle
                    : confirmedLoyalty.progressInCycle;
                  const milestone = getMilestoneForRound(displayRound, activeCycle);
                  const litSlots = confirmedLoyalty.wasFreeReward
                    ? activeCycle
                    : confirmedLoyalty.progressInCycle;
                  const isCelebration =
                    confirmedLoyalty.wasFreeReward || confirmedLoyalty.freeBookingUnlocked;
                  const slotNumbers = Array.from({ length: activeCycle }, (_, idx) => idx + 1);

                  return (
                    <div
                      className={`rounded-xl border p-4 sm:p-5 space-y-3.5 ${
                        isCelebration
                          ? 'border-amber-400/45 bg-gradient-to-br from-amber-500/[0.14] via-[#141226] to-[#E040FB]/[0.08]'
                          : 'border-white/[0.12] bg-[#0B0C18]/90'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          {isCelebration ? (
                            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                          ) : (
                            <Trophy className="w-4 h-4 text-[#38BDF8] shrink-0" />
                          )}
                          <span className={isCelebration ? 'text-amber-300' : 'text-[#38BDF8]'}>
                            {confirmedLoyalty.wasFreeReward
                              ? `${activeCycle}th Booking FREE Claimed · Cycle #${confirmedLoyalty.completedCycles} Complete`
                              : confirmedLoyalty.freeBookingUnlocked
                                ? `${paidRounds}/${paidRounds} Rounds Cleared · Your Next Booking is FREE!`
                                : `Welcome Back · Round ${String(confirmedLoyalty.progressInCycle).padStart(2, '0')} of ${String(paidRounds).padStart(2, '0')}`}
                          </span>
                          <span className="text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-200">{milestone.rank}</span>
                        </div>

                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          Total Sessions:{' '}
                          <strong className="text-white">{confirmedLoyalty.totalBookings}</strong>
                          {confirmedLoyalty.completedCycles > 0 && (
                            <>
                              {' '}· Free Claimed:{' '}
                              <strong className="text-amber-300">
                                {confirmedLoyalty.completedCycles}
                              </strong>
                            </>
                          )}
                        </span>
                      </div>

                      <p className="text-sm sm:text-base font-bold text-white leading-snug">
                        “{milestone.savageMessage}”
                      </p>

                      {/* Dynamic 5-Round or 10-Round Visual Punch Strip */}
                      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                        {slotNumbers.map((slot) => {
                          const isFreeSlot = slot === activeCycle;
                          const isDone = slot <= litSlots;
                          const isReadyNext = isFreeSlot && confirmedLoyalty.freeBookingUnlocked;
                          return (
                            <div
                              key={slot}
                              className={`rounded-lg border px-2 py-2 text-center font-mono text-[11px] font-bold tabular-nums ${
                                isFreeSlot && (isDone || isReadyNext)
                                  ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                                  : isDone
                                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                                    : 'border-white/[0.08] bg-white/[0.03] text-slate-500'
                              }`}
                            >
                              {isFreeSlot
                                ? isDone
                                  ? `${activeCycle}TH ✓`
                                  : isReadyNext
                                    ? 'FREE!'
                                    : `${activeCycle}TH ₹0`
                                : `R${String(slot).padStart(2, '0')}${isDone ? ' ✓' : ''}`}
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-xs text-slate-300">
                        {confirmedLoyalty.wasFreeReward
                          ? `Your cycle has reset automatically — play ${paidRounds} more rounds for your next FREE session.`
                          : confirmedLoyalty.freeBookingUnlocked
                            ? 'Your next booking with this mobile number is automatically ₹0!'
                            : `${confirmedLoyalty.bookingsNeededForFree} more ${
                                confirmedLoyalty.bookingsNeededForFree === 1 ? 'round' : 'rounds'
                              } left with this mobile number to unlock your FREE ${activeCycle}th session.`}
                      </p>
                    </div>
                  );
                })()}

              {confirmedLoyalty &&
                confirmedLoyalty.freePlayEnabled &&
                !confirmedLoyalty.playedPreviously && (() => {
                  const activeCycle = confirmedLoyalty.cycleLength;
                  const paidRounds = getPaidRoundsForCycle(activeCycle);
                  return (
                    <div className="pt-3 border-t border-white/[0.08] flex items-center gap-2 text-xs text-slate-300">
                      <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>
                        Round 1/{paidRounds} logged — book {paidRounds - 1} more times with this
                        mobile number and your {activeCycle}th session is{' '}
                        <strong className="text-amber-300">FREE</strong> (repeats every{' '}
                        {activeCycle} bookings).
                      </span>
                    </div>
                  );
                })()}
            </div>
          )}

          {/* Main Booking Form + Live Summary & Package Rate Card */}
          <form onSubmit={handleSubmitBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-6">
              {activeDeal && (
                <div className="rounded-xl border border-[#E040FB]/40 bg-[#E040FB]/[0.08] px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#E879F9]">Special Group Deal Active</p>
                    <p className="text-sm font-medium text-white mt-0.5">
                      {activeDeal.title} · {activeDeal.playersCount} Players ·{' '}
                      {activeDeal.durationHours} Hours for {formatINR(activeDeal.dealPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDealId(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Standard Rates</span>
                  </button>
                </div>
              )}

              {/* Step 1: Equipment */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#121324] p-4 sm:p-6">
                <h2 className="text-base font-semibold text-white">1. Select Gaming Setup</h2>
                <div className="mt-3.5 sm:mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  {equipment.map((eq) => {
                    const selected = eq.id === equipmentId;
                    return (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => handleSelectEquipment(eq.id)}
                        className={`rounded-xl border p-3.5 sm:p-4 text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-[#00D4FF] bg-[#00D4FF]/10'
                            : 'border-white/[0.08] bg-[#0B0C17] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold text-white">{eq.name}</span>
                          <span className="font-mono text-sm font-semibold text-[#38BDF8] tabular-nums">
                            {formatINR(eq.hourlyRate)}/hr
                          </span>
                        </div>
                        <p className="mt-1 sm:mt-1.5 text-xs text-slate-400">{eq.capacityLabel}</p>
                      </button>
                    );
                  })}
                </div>
                {activeEquipment?.sharedPoolNote && (
                  <p className="mt-3 text-xs text-slate-400">
                    {activeEquipment.shortName} Capacity Note: {activeEquipment.sharedPoolNote}
                  </p>
                )}
              </div>

              {/* Step 2: Date, Players, Duration */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#121324] p-4 sm:p-6 space-y-5">
                <h2 className="text-base font-semibold text-white">2. Date, Players &amp; Duration</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  <div>
                    <label
                      htmlFor="bn-date"
                      className="flex items-center gap-2 text-xs text-slate-400 mb-2"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>Date</span>
                    </label>
                    <input
                      id="bn-date"
                      type="date"
                      value={bookingDate}
                      min={getTodayDateString()}
                      max={getMaxDateString()}
                      onChange={(e) => {
                        setBookingDate(e.target.value);
                        setStartHour(null);
                      }}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#0B0C17] px-3.5 py-2.5 text-base sm:text-sm text-white font-mono tabular-nums focus:border-[#00D4FF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                      <Users className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>Simultaneous Players / Controllers</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {Array.from(
                        { length: activeEquipment?.maxCapacity ?? 1 },
                        (_, i) => i + 1
                      ).map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => {
                            setSelectedDealId(null);
                            setPlayersCount(count);
                            setStartHour(null);
                          }}
                          className={`rounded-xl border px-4 py-2 text-sm font-medium transition-colors cursor-pointer tabular-nums ${
                            playersCount === count
                              ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-white'
                              : 'border-white/[0.1] bg-[#0B0C17] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {`${count} ${count === 1 ? 'Player' : 'Players'}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-2 text-xs text-slate-400 mb-2.5">
                    <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Session Duration (2–4 hr packages automatically discounted)</span>
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {[1, 2, 3, 4, 5, 6].map((hrs) => {
                      const p = activeEquipment
                        ? calculateSessionPrice(activeEquipment, hrs, playersCount)
                        : null;
                      const selected = durationHours === hrs;
                      return (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => {
                            setSelectedDealId(null);
                            setDurationHours(hrs);
                            setStartHour(null);
                          }}
                          className={`rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#E040FB] bg-[#E040FB]/15 text-white'
                              : 'border-white/[0.08] bg-[#0B0C17] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <span className="block text-sm font-semibold tabular-nums">
                            {hrs} {hrs === 1 ? 'hr' : 'hrs'}
                          </span>
                          {p && (
                            <span className="block text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                              {formatINR(p.finalTotal)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Step 3: Live Start Time Picker (Manual Custom Time + :00 & :30 Quick Slots) */}
              <div id="slot-picker" className="rounded-2xl border border-white/[0.08] bg-[#121324] p-4 sm:p-6 scroll-mt-20 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      3. Pick Your Start Time
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      {bookingDate} · Live {durationHours}-hr check · Supports odd timings (9:30, 10:30, 10:15…)
                    </p>
                  </div>
                  <span className="text-[11px] sm:text-xs text-slate-500 font-mono whitespace-nowrap">
                    {settings.operatingHoursLabel}
                  </span>
                </div>

                {/* Manual Start Time Selector */}
                <div className="rounded-xl border border-[#00D4FF]/25 bg-[#0B0D18] p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#00D4FF] shrink-0" />
                      <span className="text-xs sm:text-sm font-semibold text-white">
                        Choose Start Time Manually
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatHourRange(manualCandidateHour, durationHours)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label
                        htmlFor="bn-manual-hour"
                        className="block text-[11px] text-slate-400 mb-1.5"
                      >
                        Hour
                      </label>
                      <select
                        id="bn-manual-hour"
                        value={manualHour}
                        onChange={(e) => handleManualTimePick(Number(e.target.value), manualMinute)}
                        className="w-full rounded-xl border border-white/[0.14] bg-[#121426] px-3 py-2.5 text-sm text-white font-mono tabular-nums focus:border-[#00D4FF] focus:outline-none"
                      >
                        {manualHourOptions.map((h) => {
                          const period = h >= 12 ? 'PM' : 'AM';
                          const h12 = h % 12 === 0 ? 12 : h % 12;
                          return (
                            <option key={h} value={h}>
                              {h12} {period}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="sm:col-span-7">
                      <span className="block text-[11px] text-slate-400 mb-1.5">
                        Minutes (Pick :00, :15, :30, or :45)
                      </span>
                      <div className="grid grid-cols-4 gap-2">
                        {[0, 15, 30, 45].map((min) => {
                          const isMinSelected = manualMinute === min;
                          const candidate = Math.round((manualHour + min / 60) * 4) / 4;
                          const isBookedHere = startHour !== null && Math.abs(startHour - candidate) < 1e-6;
                          return (
                            <button
                              key={min}
                              type="button"
                              onClick={() => handleManualTimePick(manualHour, min)}
                              className={`rounded-xl border py-2.5 font-mono text-xs sm:text-sm font-semibold transition-all cursor-pointer tabular-nums ${
                                isBookedHere
                                  ? 'border-[#00D4FF] bg-[#00D4FF]/20 text-white shadow-[0_0_16px_rgba(0,212,255,0.2)]'
                                  : isMinSelected && manualTouched
                                    ? 'border-[#E040FB]/70 bg-[#E040FB]/15 text-white'
                                    : 'border-white/[0.12] bg-[#121426] text-slate-300 hover:border-[#00D4FF]/50 hover:text-white'
                              }`}
                            >
                              :{String(min).padStart(2, '0')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Live Manual Time Status Bar */}
                  {manualEvaluation && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        startHour !== null && Math.abs(startHour - manualCandidateHour) < 1e-6
                          ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                          : manualEvaluation.canBook
                            ? 'border-white/[0.08] bg-white/[0.03] text-slate-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      <span className="font-mono tabular-nums">
                        {manualEvaluation.beforeOpening
                          ? `Starts before opening (${formatHourLabel(settings.openHour)})`
                          : manualEvaluation.exceedsClosing
                            ? `Ends past closing (${
                                settings.closeHour === 24
                                  ? '12:00 AM'
                                  : formatHourLabel(settings.closeHour)
                              })`
                            : manualEvaluation.crossesClosedSlot
                              ? `${formatHourRange(manualCandidateHour, durationHours)} overlaps a closed slot`
                              : manualEvaluation.canBook
                                ? `${formatHourRange(manualCandidateHour, durationHours)} · ${
                                    manualEvaluation.minFreeAcrossSpan
                                  }/${manualEvaluation.maxCapacity} free`
                                : manualEvaluation.minFreeAcrossSpan === 0
                                  ? `Full during ${formatHourRange(manualCandidateHour, durationHours)}`
                                  : `Only ${manualEvaluation.minFreeAcrossSpan} free during ${formatHourRange(
                                      manualCandidateHour,
                                      durationHours
                                    )}`}
                      </span>

                      {manualEvaluation.canBook &&
                        (startHour === null || Math.abs(startHour - manualCandidateHour) >= 1e-6) && (
                          <button
                            type="button"
                            onClick={() => handleManualTimePick(manualHour, manualMinute)}
                            className="rounded-md bg-[#00D4FF] px-2.5 py-1 text-[11px] font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors cursor-pointer"
                          >
                            Select {formatHourLabel(manualCandidateHour)}
                          </button>
                        )}
                      {startHour !== null && Math.abs(startHour - manualCandidateHour) < 1e-6 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Locked In</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {slotError && (
                  <p className="text-xs text-rose-400">{slotError}</p>
                )}

                {/* Quick-Pick Slots Filter + Grid */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-400">
                      Or quick-pick a slot
                    </span>
                    <div className="inline-flex rounded-lg border border-white/[0.1] bg-[#0B0C17] p-0.5 text-[11px] font-medium">
                      {(
                        [
                          { id: 'all', label: 'All (30m)' },
                          { id: 'sharp', label: ':00 Sharp' },
                          { id: 'half', label: ':30 Odd' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSlotFilter(tab.id)}
                          className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                            slotFilter === tab.id
                              ? 'bg-[#00D4FF]/20 text-[#38BDF8]'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {loadingSlots && !availability ? (
                    <LogoLoader
                      variant="inline"
                      hasCustomLogo={settings.hasCustomLogo}
                      customLogoDataUrl={settings.customLogoDataUrl}
                    />
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-2.5">
                      {filteredSlotChecks.map((slot) => {
                        const isSelected =
                          startHour !== null && Math.abs(startHour - slot.hour) < 1e-6;
                        const closeLabel =
                          settings.closeHour === 24 ? '12:00 AM' : formatHourLabel(settings.closeHour);
                        const label = slot.exceedsClosing
                          ? `Past ${closeLabel}`
                          : slot.crossesClosedSlot
                            ? 'Slot closed'
                            : slot.canBook
                              ? `${slot.minFreeAcrossSpan}/${slot.maxCapacity} free`
                              : slot.minFreeAcrossSpan === 0
                                ? 'Full'
                                : `${slot.minFreeAcrossSpan} left`;
                        return (
                          <button
                            key={slot.hour}
                            type="button"
                            disabled={!slot.canBook}
                            onClick={() => {
                              setStartHour(slot.hour);
                              setManualHour(Math.floor(slot.hour));
                              setManualMinute(Math.round((slot.hour % 1) * 60));
                              setManualTouched(true);
                              setSubmitError(null);
                            }}
                            className={`rounded-xl border px-2.5 sm:px-3.5 py-2.5 text-left transition-colors ${
                              isSelected
                                ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-white cursor-pointer'
                                : slot.canBook
                                  ? 'border-white/[0.08] bg-[#0B0C17] text-slate-200 hover:border-[#00D4FF]/50 cursor-pointer'
                                  : 'border-white/[0.05] bg-[#080911] text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <span className="block font-mono text-xs sm:text-sm font-semibold tabular-nums">
                              {formatHourLabel(slot.hour)}
                            </span>
                            <span
                              className={`block text-[11px] sm:text-xs mt-0.5 tabular-nums truncate ${
                                isSelected
                                  ? 'text-[#38BDF8]'
                                  : slot.canBook
                                    ? 'text-emerald-400'
                                    : 'text-slate-600'
                              }`}
                            >
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Step 4: Player Info */}
              <div id="player-details" className="rounded-2xl border border-white/[0.08] bg-[#121324] p-4 sm:p-6 scroll-mt-20">
                <h2 className="text-base font-semibold text-white">4. Your Details</h2>
                <div className="mt-3.5 sm:mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="Full Name *"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="rounded-xl border border-white/[0.12] bg-[#0B0C17] px-3.5 py-3 sm:py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                  />
                  <input
                    type="tel"
                    required
                    maxLength={15}
                    placeholder="10-Digit Mobile Number *"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="rounded-xl border border-white/[0.12] bg-[#0B0C17] px-3.5 py-3 sm:py-2.5 text-base sm:text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                  />
                  <input
                    type="email"
                    maxLength={120}
                    placeholder="Email (Optional)"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="rounded-xl border border-white/[0.12] bg-[#0B0C17] px-3.5 py-3 sm:py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={240}
                    placeholder="Game Request / Notes (Optional)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="rounded-xl border border-white/[0.12] bg-[#0B0C17] px-3.5 py-3 sm:py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Live Price Summary + Official Multi-Hour Rate Card */}
            <aside id="booking-summary-card" className="lg:col-span-4 space-y-5 sm:space-y-6 lg:sticky lg:top-6 scroll-mt-20">
              <div className="rounded-2xl border border-white/[0.1] bg-[#121324] p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-white">Booking Summary</h2>

                <dl className="mt-4 space-y-2.5 text-sm border-b border-white/[0.08] pb-4">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Equipment</dt>
                    <dd className="font-medium text-white text-right">{activeEquipment?.name}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Capacity</dt>
                    <dd className="font-medium text-white text-right tabular-nums">
                      {`${playersCount} ${playersCount === 1 ? 'Player' : 'Players'}`}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Duration</dt>
                    <dd className="font-medium text-white text-right tabular-nums">
                      {durationHours} {durationHours === 1 ? 'Hour' : 'Hours'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Schedule</dt>
                    <dd className="font-mono text-xs text-white text-right tabular-nums">
                      {bookingDate} ·{' '}
                      {startHour !== null ? formatHourRange(startHour, durationHours) : 'Pick slot'}
                    </dd>
                  </div>
                </dl>

                {pricing && (
                  <div className="py-5 border-b border-white/[0.08]">
                    <p className="text-xs text-slate-400">Total Payable at Venue</p>
                    <div className="mt-2 flex items-baseline gap-3">
                      {pricing.hasDiscount && (
                        <span className="font-mono text-lg text-slate-500 line-through tabular-nums">
                          {formatINR(pricing.regularTotal)}
                        </span>
                      )}
                      <span className="font-mono text-4xl font-bold text-white tabular-nums">
                        {formatINR(pricing.finalTotal)}
                      </span>
                    </div>

                    {pricing.hasDiscount && (
                      <p className="mt-2 text-sm font-semibold text-emerald-400 font-mono tabular-nums">
                        YOU SAVE {formatINR(pricing.savings)}!
                      </p>
                    )}

                    {pricing.extendedRuleLabel && (
                      <p className="mt-2 text-xs text-slate-400">{pricing.extendedRuleLabel}</p>
                    )}
                  </div>
                )}

                {submitError && (
                  <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!settings.isCafeOpen || submitting || startHour === null}
                  className="mt-5 w-full rounded-full bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-5 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(99,102,241,0.35)] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  {!settings.isCafeOpen
                    ? 'Café Currently Closed'
                    : submitting
                      ? 'Confirming Slot...'
                      : 'Confirm Booking'}
                </button>
              </div>

              {/* Official Multi-Hour Rate Card for Selected Equipment */}
              {activeEquipment && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#121324] p-6">
                  <h3 className="text-sm font-semibold text-white">
                    {activeEquipment.name} Package Rates
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Per player / controller</p>

                  <table className="mt-4 w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-slate-400">
                        <th className="py-2 font-sans font-medium">Duration</th>
                        <th className="py-2 text-right font-sans font-medium">Regular</th>
                        <th className="py-2 text-right font-sans font-medium">Offer</th>
                        <th className="py-2 text-right font-sans font-medium">Save</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {[1, 2, 3, 4].map((hrs) => {
                        const row = calculateSessionPrice(activeEquipment, hrs, 1);
                        return (
                          <tr
                            key={hrs}
                            onClick={() => {
                              setSelectedDealId(null);
                              setDurationHours(hrs);
                              setStartHour(null);
                            }}
                            className={`cursor-pointer ${
                              durationHours === hrs && !selectedDealId
                                ? 'bg-[#00D4FF]/10 text-white'
                                : 'hover:bg-white/[0.03] text-slate-300'
                            }`}
                          >
                            <td className="py-2.5 font-sans">
                              {hrs} {hrs === 1 ? 'hr' : 'hrs'}
                            </td>
                            <td className="py-2.5 text-right text-slate-500">
                              {row.hasDiscount ? (
                                <span className="line-through">{formatINR(row.regularTotal)}</span>
                              ) : (
                                formatINR(row.regularTotal)
                              )}
                            </td>
                            <td className="py-2.5 text-right font-semibold text-white">
                              {formatINR(row.finalTotal)}
                            </td>
                            <td className="py-2.5 text-right text-emerald-400">
                              {row.hasDiscount ? `-${formatINR(row.savings)}` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </aside>
          </form>

          {/* Special Group Deals (Exclusively on Book Now page!) */}
          {groupDeals.length > 0 && (
            <section className="pt-8 border-t border-white/[0.08] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#E879F9]" />
                  <h2 className="text-xl font-bold text-white">{settings.groupDealsTitle}</h2>
                </div>
                <p className="text-xs text-slate-400">
                  Click any bundle to apply it directly to your booking above
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {groupDeals.map((deal) => {
                  const savings = Math.max(0, deal.regularPrice - deal.dealPrice);
                  const isSelected = selectedDealId === deal.id;
                  return (
                    <div
                      key={deal.id}
                      className={`rounded-2xl border p-5 flex flex-col justify-between transition-colors ${
                        isSelected
                          ? 'border-[#E040FB] bg-[#E040FB]/10'
                          : 'border-white/[0.08] bg-[#121324] hover:border-white/20'
                      }`}
                    >
                      <div>
                        <p className="text-xs text-[#38BDF8] font-medium uppercase">
                          {deal.equipmentId} · {deal.playersCount} Players · {deal.durationHours} Hours
                        </p>
                        <h3 className="mt-2 text-lg font-semibold text-white">{deal.title}</h3>
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed">{deal.subtitle}</p>

                        <div className="mt-4 flex items-baseline gap-2.5 font-mono tabular-nums">
                          {savings > 0 && (
                            <span className="text-sm text-slate-500 line-through">
                              {formatINR(deal.regularPrice)}
                            </span>
                          )}
                          <span className="text-2xl font-bold text-white">
                            {formatINR(deal.dealPrice)}
                          </span>
                        </div>
                        {savings > 0 && (
                          <p className="mt-1 text-xs font-semibold text-emerald-400 font-mono tabular-nums">
                            YOU SAVE {formatINR(savings)}!
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectDeal(deal)}
                        className="mt-5 w-full rounded-xl border border-white/[0.12] bg-white/[0.05] py-2.5 text-xs font-semibold text-white hover:bg-[#00D4FF] hover:text-[#06111A] hover:border-[#00D4FF] transition-colors cursor-pointer"
                      >
                        {isSelected ? 'Deal Applied' : 'Apply Group Deal'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Check Existing Booking */}
          <section className="pt-8 border-t border-white/[0.08]">
            <h2 className="text-base font-semibold text-white">Check Existing Booking</h2>
            <form onSubmit={handleLookup} className="mt-3 flex flex-col sm:flex-row gap-3 max-w-2xl">
              <input
                type="text"
                placeholder="Reference ID (e.g. JSTQ-261206-A1B2)"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                className="flex-1 rounded-xl border border-white/[0.12] bg-[#121324] px-3.5 py-3 sm:py-2.5 text-base sm:text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500"
              />
              <input
                type="tel"
                placeholder="Mobile Number"
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                className="sm:w-48 rounded-xl border border-white/[0.12] bg-[#121324] px-3.5 py-3 sm:py-2.5 text-base sm:text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.06] px-5 py-3 sm:py-2.5 text-sm font-medium text-white hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>{lookupLoading ? 'Checking...' : 'Lookup'}</span>
              </button>
            </form>

            {lookupError && <p className="mt-2 text-xs text-rose-400">{lookupError}</p>}

            {lookupResult && (
              <div className="mt-4 max-w-2xl rounded-xl border border-white/[0.1] bg-[#121324] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <p className="text-slate-400">Ref</p>
                  <p className="font-mono font-semibold text-[#00D4FF] mt-0.5">{lookupResult.id}</p>
                </div>
                <div>
                  <p className="text-slate-400">Setup</p>
                  <p className="text-white font-medium mt-0.5 uppercase">
                    {lookupResult.equipmentId} · {lookupResult.playersCount}P · {lookupResult.durationHours}h
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Time</p>
                  <p className="font-mono text-white mt-0.5 tabular-nums">{lookupResult.bookingDate}</p>
                  <p className="font-mono text-slate-400 tabular-nums">
                    {formatHourRange(lookupResult.startHour, lookupResult.durationHours)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Total</p>
                  <p className="font-mono font-semibold text-emerald-400 mt-0.5 tabular-nums">
                    {formatINR(lookupResult.finalAmount)}
                  </p>
                  <p className="capitalize text-slate-300">{lookupResult.status.replace('_', ' ')}</p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Sticky Mobile Live Price & Action Bar */}
      {pricing && !confirmedBooking && settings.isCafeOpen && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/[0.12] bg-[#0B0C16]/96 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.55)]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                {pricing.hasDiscount && (
                  <span className="text-xs text-slate-500 line-through">
                    {formatINR(pricing.regularTotal)}
                  </span>
                )}
                <span className="text-xl font-bold text-white">
                  {formatINR(pricing.finalTotal)}
                </span>
              </div>
              <p className="text-[11px] truncate text-slate-400">
                {pricing.hasDiscount ? (
                  <span className="text-emerald-400 font-semibold font-mono">
                    Save {formatINR(pricing.savings)}
                  </span>
                ) : (
                  <span>
                    {activeEquipment?.name} · {durationHours}h
                  </span>
                )}
                {startHour !== null ? ` · ${formatHourLabel(startHour)}` : ' · Pick slot'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const targetId =
                  startHour === null ? 'slot-picker' : 'booking-summary-card';
                document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="rounded-full bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(99,102,241,0.35)] cursor-pointer whitespace-nowrap shrink-0"
            >
              {startHour === null ? 'Pick Time Slot' : 'Review & Confirm'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
