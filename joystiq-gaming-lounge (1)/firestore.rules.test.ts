/**
 * JOYSTIQ Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Validates that PII isolation, atomic booking mirrors, anti-streak-fraud, and verified Admin RBAC
 * reject all 12 unauthorized payloads with PERMISSION_DENIED.
 */

export interface DirtyDozenTestCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  description: string;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenTestCase[] = [
  {
    id: 'DD-01',
    name: 'PII Blanket Read on Bookings',
    collectionPath: '/bookings/JSTQ-261208-ABCD',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin client cannot read customer phone, email, or name from /bookings.',
  },
  {
    id: 'DD-02',
    name: 'Loyalty Collection Scrape',
    collectionPath: '/loyaltyProfiles',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Public clients cannot list /loyaltyProfiles; only get by exact SHA-256 phoneHash.',
  },
  {
    id: 'DD-03',
    name: 'Booking Receipt List Scrape',
    collectionPath: '/bookingReceipts',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Public clients cannot list /bookingReceipts; only get by exact SHA-256(ref:phone10).',
  },
  {
    id: 'DD-04',
    name: 'Unverified Admin Email Spoof',
    collectionPath: '/bookings',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Auth token with email_verified: false is rejected even if email matches admin.',
  },
  {
    id: 'DD-05',
    name: 'Shadow Field Injection on Booking Create',
    collectionPath: '/bookings/JSTQ-261208-GHOST',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Extra ghost field isAdminApproved is rejected by strict hasOnly() blueprint.',
    payload: { id: 'JSTQ-261208-GHOST', isAdminApproved: true },
  },
  {
    id: 'DD-06',
    name: 'Self-Assigned Admin Privilege Escalation',
    collectionPath: '/admins/attacker-uid',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin cannot register themselves in /admins/{uid}.',
    payload: { email: 'attacker@example.com', role: 'admin' },
  },
  {
    id: 'DD-07',
    name: 'Loyalty Streak Inflation (+4 Jump)',
    collectionPath: '/loyaltyProfiles/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin cannot jump totalBookings from 1 to 4 without atomic +1 booking batch.',
    payload: { totalBookings: 4, completedCycles: 0 },
  },
  {
    id: 'DD-08',
    name: 'Orphaned Booking Without Slot Allocation',
    collectionPath: '/bookings/JSTQ-261208-ORPH',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Booking creation without atomic /slotAllocations/{bookingId} is denied via existsAfter().',
  },
  {
    id: 'DD-09',
    name: 'Client Backdated Timestamp Forgery',
    collectionPath: '/bookings/JSTQ-261208-TIME',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'createdAt and updatedAt must strictly equal serverTimestamp() (request.time).',
  },
  {
    id: 'DD-10',
    name: 'Path Variable ID Poisoning',
    collectionPath: '/bookings/invalid..id!@#$',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Document IDs failing ^[a-zA-Z0-9_\\-]+$ or exceeding 128 chars are rejected.',
  },
  {
    id: 'DD-11',
    name: 'Equipment Pricing Tamper',
    collectionPath: '/equipment/ps5',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin cannot overwrite PS5 hourlyRate to ₹1.',
    payload: { hourlyRate: 1 },
  },
  {
    id: 'DD-12',
    name: 'Online Booking Payment Status Bypass',
    collectionPath: '/bookings/JSTQ-261208-FREE',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Online customer booking cannot forge paymentStatus: "paid" or source: "walk_in".',
    payload: { source: 'walk_in', paymentStatus: 'paid' },
  },
];
