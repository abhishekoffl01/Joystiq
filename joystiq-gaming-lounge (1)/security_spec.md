# JOYSTIQ Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `/bookings/{bookingId}` holds customer contact PII (`customerName`, `customerPhone`, `customerEmail`, `notes`) and MUST NEVER be readable or listable by non-admin clients.
2. **Split-Collection Availability**: Public live hourly capacity is served strictly through non-PII `/slotAllocations/{bookingId}` and `/blockedSlots/{blockId}`.
3. **Atomic Booking Mirror**: Creating a `/bookings/{bookingId}` document MUST atomically create `/slotAllocations/{bookingId}` in the same write batch with matching `equipmentId`, `bookingDate`, `startHour`, `durationHours`, and `playersCount`.
4. **Hashed Loyalty & Lookup Privacy**: `/loyaltyProfiles/{phoneHash}` and `/bookingReceipts/{receiptKey}` are keyed by 64-char SHA-256 hashes, contain zero raw phone numbers/emails/names, disallow public `list`, and only allow `get` by exact hash key.
5. **Anti-Streak-Fraud**: Non-admin updates to `/loyaltyProfiles/{phoneHash}` can ONLY increment `totalBookings` by `+1` and MUST atomically pair with a brand-new `/bookings/{lastBookingId}` document in the same batch.
6. **Verified Admin RBAC**: Admin access requires Firebase Google Auth with `request.auth.token.email_verified == true` matching the bootstrapped owner email or a record in `/admins/{uid}`.
7. **Temporal & Immutable Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`, and immutable fields (`id`, `createdAt`, `phoneLast4`) cannot be altered on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **PII Blanket Read**: Anonymous/non-admin `get('/bookings/JSTQ-261208-ABCD')` or `list('/bookings')`.
2. **Loyalty List Scrape**: Non-admin `list('/loyaltyProfiles')` to dump customer streaks.
3. **Receipt List Scrape**: Non-admin `list('/bookingReceipts')` to enumerate booking IDs.
4. **Email Spoofing**: Auth token with `email: "abhishekoffl01@gmail.com"` and `email_verified: false` reading `/bookings`.
5. **Shadow Field Injection**: Creating `/bookings/JSTQ-261208-ABCD` with extra ghost field `isAdminApproved: true`.
6. **Self-Assigned Admin**: Non-admin creating `/admins/{uid}` with `{ email: "attacker@x.com", role: "admin" }`.
7. **Loyalty Streak Inflation**: Non-admin updating `/loyaltyProfiles/{hash}` setting `totalBookings: 9` without an atomic new booking (`+1` violated).
8. **Orphaned Booking Write**: Creating `/bookings/{id}` without atomically creating `/slotAllocations/{id}`.
9. **Client Timestamp Forgery**: Creating `/bookings/{id}` with a backdated `createdAt` not equal to `request.time`.
10. **ID Poisoning**: Creating `/bookings/invalid..id!@#...` (or 200-char ID) violating `isValidId()`.
11. **Value Poisoning / Pricing Tamper**: Non-admin updating `/equipment/ps5` to set `hourlyRate: 1`.
12. **Online Payment Bypass**: Non-admin creating `/bookings/{id}` with `paymentStatus: "paid"` or `source: "walk_in"`.
