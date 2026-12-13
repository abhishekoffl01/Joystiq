import type { FreePlayCycleLength } from './types';

export const LOYALTY_PAID_ROUNDS = 4;
export const LOYALTY_CYCLE_LENGTH: FreePlayCycleLength = 5;
export const LOYALTY_FREE_DEAL_ID = 'loyalty-5th-free';
export const LOYALTY_FREE_DEAL_TITLE = '5th Booking FREE — Loyalty Reward';

export interface RoundMilestone {
  round: number;
  rank: string;
  savageMessage: string;
  pushLine: string;
  isFreeRound?: boolean;
}

export function normalizeFreePlayCycleLength(raw: unknown): FreePlayCycleLength {
  return Number(raw) === 10 ? 10 : 5;
}

export function getPaidRoundsForCycle(cycleLength: FreePlayCycleLength): number {
  return cycleLength === 10 ? 9 : 4;
}

export function getLoyaltyDealId(cycleLength: FreePlayCycleLength): string {
  return cycleLength === 10 ? 'loyalty-10th-free' : 'loyalty-5th-free';
}

export function getLoyaltyDealTitle(cycleLength: FreePlayCycleLength): string {
  return cycleLength === 10
    ? '10th Booking FREE — Loyalty Reward'
    : '5th Booking FREE — Loyalty Reward';
}

export const ZERO_ROUND_MILESTONE: RoundMilestone = {
  round: 0,
  rank: 'Bench Warmer',
  savageMessage: 'Zero games played? Grab a controller and get on the board.',
  pushLine: 'Book 4 rounds with the same number — Round 5 is FREE, every cycle.',
};

export function getZeroMilestone(cycleLength: FreePlayCycleLength): RoundMilestone {
  const paid = getPaidRoundsForCycle(cycleLength);
  return {
    round: 0,
    rank: 'Bench Warmer',
    savageMessage: 'Zero games played? Grab a controller and get on the board.',
    pushLine: `Book ${paid} rounds with the same number — Round ${cycleLength} is FREE, every cycle.`,
  };
}

export const FIVE_ROUND_MILESTONES: RoundMilestone[] = [
  {
    round: 1,
    rank: 'Warm-Up Rookie',
    savageMessage: 'One down. Cute warm-up — now show us real skill.',
    pushLine: '3 rounds left for your FREE 5th session.',
  },
  {
    round: 2,
    rank: 'Halfway Menace',
    savageMessage: 'Halfway there. Your squad is already starting to sweat.',
    pushLine: '2 rounds left to unlock your FREE 5th session.',
  },
  {
    round: 3,
    rank: 'Sweat Mode On',
    savageMessage: "Three locked. Don't choke — one more paid round to free gaming.",
    pushLine: 'Just 1 more round left before Round 5 FREE.',
  },
  {
    round: 4,
    rank: 'Legend Unlocked',
    savageMessage: 'Four conquered! Your 5th session is ON THE HOUSE.',
    pushLine: 'FREE Round unlocked — pay ₹0 on your next booking.',
  },
  {
    round: 5,
    rank: 'FREE Round Crown',
    savageMessage: '₹0 paid. 100% bragging rights. Cycle repeats — go again.',
    pushLine: 'Auto-applied on every 5th booking.',
    isFreeRound: true,
  },
];

export const TEN_ROUND_MILESTONES: RoundMilestone[] = [
  {
    round: 1,
    rank: 'Fresh Spawn',
    savageMessage: 'One round in. Cute warm-up — now prove it was no fluke.',
    pushLine: '8 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 2,
    rank: 'Lobby Troublemaker',
    savageMessage: 'Two sessions logged. The couch is officially remembering your name.',
    pushLine: '7 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 3,
    rank: 'Controller Menace',
    savageMessage: 'Three locked in. Your rivals are already making excuses.',
    pushLine: '6 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 4,
    rank: 'Squad Captain',
    savageMessage: 'Four down. You are running the lounge rotation now.',
    pushLine: '5 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 5,
    rank: 'Halfway Boss',
    savageMessage: 'Halfway to free gaming. No turning back now.',
    pushLine: '4 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 6,
    rank: 'Sweat Mode On',
    savageMessage: 'Six deep. Pure clutch energy every time you walk through the door.',
    pushLine: '3 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 7,
    rank: 'Arena Regular',
    savageMessage: 'Seven sessions cleared. Even the PS5 knows your grip.',
    pushLine: '2 rounds left to unlock your FREE 10th session.',
  },
  {
    round: 8,
    rank: 'Final Boss Prep',
    savageMessage: "Eight locked. Don't choke — just one more paid round to free gaming.",
    pushLine: 'Just 1 more round left before Round 10 FREE.',
  },
  {
    round: 9,
    rank: 'Legend Unlocked',
    savageMessage: 'Nine conquered! Your 10th session is ON THE HOUSE.',
    pushLine: 'FREE Round unlocked — pay ₹0 on your next booking.',
  },
  {
    round: 10,
    rank: 'FREE Round Crown',
    savageMessage: '₹0 paid. 100% bragging rights. Cycle repeats — run it back.',
    pushLine: 'Auto-applied on every 10th booking.',
    isFreeRound: true,
  },
];

export function getMilestonesForCycle(cycleLength: FreePlayCycleLength): RoundMilestone[] {
  return cycleLength === 10 ? TEN_ROUND_MILESTONES : FIVE_ROUND_MILESTONES;
}

export function computeLoyaltyMetrics(
  totalBookingsRaw: number,
  cycleLength: FreePlayCycleLength = 5,
  freePlayEnabled = true,
  storedCompletedCycles?: number
) {
  const safeCycle = normalizeFreePlayCycleLength(cycleLength);
  const paidRounds = getPaidRoundsForCycle(safeCycle);
  const totalBookings = Math.max(0, Math.floor(totalBookingsRaw));
  const completedCycles =
    typeof storedCompletedCycles === 'number' && storedCompletedCycles >= 0
      ? Math.floor(storedCompletedCycles)
      : Math.floor(totalBookings / safeCycle);
  const progressInCycle = totalBookings % safeCycle;
  const freeBookingUnlocked = freePlayEnabled && progressInCycle === paidRounds;
  const bookingsNeededForFree = freeBookingUnlocked ? 0 : Math.max(0, paidRounds - progressInCycle);

  return {
    totalBookings,
    completedCycles,
    progressInCycle,
    freeBookingUnlocked,
    bookingsNeededForFree,
    cycleLength: safeCycle,
    paidRounds,
    freePlayEnabled,
  };
}

export function getMilestoneForRound(
  round: number,
  cycleLength: FreePlayCycleLength = 5
): RoundMilestone {
  if (round <= 0) return getZeroMilestone(cycleLength);
  const list = getMilestonesForCycle(cycleLength);
  return list.find((m) => m.round === round) ?? getZeroMilestone(cycleLength);
}
