import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  Clock,
  Gamepad2,
  Headphones,
  ShieldCheck,
  Ticket,
  Trophy,
  Tv,
  Users,
  Zap,
} from 'lucide-react';
import type { CafeSettings, EquipmentConfig, EquipmentId } from '../shared/types';
import type { BookNowPrefill } from './BookNowPage';

interface LiveSnapshotItem {
  eq: EquipmentConfig;
  available: number;
  maxCapacity: number;
  openSlotsToday: number;
  hourLabel: string;
}

interface ArenaAdShowcaseProps {
  settings: CafeSettings;
  liveFloorSnapshot: LiveSnapshotItem[];
  failedImgs: Record<string, boolean>;
  onImageError: (key: string) => void;
  onOpenBookNow: (prefill?: BookNowPrefill) => void;
  onOpenLoyalty: () => void;
}

const PROMO_IMAGES = {
  midnightHero: '/assets/promo/midnight_hero.jpg',
  skylineLeap: '/assets/promo/skyline_leap.jpg',
  thunderWarrior: '/assets/promo/thunder_warrior.jpg',
  crimsonMerc: '/assets/promo/crimson_merc.jpg',
};

const MARQUEE_ITEMS = [
  '4K 120Hz PlayStation 5 Booth',
  'Twin-Screen PlayStation 4 Squad Arena',
  'Zero Wi-Fi Lag Local Multiplayer',
  '6 Freshly Charged Wireless Controllers',
  'Instant Online Slot Lock',
  'Pay When You Arrive',
  'Pre-Installed Hit Game Library',
];

const ARENA_MODES: Record<
  'ps5' | 'ps4',
  {
    id: EquipmentId;
    tabLabel: string;
    eyebrow: string;
    headline: string;
    subcopy: string;
    imageKey: string;
    imageSrc: string;
    imageAlt: string;
    fallbackGradient: string;
    accentText: string;
    ctaLabel: string;
    playersCount: number;
    specs: { value: string; label: string }[];
  }
> = {
  ps5: {
    id: 'ps5',
    tabLabel: 'PS5 Flagship',
    eyebrow: 'FEATURED ARENA · NEXT-GEN CONSOLE POWER',
    headline: 'Your Wi-Fi Excuses Don’t Survive 4K 120Hz.',
    subcopy:
      'Leave overheating laptops and 30 FPS slideshows behind. Lock into calibrated 4K HDR visuals, DualSense adaptive triggers, and roaring lounge audio where only skill talks.',
    imageKey: 'promo-midnight',
    imageSrc: PROMO_IMAGES.midnightHero,
    imageAlt: 'Masked hero overlooking a neon midnight skyline',
    fallbackGradient: 'from-[#1e1b4b] via-[#0f172a] to-[#090912]',
    accentText: 'text-[#38BDF8]',
    ctaLabel: 'Book PS5 Booth',
    playersCount: 1,
    specs: [
      { value: '4K 120Hz', label: 'Calibrated HDR Display' },
      { value: '2 Pads', label: 'DualSense Haptic Triggers' },
      { value: '0ms', label: 'Local Input Delay' },
      { value: '1–2P', label: 'Solo or Duo Seat' },
    ],
  },
  ps4: {
    id: 'ps4',
    tabLabel: 'PS4 Squad Arena',
    eyebrow: 'MULTIPLAYER ZONE · TWIN-SCREEN RIVALRY',
    headline: 'Bring Your Squad. Break Their Ego Face-to-Face.',
    subcopy:
      'Four wireless DualShock controllers across twin lounge screens. Run heated FC 25 cups, WWE 2K25 fatal 4-ways, and late-night rematches shoulder to shoulder—zero rage-quits allowed.',
    imageKey: 'promo-thunder',
    imageSrc: PROMO_IMAGES.thunderWarrior,
    imageAlt: 'Mythic warrior wielding a frost axe beneath northern lights',
    fallbackGradient: 'from-[#164e63] via-[#0f172a] to-[#090912]',
    accentText: 'text-[#E879F9]',
    ctaLabel: 'Book Squad Arena',
    playersCount: 2,
    specs: [
      { value: '2 Screens', label: 'Twin Squad Stations' },
      { value: '4 Pads', label: 'Shared Wireless Pool' },
      { value: '60 FPS', label: 'Smooth Couch Co-Op' },
      { value: '1–4P', label: 'Full Squad Ready' },
    ],
  },
};

const QUICK_LAUNCH_GAMES: {
  title: string;
  equipmentId: EquipmentId;
  playersCount: number;
}[] = [
  { title: 'GTA V', equipmentId: 'ps5', playersCount: 1 },
  { title: 'EA FC 25', equipmentId: 'ps4', playersCount: 2 },
  { title: 'Spider-Man 2', equipmentId: 'ps5', playersCount: 1 },
  { title: 'WWE 2K25', equipmentId: 'ps4', playersCount: 2 },
  { title: 'Tekken 8', equipmentId: 'ps5', playersCount: 2 },
  { title: 'God of War Ragnarök', equipmentId: 'ps5', playersCount: 1 },
  { title: 'RDR 2', equipmentId: 'ps5', playersCount: 1 },
  { title: 'Mortal Kombat 1', equipmentId: 'ps5', playersCount: 2 },
];

const LOUNGE_FEATURES = [
  {
    icon: Tv,
    title: 'Zero-Glare 4K Lounge Screens',
    detail: 'Deep blacks, sharp HDR highlights, and fluid motion tuned for console gaming.',
  },
  {
    icon: Gamepad2,
    title: 'Sanitized, Charged Controllers',
    detail: 'Fresh DualSense and DualShock 4 pads swapped and topped up between sessions.',
  },
  {
    icon: Headphones,
    title: 'Immersive Lounge Audio & AC',
    detail: 'Crisp game sound, comfortable seating, and cool Bengaluru lounge vibes all day.',
  },
  {
    icon: ShieldCheck,
    title: 'Zero Prepayment Hassle',
    detail: 'Lock your exact time slot online in seconds and pay smoothly at the counter.',
  },
];

const SESSION_PLAYSTYLES: {
  index: string;
  title: string;
  meta: string;
  pitch: string;
  equipmentId: EquipmentId;
  playersCount: number;
  durationHours: number;
  note: string;
}[] = [
  {
    index: '01',
    title: 'Quick Drop-In',
    meta: 'PS5 · 1 Player · 1 Hr',
    pitch: 'Perfect break between classes or work for a fast story mission or quick matches.',
    equipmentId: 'ps5',
    playersCount: 1,
    durationHours: 1,
    note: 'Quick 1-hour PS5 drop-in session',
  },
  {
    index: '02',
    title: '1v1 Rivalry Set',
    meta: 'PS5 · 2 Players · 2 Hrs',
    pitch: 'Settle Tekken 8, MK1, or FC 25 bragging rights on 4K 120Hz with zero excuses.',
    equipmentId: 'ps5',
    playersCount: 2,
    durationHours: 2,
    note: '2-player 1v1 rivalry showdown',
  },
  {
    index: '03',
    title: 'Squad Takeover',
    meta: 'PS4 · 4 Players · 2 Hrs',
    pitch: 'Grab all four controllers for chaotic 2v2 football tournaments and WWE clashes.',
    equipmentId: 'ps4',
    playersCount: 4,
    durationHours: 2,
    note: '4-player PS4 squad takeover',
  },
  {
    index: '04',
    title: 'Marathon Grinder',
    meta: 'PS5 · 1–2 Players · 3 Hrs',
    pitch: 'Deep-dive into open worlds or long brackets—multi-hour deals await in Book Now.',
    equipmentId: 'ps5',
    playersCount: 1,
    durationHours: 3,
    note: '3-hour marathon lounge session',
  },
];

export function ArenaAdShowcase({
  settings,
  liveFloorSnapshot,
  failedImgs,
  onImageError,
  onOpenBookNow,
  onOpenLoyalty,
}: ArenaAdShowcaseProps) {
  const [selectedArena, setSelectedArena] = useState<'ps5' | 'ps4'>('ps5');
  const activeArena = ARENA_MODES[selectedArena];
  const liveMatch = liveFloorSnapshot.find((item) => item.eq.id === activeArena.id);

  return (
    <section id="savage-showcase" className="space-y-5 sm:space-y-6 scroll-mt-20">
      {/* 1. KINETIC AD CAMPAIGN MARQUEE STRIP */}
      <div
        aria-label="JOYSTIQ arena highlights"
        className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#101122] py-2.5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#101122] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#101122] to-transparent"
        />
        <div className="animate-campaign-marquee items-center text-[11px] sm:text-xs font-medium text-slate-300">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center shrink-0" aria-hidden={dup === 1}>
              {MARQUEE_ITEMS.map((item) => (
                <span key={`${dup}-${item}`} className="flex items-center whitespace-nowrap">
                  <span className="px-4 text-slate-200">{item}</span>
                  <span className="text-[#38BDF8]/70" aria-hidden="true">
                    ·
                  </span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 2. INTERACTIVE COMMERCIAL SPOTLIGHT — PICK YOUR ARENA */}
      <article className="relative rounded-2xl overflow-hidden border border-white/[0.09] bg-[#0B0C18] shadow-[0_18px_45px_rgba(0,0,0,0.45)]">
        {/* Background Campaign Art */}
        <div className="relative min-h-[410px] sm:min-h-[420px] flex flex-col justify-between">
          {!failedImgs[activeArena.imageKey] ? (
            <img
              key={activeArena.imageKey}
              src={activeArena.imageSrc}
              alt={activeArena.imageAlt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => onImageError(activeArena.imageKey)}
              className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300"
            />
          ) : (
            <div className={`absolute inset-0 bg-gradient-to-br ${activeArena.fallbackGradient}`} />
          )}

          {/* Measured Contrast Scrims */}
          <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#090914]/96 via-[#090914]/82 to-[#090914]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090914] via-[#090914]/78 sm:via-[#090914]/45 to-[#090914]/55 sm:to-[#090914]/25" />

          {/* Top Bar inside Ad Card: Interactive Rig Switcher + Live Floor Readout */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6 pb-0">
            <div
              role="tablist"
              aria-label="Choose PlayStation Arena"
              className="inline-flex items-center gap-1 rounded-xl border border-white/[0.12] bg-[#0B0C18]/85 p-1 backdrop-blur-md"
            >
              {(['ps5', 'ps4'] as const).map((modeKey) => {
                const mode = ARENA_MODES[modeKey];
                const isActive = selectedArena === modeKey;
                return (
                  <button
                    key={modeKey}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedArena(modeKey)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-white text-[#090914] shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode.tabLabel}
                  </button>
                );
              })}
            </div>

            {liveMatch && (
              <p className="text-[11px] sm:text-xs font-mono text-slate-300 tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                <span
                  className={
                    liveMatch.available > 0
                      ? 'text-emerald-400 font-semibold'
                      : 'text-rose-400 font-semibold'
                  }
                >
                  {liveMatch.available > 0
                    ? `${liveMatch.available}/${liveMatch.maxCapacity} open now`
                    : 'Busy this hour'}
                </span>
                <span className="mx-1.5 text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span>{liveMatch.openSlotsToday} open hrs today</span>
              </p>
            )}
          </div>

          {/* Main Ad Copy & CTA */}
          <div className="relative z-10 p-5 sm:p-7 pt-8 sm:pt-10 max-w-xl">
            <p className={`text-[11px] font-bold tracking-[0.14em] ${activeArena.accentText}`}>
              {activeArena.eyebrow}
            </p>
            <h2 className="mt-2 text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.06] drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]">
              {activeArena.headline}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-slate-200 leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              {activeArena.subcopy}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onOpenBookNow({
                    equipmentId: activeArena.id,
                    playersCount: activeArena.playersCount,
                    durationHours: 2,
                  })
                }
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white text-[#090914] px-5 py-2.5 text-xs sm:text-sm font-bold hover:bg-[#38BDF8] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{activeArena.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedArena(selectedArena === 'ps5' ? 'ps4' : 'ps5')}
                className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Compare {selectedArena === 'ps5' ? 'PS4 Squad Arena' : 'PS5 Flagship'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 4-Column Hardware Spec Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-white/[0.08] bg-[#0E0F1E]/95 divide-x divide-y sm:divide-y-0 divide-white/[0.07]">
          {activeArena.specs.map((spec) => (
            <div key={spec.label} className="px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="text-base sm:text-lg font-extrabold font-mono text-white tabular-nums leading-none">
                {spec.value}
              </p>
              <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">{spec.label}</p>
            </div>
          ))}
        </div>
      </article>

      {/* 3. ASYMMETRIC EDITORIAL AD BENTO — ARENA FEATURES */}
      <div className="space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-1">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#38BDF8]">
              WHY PLAYERS CHOOSE JOYSTIQ
            </p>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-white">
              Built Like an Arena. Feels Like Your Squad’s HQ.
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            PlayStation 5 &amp; PlayStation 4 · Open {settings.operatingHoursLabel}
          </p>
        </div>

        {/* Row 1: 7-col Visual Game Library Ad + 5-col Hardware Craft Card */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* 01. Instant Hit Library (7 cols) */}
          <article className="sm:col-span-7 group relative rounded-2xl overflow-hidden border border-white/[0.09] min-h-[320px] flex flex-col justify-end">
            {!failedImgs['promo-leap'] ? (
              <img
                src={PROMO_IMAGES.skylineLeap}
                alt="Hero leaping across a glowing midnight skyline"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => onImageError('promo-leap')}
                className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 sm:group-hover:scale-105"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#7f1d1d] to-[#090912]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090914] via-[#090914]/82 to-[#090914]/25" />

            <div className="relative z-10 p-5 sm:p-6 space-y-3.5">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] text-[#38BDF8]">
                  01. INSTANT PLAY LIBRARY
                </p>
                <h3 className="mt-1 text-xl sm:text-2xl font-bold text-white leading-tight">
                  Zero Downloads. Pick a Title and Drop In.
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md">
                  Every blockbuster is pre-installed and updated. Tap any title below to reserve a
                  console with your game ready to launch.
                </p>
              </div>

              {/* Interactive Quick-Launch Game Buttons */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_LAUNCH_GAMES.map((game) => (
                  <button
                    key={game.title}
                    type="button"
                    onClick={() =>
                      onOpenBookNow({
                        equipmentId: game.equipmentId,
                        playersCount: game.playersCount,
                        durationHours: 2,
                        gameNote: `Game request: ${game.title}`,
                      })
                    }
                    className="rounded-lg border border-white/[0.14] bg-[#0B0C18]/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 hover:border-[#38BDF8]/70 hover:bg-[#38BDF8]/15 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {game.title}
                  </button>
                ))}
              </div>
            </div>
          </article>

          {/* 02. Lounge Comfort & Gear Craft (5 cols) */}
          <article className="sm:col-span-5 rounded-2xl border border-white/[0.09] bg-[#111224] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.12em] text-[#E879F9]">
                02. PRO LOUNGE STANDARDS
              </p>
              <h3 className="mt-1 text-xl font-bold text-white leading-tight">
                Zero Clutter. Pure Comfort.
              </h3>
            </div>

            <div className="space-y-3.5">
              {LOUNGE_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-lg border border-white/[0.08] bg-[#181A33] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-[#38BDF8]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white leading-snug">{feat.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
                        {feat.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        </div>

        {/* Row 2: 5-col Couch Rivalry Feature + 7-col Instant Slot Lock Visual Ad */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* 03. Built for Couch Rivalries (5 cols) */}
          <article className="sm:col-span-5 rounded-2xl border border-white/[0.09] bg-[#111224] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.12em] text-amber-300">
                03. REAL COUCH MULTIPLAYER
              </p>
              <h3 className="mt-1 text-xl font-bold text-white leading-tight">
                Trash Talk Hits Harder In Person.
              </h3>
              <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                No muted mics or packet loss. Bring up to three friends and run side-by-side
                showdowns on big screens.
              </p>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] pt-4 text-xs text-slate-200">
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Up to 4 controllers active on our PS4 arena</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>2 DualSense controllers on the flagship PS5 booth</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Multi-hour &amp; squad deals available inside Book Now</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenBookNow({
                  equipmentId: 'ps4',
                  playersCount: 4,
                  durationHours: 2,
                  gameNote: '4-player squad rivalry session',
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8] hover:text-white transition-colors cursor-pointer whitespace-nowrap w-fit"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Reserve a 4-Player Squad Slot</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </article>

          {/* 04. Lock Your Seat Online Ad Card (7 cols) */}
          <article className="sm:col-span-7 group relative rounded-2xl overflow-hidden border border-white/[0.09] min-h-[290px] flex flex-col justify-end">
            {!failedImgs['promo-merc'] ? (
              <img
                src={PROMO_IMAGES.crimsonMerc}
                alt="Crimson tactical hero in a rain-lit neon corridor"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => onImageError('promo-merc')}
                className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 sm:group-hover:scale-105"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#4c0519] via-[#1e1b4b] to-[#090912]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090914] via-[#090914]/78 to-[#090914]/25" />
            <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#090914]/90 via-[#090914]/45 to-transparent" />

            <div className="relative z-10 p-5 sm:p-6 space-y-4">
              <div className="max-w-md">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-rose-300">
                  04. 20-SECOND BOOKING · ZERO WAITING
                </p>
                <h3 className="mt-1 text-xl sm:text-2xl font-bold text-white leading-tight">
                  Walk In Straight to Your Seat.
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
                  Check live hourly slots, pick your console and squad size, and get an instant
                  booking pass. All hourly rates and bundle offers live right inside Book Now.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-300 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
                  {settings.operatingHoursLabel}
                </span>
                <span className="text-slate-500" aria-hidden="true">
                  /
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  Instant Reference ID
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenBookNow()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_10px_28px_rgba(99,102,241,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Explore Slots &amp; Book Now</span>
              </button>
            </div>
          </article>
        </div>
      </div>

      {/* 4. PICK YOUR PLAYSTYLE — INTERACTIVE QUICK-BOOK FEATURE STRIP */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101122] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#E879F9]">
              TAILORED SESSIONS
            </p>
            <h3 className="mt-1 text-lg sm:text-xl font-bold text-white">
              Tap Your Vibe to Pre-Fill Your Seat
            </h3>
          </div>
          <span className="text-xs text-slate-400">One tap jumps straight to live slots</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SESSION_PLAYSTYLES.map((preset) => (
            <button
              key={preset.index}
              type="button"
              onClick={() =>
                onOpenBookNow({
                  equipmentId: preset.equipmentId,
                  playersCount: preset.playersCount,
                  durationHours: preset.durationHours,
                  gameNote: preset.note,
                })
              }
              className="group rounded-xl border border-white/[0.08] bg-[#14162B]/80 hover:border-[#38BDF8]/50 hover:bg-[#191C36] p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {preset.index} · {preset.meta}
                  </p>
                  <p className="mt-1 text-sm font-bold text-white group-hover:text-[#38BDF8] transition-colors">
                    {preset.title}
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-[#38BDF8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mt-0.5" />
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{preset.pitch}</p>
            </button>
          ))}
        </div>
      </div>

      {/* 5. FREE PLAY REWARD CAMPAIGN BANNER (Or Clean Closing CTA when Free Play is OFF) */}
      {settings.freePlayEnabled ? (
        <article className="relative overflow-hidden rounded-2xl border border-amber-400/30 bg-gradient-to-r from-[#1A1525] via-[#151226] to-[#1A1728] p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-400/15 blur-3xl"
          />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-lg">
              <p className="text-[11px] font-bold tracking-[0.14em] text-amber-300 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span>JOYSTIQ FREE PLAY REWARD PASS</span>
              </p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                Play {settings.freePlayCycleLength - 1} Sessions. Your{' '}
                {settings.freePlayCycleLength}th Booking Is ₹0.
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Every completed booking on your mobile number automatically earns a stamp. Hit{' '}
                {settings.freePlayCycleLength - 1} stamps and claim a completely free session—it
                even repeats after every reward.
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-col items-stretch gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenLoyalty}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#140F05] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
              >
                <Ticket className="w-4 h-4" />
                <span>Check My Free Pass</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenBookNow()}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/[0.15] bg-white/[0.04] hover:bg-white/[0.1] px-5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Start Earning Stamps</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>
      ) : (
        <article className="rounded-2xl border border-white/[0.09] bg-gradient-to-r from-[#14162B] via-[#121325] to-[#17122A] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-lg">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#38BDF8]">
              JOYSTIQ BENGALURU · {settings.operatingHoursLabel.toUpperCase()}
            </p>
            <h3 className="mt-1 text-xl sm:text-2xl font-bold text-white leading-tight">
              Play Longer. Talk Trash Louder.
            </h3>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
              Every hourly console rate, multi-hour bundle, and live slot is ready inside Book Now.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenBookNow()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-6 py-3 text-sm font-semibold text-white hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarClock className="w-4 h-4" />
            <span>Book Now</span>
          </button>
        </article>
      )}
    </section>
  );
}
