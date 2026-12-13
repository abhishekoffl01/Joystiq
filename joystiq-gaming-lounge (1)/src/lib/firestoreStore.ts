import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  computeLoyaltyMetrics,
  getLoyaltyDealId,
  getLoyaltyDealTitle,
  getPaidRoundsForCycle,
  normalizeFreePlayCycleLength,
} from '../shared/loyalty';
import {
  calculateSessionPrice,
  evaluateTimeWindowCapacity,
  formatHourLabel,
  generateHalfHourSteps,
  snapToHalfHour,
  snapToQuarterHour,
} from '../shared/types';
import type {
  AdminRole,
  AvailabilityResponse,
  BlockedSlotRecord,
  BookingLoyaltySummary,
  BookingRecord,
  BookingStatus,
  CafeSettings,
  EquipmentConfig,
  EquipmentId,
  ExtendedPricingRule,
  FreePlayCycleLength,
  GroupDeal,
  HourlySlotAvailability,
  LoyaltyMilestoneBooking,
  LoyaltyStatusResponse,
  PaymentStatus,
  PublicConfigResponse,
  SlotIntervalAllocation,
  SlotIntervalBlock,
  StaffMemberRecord,
  StaffUserRecord,
} from '../shared/types';
import {
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  auth,
  createStaffAuthAccount,
  db,
  handleFirestoreError,
} from './firebase';

export const LOYALTY_PHONE_STORAGE_KEY = 'joystiq_loyalty_phone';
export const CUSTOMER_NAME_STORAGE_KEY = 'joystiq_customer_name';

export const DEFAULT_SETTINGS: CafeSettings = {
  businessName: 'JOYSTIQ',
  locationAddress: '2G8G+66 Bengaluru, Karnataka, India',
  openHour: 9,
  closeHour: 22,
  operatingHoursLabel: '9:00 AM to 10:00 PM',
  disabledHours: [],
  whatsappNumber: '9060663612',
  whatsappPrefill: "Hi JOYSTIQ! I'd like to enquire about booking a gaming session.",
  mapsSearchUrl: 'https://www.google.com/maps/search/?api=1&query=2G8G%2B66+Bengaluru,+Karnataka,+India',
  mapsDirectionsUrl:
    'https://www.google.com/maps/dir/?api=1&destination=2G8G%2B66+Bengaluru,+Karnataka,+India',
  groupDealsTitle: 'Special Group Deals',
  isCafeOpen: true,
  closureReason: '',
  freePlayEnabled: true,
  freePlayCycleLength: 5,
  hasCustomLogo: false,
  logoVersion: 1,
  customLogoDataUrl: null,
};

export const DEFAULT_EQUIPMENT: EquipmentConfig[] = [
  {
    id: 'ps5',
    name: 'PlayStation 5',
    shortName: 'PS5',
    consolesCount: 1,
    maxCapacity: 2,
    capacityLabel: '1 Console · 2 DualSense Controllers · Max 2 Players',
    hourlyRate: 149,
    offer2h: 249,
    offer3h: 349,
    offer4h: 449,
    extendedRule: 'regular_hourly',
    specs: ['4K 120Hz HDR Display', 'DualSense Haptic Controllers', 'Ultra-Fast SSD Library'],
    popularGames: ['EA FC 25', 'GTA V', 'Spider-Man 2', 'WWE 2K24', 'Mortal Kombat 1', 'God of War'],
  },
  {
    id: 'ps4',
    name: 'PlayStation 4',
    shortName: 'PS4',
    consolesCount: 2,
    maxCapacity: 4,
    capacityLabel: '2 Consoles · 4 Controllers Shared Pool · Max 4 Players',
    sharedPoolNote: 'Shared pool of 4 controllers across both PS4 consoles (max 4 players total).',
    hourlyRate: 99,
    offer2h: 179,
    offer3h: 249,
    offer4h: 329,
    extendedRule: 'regular_hourly',
    specs: ['2 Dedicated Full-HD Stations', '4 DualShock 4 Shared Pool', 'Local Squad Multiplayer'],
    popularGames: ['FIFA / EA FC', 'Tekken 7', 'GTA V', 'Mortal Kombat 11', 'WWE 2K', 'Rocket League'],
  },
];

export const DEFAULT_GROUP_DEALS: GroupDeal[] = [
  {
    id: 'deal-ps4-squad-2h',
    title: 'PS4 Squad Pack (4 Players · 2 Hrs)',
    subtitle: 'Full 4-controller shared pool across both PS4 stations for tournament battles.',
    equipmentId: 'ps4',
    playersCount: 4,
    durationHours: 2,
    regularPrice: 792,
    dealPrice: 649,
    highlights: ['4 DualShock controllers reserved', '2 consecutive hours', 'Best for FIFA & Tekken'],
    bookingType: 'direct',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'deal-ps5-duo-3h',
    title: 'PS5 Duo Marathon (2 Players · 3 Hrs)',
    subtitle: 'Both DualSense controllers locked on our 4K HDR PlayStation 5 lounge seat.',
    equipmentId: 'ps5',
    playersCount: 2,
    durationHours: 3,
    regularPrice: 894,
    dealPrice: 649,
    highlights: ['Both DualSense controllers included', '3 continuous hours', 'Instant slot lock'],
    bookingType: 'direct',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'deal-ps4-quad-3h',
    title: 'PS4 Quad Championship (4 Players · 3 Hrs)',
    subtitle: 'Three-hour squad takeover across both PS4 consoles with all 4 controllers.',
    equipmentId: 'ps4',
    playersCount: 4,
    durationHours: 3,
    regularPrice: 1188,
    dealPrice: 899,
    highlights: ['All 4 PS4 controllers included', '3 hours nonstop squad play', 'Save ₹289 instantly'],
    bookingType: 'direct',
    active: true,
    sortOrder: 3,
  },
];

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

export function normalizePhone10(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

export function rememberCustomerLocally(phoneRaw: string, customerName?: string): void {
  const digits = normalizePhone10(phoneRaw);
  try {
    if (digits.length === 10) {
      window.localStorage.setItem(LOYALTY_PHONE_STORAGE_KEY, digits);
    }
    if (customerName && customerName.trim().length >= 2) {
      window.localStorage.setItem(CUSTOMER_NAME_STORAGE_KEY, customerName.trim().slice(0, 80));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function readRememberedCustomer(): { phone: string; name: string } {
  try {
    const phone = normalizePhone10(window.localStorage.getItem(LOYALTY_PHONE_STORAGE_KEY) || '');
    const name = (window.localStorage.getItem(CUSTOMER_NAME_STORAGE_KEY) || '').trim().slice(0, 80);
    return { phone, name };
  } catch {
    return { phone: '', name: '' };
  }
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPhone10(phone10: string): Promise<string> {
  return sha256Hex(`joystiq:phone:${phone10}`);
}

async function hashReceiptKey(bookingId: string, phone10: string): Promise<string> {
  return sha256Hex(`joystiq:receipt:${bookingId.trim().toUpperCase()}:${phone10}`);
}

function generateBookingId(bookingDate: string): string {
  const compactDate = bookingDate.replace(/-/g, '').slice(2);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `JSTQ-${compactDate}-${suffix}`;
}

function generateSafeId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}-${hex}`;
}

function sanitizeDisabledHours(raw: unknown, openHour: number, closeHour: number): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<number>();
  for (const item of raw) {
    const rawNum = Number(item);
    if (!Number.isFinite(rawNum)) continue;
    const n = snapToHalfHour(rawNum);
    if (n >= openHour - 1e-9 && n < closeHour - 1e-9) {
      valid.add(n);
    }
  }
  return Array.from(valid).sort((a, b) => a - b);
}

function buildEquipmentCapacityCopy(
  id: EquipmentId,
  consolesCount: number,
  maxCapacity: number
): { capacityLabel: string; sharedPoolNote?: string } {
  const consoleWord = consolesCount === 1 ? 'Console' : 'Consoles';
  const playerWord = maxCapacity === 1 ? 'Player' : 'Players';
  if (id === 'ps5') {
    const controllerWord = maxCapacity === 1 ? 'Controller' : 'Controllers';
    const capacityLabel = `${consolesCount} ${consoleWord} · ${maxCapacity} DualSense ${controllerWord} · Max ${maxCapacity} ${playerWord}`;
    const sharedPoolNote =
      consolesCount > 1
        ? `Shared pool of ${maxCapacity} DualSense controllers across ${consolesCount} PS5 consoles (max ${maxCapacity} ${playerWord.toLowerCase()} total).`
        : undefined;
    return { capacityLabel, sharedPoolNote };
  }
  const controllerWord = maxCapacity === 1 ? 'Controller' : 'Controllers';
  const sharedSuffix = consolesCount > 1 ? ' Shared Pool' : '';
  const capacityLabel = `${consolesCount} ${consoleWord} · ${maxCapacity} ${controllerWord}${sharedSuffix} · Max ${maxCapacity} ${playerWord}`;
  const sharedPoolNote =
    consolesCount > 1
      ? `Shared pool of ${maxCapacity} controllers across ${consolesCount} PS4 consoles (max ${maxCapacity} ${playerWord.toLowerCase()} total).`
      : `${maxCapacity} DualShock ${controllerWord.toLowerCase()} on 1 PS4 console (max ${maxCapacity} ${playerWord.toLowerCase()} total).`;
  return { capacityLabel, sharedPoolNote };
}

function sanitizeEquipmentDoc(raw: Record<string, unknown>, fallback: EquipmentConfig): EquipmentConfig {
  const id = raw.id === 'ps4' ? 'ps4' : 'ps5';
  return {
    id,
    name: typeof raw.name === 'string' && raw.name ? raw.name : fallback.name,
    shortName: typeof raw.shortName === 'string' && raw.shortName ? raw.shortName : fallback.shortName,
    consolesCount: typeof raw.consolesCount === 'number' ? raw.consolesCount : fallback.consolesCount,
    maxCapacity: typeof raw.maxCapacity === 'number' ? raw.maxCapacity : fallback.maxCapacity,
    capacityLabel:
      typeof raw.capacityLabel === 'string' && raw.capacityLabel
        ? raw.capacityLabel
        : fallback.capacityLabel,
    ...(typeof raw.sharedPoolNote === 'string' && raw.sharedPoolNote
      ? { sharedPoolNote: raw.sharedPoolNote }
      : fallback.sharedPoolNote
        ? { sharedPoolNote: fallback.sharedPoolNote }
        : {}),
    hourlyRate: typeof raw.hourlyRate === 'number' ? raw.hourlyRate : fallback.hourlyRate,
    offer2h: typeof raw.offer2h === 'number' ? raw.offer2h : fallback.offer2h,
    offer3h: typeof raw.offer3h === 'number' ? raw.offer3h : fallback.offer3h,
    offer4h: typeof raw.offer4h === 'number' ? raw.offer4h : fallback.offer4h,
    extendedRule:
      raw.extendedRule === 'four_hour_plus_regular' ? 'four_hour_plus_regular' : 'regular_hourly',
    specs: Array.isArray(raw.specs) ? (raw.specs as string[]) : fallback.specs,
    popularGames: Array.isArray(raw.popularGames) ? (raw.popularGames as string[]) : fallback.popularGames,
  };
}

function mapGroupDealDoc(id: string, raw: Record<string, unknown>): GroupDeal {
  return {
    id,
    title: String(raw.title ?? ''),
    subtitle: String(raw.subtitle ?? ''),
    equipmentId: raw.equipmentId === 'ps4' ? 'ps4' : 'ps5',
    playersCount: Number(raw.playersCount ?? 2),
    durationHours: Number(raw.durationHours ?? 2),
    regularPrice: Number(raw.regularPrice ?? 0),
    dealPrice: Number(raw.dealPrice ?? 0),
    highlights: Array.isArray(raw.highlights) ? (raw.highlights as string[]) : [],
    bookingType: raw.bookingType === 'whatsapp' ? 'whatsapp' : 'direct',
    active: Boolean(raw.active),
    sortOrder: Number(raw.sortOrder ?? 10),
  };
}

function mapBookingDoc(id: string, raw: Record<string, unknown>): BookingRecord {
  return {
    id,
    equipmentId: raw.equipmentId === 'ps4' ? 'ps4' : 'ps5',
    bookingDate: String(raw.bookingDate ?? ''),
    startHour: Number(raw.startHour ?? 9),
    durationHours: Number(raw.durationHours ?? 1),
    playersCount: Number(raw.playersCount ?? 1),
    dealId: typeof raw.dealId === 'string' ? raw.dealId : null,
    dealTitle: typeof raw.dealTitle === 'string' ? raw.dealTitle : null,
    customerName: String(raw.customerName ?? ''),
    customerPhone: String(raw.customerPhone ?? ''),
    customerEmail: String(raw.customerEmail ?? ''),
    notes: String(raw.notes ?? ''),
    regularAmount: Number(raw.regularAmount ?? 0),
    finalAmount: Number(raw.finalAmount ?? 0),
    savingsAmount: Number(raw.savingsAmount ?? 0),
    status: (raw.status as BookingStatus) || 'confirmed',
    paymentStatus: (raw.paymentStatus as PaymentStatus) || 'pay_at_venue',
    source: raw.source === 'walk_in' ? 'walk_in' : 'online',
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function mapBlockDoc(id: string, raw: Record<string, unknown>): BlockedSlotRecord {
  return {
    id,
    equipmentId: raw.equipmentId === 'ps4' ? 'ps4' : 'ps5',
    blockDate: String(raw.blockDate ?? ''),
    startHour: Number(raw.startHour ?? 9),
    endHour: Number(raw.endHour ?? 10),
    unitsBlocked: Number(raw.unitsBlocked ?? 1),
    reason: String(raw.reason ?? 'Maintenance hold'),
    createdAt: timestampToIso(raw.createdAt),
  };
}

// --- PUBLIC STOREFRONT OPERATIONS ---

export async function firestoreFetchPublicConfig(includeInactiveDeals = false): Promise<PublicConfigResponse> {
  try {
    const [settingsSnap, ps5Snap, ps4Snap, dealsSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'cafe')),
      getDoc(doc(db, 'equipment', 'ps5')),
      getDoc(doc(db, 'equipment', 'ps4')),
      getDocs(
        includeInactiveDeals
          ? query(collection(db, 'groupDeals'), limit(50))
          : query(collection(db, 'groupDeals'), where('active', '==', true), limit(50))
      ),
    ]);

    const rawSettings = settingsSnap.exists() ? (settingsSnap.data() as Record<string, unknown>) : null;
    const parsedOpenHour = rawSettings
      ? Math.max(0, Math.min(23.5, snapToHalfHour(Number(rawSettings.openHour ?? DEFAULT_SETTINGS.openHour))))
      : DEFAULT_SETTINGS.openHour;
    const parsedCloseHour = rawSettings
      ? Math.max(
          parsedOpenHour + 0.5,
          Math.min(24, snapToHalfHour(Number(rawSettings.closeHour ?? DEFAULT_SETTINGS.closeHour)))
        )
      : DEFAULT_SETTINGS.closeHour;
    const settings: CafeSettings = {
      ...DEFAULT_SETTINGS,
      ...(rawSettings
        ? {
            businessName: String(rawSettings.businessName ?? DEFAULT_SETTINGS.businessName),
            locationAddress: String(rawSettings.locationAddress ?? DEFAULT_SETTINGS.locationAddress),
            openHour: parsedOpenHour,
            closeHour: parsedCloseHour,
            operatingHoursLabel: String(
              rawSettings.operatingHoursLabel ??
                `${formatHourLabel(parsedOpenHour)} to ${formatHourLabel(parsedCloseHour)}`
            ),
            disabledHours: sanitizeDisabledHours(rawSettings.disabledHours, parsedOpenHour, parsedCloseHour),
            whatsappNumber: String(rawSettings.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber),
            whatsappPrefill: String(rawSettings.whatsappPrefill ?? DEFAULT_SETTINGS.whatsappPrefill),
            mapsSearchUrl: String(rawSettings.mapsSearchUrl ?? DEFAULT_SETTINGS.mapsSearchUrl),
            mapsDirectionsUrl: String(
              rawSettings.mapsDirectionsUrl ?? DEFAULT_SETTINGS.mapsDirectionsUrl
            ),
            groupDealsTitle: String(rawSettings.groupDealsTitle ?? DEFAULT_SETTINGS.groupDealsTitle),
            isCafeOpen: rawSettings.isCafeOpen !== false,
            closureReason: String(rawSettings.closureReason ?? ''),
            freePlayEnabled: rawSettings.freePlayEnabled !== false,
            freePlayCycleLength: normalizeFreePlayCycleLength(rawSettings.freePlayCycleLength),
            hasCustomLogo: Boolean(rawSettings.hasCustomLogo),
            logoVersion: Number(rawSettings.logoVersion ?? 1),
          }
        : {}),
      customLogoDataUrl: null,
    };

    if (settings.hasCustomLogo) {
      try {
        const logoSnap = await getDoc(doc(db, 'brandAssets', 'logo'));
        if (logoSnap.exists()) {
          const dataUrl = logoSnap.data()?.dataUrl;
          if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
            settings.customLogoDataUrl = dataUrl;
          }
        }
      } catch {
        // Fallback smoothly to default logo if brandAssets/logo is missing
      }
    }

    const ps5 = ps5Snap.exists()
      ? sanitizeEquipmentDoc(ps5Snap.data() as Record<string, unknown>, DEFAULT_EQUIPMENT[0])
      : DEFAULT_EQUIPMENT[0];
    const ps4 = ps4Snap.exists()
      ? sanitizeEquipmentDoc(ps4Snap.data() as Record<string, unknown>, DEFAULT_EQUIPMENT[1])
      : DEFAULT_EQUIPMENT[1];

    const fetchedDeals = dealsSnap.docs
      .map((d) => mapGroupDealDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // Show canonical deals until admin seeds/manages groupDeals in Firestore
    const groupDeals = fetchedDeals.length > 0 || settingsSnap.exists() ? fetchedDeals : DEFAULT_GROUP_DEALS;

    return {
      settings,
      equipment: [ps5, ps4],
      groupDeals,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/cafe');
  }
}

export async function firestoreFetchAvailability(date: string): Promise<AvailabilityResponse> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }

  try {
    const [config, allocSnap, blockSnap] = await Promise.all([
      firestoreFetchPublicConfig(false),
      getDocs(query(collection(db, 'slotAllocations'), where('bookingDate', '==', date), limit(200))),
      getDocs(query(collection(db, 'blockedSlots'), where('blockDate', '==', date), limit(100))),
    ]);

    const { openHour, closeHour, disabledHours } = config.settings;
    const eqMap = new Map(config.equipment.map((eq) => [eq.id, eq]));

    const allocations: SlotIntervalAllocation[] = allocSnap.docs
      .map((d) => d.data() as Record<string, unknown>)
      .filter((a) => a.active === true)
      .map((a) => ({
        equipmentId: (a.equipmentId === 'ps4' ? 'ps4' : 'ps5') as EquipmentId,
        startHour: Number(a.startHour),
        durationHours: Number(a.durationHours),
        playersCount: Number(a.playersCount),
      }));

    const blocks: SlotIntervalBlock[] = blockSnap.docs
      .map((d) => mapBlockDoc(d.id, d.data() as Record<string, unknown>))
      .map((b) => ({
        equipmentId: b.equipmentId,
        startHour: b.startHour,
        endHour: b.endHour,
        unitsBlocked: b.unitsBlocked,
        reason: b.reason,
      }));

    const slots: Record<EquipmentId, HourlySlotAvailability[]> = {
      ps5: [],
      ps4: [],
    };

    const halfHourSteps = generateHalfHourSteps(openHour, closeHour, false);

    for (const eqId of ['ps5', 'ps4'] as EquipmentId[]) {
      const maxCapacity = eqMap.get(eqId)?.maxCapacity ?? (eqId === 'ps5' ? 2 : 4);
      const eqSlots: HourlySlotAvailability[] = [];

      for (const hour of halfHourSteps) {
        const isInDisabledWindow = disabledHours.some(
          (d) => hour >= d - 1e-9 && hour < Math.min(closeHour, d + 1) - 1e-9
        );
        if (isInDisabledWindow) continue;

        const evalSlot = evaluateTimeWindowCapacity({
          equipmentId: eqId,
          maxCapacity,
          startHour: hour,
          durationHours: 0.5,
          playersCount: 1,
          openHour,
          closeHour,
          disabledHours,
          allocations,
          blocks,
        });

        eqSlots.push({
          hour,
          label: formatHourLabel(hour),
          used: evalSlot.maxUsed,
          blocked: evalSlot.maxBlocked,
          available: evalSlot.minFreeAcrossSpan,
          maxCapacity,
          ...(evalSlot.blockReason ? { blockReason: evalSlot.blockReason } : {}),
        });
      }

      slots[eqId] = eqSlots;
    }

    return {
      date,
      openHour,
      closeHour,
      disabledHours,
      slots,
      allocations,
      blocks,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'slotAllocations');
  }
}

export async function firestoreFetchLoyaltyStatus(
  phoneRaw: string,
  options?: { cycleLength?: FreePlayCycleLength; freePlayEnabled?: boolean }
): Promise<LoyaltyStatusResponse> {
  const phone10 = normalizePhone10(phoneRaw);
  if (phone10.length !== 10) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }

  const phoneHash = await hashPhone10(phone10);
  const path = `loyaltyProfiles/${phoneHash}`;

  try {
    let cycleLength: FreePlayCycleLength = options?.cycleLength ?? 5;
    let freePlayEnabled = options?.freePlayEnabled ?? true;

    const [snap, settingsSnap] = await Promise.all([
      getDoc(doc(db, 'loyaltyProfiles', phoneHash)),
      options?.cycleLength === undefined || options?.freePlayEnabled === undefined
        ? getDoc(doc(db, 'settings', 'cafe'))
        : Promise.resolve(null),
    ]);

    if (settingsSnap && settingsSnap.exists()) {
      const sData = settingsSnap.data() as Record<string, unknown>;
      if (options?.cycleLength === undefined) {
        cycleLength = normalizeFreePlayCycleLength(sData.freePlayCycleLength);
      }
      if (options?.freePlayEnabled === undefined) {
        freePlayEnabled = sData.freePlayEnabled !== false;
      }
    }

    const paidRounds = getPaidRoundsForCycle(cycleLength);

    if (!snap.exists()) {
      return {
        phoneLast4: phone10.slice(-4),
        totalBookings: 0,
        completedCycles: 0,
        progressInCycle: 0,
        bookingsNeededForFree: paidRounds,
        freeBookingUnlocked: false,
        cycleLength,
        freePlayEnabled,
        recentBookings: [],
      };
    }

    const data = snap.data() as Record<string, unknown>;
    const metrics = computeLoyaltyMetrics(
      Number(data.totalBookings ?? 0),
      cycleLength,
      freePlayEnabled,
      typeof data.completedCycles === 'number' ? Number(data.completedCycles) : undefined
    );
    const recentRaw = Array.isArray(data.recentBookings) ? data.recentBookings : [];
    const recentBookings: LoyaltyMilestoneBooking[] = recentRaw
      .slice(0, 10)
      .map((item: Record<string, unknown>) => ({
        id: String(item.id ?? ''),
        equipmentId: item.equipmentId === 'ps4' ? 'ps4' : 'ps5',
        bookingDate: String(item.bookingDate ?? ''),
        startHour: Number(item.startHour ?? 9),
        durationHours: Number(item.durationHours ?? 1),
        status: (item.status as BookingStatus) || 'confirmed',
        isFreeReward: Boolean(item.isFreeReward),
      }));

    return {
      phoneLast4: phone10.slice(-4),
      totalBookings: metrics.totalBookings,
      completedCycles: metrics.completedCycles,
      progressInCycle: metrics.progressInCycle,
      bookingsNeededForFree: metrics.bookingsNeededForFree,
      freeBookingUnlocked: metrics.freeBookingUnlocked,
      cycleLength: metrics.cycleLength,
      freePlayEnabled: metrics.freePlayEnabled,
      recentBookings,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function firestoreCreateCustomerBooking(payload: {
  equipmentId: EquipmentId;
  bookingDate: string;
  startHour: number;
  durationHours: number;
  playersCount: number;
  dealId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
}): Promise<{ booking: BookingRecord; loyalty: BookingLoyaltySummary }> {
  const equipmentId: EquipmentId = payload.equipmentId === 'ps4' ? 'ps4' : 'ps5';
  const bookingDate = String(payload.bookingDate || '').trim();
  const startHour = snapToQuarterHour(Number(payload.startHour));
  const durationHours = Math.floor(Number(payload.durationHours));
  const playersCount = Math.floor(Number(payload.playersCount));
  const customerName = String(payload.customerName || '').trim().slice(0, 80);
  const customerPhone = String(payload.customerPhone || '').trim().slice(0, 20);
  const customerEmail = String(payload.customerEmail || '').trim().slice(0, 120);
  const notes = String(payload.notes || '').trim().slice(0, 240);
  const phone10 = normalizePhone10(customerPhone);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    throw new Error('Please choose a valid booking date.');
  }
  if (customerName.length < 2) {
    throw new Error('Please enter your name (at least 2 characters).');
  }
  if (phone10.length !== 10) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }

  const [config, availability] = await Promise.all([
    firestoreFetchPublicConfig(false),
    firestoreFetchAvailability(bookingDate),
  ]);

  if (!config.settings.isCafeOpen) {
    const reasonText = config.settings.closureReason.trim();
    throw new Error(
      reasonText
        ? `JOYSTIQ is currently closed: ${reasonText}`
        : 'JOYSTIQ is currently closed and not accepting online bookings right now.'
    );
  }

  const eq = config.equipment.find((e) => e.id === equipmentId);
  if (!eq) {
    throw new Error('Selected equipment is unavailable.');
  }
  if (playersCount < 1 || playersCount > eq.maxCapacity) {
    throw new Error(`Maximum ${eq.maxCapacity} simultaneous players allowed on ${eq.name}.`);
  }
  if (
    startHour < config.settings.openHour - 1e-9 ||
    startHour > 23.75 ||
    durationHours < 1 ||
    durationHours > 24 ||
    startHour + durationHours > config.settings.closeHour + 1e-9
  ) {
    throw new Error(
      `Selected time slot falls outside operating hours (${config.settings.operatingHoursLabel}).`
    );
  }

  const windowEval = evaluateTimeWindowCapacity({
    equipmentId,
    maxCapacity: eq.maxCapacity,
    startHour,
    durationHours,
    playersCount,
    openHour: config.settings.openHour,
    closeHour: config.settings.closeHour,
    disabledHours: config.settings.disabledHours,
    allocations: availability.allocations,
    blocks: availability.blocks,
  });

  if (windowEval.crossesClosedSlot) {
    throw new Error(
      `The ${formatHourLabel(startHour)} – ${formatHourLabel(startHour + durationHours)} window overlaps a closed time slot. Please choose another start time.`
    );
  }

  if (!windowEval.canBook) {
    throw new Error(
      `Insufficient capacity during ${formatHourLabel(startHour)} – ${formatHourLabel(
        startHour + durationHours
      )} for ${playersCount} player${playersCount > 1 ? 's' : ''}. Please select another time.`
    );
  }

  // Compute pricing
  let dealId: string | null = null;
  let dealTitle: string | null = null;
  let regularAmount = 0;
  let finalAmount = 0;
  let savingsAmount = 0;

  if (payload.dealId) {
    const deal = config.groupDeals.find(
      (d) =>
        d.id === payload.dealId &&
        d.active &&
        d.equipmentId === equipmentId &&
        d.playersCount === playersCount &&
        d.durationHours === durationHours
    );
    if (deal) {
      dealId = deal.id;
      dealTitle = deal.title;
      regularAmount = Math.round(deal.regularPrice);
      finalAmount = Math.round(deal.dealPrice);
      savingsAmount = Math.max(0, regularAmount - finalAmount);
    }
  }

  if (!dealId) {
    const calc = calculateSessionPrice(eq, durationHours, playersCount);
    regularAmount = Math.round(calc.regularTotal);
    finalAmount = Math.round(calc.finalTotal);
    savingsAmount = Math.max(0, regularAmount - finalAmount);
  }

  // Check loyalty profile for automatic 5th- or 10th-booking FREE repeating reward
  const freePlayEnabled = config.settings.freePlayEnabled;
  const cycleLength = normalizeFreePlayCycleLength(config.settings.freePlayCycleLength);
  const paidRounds = getPaidRoundsForCycle(cycleLength);

  const phoneHash = await hashPhone10(phone10);
  const loyaltyRef = doc(db, 'loyaltyProfiles', phoneHash);
  let existingLoyalty: Record<string, unknown> | null = null;
  try {
    const loyaltySnap = await getDoc(loyaltyRef);
    if (loyaltySnap.exists()) {
      existingLoyalty = loyaltySnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `loyaltyProfiles/${phoneHash}`);
  }

  const previousTotal = existingLoyalty ? Math.max(0, Number(existingLoyalty.totalBookings ?? 0)) : 0;
  const previousCompletedCycles = existingLoyalty
    ? Math.max(0, Math.floor(Number(existingLoyalty.completedCycles ?? 0)))
    : 0;
  const isFreeReward = freePlayEnabled && previousTotal % cycleLength === paidRounds;

  if (isFreeReward) {
    dealId = getLoyaltyDealId(cycleLength);
    dealTitle = getLoyaltyDealTitle(cycleLength);
    finalAmount = 0;
    savingsAmount = regularAmount;
  }

  const bookingId = generateBookingId(bookingDate);
  const receiptKey = await hashReceiptKey(bookingId, phone10);
  const nowServer = serverTimestamp();

  const nextTotal = previousTotal + 1;
  const nextCompletedCycles = Math.min(
    Math.floor(nextTotal / 5),
    previousCompletedCycles + (isFreeReward ? 1 : 0)
  );
  const nextMetrics = computeLoyaltyMetrics(
    nextTotal,
    cycleLength,
    freePlayEnabled,
    nextCompletedCycles
  );
  const prevRecent =
    existingLoyalty && Array.isArray(existingLoyalty.recentBookings)
      ? (existingLoyalty.recentBookings as LoyaltyMilestoneBooking[])
      : [];

  const newMilestoneEntry: LoyaltyMilestoneBooking = {
    id: bookingId,
    equipmentId,
    bookingDate,
    startHour,
    durationHours,
    status: 'confirmed',
    isFreeReward,
  };
  const nextRecent = [newMilestoneEntry, ...prevRecent].slice(0, 10);

  const batch = writeBatch(db);

  batch.set(doc(db, 'bookings', bookingId), {
    id: bookingId,
    equipmentId,
    bookingDate,
    startHour,
    durationHours,
    playersCount,
    dealId,
    dealTitle,
    customerName,
    customerPhone: phone10,
    phoneHash,
    receiptKey,
    customerEmail,
    notes,
    regularAmount,
    finalAmount,
    savingsAmount,
    status: 'confirmed',
    paymentStatus: 'pay_at_venue',
    source: 'online',
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  batch.set(doc(db, 'slotAllocations', bookingId), {
    bookingId,
    equipmentId,
    bookingDate,
    startHour,
    durationHours,
    playersCount,
    active: true,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  batch.set(doc(db, 'bookingReceipts', receiptKey), {
    bookingId,
    equipmentId,
    bookingDate,
    startHour,
    durationHours,
    playersCount,
    dealTitle,
    regularAmount,
    finalAmount,
    savingsAmount,
    status: 'confirmed',
    paymentStatus: 'pay_at_venue',
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  if (!existingLoyalty) {
    batch.set(loyaltyRef, {
      phoneLast4: phone10.slice(-4),
      totalBookings: 1,
      completedCycles: 0,
      lastBookingId: bookingId,
      recentBookings: nextRecent,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } else {
    batch.update(loyaltyRef, {
      totalBookings: nextMetrics.totalBookings,
      completedCycles: nextMetrics.completedCycles,
      lastBookingId: bookingId,
      recentBookings: nextRecent,
      updatedAt: nowServer,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }

  // Remember customer mobile number & name locally for seamless return visits
  rememberCustomerLocally(phone10, customerName);

  const nowIso = new Date().toISOString();
  return {
    booking: {
      id: bookingId,
      equipmentId,
      bookingDate,
      startHour,
      durationHours,
      playersCount,
      dealId,
      dealTitle,
      customerName,
      customerPhone: phone10,
      customerEmail,
      notes,
      regularAmount,
      finalAmount,
      savingsAmount,
      status: 'confirmed',
      paymentStatus: 'pay_at_venue',
      source: 'online',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    loyalty: {
      previousBookings: previousTotal,
      totalBookings: nextMetrics.totalBookings,
      completedCycles: nextMetrics.completedCycles,
      progressInCycle: nextMetrics.progressInCycle,
      bookingsNeededForFree: nextMetrics.bookingsNeededForFree,
      freeBookingUnlocked: nextMetrics.freeBookingUnlocked,
      cycleLength: nextMetrics.cycleLength,
      freePlayEnabled: nextMetrics.freePlayEnabled,
      wasFreeReward: isFreeReward,
      playedPreviously: previousTotal > 0,
    },
  };
}

export async function firestoreLookupCustomerBooking(
  refRaw: string,
  phoneRaw: string
): Promise<{ booking: BookingRecord }> {
  const ref = String(refRaw || '').trim().toUpperCase();
  const phone10 = normalizePhone10(phoneRaw);
  if (!ref || phone10.length !== 10) {
    throw new Error('Enter both your Booking Reference ID and 10-digit mobile number.');
  }

  const receiptKey = await hashReceiptKey(ref, phone10);
  const path = `bookingReceipts/${receiptKey}`;
  try {
    const snap = await getDoc(doc(db, 'bookingReceipts', receiptKey));
    if (!snap.exists()) {
      throw new Error('No booking found matching that Reference ID and mobile number.');
    }
    const raw = snap.data() as Record<string, unknown>;
    return {
      booking: {
        id: String(raw.bookingId ?? ref),
        equipmentId: raw.equipmentId === 'ps4' ? 'ps4' : 'ps5',
        bookingDate: String(raw.bookingDate ?? ''),
        startHour: Number(raw.startHour ?? 9),
        durationHours: Number(raw.durationHours ?? 1),
        playersCount: Number(raw.playersCount ?? 1),
        dealId: null,
        dealTitle: typeof raw.dealTitle === 'string' ? raw.dealTitle : null,
        customerName: 'JOYSTIQ Player',
        customerPhone: `••••••${phone10.slice(-4)}`,
        customerEmail: '',
        notes: '',
        regularAmount: Number(raw.regularAmount ?? 0),
        finalAmount: Number(raw.finalAmount ?? 0),
        savingsAmount: Number(raw.savingsAmount ?? 0),
        status: (raw.status as BookingStatus) || 'confirmed',
        paymentStatus: (raw.paymentStatus as PaymentStatus) || 'pay_at_venue',
        source: 'online',
        createdAt: timestampToIso(raw.createdAt),
        updatedAt: timestampToIso(raw.updatedAt),
      },
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No booking found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// --- ADMIN OPERATIONS (Require verified Google Admin Sign-In) ---

function requireSignedInAdmin() {
  if (!auth.currentUser) {
    throw new Error('Admin authentication required. Please sign in to continue.');
  }
}

function isCurrentUserOwner(): boolean {
  return Boolean(
    auth.currentUser?.emailVerified &&
      auth.currentUser.email &&
      auth.currentUser.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()
  );
}

function requireSignedInOwner() {
  requireSignedInAdmin();
  if (!isCurrentUserOwner()) {
    throw new Error('Owner access required for this action.');
  }
}

const CLOSE_22_MIGRATION_KEY = 'joystiq_close_hour_22_applied';

export async function firestoreEnsureDefaultCloseHour22(): Promise<boolean> {
  if (!isCurrentUserOwner()) return false;
  try {
    if (window.localStorage.getItem(CLOSE_22_MIGRATION_KEY) === '1') {
      return false;
    }
  } catch {
    // Ignore storage access errors
  }

  try {
    const settingsRef = doc(db, 'settings', 'cafe');
    const snap = await getDoc(settingsRef);
    let updated = false;
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      const currentClose = Number(data.closeHour ?? 22);
      const currentOpen = snapToHalfHour(Number(data.openHour ?? DEFAULT_SETTINGS.openHour));
      if (currentClose === 21) {
        await updateDoc(settingsRef, {
          closeHour: 22,
          operatingHoursLabel: `${formatHourLabel(currentOpen)} to 10:00 PM`,
          updatedAt: serverTimestamp(),
        });
        updated = true;
      }
    }
    try {
      window.localStorage.setItem(CLOSE_22_MIGRATION_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
    return updated;
  } catch {
    return false;
  }
}

async function ensureAdminBaseSeeded(): Promise<void> {
  requireSignedInAdmin();
  const settingsRef = doc(db, 'settings', 'cafe');
  const settingsSnap = await getDoc(settingsRef);
  if (settingsSnap.exists()) return;

  const batch = writeBatch(db);
  const nowServer = serverTimestamp();

  batch.set(settingsRef, {
    businessName: DEFAULT_SETTINGS.businessName,
    locationAddress: DEFAULT_SETTINGS.locationAddress,
    openHour: DEFAULT_SETTINGS.openHour,
    closeHour: DEFAULT_SETTINGS.closeHour,
    operatingHoursLabel: DEFAULT_SETTINGS.operatingHoursLabel,
    disabledHours: [],
    whatsappNumber: DEFAULT_SETTINGS.whatsappNumber,
    whatsappPrefill: DEFAULT_SETTINGS.whatsappPrefill,
    mapsSearchUrl: DEFAULT_SETTINGS.mapsSearchUrl,
    mapsDirectionsUrl: DEFAULT_SETTINGS.mapsDirectionsUrl,
    groupDealsTitle: DEFAULT_SETTINGS.groupDealsTitle,
    isCafeOpen: true,
    closureReason: '',
    freePlayEnabled: true,
    freePlayCycleLength: 5,
    hasCustomLogo: false,
    logoVersion: 1,
    updatedAt: nowServer,
  });

  for (const eq of DEFAULT_EQUIPMENT) {
    const eqPayload: Record<string, unknown> = {
      id: eq.id,
      name: eq.name,
      shortName: eq.shortName,
      consolesCount: eq.consolesCount,
      maxCapacity: eq.maxCapacity,
      capacityLabel: eq.capacityLabel,
      hourlyRate: eq.hourlyRate,
      offer2h: eq.offer2h,
      offer3h: eq.offer3h,
      offer4h: eq.offer4h,
      extendedRule: eq.extendedRule,
      specs: eq.specs,
      popularGames: eq.popularGames,
      updatedAt: nowServer,
    };
    if (eq.sharedPoolNote) {
      eqPayload.sharedPoolNote = eq.sharedPoolNote;
    }
    batch.set(doc(db, 'equipment', eq.id), eqPayload);
  }

  for (const deal of DEFAULT_GROUP_DEALS) {
    batch.set(doc(db, 'groupDeals', deal.id), {
      id: deal.id,
      title: deal.title,
      subtitle: deal.subtitle,
      equipmentId: deal.equipmentId,
      playersCount: deal.playersCount,
      durationHours: deal.durationHours,
      regularPrice: deal.regularPrice,
      dealPrice: deal.dealPrice,
      highlights: deal.highlights,
      bookingType: deal.bookingType,
      active: deal.active,
      sortOrder: deal.sortOrder,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/cafe');
  }
}

export async function firestoreFetchAdminDashboard(focusDate: string) {
  requireSignedInAdmin();
  const role: AdminRole = isCurrentUserOwner() ? 'owner' : 'employee';

  try {
    if (role === 'owner') {
      await ensureAdminBaseSeeded();
    }

    const [config, availability, bookingsSnap, blocksSnap, staffSnap, staffUsersSnap, selfStaffSnap] =
      await Promise.all([
        firestoreFetchPublicConfig(true),
        firestoreFetchAvailability(focusDate),
        getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'blockedSlots'), orderBy('createdAt', 'desc'), limit(100))),
        role === 'owner'
          ? getDocs(query(collection(db, 'staffEmails'), orderBy('createdAt', 'desc'), limit(50)))
          : Promise.resolve(null),
        role === 'owner'
          ? getDocs(query(collection(db, 'staffUsers'), orderBy('createdAt', 'desc'), limit(50)))
          : Promise.resolve(null),
        role === 'employee' && auth.currentUser?.uid
          ? getDoc(doc(db, 'staffUsers', auth.currentUser.uid)).catch(() => null)
          : Promise.resolve(null),
      ]);

    const bookings = bookingsSnap.docs.map((d) =>
      mapBookingDoc(d.id, d.data() as Record<string, unknown>)
    );
    const blocks = blocksSnap.docs.map((d) =>
      mapBlockDoc(d.id, d.data() as Record<string, unknown>)
    );
    const staffMembers: StaffMemberRecord[] = staffSnap
      ? staffSnap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            email: String(raw.email ?? d.id),
            name: String(raw.name ?? 'Employee'),
            role: 'employee' as const,
            addedBy: String(raw.addedBy ?? PRIMARY_ADMIN_EMAIL),
            createdAt: timestampToIso(raw.createdAt),
          };
        })
      : [];

    const staffUsers: StaffUserRecord[] = staffUsersSnap
      ? staffUsersSnap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            uid: String(raw.uid ?? d.id),
            loginId: String(raw.loginId ?? ''),
            authEmail: String(raw.authEmail ?? ''),
            name: String(raw.name ?? 'Employee'),
            role: 'employee' as const,
            active: raw.active !== false,
            addedBy: String(raw.addedBy ?? PRIMARY_ADMIN_EMAIL),
            createdAt: timestampToIso(raw.createdAt),
            updatedAt: timestampToIso(raw.updatedAt),
          };
        })
      : [];

    let currentStaffProfile: { name: string; loginId: string; authMethod: 'google' | 'password' } | null =
      null;
    if (role === 'employee') {
      if (selfStaffSnap && selfStaffSnap.exists()) {
        const raw = selfStaffSnap.data() as Record<string, unknown>;
        currentStaffProfile = {
          name: String(raw.name ?? 'Employee'),
          loginId: String(raw.loginId ?? auth.currentUser?.email ?? ''),
          authMethod: 'password',
        };
      } else if (auth.currentUser?.email) {
        currentStaffProfile = {
          name: auth.currentUser.displayName || 'Employee',
          loginId: auth.currentUser.email,
          authMethod: 'google',
        };
      }
    }

    const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
    const todayActive = activeBookings.filter((b) => b.bookingDate === focusDate);
    const todayRevenue = todayActive.reduce((sum, b) => sum + b.finalAmount, 0);
    const confirmedRevenue = activeBookings.reduce((sum, b) => sum + b.finalAmount, 0);
    const paidRevenue = activeBookings
      .filter((b) => b.paymentStatus === 'paid')
      .reduce((sum, b) => sum + b.finalAmount, 0);

    return {
      role,
      focusDate,
      metrics: {
        todayBookingsCount: todayActive.length,
        todayRevenue,
        totalActiveBookings: activeBookings.filter(
          (b) => b.status === 'confirmed' || b.status === 'checked_in'
        ).length,
        confirmedRevenue,
        paidRevenue,
      },
      availability,
      bookings,
      blocks,
      equipment: config.equipment,
      groupDeals: config.groupDeals,
      settings: config.settings,
      staffMembers,
      staffUsers,
      currentStaffProfile,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bookings');
  }
}

export async function firestoreAdminCreateWalkInBooking(payload: {
  equipmentId: EquipmentId;
  bookingDate: string;
  startHour: number;
  durationHours: number;
  playersCount: number;
  customerName: string;
  customerPhone: string;
  notes?: string;
  paymentStatus: PaymentStatus;
}): Promise<{ booking: BookingRecord }> {
  requireSignedInAdmin();

  const equipmentId: EquipmentId = payload.equipmentId === 'ps4' ? 'ps4' : 'ps5';
  const bookingDate = String(payload.bookingDate || '').trim();
  const startHour = snapToQuarterHour(Number(payload.startHour));
  const durationHours = Math.floor(Number(payload.durationHours));
  const playersCount = Math.floor(Number(payload.playersCount));
  const customerName = String(payload.customerName || '').trim().slice(0, 80);
  const rawPhone = String(payload.customerPhone || 'Walk-in').trim().slice(0, 20);
  const phone10 = normalizePhone10(rawPhone);
  const notes = String(payload.notes || '').trim().slice(0, 240);
  const paymentStatus: PaymentStatus =
    payload.paymentStatus === 'paid' || payload.paymentStatus === 'refunded'
      ? payload.paymentStatus
      : 'pay_at_venue';

  const [config, availability] = await Promise.all([
    firestoreFetchPublicConfig(true),
    firestoreFetchAvailability(bookingDate),
  ]);
  const eq = config.equipment.find((e) => e.id === equipmentId);
  if (!eq) throw new Error('Invalid equipment selected.');
  if (playersCount < 1 || playersCount > eq.maxCapacity) {
    throw new Error(`Maximum ${eq.maxCapacity} simultaneous players allowed on ${eq.name}.`);
  }
  if (
    startHour < config.settings.openHour - 1e-9 ||
    startHour > 23.75 ||
    durationHours < 1 ||
    durationHours > 24 ||
    startHour + durationHours > config.settings.closeHour + 1e-9
  ) {
    throw new Error(
      `Selected time slot falls outside operating hours (${config.settings.operatingHoursLabel}).`
    );
  }

  const windowEval = evaluateTimeWindowCapacity({
    equipmentId,
    maxCapacity: eq.maxCapacity,
    startHour,
    durationHours,
    playersCount,
    openHour: config.settings.openHour,
    closeHour: config.settings.closeHour,
    disabledHours: config.settings.disabledHours,
    allocations: availability.allocations,
    blocks: availability.blocks,
  });

  if (windowEval.crossesClosedSlot || !windowEval.canBook) {
    throw new Error(
      `Insufficient capacity or disabled slot during ${formatHourLabel(startHour)} – ${formatHourLabel(
        startHour + durationHours
      )}.`
    );
  }

  const calc = calculateSessionPrice(eq, durationHours, playersCount);
  let regularAmount = Math.round(calc.regularTotal);
  let finalAmount = Math.round(calc.finalTotal);
  let savingsAmount = Math.max(0, regularAmount - finalAmount);
  let dealId: string | null = null;
  let dealTitle: string | null = null;

  const bookingId = generateBookingId(bookingDate);
  const phoneHash = phone10 ? await hashPhone10(phone10) : '';
  const receiptKey = phone10 ? await hashReceiptKey(bookingId, phone10) : '';
  const nowServer = serverTimestamp();

  const freePlayEnabled = config.settings.freePlayEnabled;
  const cycleLength = normalizeFreePlayCycleLength(config.settings.freePlayCycleLength);
  const paidRounds = getPaidRoundsForCycle(cycleLength);

  let existingLoyalty: Record<string, unknown> | null = null;
  let isFreeReward = false;
  if (phoneHash) {
    const snap = await getDoc(doc(db, 'loyaltyProfiles', phoneHash));
    if (snap.exists()) {
      existingLoyalty = snap.data() as Record<string, unknown>;
    }
    const prevTotal = existingLoyalty ? Math.max(0, Number(existingLoyalty.totalBookings ?? 0)) : 0;
    isFreeReward = freePlayEnabled && prevTotal % cycleLength === paidRounds;
    if (isFreeReward) {
      dealId = getLoyaltyDealId(cycleLength);
      dealTitle = getLoyaltyDealTitle(cycleLength);
      finalAmount = 0;
      savingsAmount = regularAmount;
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'bookings', bookingId), {
    id: bookingId,
    equipmentId,
    bookingDate,
    startHour,
    durationHours,
    playersCount,
    dealId,
    dealTitle,
    customerName: customerName.length >= 2 ? customerName : 'Walk-In Player',
    customerPhone: phone10 || rawPhone || 'Walk-in',
    phoneHash,
    receiptKey,
    customerEmail: '',
    notes,
    regularAmount,
    finalAmount,
    savingsAmount,
    status: 'confirmed',
    paymentStatus,
    source: 'walk_in',
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  batch.set(doc(db, 'slotAllocations', bookingId), {
    bookingId,
    equipmentId,
    bookingDate,
    startHour,
    durationHours,
    playersCount,
    active: true,
    createdAt: nowServer,
    updatedAt: nowServer,
  });

  if (receiptKey) {
    batch.set(doc(db, 'bookingReceipts', receiptKey), {
      bookingId,
      equipmentId,
      bookingDate,
      startHour,
      durationHours,
      playersCount,
      dealTitle,
      regularAmount,
      finalAmount,
      savingsAmount,
      status: 'confirmed',
      paymentStatus,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  }

  if (phoneHash && phone10) {
    const loyaltyRef = doc(db, 'loyaltyProfiles', phoneHash);
    const prevTotal = existingLoyalty ? Math.max(0, Number(existingLoyalty.totalBookings ?? 0)) : 0;
    const prevCycles = existingLoyalty
      ? Math.max(0, Math.floor(Number(existingLoyalty.completedCycles ?? 0)))
      : 0;
    const nextTotal = prevTotal + 1;
    const nextCycles = Math.min(Math.floor(nextTotal / 5), prevCycles + (isFreeReward ? 1 : 0));
    const prevRecent =
      existingLoyalty && Array.isArray(existingLoyalty.recentBookings)
        ? (existingLoyalty.recentBookings as LoyaltyMilestoneBooking[])
        : [];
    const nextRecent = [
      {
        id: bookingId,
        equipmentId,
        bookingDate,
        startHour,
        durationHours,
        status: 'confirmed' as BookingStatus,
        isFreeReward,
      },
      ...prevRecent,
    ].slice(0, 10);

    if (!existingLoyalty) {
      batch.set(loyaltyRef, {
        phoneLast4: phone10.slice(-4),
        totalBookings: 1,
        completedCycles: 0,
        lastBookingId: bookingId,
        recentBookings: nextRecent,
        createdAt: nowServer,
        updatedAt: nowServer,
      });
    } else {
      batch.update(loyaltyRef, {
        totalBookings: nextTotal,
        completedCycles: nextCycles,
        lastBookingId: bookingId,
        recentBookings: nextRecent,
        updatedAt: nowServer,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    booking: {
      id: bookingId,
      equipmentId,
      bookingDate,
      startHour,
      durationHours,
      playersCount,
      dealId,
      dealTitle,
      customerName: customerName.length >= 2 ? customerName : 'Walk-In Player',
      customerPhone: phone10 || rawPhone || 'Walk-in',
      customerEmail: '',
      notes,
      regularAmount,
      finalAmount,
      savingsAmount,
      status: 'confirmed',
      paymentStatus,
      source: 'walk_in',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

export async function firestoreAdminUpdateBooking(
  bookingId: string,
  patch: { status?: BookingStatus; paymentStatus?: PaymentStatus; notes?: string }
): Promise<{ booking: BookingRecord }> {
  requireSignedInAdmin();

  const bookingRef = doc(db, 'bookings', bookingId);
  try {
    const snap = await getDoc(bookingRef);
    if (!snap.exists()) {
      throw new Error('Booking not found.');
    }
    const existing = snap.data() as Record<string, unknown>;
    const prevStatus = (existing.status as BookingStatus) || 'confirmed';
    const nextStatus = patch.status ?? prevStatus;
    const nextPayment = patch.paymentStatus ?? ((existing.paymentStatus as PaymentStatus) || 'pay_at_venue');
    const nextNotes = patch.notes !== undefined ? patch.notes.slice(0, 240) : String(existing.notes ?? '');
    const nowServer = serverTimestamp();

    const batch = writeBatch(db);
    batch.update(bookingRef, {
      status: nextStatus,
      paymentStatus: nextPayment,
      notes: nextNotes,
      updatedAt: nowServer,
    });

    const allocRef = doc(db, 'slotAllocations', bookingId);
    const allocSnap = await getDoc(allocRef);
    if (allocSnap.exists()) {
      batch.update(allocRef, {
        active: nextStatus !== 'cancelled',
        updatedAt: nowServer,
      });
    }

    const receiptKey = typeof existing.receiptKey === 'string' ? existing.receiptKey : '';
    if (receiptKey) {
      const receiptRef = doc(db, 'bookingReceipts', receiptKey);
      const receiptSnap = await getDoc(receiptRef);
      if (receiptSnap.exists()) {
        batch.update(receiptRef, {
          status: nextStatus,
          paymentStatus: nextPayment,
          updatedAt: nowServer,
        });
      }
    }

    // Keep loyalty streak accurate if booking is cancelled or un-cancelled
    const phoneHash = typeof existing.phoneHash === 'string' ? existing.phoneHash : '';
    if (phoneHash && prevStatus !== nextStatus && (prevStatus === 'cancelled' || nextStatus === 'cancelled')) {
      const loyaltyRef = doc(db, 'loyaltyProfiles', phoneHash);
      const loyaltySnap = await getDoc(loyaltyRef);
      if (loyaltySnap.exists()) {
        const lData = loyaltySnap.data() as Record<string, unknown>;
        const delta = nextStatus === 'cancelled' ? -1 : 1;
        const nextTotal = Math.max(0, Number(lData.totalBookings ?? 0) + delta);
        const wasFreeBooking =
          existing.dealId === 'loyalty-5th-free' || existing.dealId === 'loyalty-10th-free';
        const prevCycles = Math.max(0, Math.floor(Number(lData.completedCycles ?? 0)));
        const nextCycles = Math.max(
          0,
          Math.min(Math.floor(nextTotal / 5), prevCycles + (wasFreeBooking ? delta : 0))
        );
        const recent = Array.isArray(lData.recentBookings)
          ? (lData.recentBookings as LoyaltyMilestoneBooking[]).map((item) =>
              item.id === bookingId ? { ...item, status: nextStatus } : item
            )
          : [];
        batch.update(loyaltyRef, {
          totalBookings: nextTotal,
          completedCycles: nextCycles,
          recentBookings: recent.slice(0, 10),
          lastBookingId: String(lData.lastBookingId ?? bookingId),
          updatedAt: nowServer,
        });
      }
    }

    await batch.commit();
    const mapped = mapBookingDoc(bookingId, {
      ...existing,
      status: nextStatus,
      paymentStatus: nextPayment,
      notes: nextNotes,
    });
    return { booking: mapped };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function firestoreAdminDeleteBooking(bookingId: string): Promise<void> {
  requireSignedInAdmin();

  const bookingRef = doc(db, 'bookings', bookingId);
  try {
    const snap = await getDoc(bookingRef);
    const batch = writeBatch(db);
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const receiptKey = typeof existing.receiptKey === 'string' ? existing.receiptKey : '';
      if (receiptKey) {
        batch.delete(doc(db, 'bookingReceipts', receiptKey));
      }
      const phoneHash = typeof existing.phoneHash === 'string' ? existing.phoneHash : '';
      if (phoneHash && existing.status !== 'cancelled') {
        const loyaltyRef = doc(db, 'loyaltyProfiles', phoneHash);
        const loyaltySnap = await getDoc(loyaltyRef);
        if (loyaltySnap.exists()) {
          const lData = loyaltySnap.data() as Record<string, unknown>;
          const nextTotal = Math.max(0, Number(lData.totalBookings ?? 0) - 1);
          const wasFreeBooking =
            existing.dealId === 'loyalty-5th-free' || existing.dealId === 'loyalty-10th-free';
          const prevCycles = Math.max(0, Math.floor(Number(lData.completedCycles ?? 0)));
          const nextCycles = Math.max(
            0,
            Math.min(Math.floor(nextTotal / 5), prevCycles - (wasFreeBooking ? 1 : 0))
          );
          const recent = Array.isArray(lData.recentBookings)
            ? (lData.recentBookings as LoyaltyMilestoneBooking[]).filter((item) => item.id !== bookingId)
            : [];
          batch.update(loyaltyRef, {
            totalBookings: nextTotal,
            completedCycles: nextCycles,
            recentBookings: recent.slice(0, 10),
            lastBookingId: String(lData.lastBookingId ?? bookingId),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    batch.delete(bookingRef);
    batch.delete(doc(db, 'slotAllocations', bookingId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bookings/${bookingId}`);
  }
}

export async function firestoreAdminCreateBlock(payload: {
  equipmentId: EquipmentId;
  blockDate: string;
  startHour: number;
  endHour: number;
  unitsBlocked: number;
  reason: string;
}): Promise<void> {
  requireSignedInAdmin();
  const id = generateSafeId('blk');
  const path = `blockedSlots/${id}`;
  const safeStart = Math.max(0, Math.min(23.75, snapToQuarterHour(payload.startHour)));
  const safeEnd = Math.max(safeStart + 0.5, Math.min(24, snapToQuarterHour(payload.endHour)));
  try {
    await setDoc(doc(db, 'blockedSlots', id), {
      id,
      equipmentId: payload.equipmentId === 'ps4' ? 'ps4' : 'ps5',
      blockDate: payload.blockDate,
      startHour: safeStart,
      endHour: safeEnd,
      unitsBlocked: Math.max(1, Math.min(20, Math.floor(payload.unitsBlocked))),
      reason: String(payload.reason || 'Maintenance hold').trim().slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function firestoreAdminDeleteBlock(blockId: string): Promise<void> {
  requireSignedInAdmin();
  try {
    await deleteDoc(doc(db, 'blockedSlots', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blockedSlots/${blockId}`);
  }
}

export async function firestoreAdminUpdatePricing(
  equipmentId: EquipmentId,
  payload: {
    hourlyRate: number;
    offer2h: number;
    offer3h: number;
    offer4h: number;
    extendedRule: ExtendedPricingRule;
    consolesCount?: number;
    maxCapacity?: number;
  }
): Promise<void> {
  requireSignedInOwner();
  await ensureAdminBaseSeeded();
  const path = `equipment/${equipmentId}`;
  try {
    const fallback = DEFAULT_EQUIPMENT.find((e) => e.id === equipmentId) ?? DEFAULT_EQUIPMENT[0];
    const snap = await getDoc(doc(db, 'equipment', equipmentId));
    const current = snap.exists()
      ? sanitizeEquipmentDoc(snap.data() as Record<string, unknown>, fallback)
      : fallback;

    const nextConsolesCount =
      typeof payload.consolesCount === 'number'
        ? Math.max(1, Math.min(20, Math.floor(payload.consolesCount)))
        : current.consolesCount;
    const nextMaxCapacity =
      typeof payload.maxCapacity === 'number'
        ? Math.max(1, Math.min(20, Math.floor(payload.maxCapacity)))
        : current.maxCapacity;

    const capacityChanged =
      nextConsolesCount !== current.consolesCount || nextMaxCapacity !== current.maxCapacity;
    const computedCopy = capacityChanged
      ? buildEquipmentCapacityCopy(equipmentId, nextConsolesCount, nextMaxCapacity)
      : {
          capacityLabel: current.capacityLabel,
          sharedPoolNote: current.sharedPoolNote,
        };

    const nextDoc: Record<string, unknown> = {
      id: current.id,
      name: current.name,
      shortName: current.shortName,
      consolesCount: nextConsolesCount,
      maxCapacity: nextMaxCapacity,
      capacityLabel: computedCopy.capacityLabel,
      hourlyRate: Math.max(10, Math.round(payload.hourlyRate)),
      offer2h: Math.max(10, Math.round(payload.offer2h)),
      offer3h: Math.max(10, Math.round(payload.offer3h)),
      offer4h: Math.max(10, Math.round(payload.offer4h)),
      extendedRule:
        payload.extendedRule === 'four_hour_plus_regular'
          ? 'four_hour_plus_regular'
          : 'regular_hourly',
      specs: current.specs,
      popularGames: current.popularGames,
      updatedAt: serverTimestamp(),
    };
    if (computedCopy.sharedPoolNote) {
      nextDoc.sharedPoolNote = computedCopy.sharedPoolNote;
    }

    await setDoc(doc(db, 'equipment', equipmentId), nextDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function firestoreAdminUpdateSettings(payload: {
  groupDealsTitle?: string;
  isCafeOpen?: boolean;
  closureReason?: string;
  freePlayEnabled?: boolean;
  freePlayCycleLength?: FreePlayCycleLength;
  openHour?: number;
  closeHour?: number;
  operatingHoursLabel?: string;
  disabledHours?: number[];
}): Promise<void> {
  requireSignedInAdmin();
  if (isCurrentUserOwner()) {
    await ensureAdminBaseSeeded();
  }
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof payload.groupDealsTitle === 'string') {
      updatePayload.groupDealsTitle =
        String(payload.groupDealsTitle || 'Special Group Deals').trim().slice(0, 80) ||
        'Special Group Deals';
    }
    if (typeof payload.isCafeOpen === 'boolean') {
      updatePayload.isCafeOpen = payload.isCafeOpen;
    }
    if (typeof payload.closureReason === 'string') {
      updatePayload.closureReason = payload.closureReason.trim().slice(0, 200);
    }
    if (typeof payload.freePlayEnabled === 'boolean') {
      updatePayload.freePlayEnabled = payload.freePlayEnabled;
    }
    if (payload.freePlayCycleLength === 5 || payload.freePlayCycleLength === 10) {
      updatePayload.freePlayCycleLength = payload.freePlayCycleLength;
    }
    if (
      typeof payload.openHour === 'number' ||
      typeof payload.closeHour === 'number' ||
      Array.isArray(payload.disabledHours) ||
      typeof payload.operatingHoursLabel === 'string'
    ) {
      requireSignedInOwner();
      const existingSnap = await getDoc(doc(db, 'settings', 'cafe'));
      const existing = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : {};
      const nextOpenHour =
        typeof payload.openHour === 'number'
          ? Math.max(0, Math.min(23.5, snapToHalfHour(payload.openHour)))
          : Math.max(
              0,
              Math.min(23.5, snapToHalfHour(Number(existing.openHour ?? DEFAULT_SETTINGS.openHour)))
            );
      const nextCloseHour =
        typeof payload.closeHour === 'number'
          ? Math.max(nextOpenHour + 0.5, Math.min(24, snapToHalfHour(payload.closeHour)))
          : Math.max(
              nextOpenHour + 0.5,
              Math.min(24, snapToHalfHour(Number(existing.closeHour ?? DEFAULT_SETTINGS.closeHour)))
            );

      if (typeof payload.openHour === 'number') {
        updatePayload.openHour = nextOpenHour;
      }
      if (typeof payload.closeHour === 'number') {
        updatePayload.closeHour = nextCloseHour;
      }
      if (typeof payload.operatingHoursLabel === 'string') {
        const trimmedLabel = payload.operatingHoursLabel.trim().slice(0, 80);
        updatePayload.operatingHoursLabel =
          trimmedLabel || `${formatHourLabel(nextOpenHour)} to ${formatHourLabel(nextCloseHour)}`;
      }
      if (Array.isArray(payload.disabledHours)) {
        updatePayload.disabledHours = sanitizeDisabledHours(
          payload.disabledHours,
          nextOpenHour,
          nextCloseHour
        );
      } else if (typeof payload.openHour === 'number' || typeof payload.closeHour === 'number') {
        updatePayload.disabledHours = sanitizeDisabledHours(
          existing.disabledHours,
          nextOpenHour,
          nextCloseHour
        );
      }
    }
    await updateDoc(doc(db, 'settings', 'cafe'), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'settings/cafe');
  }
}

export async function firestoreAdminCreateDeal(payload: {
  title: string;
  subtitle: string;
  equipmentId: EquipmentId;
  playersCount: number;
  durationHours: number;
  regularPrice: number;
  dealPrice: number;
  highlights: string[];
}): Promise<void> {
  requireSignedInOwner();
  await ensureAdminBaseSeeded();
  const id = generateSafeId('deal');
  const nowServer = serverTimestamp();
  try {
    await setDoc(doc(db, 'groupDeals', id), {
      id,
      title: String(payload.title || '').trim().slice(0, 100),
      subtitle: String(payload.subtitle || '').trim().slice(0, 200),
      equipmentId: payload.equipmentId === 'ps4' ? 'ps4' : 'ps5',
      playersCount: Math.max(1, Math.min(20, Math.floor(payload.playersCount))),
      durationHours: Math.max(1, Math.min(24, Math.floor(payload.durationHours))),
      regularPrice: Math.max(0, Math.round(payload.regularPrice)),
      dealPrice: Math.max(0, Math.round(payload.dealPrice)),
      highlights: (payload.highlights || []).slice(0, 8).map((h) => String(h).slice(0, 120)),
      bookingType: 'direct',
      active: true,
      sortOrder: 50,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groupDeals/${id}`);
  }
}

export async function firestoreAdminToggleDeal(
  dealId: string,
  patch: { active?: boolean; title?: string; dealPrice?: number }
): Promise<void> {
  requireSignedInAdmin();
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.active === 'boolean') updatePayload.active = patch.active;
    if (typeof patch.title === 'string') updatePayload.title = patch.title.trim().slice(0, 100);
    if (typeof patch.dealPrice === 'number') updatePayload.dealPrice = Math.max(0, Math.round(patch.dealPrice));
    await updateDoc(doc(db, 'groupDeals', dealId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groupDeals/${dealId}`);
  }
}

export async function firestoreAdminDeleteDeal(dealId: string): Promise<void> {
  requireSignedInAdmin();
  try {
    await deleteDoc(doc(db, 'groupDeals', dealId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groupDeals/${dealId}`);
  }
}

async function compressLogoDataUrl(dataUrl: string): Promise<string> {
  if (dataUrl.length <= 350000) return dataUrl;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Unable to process logo image.'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/webp', 0.88);
      if (compressed.length > 650000) {
        reject(new Error('Compressed logo still exceeds maximum allowed size.'));
        return;
      }
      resolve(compressed);
    };
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = dataUrl;
  });
}

export async function firestoreAdminUploadLogo(dataUrl: string): Promise<void> {
  requireSignedInAdmin();
  await ensureAdminBaseSeeded();
  const compactDataUrl = await compressLogoDataUrl(dataUrl);
  const nowServer = serverTimestamp();

  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'cafe'));
    const nextVersion = Number(settingsSnap.data()?.logoVersion ?? 1) + 1;
    const batch = writeBatch(db);
    batch.set(doc(db, 'brandAssets', 'logo'), {
      dataUrl: compactDataUrl,
      updatedAt: nowServer,
    });
    batch.update(doc(db, 'settings', 'cafe'), {
      hasCustomLogo: true,
      logoVersion: nextVersion,
      updatedAt: nowServer,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'brandAssets/logo');
  }
}

export async function firestoreAdminResetLogo(): Promise<void> {
  requireSignedInAdmin();
  await ensureAdminBaseSeeded();
  const nowServer = serverTimestamp();
  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'cafe'));
    const nextVersion = Number(settingsSnap.data()?.logoVersion ?? 1) + 1;
    const batch = writeBatch(db);
    batch.delete(doc(db, 'brandAssets', 'logo'));
    batch.update(doc(db, 'settings', 'cafe'), {
      hasCustomLogo: false,
      logoVersion: nextVersion,
      updatedAt: nowServer,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'brandAssets/logo');
  }
}

export async function firestoreAdminAddStaffEmail(payload: {
  email: string;
  name: string;
}): Promise<void> {
  requireSignedInOwner();
  const normalizedEmail = String(payload.email || '').trim().toLowerCase();
  const cleanName = String(payload.name || '').trim().slice(0, 60) || 'Cafe Staff';

  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid Google email address (e.g. staff@gmail.com).');
  }
  if (normalizedEmail === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('That email is already the primary Owner account.');
  }

  const path = `staffEmails/${normalizedEmail}`;
  try {
    await setDoc(doc(db, 'staffEmails', normalizedEmail), {
      email: normalizedEmail,
      name: cleanName,
      role: 'employee',
      addedBy: auth.currentUser?.email || PRIMARY_ADMIN_EMAIL,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function firestoreAdminRemoveStaffEmail(emailRaw: string): Promise<void> {
  requireSignedInOwner();
  const normalizedEmail = String(emailRaw || '').trim().toLowerCase();
  if (!normalizedEmail) return;
  const path = `staffEmails/${normalizedEmail}`;
  try {
    await deleteDoc(doc(db, 'staffEmails', normalizedEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function firestoreAdminCreateStaffUser(payload: {
  name: string;
  loginId: string;
  password: string;
}): Promise<StaffUserRecord> {
  requireSignedInOwner();
  const cleanName = String(payload.name || '').trim().slice(0, 60);
  if (cleanName.length < 1) {
    throw new Error('Please enter the employee name.');
  }

  // Provision real Firebase Auth credentials via an isolated secondary app instance
  const { uid, loginId, authEmail } = await createStaffAuthAccount(
    payload.loginId,
    payload.password
  );

  const nowServer = serverTimestamp();
  const addedBy = auth.currentUser?.email || PRIMARY_ADMIN_EMAIL;
  const path = `staffUsers/${uid}`;
  try {
    await setDoc(doc(db, 'staffUsers', uid), {
      uid,
      loginId,
      authEmail,
      name: cleanName,
      role: 'employee',
      active: true,
      addedBy,
      createdAt: nowServer,
      updatedAt: nowServer,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    uid,
    loginId,
    authEmail,
    name: cleanName,
    role: 'employee',
    active: true,
    addedBy,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function firestoreAdminToggleStaffUser(uid: string, active: boolean): Promise<void> {
  requireSignedInOwner();
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return;
  const path = `staffUsers/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'staffUsers', cleanUid), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function firestoreAdminDeleteStaffUser(uid: string): Promise<void> {
  requireSignedInOwner();
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return;
  const path = `staffUsers/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'staffUsers', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
