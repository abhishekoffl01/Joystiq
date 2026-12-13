import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Crown,
  Flame,
  Gamepad2,
  Lock,
  Phone,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import { fetchLoyaltyStatus } from '../lib/api';
import {
  getMilestoneForRound,
  getMilestonesForCycle,
  getPaidRoundsForCycle,
  getZeroMilestone,
} from '../shared/loyalty';
import type { RoundMilestone } from '../shared/loyalty';
import { formatHourRange } from '../shared/types';
import type {
  EquipmentConfig,
  FreePlayCycleLength,
  LoyaltyStatusResponse,
} from '../shared/types';
import { JoystiqLogo } from './JoystiqLogo';
import { PopperBlast } from './PopperBlast';

interface LoyaltyPopupModalProps {
  open: boolean;
  equipment: EquipmentConfig[];
  cycleLength: FreePlayCycleLength;
  hasCustomLogo?: boolean;
  logoVersion?: number;
  customLogoDataUrl?: string | null;
  onClose: () => void;
  onBookNow: (customerPhone?: string) => void;
}

const STORAGE_KEY = 'joystiq_loyalty_phone';

export function LoyaltyPopupModal({
  open,
  equipment,
  cycleLength,
  hasCustomLogo = false,
  logoVersion = 0,
  customLogoDataUrl = null,
  onClose,
  onBookNow,
}: LoyaltyPopupModalProps) {
  const [phoneInput, setPhoneInput] = useState('');
  const [status, setStatus] = useState<LoyaltyStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectedRound, setInspectedRound] = useState<number | null>(null);
  const [blastKey, setBlastKey] = useState(0);

  const paidRounds = getPaidRoundsForCycle(cycleLength);
  const milestones = useMemo(() => getMilestonesForCycle(cycleLength), [cycleLength]);

  const runLookup = useCallback(
    async (rawPhone: string) => {
      const digits = rawPhone.replace(/\D/g, '').slice(-10);
      if (digits.length < 10) {
        setError('Enter your 10-digit mobile number to view your milestone streak.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await fetchLoyaltyStatus(digits, { cycleLength, freePlayEnabled: true });
        setStatus(data);
        setInspectedRound(data.freeBookingUnlocked ? cycleLength : data.progressInCycle);
        if (data.freeBookingUnlocked) {
          setBlastKey((k) => k + 1);
        }
        try {
          window.localStorage.setItem(STORAGE_KEY, digits);
        } catch {
          // Ignore storage quota errors
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to check your streak right now.');
      } finally {
        setLoading(false);
      }
    },
    [cycleLength]
  );

  // Load saved phone when modal opens & lock body scroll
  useEffect(() => {
    if (!open) {
      setBlastKey(0);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && saved.replace(/\D/g, '').length === 10) {
        setPhoneInput(saved);
        void runLookup(saved);
      }
    } catch {
      // Ignore storage read errors
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, runLookup]);

  const progressCount = status?.progressInCycle ?? 0;
  const freeUnlocked = status?.freeBookingUnlocked ?? false;
  const progressPercent = Math.min(100, Math.round((progressCount / paidRounds) * 100));

  const activeSpotlight = useMemo<RoundMilestone>(() => {
    const targetRound =
      inspectedRound !== null ? inspectedRound : freeUnlocked ? cycleLength : progressCount;
    if (targetRound <= 0) return getZeroMilestone(cycleLength);
    return getMilestoneForRound(targetRound, cycleLength);
  }, [inspectedRound, freeUnlocked, progressCount, cycleLength]);

  const isPreviewingOtherRound =
    status !== null &&
    inspectedRound !== null &&
    inspectedRound !== (freeUnlocked ? cycleLength : progressCount);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(phoneInput);
  };

  const handleResetNumber = () => {
    setStatus(null);
    setPhoneInput('');
    setError(null);
    setInspectedRound(null);
    setBlastKey(0);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleBookFromModal = () => {
    const cleanDigits = phoneInput.replace(/\D/g, '').slice(-10);
    onClose();
    onBookNow(cleanDigits.length === 10 ? cleanDigits : undefined);
  };

  return (
    <>
      <PopperBlast triggerKey={freeUnlocked ? blastKey : null} intensity="grand" />
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-5 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="loyalty-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="relative w-full sm:max-w-4xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-white/[0.12] bg-[#0D0E1B] shadow-[0_28px_90px_rgba(0,0,0,0.85)] overflow-hidden">
          {/* Sticky Top Header */}
          <header className="flex items-center justify-between gap-4 px-4 sm:px-7 py-4 sm:py-5 border-b border-white/[0.08] bg-[#101223] shrink-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="rounded-2xl bg-gradient-to-br from-[#00D4FF]/15 via-[#131528] to-[#E040FB]/15 border border-white/[0.12] p-1.5 shadow-[0_0_24px_rgba(0,212,255,0.2)] shrink-0">
                <JoystiqLogo
                  hasCustomLogo={hasCustomLogo}
                  logoVersion={logoVersion}
                  customLogoDataUrl={customLogoDataUrl}
                  size="sm"
                />
              </div>
              <div className="min-w-0">
                <h2
                  id="loyalty-modal-title"
                  className="text-base sm:text-xl font-bold text-white tracking-tight truncate"
                >
                  How to Unlock FREE Play at JOYSTIQ
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  Play {paidRounds} sessions · Get your {cycleLength}th session ₹0 FREE · Repeats forever
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close free play details"
              className="h-10 w-10 rounded-xl border border-white/[0.12] bg-white/[0.04] flex items-center justify-center text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-5 sm:py-6 space-y-6">
            {/* Clear 3-Step Free Play Explainer */}
            <section
              aria-label="How Free Play works"
              className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/[0.08] via-[#131528] to-[#0F1020] p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-300 tracking-wide uppercase">
                  <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>How Your Free Play Pass Works</span>
                </h3>
                <span className="text-[11px] text-slate-400">
                  No coupons · Tracked automatically by phone number
                </span>
              </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-[#0B0C17]/80 p-3.5 space-y-1">
                <p className="font-mono text-[11px] font-bold text-[#38BDF8]">STEP 01</p>
                <p className="text-xs sm:text-sm font-semibold text-white">
                  Book {paidRounds} Sessions
                </p>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
                  Book any PS5 or PS4 session using the <strong className="text-slate-200">same 10-digit mobile number</strong>. Every confirmed booking stamps your pass.
                </p>
              </div>

              <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.06] p-3.5 space-y-1">
                <p className="font-mono text-[11px] font-bold text-amber-300">STEP 02</p>
                <p className="text-xs sm:text-sm font-semibold text-white">
                  {cycleLength}th Session is ₹0 FREE
                </p>
                <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                  On your <strong className="text-amber-300">{cycleLength}th visit</strong>, your booking automatically drops to <strong className="text-white">₹0</strong> at checkout — zero extra steps.
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#0B0C17]/80 p-3.5 space-y-1">
                <p className="font-mono text-[11px] font-bold text-[#E879F9]">STEP 03</p>
                <p className="text-xs sm:text-sm font-semibold text-white">
                  Repeats Every {cycleLength} Visits
                </p>
                <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
                  After your free round, your pass resets automatically — so your{' '}
                  <strong className="text-slate-200">
                    {cycleLength === 10 ? '20th, 30th, 40th…' : '10th, 15th, 20th…'}
                  </strong>{' '}
                  bookings are FREE too.
                </p>
              </div>
            </div>
          </section>

          {/* Mobile Number Streak Lookup Bar */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-white/[0.08] bg-[#131528] p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="loyalty-phone-input"
                className="text-xs sm:text-sm font-semibold text-white"
              >
                Track Your Mobile Number
              </label>
              {status && (
                <button
                  type="button"
                  onClick={handleResetNumber}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Check another number</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Phone className="w-4 h-4 text-[#00D4FF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="loyalty-phone-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  placeholder="Enter your 10-digit mobile number"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#090A14] pl-10 pr-4 py-3 sm:py-2.5 text-base sm:text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-6 py-3 sm:py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {loading ? 'Checking...' : status ? 'Refresh Streak' : 'Check My Streak'}
              </button>
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            {status && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-1 tabular-nums">
                <span>
                  Mobile <strong className="font-mono text-slate-200">••••••{status.phoneLast4}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-white">{status.totalBookings}</strong> Total{' '}
                  {status.totalBookings === 1 ? 'Booking' : 'Bookings'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-amber-300">{status.completedCycles}</strong> Free{' '}
                  {status.completedCycles === 1 ? 'Round' : 'Rounds'} Claimed
                </span>
              </div>
            )}
          </form>

          {/* Savage Round Spotlight + Live Progress */}
          <section
            className={`rounded-2xl border p-5 sm:p-6 transition-colors ${
              activeSpotlight.isFreeRound || (freeUnlocked && !isPreviewingOtherRound)
                ? 'border-amber-400/45 bg-gradient-to-br from-amber-500/[0.12] via-[#15152A] to-[#E040FB]/[0.1]'
                : 'border-white/[0.1] bg-gradient-to-br from-[#161830] via-[#121325] to-[#0E0F1D]'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-5">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span
                      className={
                        activeSpotlight.isFreeRound
                          ? 'font-semibold text-amber-300'
                          : 'font-semibold text-[#38BDF8]'
                      }
                    >
                      {activeSpotlight.round === 0
                        ? 'Starting Line'
                        : activeSpotlight.round === cycleLength
                          ? `Round ${String(cycleLength).padStart(2, '0')} — FREE`
                          : `Round ${String(activeSpotlight.round).padStart(2, '0')} of ${String(paidRounds).padStart(2, '0')}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-300 font-medium">{activeSpotlight.rank}</span>
                    {isPreviewingOtherRound && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedRound(
                              freeUnlocked ? cycleLength : status?.progressInCycle ?? 0
                            )
                          }
                          className="text-[#E879F9] hover:underline cursor-pointer"
                        >
                          My round
                        </button>
                      </>
                    )}
                  </div>

                  {/* Compact Mobile Streak Counter */}
                  <span className="sm:hidden font-mono text-base font-bold text-white tabular-nums shrink-0">
                    {freeUnlocked ? (
                      <span className="text-amber-300">
                        {paidRounds}/{paidRounds}
                      </span>
                    ) : (
                      <>
                        {progressCount}
                        <span className="text-xs text-slate-500">/{paidRounds}</span>
                      </>
                    )}
                  </span>
                </div>

                <blockquote className="text-base sm:text-xl font-bold text-white leading-snug tracking-tight">
                  “{activeSpotlight.savageMessage}”
                </blockquote>

                <p className="text-xs sm:text-sm text-slate-300">
                  {status && !isPreviewingOtherRound
                    ? freeUnlocked
                      ? 'Your next booking is ₹0. Claim it now — cycle repeats right after.'
                      : `${status.bookingsNeededForFree} more ${
                          status.bookingsNeededForFree === 1 ? 'round' : 'rounds'
                        } left to unlock Round ${cycleLength} FREE.`
                    : activeSpotlight.pushLine}
                </p>
              </div>

              {/* Desktop Bold Tabular Streak Counter */}
              <div className="hidden sm:block shrink-0 text-right">
                <p className="text-[11px] text-slate-400">Streak</p>
                <p className="font-mono text-4xl font-bold text-white tabular-nums mt-0.5">
                  {freeUnlocked ? (
                    <span className="text-amber-300">
                      {paidRounds}/{paidRounds}
                    </span>
                  ) : (
                    <>
                      {progressCount}
                      <span className="text-lg text-slate-500">/{paidRounds}</span>
                    </>
                  )}
                </p>
                <p
                  className={`text-xs font-medium mt-0.5 ${
                    freeUnlocked ? 'text-amber-300' : 'text-emerald-400'
                  }`}
                >
                  {freeUnlocked
                    ? `${cycleLength}th FREE!`
                    : status
                      ? `${status.bookingsNeededForFree} to go`
                      : 'Tap any round'}
                </p>
              </div>
            </div>

            {/* Smooth Progress Track */}
            <div className="mt-5">
              <div className="h-2.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    freeUnlocked
                      ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-[#E040FB]'
                      : 'bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB]'
                  }`}
                  style={{ width: `${Math.max(progressCount > 0 ? 12 : 0, progressPercent)}%` }}
                />
              </div>
            </div>
          </section>

          {/* Dynamic 5-Round or 10-Round Repeating Interactive Milestone Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm sm:text-base font-semibold text-white">
                The {cycleLength}-Round Repeating Cycle
              </h3>
              <p className="text-xs text-slate-400">
                Tap any round to read its savage milestone message
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
              {milestones.map((item) => {
                const isFreeTile = Boolean(item.isFreeRound);
                const isCleared = !isFreeTile && progressCount >= item.round;
                const isNextUp =
                  (!isFreeTile && !freeUnlocked && item.round === progressCount + 1) ||
                  (isFreeTile && freeUnlocked);
                const isSelected = activeSpotlight.round === item.round;

                let stateLabel = 'Locked';
                if (isFreeTile) {
                  stateLabel = freeUnlocked ? 'FREE READY' : `${cycleLength}th FREE`;
                } else if (isCleared) {
                  stateLabel = 'Cleared';
                } else if (isNextUp) {
                  stateLabel = 'Next Up';
                }

                return (
                  <button
                    key={item.round}
                    type="button"
                    onClick={() => setInspectedRound(item.round)}
                    className={`group rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[112px] ${
                      isFreeTile && cycleLength === 5 ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      isSelected
                        ? isFreeTile
                          ? 'border-amber-300 bg-amber-400/15 shadow-[0_0_24px_rgba(251,191,36,0.2)]'
                          : 'border-[#00D4FF] bg-[#00D4FF]/12'
                        : isFreeTile
                          ? freeUnlocked
                            ? 'border-amber-400/60 bg-amber-400/10 hover:border-amber-300'
                            : 'border-amber-400/30 bg-amber-500/[0.05] hover:border-amber-400/55'
                          : isCleared
                            ? 'border-emerald-400/35 bg-emerald-500/[0.08] hover:border-emerald-400/60'
                            : isNextUp
                              ? 'border-[#E040FB]/45 bg-[#E040FB]/[0.08] hover:border-[#E040FB]/70'
                              : 'border-white/[0.08] bg-[#121324] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isFreeTile
                            ? 'text-amber-300'
                            : isCleared
                              ? 'text-emerald-300'
                              : isNextUp
                                ? 'text-[#E879F9]'
                                : 'text-slate-400'
                        }`}
                      >
                        {isFreeTile
                          ? `${String(cycleLength).padStart(2, '0')} · FREE`
                          : `R${String(item.round).padStart(2, '0')}`}
                      </span>

                      {isFreeTile ? (
                        <Crown
                          className={`w-4 h-4 shrink-0 ${
                            freeUnlocked ? 'text-amber-300' : 'text-amber-400/70'
                          }`}
                        />
                      ) : isCleared ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : isNextUp ? (
                        <Flame className="w-4 h-4 text-[#E879F9] shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      )}
                    </div>

                    <div className="mt-3">
                      <p className="text-xs sm:text-[13px] font-semibold text-white leading-snug">
                        {item.rank}
                      </p>
                      <p
                        className={`text-[11px] mt-1 font-medium ${
                          isFreeTile
                            ? 'text-amber-300'
                            : isCleared
                              ? 'text-emerald-400'
                              : isNextUp
                                ? 'text-[#E879F9]'
                                : 'text-slate-500'
                        }`}
                      >
                        {stateLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Verified Recent Rounds (shown when a checked phone has bookings) */}
          {status && status.recentBookings.length > 0 && (
            <section className="pt-4 border-t border-white/[0.08] space-y-3">
              <h3 className="text-sm font-semibold text-white">Your Tracked Sessions</h3>
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#111221]">
                {status.recentBookings.slice(0, 5).map((b) => {
                  const eqName =
                    equipment.find((e) => e.id === b.equipmentId)?.shortName ??
                    b.equipmentId.toUpperCase();
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Gamepad2 className="w-4 h-4 text-[#38BDF8] shrink-0" />
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {b.id}
                        </span>
                        <span className="text-slate-500" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-300">
                          {eqName} · {b.durationHours}h
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 font-mono text-slate-400 tabular-nums">
                        <span>
                          {b.bookingDate} · {formatHourRange(b.startHour, b.durationHours)}
                        </span>
                        {b.isFreeReward && (
                          <span className="font-sans font-semibold text-amber-300">
                            FREE ROUND
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Bottom CTA Footer */}
        <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-7 py-4 border-t border-white/[0.08] bg-[#101223] shrink-0">
          <p className="text-xs text-slate-400">
            Same mobile number · Every {cycleLength}th booking is automatically ₹0.
          </p>
          <button
            type="button"
            onClick={handleBookFromModal}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              freeUnlocked
                ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 text-[#0B0A10] shadow-[0_10px_28px_rgba(251,191,36,0.35)] hover:brightness-105'
                : 'bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] text-white shadow-[0_10px_28px_rgba(99,102,241,0.38)] hover:brightness-110'
            }`}
          >
            {freeUnlocked ? (
              <>
                <Crown className="w-4 h-4" />
                <span>Claim Free {cycleLength}th Session</span>
              </>
            ) : (
              <>
                <CalendarClock className="w-4 h-4" />
                <span>Book Next Round</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </footer>
        </div>
      </div>
    </>
  );
}
