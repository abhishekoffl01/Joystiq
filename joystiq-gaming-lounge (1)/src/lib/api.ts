import type {
  AdminRole,
  AvailabilityResponse,
  BookingLoyaltySummary,
  BookingRecord,
  BookingStatus,
  EquipmentId,
  ExtendedPricingRule,
  FreePlayCycleLength,
  GroupDeal,
  LoyaltyStatusResponse,
  PaymentStatus,
  PublicConfigResponse,
  StaffMemberRecord,
  StaffUserRecord,
} from '../shared/types';
import {
  firestoreAdminAddStaffEmail,
  firestoreAdminCreateBlock,
  firestoreAdminCreateDeal,
  firestoreAdminCreateStaffUser,
  firestoreAdminCreateWalkInBooking,
  firestoreAdminDeleteBlock,
  firestoreAdminDeleteBooking,
  firestoreAdminDeleteDeal,
  firestoreAdminDeleteStaffUser,
  firestoreAdminRemoveStaffEmail,
  firestoreAdminResetLogo,
  firestoreAdminToggleDeal,
  firestoreAdminToggleStaffUser,
  firestoreAdminUpdateBooking,
  firestoreAdminUpdatePricing,
  firestoreAdminUpdateSettings,
  firestoreAdminUploadLogo,
  firestoreCreateCustomerBooking,
  firestoreFetchAdminDashboard,
  firestoreFetchAvailability,
  firestoreFetchLoyaltyStatus,
  firestoreFetchPublicConfig,
  firestoreLookupCustomerBooking,
} from './firestoreStore';

export interface AdminDashboardData {
  role: AdminRole;
  focusDate: string;
  metrics: {
    todayBookingsCount: number;
    todayRevenue: number;
    totalActiveBookings: number;
    confirmedRevenue: number;
    paidRevenue: number;
  };
  availability: AvailabilityResponse;
  bookings: BookingRecord[];
  blocks: Array<{
    id: string;
    equipmentId: EquipmentId;
    blockDate: string;
    startHour: number;
    endHour: number;
    unitsBlocked: number;
    reason: string;
    createdAt: string;
  }>;
  equipment: PublicConfigResponse['equipment'];
  groupDeals: GroupDeal[];
  settings: PublicConfigResponse['settings'];
  staffMembers: StaffMemberRecord[];
  staffUsers: StaffUserRecord[];
  currentStaffProfile: { name: string; loginId: string; authMethod: 'google' | 'password' } | null;
}

export async function fetchPublicConfig(): Promise<PublicConfigResponse> {
  return firestoreFetchPublicConfig(false);
}

export async function fetchAvailability(date: string): Promise<AvailabilityResponse> {
  return firestoreFetchAvailability(date);
}

export async function createCustomerBooking(payload: {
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
  return firestoreCreateCustomerBooking(payload);
}

export async function lookupCustomerBooking(
  ref: string,
  phone: string
): Promise<{ booking: BookingRecord }> {
  return firestoreLookupCustomerBooking(ref, phone);
}

export async function fetchLoyaltyStatus(
  phone: string,
  options?: { cycleLength?: FreePlayCycleLength; freePlayEnabled?: boolean }
): Promise<LoyaltyStatusResponse> {
  return firestoreFetchLoyaltyStatus(phone, options);
}

export async function fetchAdminDashboard(date: string): Promise<AdminDashboardData> {
  return firestoreFetchAdminDashboard(date);
}

export async function adminCreateWalkInBooking(payload: {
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
  return firestoreAdminCreateWalkInBooking(payload);
}

export async function adminUpdateBooking(
  bookingId: string,
  patch: { status?: BookingStatus; paymentStatus?: PaymentStatus; notes?: string }
): Promise<{ booking: BookingRecord }> {
  return firestoreAdminUpdateBooking(bookingId, patch);
}

export async function adminDeleteBooking(bookingId: string): Promise<void> {
  return firestoreAdminDeleteBooking(bookingId);
}

export async function adminCreateBlock(payload: {
  equipmentId: EquipmentId;
  blockDate: string;
  startHour: number;
  endHour: number;
  unitsBlocked: number;
  reason: string;
}): Promise<void> {
  return firestoreAdminCreateBlock(payload);
}

export async function adminDeleteBlock(blockId: string): Promise<void> {
  return firestoreAdminDeleteBlock(blockId);
}

export async function adminUpdatePricing(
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
  return firestoreAdminUpdatePricing(equipmentId, payload);
}

export async function adminUpdateSettings(payload: {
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
  return firestoreAdminUpdateSettings(payload);
}

export async function adminCreateDeal(payload: {
  title: string;
  subtitle: string;
  equipmentId: EquipmentId;
  playersCount: number;
  durationHours: number;
  regularPrice: number;
  dealPrice: number;
  highlights: string[];
}): Promise<void> {
  return firestoreAdminCreateDeal(payload);
}

export async function adminToggleDeal(
  dealId: string,
  patch: { active?: boolean; title?: string; dealPrice?: number }
): Promise<void> {
  return firestoreAdminToggleDeal(dealId, patch);
}

export async function adminDeleteDeal(dealId: string): Promise<void> {
  return firestoreAdminDeleteDeal(dealId);
}

export async function adminUploadLogo(dataUrl: string): Promise<void> {
  return firestoreAdminUploadLogo(dataUrl);
}

export async function adminResetLogo(): Promise<void> {
  return firestoreAdminResetLogo();
}

export async function adminAddStaffEmail(payload: { email: string; name: string }): Promise<void> {
  return firestoreAdminAddStaffEmail(payload);
}

export async function adminRemoveStaffEmail(email: string): Promise<void> {
  return firestoreAdminRemoveStaffEmail(email);
}

export async function adminCreateStaffUser(payload: {
  name: string;
  loginId: string;
  password: string;
}): Promise<StaffUserRecord> {
  return firestoreAdminCreateStaffUser(payload);
}

export async function adminToggleStaffUser(uid: string, active: boolean): Promise<void> {
  return firestoreAdminToggleStaffUser(uid, active);
}

export async function adminDeleteStaffUser(uid: string): Promise<void> {
  return firestoreAdminDeleteStaffUser(uid);
}
