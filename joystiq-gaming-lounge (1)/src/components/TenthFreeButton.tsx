import { ChevronRight, Crown } from 'lucide-react';
import { getPaidRoundsForCycle } from '../shared/loyalty';
import type { FreePlayCycleLength } from '../shared/types';

export interface TenthFreeProgressSummary {
  progressInCycle: number;
  freeBookingUnlocked: boolean;
  hasTrackedNumber: boolean;
}

interface TenthFreeButtonProps {
  onClick: () => void;
  progress?: TenthFreeProgressSummary | null;
  cycleLength?: FreePlayCycleLength;
}

/**
 * Floating "Golden Arcade VIP Ticket" button for Homepage.
 * Features an enticing FREE PLAY hook for visitors and live punch-bar progress
 * adapting automatically to 5-play (4 paid + 5th free) or 10-play (9 paid + 10th free).
 */
export function FloatingTenthFreeButton({
  onClick,
  progress,
  cycleLength = 5,
}: TenthFreeButtonProps) {
  const paidRounds = getPaidRoundsForCycle(cycleLength);
  const filled = progress?.hasTrackedNumber ? progress.progressInCycle : 0;
  const unlocked = Boolean(progress?.freeBookingUnlocked);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Free Play — tap to see how to unlock free gaming at JOYSTIQ"
      className="group fixed right-3 sm:right-6 bottom-[max(0.85rem,env(safe-area-inset-bottom))] sm:bottom-6 z-[45] animate-loyalty-bounce cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"
    >
      {/* Subtle outer gold rim glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[1px] rounded-[17px] bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 opacity-90 group-hover:opacity-100 transition-opacity duration-200"
      />

      {/* Ticket Body */}
      <span className="relative flex items-stretch overflow-hidden rounded-2xl bg-[#0D0B18] shadow-[0_14px_34px_rgba(0,0,0,0.72),0_0_26px_rgba(245,158,11,0.34)] transition-transform duration-150 group-hover:-translate-y-0.5 group-active:scale-[0.98]">
        {/* Diagonal Gold Foil Sweep */}
        <span
          aria-hidden="true"
          className="animate-ticket-foil pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-amber-200/45 to-transparent"
        />

        {/* Ticket Left Semicircle Notch */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-1.5 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-[#090912] border-r border-amber-300/70 z-10"
        />
        {/* Ticket Right Semicircle Notch */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-1.5 top-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-[#090912] border-l border-amber-300/70 z-10"
        />

        {/* Left Brushed-Gold Stub */}
        <span className="relative flex flex-col items-center justify-center bg-gradient-to-b from-amber-200 via-amber-400 to-orange-400 pl-3.5 pr-3 sm:pl-4 sm:pr-3.5 py-2 sm:py-2.5 text-[#0B0912] shrink-0">
          <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.4]" />
          <span className="font-mono text-[11px] sm:text-xs font-black leading-none tracking-tight mt-0.5">
            FREE
          </span>
        </span>

        {/* Dashed Gold Perforation Tear Line */}
        <span
          aria-hidden="true"
          className="w-0 border-r border-dashed border-amber-300/45 my-1.5 shrink-0"
        />

        {/* Right Hook Content */}
        <span className="flex items-center gap-2 sm:gap-2.5 pl-3 pr-3 sm:pl-3.5 sm:pr-4 py-2 sm:py-2.5">
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-display text-[13px] sm:text-[15px] font-extrabold tracking-tight text-white">
                {unlocked ? 'FREE Play Ready!' : 'Want FREE Play?'}
              </span>
            </span>

            {progress?.hasTrackedNumber ? (
              /* Returning player: show live mini progress bar */
              <span
                className={`mt-1.5 flex items-center ${paidRounds > 4 ? 'gap-1' : 'gap-1.5'}`}
                aria-hidden="true"
              >
                {Array.from({ length: paidRounds }, (_, i) => {
                  const isLit = unlocked || i < filled;
                  return (
                    <span
                      key={i}
                      className={`h-1.5 rounded-[2px] transition-colors ${
                        paidRounds > 4 ? 'w-2.5 sm:w-3' : 'w-6 sm:w-7'
                      } ${
                        isLit
                          ? 'bg-gradient-to-r from-amber-300 to-orange-400'
                          : 'bg-white/[0.14]'
                      }`}
                    />
                  );
                })}
                <span className="ml-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums leading-none">
                  {unlocked ? '₹0' : `${filled}/${paidRounds}`}
                </span>
              </span>
            ) : (
              /* First-time visitor: curiosity hook to tap */
              <span className="mt-0.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-300 whitespace-nowrap">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
                <span>Tap to unlock ₹0 gaming</span>
              </span>
            )}
          </span>

          <ChevronRight className="w-4 h-4 text-amber-300 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </span>
    </button>
  );
}

/**
 * Compact Golden Stub Button for the Mobile Header.
 */
export function MobileHeaderTenthFreeButton({
  onClick,
  progress,
  cycleLength = 5,
}: TenthFreeButtonProps) {
  const paidRounds = getPaidRoundsForCycle(cycleLength);
  const unlocked = Boolean(progress?.freeBookingUnlocked);
  const label = unlocked
    ? 'FREE Ready'
    : progress?.hasTrackedNumber
      ? `${progress.progressInCycle}/${paidRounds} Free`
      : 'FREE Play';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Free Play — tap to see how to unlock free gaming"
      className="group relative inline-flex items-center overflow-hidden rounded-xl border border-amber-300/75 bg-[#120F20] min-h-[38px] cursor-pointer whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.97]"
    >
      <span className="flex items-center justify-center self-stretch bg-gradient-to-b from-amber-200 via-amber-400 to-orange-400 px-2 text-[#0B0912]">
        <Crown className="w-3.5 h-3.5 stroke-[2.4]" />
      </span>
      <span className="px-2.5 py-1.5 text-[11px] sm:text-xs font-bold tracking-tight text-amber-200 tabular-nums">
        {label}
      </span>
    </button>
  );
}

/**
 * Tactile Mini VIP Pass Card for the Desktop Left Rail.
 */
export function SidebarTenthFreeButton({
  onClick,
  progress,
  cycleLength = 5,
}: TenthFreeButtonProps) {
  const paidRounds = getPaidRoundsForCycle(cycleLength);
  const filled = progress?.hasTrackedNumber ? progress.progressInCycle : 0;
  const unlocked = Boolean(progress?.freeBookingUnlocked);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Free Play — tap to see how to unlock free gaming"
      className="group relative w-full overflow-hidden rounded-xl border border-amber-400/45 bg-gradient-to-br from-[#19132B] via-[#131023] to-[#0D0C19] p-3 text-left transition-all duration-150 hover:border-amber-300/80 hover:-translate-y-0.5 cursor-pointer"
    >
      <span
        aria-hidden="true"
        className="animate-ticket-foil pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-transparent via-amber-200/30 to-transparent"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 whitespace-nowrap">
          <Crown className="w-3.5 h-3.5 shrink-0" />
          <span>{unlocked ? 'FREE Ready!' : 'FREE PLAY'}</span>
        </span>
        <span className="font-mono text-[11px] font-bold text-slate-300 tabular-nums">
          {unlocked
            ? '₹0'
            : progress?.hasTrackedNumber
              ? `${filled}/${paidRounds}`
              : 'Tap'}
        </span>
      </div>

      {/* Dynamic Mini Punch Track */}
      <div
        className={`mt-2 grid ${paidRounds > 4 ? 'grid-cols-9 gap-1' : 'grid-cols-4 gap-1.5'}`}
        aria-hidden="true"
      >
        {Array.from({ length: paidRounds }, (_, i) => {
          const isLit = unlocked || i < filled;
          return (
            <span
              key={i}
              className={`h-1.5 rounded-full ${
                isLit
                  ? 'bg-gradient-to-r from-amber-300 to-orange-400'
                  : 'bg-white/[0.12]'
              }`}
            />
          );
        })}
      </div>

      <p className="mt-2 text-[11px] text-slate-400 group-hover:text-slate-200 transition-colors whitespace-nowrap truncate">
        {unlocked ? 'Claim ₹0 session now →' : 'See how to play FREE →'}
      </p>
    </button>
  );
}
