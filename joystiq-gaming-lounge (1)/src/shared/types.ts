export type EquipmentId = 'ps5' | 'ps4';

export type ExtendedPricingRule = 'regular_hourly' | 'four_hour_plus_regular';

export type BookingStatus = 'confirmed' | 'checked_in' | 'completed' | 'cancelled';

export type PaymentStatus = 'pay_at_venue' | 'paid' | 'refunded';

export type AdminRole = 'owner' | 'employee';

export type FreePlayCycleLength = 5 | 10;

export interface StaffMemberRecord {
  email: string;
  name: string;
  role: 'employee';
  addedBy: string;
  createdAt: string;
}

export interface StaffUserRecord {
  uid: string;
  loginId: string;
  authEmail: string;
  name: string;
  role: 'employee';
  active: boolean;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EquipmentConfig {
  id: EquipmentId;
  name: string;
  shortName: string;
  consolesCount: number;
  maxCapacity: number;
  capacityLabel: string;
  sharedPoolNote?: string;
  hourlyRate: number;
  offer2h: number;
  offer3h: number;
  offer4h: number;
  extendedRule: ExtendedPricingRule;
  specs: string[];
  popularGames: string[];
}

export interface GroupDeal {
  id: string;
  title: string;
  subtitle: string;
  equipmentId: EquipmentId;
  playersCount: number;
  durationHours: number;
  regularPrice: number;
  dealPrice: number;
  highlights: string[];
  bookingType: 'direct' | 'whatsapp';
  active: boolean;
  sortOrder: number;
}

export interface CafeSettings {
  businessName: string;
  locationAddress: string;
  openHour: number;
  closeHour: number;
  operatingHoursLabel: string;
  disabledHours: number[];
  whatsappNumber: string;
  whatsappPrefill: string;
  mapsSearchUrl: string;
  mapsDirectionsUrl: string;
  groupDealsTitle: string;
  isCafeOpen: boolean;
  closureReason: string;
  freePlayEnabled: boolean;
  freePlayCycleLength: FreePlayCycleLength;
  hasCustomLogo: boolean;
  logoVersion: number;
  customLogoDataUrl?: string | null;
}

export interface PublicConfigResponse {
  settings: CafeSettings;
  equipment: EquipmentConfig[];
  groupDeals: GroupDeal[];
}

export interface HourlySlotAvailability {
  hour: number;
  label: string;
  used: number;
  blocked: number;
  available: number;
  maxCapacity: number;
  blockReason?: string;
}

export interface SlotIntervalAllocation {
  equipmentId: EquipmentId;
  startHour: number;
  durationHours: number;
  playersCount: number;
}

export interface SlotIntervalBlock {
  equipmentId: EquipmentId;
  startHour: number;
  endHour: number;
  unitsBlocked: number;
  reason?: string;
}

export interface AvailabilityResponse {
  date: string;
  openHour: number;
  closeHour: number;
  disabledHours: number[];
  slots: Record<EquipmentId, HourlySlotAvailability[]>;
  allocations: SlotIntervalAllocation[];
  blocks: SlotIntervalBlock[];
}

export interface TimeWindowEvaluation {
  startHour: number;
  endHour: number;
  beforeOpening: boolean;
  exceedsClosing: boolean;
  crossesClosedSlot: boolean;
  maxUsed: number;
  maxBlocked: number;
  minFreeAcrossSpan: number;
  maxCapacity: number;
  hasBlock: boolean;
  blockReason?: string;
  canBook: boolean;
}

export interface BookingRecord {
  id: string;
  equipmentId: EquipmentId;
  bookingDate: string;
  startHour: number;
  durationHours: number;
  playersCount: number;
  dealId: string | null;
  dealTitle: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  notes: string;
  regularAmount: number;
  finalAmount: number;
  savingsAmount: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  source: 'online' | 'walk_in';
  createdAt: string;
  updatedAt: string;
}

export interface LoyaltyMilestoneBooking {
  id: string;
  equipmentId: EquipmentId;
  bookingDate: string;
  startHour: number;
  durationHours: number;
  status: BookingStatus;
  isFreeReward: boolean;
}

export interface LoyaltyStatusResponse {
  phoneLast4: string;
  totalBookings: number;
  completedCycles: number;
  progressInCycle: number;
  bookingsNeededForFree: number;
  freeBookingUnlocked: boolean;
  cycleLength: FreePlayCycleLength;
  freePlayEnabled: boolean;
  recentBookings: LoyaltyMilestoneBooking[];
}

export interface BookingLoyaltySummary {
  previousBookings: number;
  totalBookings: number;
  completedCycles: number;
  progressInCycle: number;
  bookingsNeededForFree: number;
  freeBookingUnlocked: boolean;
  cycleLength: FreePlayCycleLength;
  freePlayEnabled: boolean;
  wasFreeReward: boolean;
  playedPreviously: boolean;
}

export interface BlockedSlotRecord {
  id: string;
  equipmentId: EquipmentId;
  blockDate: string;
  startHour: number;
  endHour: number;
  unitsBlocked: number;
  reason: string;
  createdAt: string;
}

export interface PriceCalculation {
  perUnitRegular: number;
  perUnitOffer: number;
  regularTotal: number;
  finalTotal: number;
  savings: number;
  hasDiscount: boolean;
  isExtendedDuration: boolean;
  extendedRuleLabel: string | null;
}

export function calculateSessionPrice(
  equipment: EquipmentConfig,
  durationHours: number,
  playersCount: number
): PriceCalculation {
  const safeDuration = Math.max(1, Math.floor(durationHours));
  const safePlayers = Math.max(1, Math.min(equipment.maxCapacity, Math.floor(playersCount)));
  const perUnitRegular = equipment.hourlyRate * safeDuration;

  let perUnitOffer = perUnitRegular;
  let extendedRuleLabel: string | null = null;

  if (safeDuration === 1) {
    perUnitOffer = equipment.hourlyRate;
  } else if (safeDuration === 2) {
    perUnitOffer = equipment.offer2h;
  } else if (safeDuration === 3) {
    perUnitOffer = equipment.offer3h;
  } else if (safeDuration === 4) {
    perUnitOffer = equipment.offer4h;
  } else {
    if (equipment.extendedRule === 'four_hour_plus_regular') {
      const extraHours = safeDuration - 4;
      perUnitOffer = equipment.offer4h + extraHours * equipment.hourlyRate;
      extendedRuleLabel = `4-hr offer (₹${equipment.offer4h}) + ${extraHours} extra hr${extraHours > 1 ? 's' : ''} at ₹${equipment.hourlyRate}/hr`;
    } else {
      perUnitOffer = perUnitRegular;
      extendedRuleLabel = `Standard hourly rate (₹${equipment.hourlyRate}/hr) for sessions over 4 hours`;
    }
  }

  const regularTotal = perUnitRegular * safePlayers;
  const finalTotal = perUnitOffer * safePlayers;
  const savings = Math.max(0, regularTotal - finalTotal);

  return {
    perUnitRegular,
    perUnitOffer,
    regularTotal,
    finalTotal,
    savings,
    hasDiscount: safeDuration > 1 && savings > 0,
    isExtendedDuration: safeDuration > 4,
    extendedRuleLabel,
  };
}

export function snapToQuarterHour(hour: number): number {
  if (!Number.isFinite(hour)) return 9;
  const clamped = Math.max(0, Math.min(24, hour));
  return Math.round(clamped * 4) / 4;
}

export function snapToHalfHour(hour: number): number {
  if (!Number.isFinite(hour)) return 9;
  const clamped = Math.max(0, Math.min(24, hour));
  return Math.round(clamped * 2) / 2;
}

export function generateHalfHourSteps(
  startHour: number,
  endHour: number,
  includeEnd = false
): number[] {
  const start = snapToHalfHour(startHour);
  const end = snapToHalfHour(endHour);
  const result: number[] = [];
  for (let t = start; includeEnd ? t <= end + 1e-9 : t < end - 1e-9; t = Math.round((t + 0.5) * 2) / 2) {
    result.push(t);
  }
  return result;
}

export function formatHourLabel(hour: number): string {
  const totalMinutes = Math.round((((hour % 24) + 24) % 24) * 60);
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${hour12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatCompactHourLabel(hour: number): string {
  const totalMinutes = Math.round((((hour % 24) + 24) % 24) * 60);
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? 'p' : 'a';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (mins === 0) return `${hour12}${suffix}`;
  return `${hour12}:${String(mins).padStart(2, '0')}`;
}

export function formatHourRange(startHour: number, durationHours: number): string {
  return `${formatHourLabel(startHour)} – ${formatHourLabel(startHour + durationHours)}`;
}

export function evaluateTimeWindowCapacity(params: {
  equipmentId: EquipmentId;
  maxCapacity: number;
  startHour: number;
  durationHours: number;
  playersCount: number;
  openHour: number;
  closeHour: number;
  disabledHours: number[];
  allocations: SlotIntervalAllocation[];
  blocks: SlotIntervalBlock[];
}): TimeWindowEvaluation {
  const {
    equipmentId,
    maxCapacity,
    startHour,
    durationHours,
    playersCount,
    openHour,
    closeHour,
    disabledHours,
    allocations,
    blocks,
  } = params;

  const endHour = startHour + durationHours;
  const beforeOpening = startHour < openHour - 1e-9;
  const exceedsClosing = endHour > closeHour + 1e-9;

  let crossesClosedSlot = false;
  for (const d of disabledHours) {
    const disabledEnd = Math.min(closeHour, d + 1);
    if (startHour < disabledEnd - 1e-9 && endHour > d + 1e-9) {
      crossesClosedSlot = true;
      break;
    }
  }

  const eqAllocations = allocations.filter((a) => a.equipmentId === equipmentId);
  const eqBlocks = blocks.filter((b) => b.equipmentId === equipmentId);

  // Collect exact sweep-line boundary instants inside [startHour, endHour)
  const points = new Set<number>([startHour]);
  for (const a of eqAllocations) {
    const aStart = a.startHour;
    const aEnd = a.startHour + a.durationHours;
    if (aStart > startHour + 1e-9 && aStart < endHour - 1e-9) points.add(aStart);
    if (aEnd > startHour + 1e-9 && aEnd < endHour - 1e-9) points.add(aEnd);
  }
  for (const b of eqBlocks) {
    if (b.startHour > startHour + 1e-9 && b.startHour < endHour - 1e-9) points.add(b.startHour);
    if (b.endHour > startHour + 1e-9 && b.endHour < endHour - 1e-9) points.add(b.endHour);
  }

  let minFree = maxCapacity;
  let maxUsed = 0;
  let maxBlocked = 0;
  let hasBlock = false;
  let blockReason: string | undefined;

  for (const t of points) {
    let used = 0;
    for (const a of eqAllocations) {
      if (t >= a.startHour - 1e-9 && t < a.startHour + a.durationHours - 1e-9) {
        used += a.playersCount;
      }
    }

    let blocked = 0;
    for (const b of eqBlocks) {
      if (t >= b.startHour - 1e-9 && t < b.endHour - 1e-9) {
        blocked += b.unitsBlocked;
        hasBlock = true;
        if (!blockReason && b.reason) blockReason = b.reason;
      }
    }

    const clampedBlocked = Math.min(maxCapacity, blocked);
    const free = Math.max(0, maxCapacity - used - clampedBlocked);
    if (used > maxUsed) maxUsed = used;
    if (clampedBlocked > maxBlocked) maxBlocked = clampedBlocked;
    if (free < minFree) minFree = free;
  }

  const minFreeAcrossSpan = beforeOpening || exceedsClosing || crossesClosedSlot ? 0 : minFree;

  return {
    startHour,
    endHour,
    beforeOpening,
    exceedsClosing,
    crossesClosedSlot,
    maxUsed,
    maxBlocked,
    minFreeAcrossSpan,
    maxCapacity,
    hasBlock,
    ...(blockReason ? { blockReason } : {}),
    canBook:
      !beforeOpening &&
      !exceedsClosing &&
      !crossesClosedSlot &&
      minFreeAcrossSpan >= playersCount,
  };
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}
