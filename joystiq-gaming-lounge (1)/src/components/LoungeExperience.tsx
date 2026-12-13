import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Gamepad2,
  Home,
  Layers,
  Menu,
  Play,
  ShieldCheck,
  Ticket,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { fetchAvailability, fetchLoyaltyStatus, lookupCustomerBooking } from '../lib/api';
import { readRememberedCustomer } from '../lib/firestoreStore';
import { formatHourLabel, formatHourRange } from '../shared/types';
import type {
  AvailabilityResponse,
  BookingRecord,
  CafeSettings,
  EquipmentConfig,
  EquipmentId,
} from '../shared/types';
import { ArenaAdShowcase } from './ArenaAdShowcase';
import type { BookNowPrefill } from './BookNowPage';
import { JoystiqLogo } from './JoystiqLogo';
import { LoyaltyPopupModal } from './LoyaltyPopupModal';
import {
  FloatingTenthFreeButton,
  MobileHeaderTenthFreeButton,
  SidebarTenthFreeButton,
} from './TenthFreeButton';
import type { TenthFreeProgressSummary } from './TenthFreeButton';

interface LoungeExperienceProps {
  settings: CafeSettings;
  equipment: EquipmentConfig[];
  realtimeVersion: number;
  onOpenBookNow: (prefill?: BookNowPrefill) => void;
}

interface HeroGameSlide {
  id: string;
  isHighlight?: boolean;
  isPortraitPoster?: boolean;
  kicker: string;
  title: string;
  savageCaption: string;
  description: string;
  image: string;
  objectPosition: string;
  accentTextClass: string;
  captionGradientClass: string;
  accentBarClass: string;
  glowRgba: string;
  primaryCta: string;
  equipmentId: EquipmentId;
  playersCount: number;
  gameNote: string;
}

const HERO_GAME_SLIDES: HeroGameSlide[] = [
  {
    id: 'slide-gta-vi',
    isHighlight: true,
    isPortraitPoster: true,
    kicker: 'HIGHLIGHT · NEXT-GEN PS5 SPOTLIGHT',
    title: 'Grand Theft Auto VI',
    savageCaption: 'Vice City calls. Answer in 4K.',
    description:
      'Leave the real world at the door. Lock in our flagship PlayStation 5 lounge seat and get ready to own Leonida.',
    image: '/assets/aistudio/GTA_6_wallpaper_cdb67915.jpeg',
    objectPosition: 'center 12%',
    accentTextClass: 'text-[#FF8FB1]',
    captionGradientClass: 'from-[#FF9A6C] via-[#F472B6] to-[#38BDF8]',
    accentBarClass: 'bg-gradient-to-b from-[#FF8C69] via-[#E879F9] to-[#38BDF8]',
    glowRgba: 'rgba(244, 114, 182, 0.24)',
    primaryCta: 'Book PS5 Seat',
    equipmentId: 'ps5',
    playersCount: 1,
    gameNote: 'Game interest: Grand Theft Auto VI / PS5',
  },
  {
    id: 'slide-gta-v',
    isPortraitPoster: true,
    kicker: 'PS5 · PS4 · OPEN WORLD CHAOS',
    title: 'Grand Theft Auto V',
    savageCaption: 'Five stars. Zero speed limits.',
    description:
      'Run Los Santos on calibrated 4K lounge screens with zero frame drops. Big heists, faster cars, louder energy.',
    image: '/assets/aistudio/download__1__7b0e38bd.jpeg',
    objectPosition: 'center 8%',
    accentTextClass: 'text-[#86EFAC]',
    captionGradientClass: 'from-[#4ADE80] via-[#FACC15] to-[#FB923C]',
    accentBarClass: 'bg-gradient-to-b from-[#4ADE80] to-[#FACC15]',
    glowRgba: 'rgba(74, 222, 128, 0.22)',
    primaryCta: 'Book to Play',
    equipmentId: 'ps5',
    playersCount: 1,
    gameNote: 'Game request: Grand Theft Auto V',
  },
  {
    id: 'slide-spider-man-2',
    isPortraitPoster: true,
    kicker: 'PLAYSTATION 5 · 4K 120HZ ACTION',
    title: "Marvel's Spider-Man 2",
    savageCaption: 'Be greater. Play ruthless.',
    description:
      'Feel every web-slingshot and symbiote slam tear through DualSense adaptive triggers on our flagship PS5 booth.',
    image: '/assets/aistudio/download__3__04dcefe1.jpeg',
    objectPosition: 'center 6%',
    accentTextClass: 'text-[#FDA4AF]',
    captionGradientClass: 'from-[#FB7185] via-[#EF4444] to-[#F8FAFC]',
    accentBarClass: 'bg-gradient-to-b from-[#EF4444] to-[#E2E8F0]',
    glowRgba: 'rgba(239, 68, 68, 0.26)',
    primaryCta: 'Book PS5 Slot',
    equipmentId: 'ps5',
    playersCount: 1,
    gameNote: "Game request: Marvel's Spider-Man 2",
  },
  {
    id: 'slide-wwe-2k25',
    isPortraitPoster: true,
    kicker: 'PS5 · PS4 · 1–4 PLAYER SQUAD',
    title: 'WWE 2K25',
    savageCaption: 'Acknowledge the ring. Break friendships.',
    description:
      'Up to four controllers, one belt. Talk trash face to face and drop finishers on the big screen with zero mercy.',
    image: '/assets/aistudio/download__4__2315894a.jpeg',
    objectPosition: 'center 16%',
    accentTextClass: 'text-[#FCA5A5]',
    captionGradientClass: 'from-[#FF4D4D] via-[#FB7185] to-[#FDE047]',
    accentBarClass: 'bg-gradient-to-b from-[#EF4444] to-[#FACC15]',
    glowRgba: 'rgba(239, 68, 68, 0.25)',
    primaryCta: 'Book Ring Match',
    equipmentId: 'ps4',
    playersCount: 2,
    gameNote: 'Game request: WWE 2K25',
  },
  {
    id: 'slide-fc-25',
    isPortraitPoster: true,
    kicker: 'PS5 · PS4 · 1–4 PLAYER SQUAD',
    title: 'EA Sports FC 25',
    savageCaption: 'Talk less. Score more.',
    description:
      'No online lag to blame here. Settle every football rivalry in 1v1 or 2v2 local cups and silence the whole squad.',
    image: '/assets/aistudio/FC27_concept_art_poster_design_9ff0864c.jpeg',
    objectPosition: 'center 12%',
    accentTextClass: 'text-[#7DD3FC]',
    captionGradientClass: 'from-[#38BDF8] via-[#93C5FD] to-[#FDE047]',
    accentBarClass: 'bg-gradient-to-b from-[#38BDF8] to-[#FACC15]',
    glowRgba: 'rgba(56, 189, 248, 0.26)',
    primaryCta: 'Book Squad Match',
    equipmentId: 'ps4',
    playersCount: 2,
    gameNote: 'Game request: EA Sports FC 25',
  },
  {
    id: 'slide-rdr-2',
    isPortraitPoster: true,
    kicker: 'PS5 · PS4 · OPEN WORLD EPIC',
    title: 'Red Dead Redemption 2',
    savageCaption: 'Outlaws never play quiet.',
    description:
      'Draw fast, ride hard, and lose yourself in cinematic HDR across the frontier with booming surround sound.',
    image: '/assets/aistudio/download__2__bf011c00.jpeg',
    objectPosition: 'center 10%',
    accentTextClass: 'text-[#FCD34D]',
    captionGradientClass: 'from-[#FDE047] via-[#F97316] to-[#EF4444]',
    accentBarClass: 'bg-gradient-to-b from-[#FACC15] to-[#EF4444]',
    glowRgba: 'rgba(245, 158, 11, 0.25)',
    primaryCta: 'Book to Play',
    equipmentId: 'ps5',
    playersCount: 1,
    gameNote: 'Game request: Red Dead Redemption 2',
  },
  {
    id: 'slide-tekken-8',
    isPortraitPoster: true,
    kicker: 'PS5 · 60 FPS NEXT-GEN FIGHTER',
    title: 'Tekken 8',
    savageCaption: 'One health bar. Zero excuses.',
    description:
      'Pure local 1v1 iron-fist heat. Frame-perfect 60 FPS combos, zero input delay, and instant rematches side by side.',
    image: '/assets/aistudio/download__5__17cc7d9d.jpeg',
    objectPosition: 'center 18%',
    accentTextClass: 'text-[#FDBA74]',
    captionGradientClass: 'from-[#FB923C] via-[#F43F5E] to-[#C084FC]',
    accentBarClass: 'bg-gradient-to-b from-[#F97316] to-[#C084FC]',
    glowRgba: 'rgba(249, 115, 22, 0.24)',
    primaryCta: 'Book 1v1 Match',
    equipmentId: 'ps5',
    playersCount: 2,
    gameNote: 'Game request: Tekken 8',
  },
  {
    id: 'slide-ragnarok',
    isPortraitPoster: true,
    kicker: 'PS5 · PS4 · MYTHIC ACTION RPG',
    title: 'God of War Ragnarök',
    savageCaption: 'Gods fall. Legends play here.',
    description:
      'Unleash the Leviathan Axe with heavy DualSense haptics, frost-sharp HDR visuals, and roaring lounge audio.',
    image: '/assets/aistudio/god-of-war-ragnarok.jpeg',
    objectPosition: 'center 8%',
    accentTextClass: 'text-[#A5F3FC]',
    captionGradientClass: 'from-[#67E8F9] via-[#38BDF8] to-[#F8FAFC]',
    accentBarClass: 'bg-gradient-to-b from-[#67E8F9] to-[#60A5FA]',
    glowRgba: 'rgba(56, 189, 248, 0.24)',
    primaryCta: 'Book to Play',
    equipmentId: 'ps5',
    playersCount: 1,
    gameNote: 'Game request: God of War Ragnarök',
  },
  {
    id: 'slide-mk-1',
    isPortraitPoster: false,
    kicker: 'PS5 · PS4 · 60 FPS 1V1 ARENA',
    title: 'Mortal Kombat 1',
    savageCaption: 'Finish them. Right beside you.',
    description:
      'No Wi-Fi lag, no rage-quit disconnects. Sit shoulder to shoulder and drop brutal combos in pure local 60 FPS.',
    image: '/assets/games/mk_1.jpg',
    objectPosition: '60% top',
    accentTextClass: 'text-[#FDE047]',
    captionGradientClass: 'from-[#FDE047] via-[#F97316] to-[#EF4444]',
    accentBarClass: 'bg-gradient-to-b from-[#FBBF24] to-[#EF4444]',
    glowRgba: 'rgba(249, 115, 22, 0.25)',
    primaryCta: 'Book 1v1 Duel',
    equipmentId: 'ps5',
    playersCount: 2,
    gameNote: 'Game request: Mortal Kombat 1',
  },
];

const ARENA_HIGHLIGHTS = [
  {
    id: 'hl-1',
    title: '4K 120Hz PS5 Booth',
    subtitle: '2 DualSense controllers · Zero lag',
    equipmentId: 'ps5' as EquipmentId,
    icon: Zap,
  },
  {
    id: 'hl-2',
    title: '4-Player PS4 Squad Pool',
    subtitle: 'Twin screens · Shared 4-controller arena',
    equipmentId: 'ps4' as EquipmentId,
    icon: Flame,
  },
  {
    id: 'hl-3',
    title: '6 Wireless Controllers',
    subtitle: 'PS5 DualSense & PS4 DualShock ready',
    equipmentId: 'ps4' as EquipmentId,
    icon: Gamepad2,
  },
  {
    id: 'hl-4',
    title: 'Instant Slot Lock',
    subtitle: 'Reserve online · Pay when you arrive',
    equipmentId: 'ps5' as EquipmentId,
    icon: ShieldCheck,
  },
];

function getTodayDateString(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function LoungeExperience({
  settings,
  equipment,
  realtimeVersion,
  onOpenBookNow,
}: LoungeExperienceProps) {
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<'lounge' | 'promo'>('lounge');
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const todayStr = getTodayDateString();

  // Booking lookup & loyalty modals
  const [lookupOpen, setLookupOpen] = useState(false);
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const [loyaltySummary, setLoyaltySummary] = useState<TenthFreeProgressSummary | null>(null);
  const [lookupRef, setLookupRef] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<BookingRecord | null>(null);

  const syncRememberedLoyalty = useCallback(async () => {
    if (!settings.freePlayEnabled) {
      setLoyaltySummary(null);
      return;
    }
    const { phone } = readRememberedCustomer();
    if (phone.length !== 10) {
      setLoyaltySummary(null);
      return;
    }
    try {
      const data = await fetchLoyaltyStatus(phone, {
        cycleLength: settings.freePlayCycleLength,
        freePlayEnabled: settings.freePlayEnabled,
      });
      setLoyaltySummary({
        progressInCycle: data.progressInCycle,
        freeBookingUnlocked: data.freeBookingUnlocked,
        hasTrackedNumber: true,
      });
    } catch {
      // Keep default ticket preview if lookup fails
    }
  }, [settings.freePlayEnabled, settings.freePlayCycleLength]);

  useEffect(() => {
    if (!settings.freePlayEnabled && loyaltyOpen) {
      setLoyaltyOpen(false);
    }
  }, [settings.freePlayEnabled, loyaltyOpen]);

  useEffect(() => {
    void syncRememberedLoyalty();
  }, [syncRememberedLoyalty, realtimeVersion, loyaltyOpen]);

  useEffect(() => {
    if (heroPaused) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_GAME_SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [heroPaused]);

  const goPrevSlide = () => {
    setHeroIndex((prev) => (prev - 1 + HERO_GAME_SLIDES.length) % HERO_GAME_SLIDES.length);
  };

  const goNextSlide = () => {
    setHeroIndex((prev) => (prev + 1) % HERO_GAME_SLIDES.length);
  };

  const handleHeroTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    setHeroPaused(true);
  };

  const handleHeroTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    setHeroPaused(false);
    if (!start || !touch) return;
    const deltaX = start.x - touch.clientX;
    const deltaY = start.y - touch.clientY;
    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      if (deltaX > 0) {
        goNextSlide();
      } else {
        goPrevSlide();
      }
    }
  };

  const loadAvailability = useCallback(async () => {
    try {
      const data = await fetchAvailability(todayStr);
      setAvailability(data);
    } catch {
      // Keep quiet on homepage
    }
  }, [todayStr]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability, realtimeVersion]);

  const liveFloorSnapshot = useMemo(() => {
    const currentHour = Math.min(
      Math.max(new Date().getHours(), settings.openHour),
      settings.closeHour - 1
    );
    return equipment.map((eq) => {
      const slots = availability?.slots[eq.id] ?? [];
      const currentSlot = slots.find((s) => s.hour === currentHour) ?? slots[0];
      const available = currentSlot ? currentSlot.available : eq.maxCapacity;
      const openSlotsToday = slots.filter((s) => s.available > 0).length;
      return {
        eq,
        available,
        maxCapacity: eq.maxCapacity,
        openSlotsToday,
        hourLabel: currentSlot
          ? formatHourLabel(currentSlot.hour)
          : formatHourLabel(settings.openHour),
      };
    });
  }, [availability, equipment, settings.openHour, settings.closeHour]);

  const scrollToSection = (sectionId: string, navKey: typeof activeNav) => {
    setActiveNav(navKey);
    setMobileRailOpen(false);
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  return (
    <div className="mx-auto max-w-[1440px] px-0 lg:px-5 pt-0 lg:pt-4 pb-4 lg:pb-10">
      {/* Main Launcher Shell (Full-bleed on mobile for effortless scrolling, framed on desktop) */}
      <div className="rounded-none lg:rounded-[24px] border-0 lg:border lg:border-white/[0.08] bg-[#0D0E19]/95 lg:shadow-[0_30px_90px_rgba(0,0,0,0.65)] lg:overflow-hidden">
        {/* Sticky Mobile Header Bar */}
        <div className="lg:hidden sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0C16]/96">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5">
            <button
              type="button"
              onClick={() => scrollToSection('lounge-hero', 'lounge')}
              className="cursor-pointer shrink-0"
              aria-label="JOYSTIQ"
            >
              <JoystiqLogo
                hasCustomLogo={settings.hasCustomLogo}
                logoVersion={settings.logoVersion}
                customLogoDataUrl={settings.customLogoDataUrl}
                size="sm"
              />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {settings.freePlayEnabled && (
                <MobileHeaderTenthFreeButton
                  onClick={() => setLoyaltyOpen(true)}
                  progress={loyaltySummary}
                  cycleLength={settings.freePlayCycleLength}
                />
              )}
              <button
                type="button"
                onClick={() => onOpenBookNow()}
                className="rounded-full bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                Book Now
              </button>
              <button
                type="button"
                onClick={() => setMobileRailOpen((v) => !v)}
                className="rounded-xl border border-white/[0.12] bg-white/[0.05] p-2 text-slate-200 cursor-pointer shrink-0"
                aria-label="Toggle menu"
              >
                {mobileRailOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileRailOpen && (
            <div className="border-t border-white/[0.07] bg-[#101120] px-4 py-3 grid grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => scrollToSection('lounge-hero', 'lounge')}
                className="rounded-xl bg-white/[0.06] px-3.5 py-3 text-left font-medium text-white"
              >
                Lounge
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('savage-showcase', 'promo')}
                className="rounded-xl bg-white/[0.06] px-3.5 py-3 text-left font-medium text-white"
              >
                The Vibe
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileRailOpen(false);
                  setLookupOpen(true);
                }}
                className="rounded-xl bg-white/[0.06] px-3.5 py-3 text-left font-medium text-white"
              >
                My Booking
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileRailOpen(false);
                  document.getElementById('about-footer')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="rounded-xl bg-white/[0.06] px-3.5 py-3 text-left font-medium text-white"
              >
                About &amp; Contact
              </button>
              {settings.freePlayEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileRailOpen(false);
                    setLoyaltyOpen(true);
                  }}
                  className="col-span-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-3 text-left font-semibold text-amber-200 flex items-center gap-2"
                >
                  <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>FREE Play — Every {settings.freePlayCycleLength}th Booking ₹0</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3-Column Reference Launcher Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:min-h-[780px]">
          {/* LEFT NAVIGATION RAIL */}
          <aside className="hidden lg:flex lg:col-span-2 flex-col justify-between border-r border-white/[0.07] bg-[#0B0C16]/90 p-4">
            <div>
              <button
                type="button"
                onClick={() => scrollToSection('lounge-hero', 'lounge')}
                className="w-full flex items-center justify-center py-2 mb-6 cursor-pointer"
                aria-label="JOYSTIQ Home"
              >
                <JoystiqLogo
                  hasCustomLogo={settings.hasCustomLogo}
                  logoVersion={settings.logoVersion}
                  customLogoDataUrl={settings.customLogoDataUrl}
                  size="lg"
                />
              </button>

              <nav className="space-y-1.5" aria-label="Lounge sections">
                <button
                  type="button"
                  onClick={() => scrollToSection('lounge-hero', 'lounge')}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                    activeNav === 'lounge'
                      ? 'bg-gradient-to-r from-[#E040FB]/25 via-[#6366F1]/20 to-transparent text-white border border-white/[0.1]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <Home
                    className={`w-4 h-4 shrink-0 ${
                      activeNav === 'lounge' ? 'text-[#E879F9]' : 'text-slate-500'
                    }`}
                  />
                  <span>Lounge</span>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('savage-showcase', 'promo')}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                    activeNav === 'promo'
                      ? 'bg-gradient-to-r from-[#E040FB]/25 via-[#6366F1]/20 to-transparent text-white border border-white/[0.1]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <Flame
                    className={`w-4 h-4 shrink-0 ${
                      activeNav === 'promo' ? 'text-[#E879F9]' : 'text-slate-500'
                    }`}
                  />
                  <span>The Vibe</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenBookNow()}
                  className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#38BDF8] hover:text-white hover:bg-[#00D4FF]/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CalendarClock className="w-4 h-4 shrink-0" />
                  <span>Book Now</span>
                </button>
              </nav>

              <div className="mt-6 pt-6 border-t border-white/[0.07] space-y-2.5">
                {settings.freePlayEnabled && (
                  <SidebarTenthFreeButton
                    onClick={() => setLoyaltyOpen(true)}
                    progress={loyaltySummary}
                    cycleLength={settings.freePlayCycleLength}
                  />
                )}
                <div className="space-y-1">
                  <button
                  type="button"
                  onClick={() => setLookupOpen(true)}
                  className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Ticket className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>My Booking</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById('about-footer')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Location</span>
                </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                document.getElementById('about-footer')?.scrollIntoView({ behavior: 'smooth' })
              }
              className={`mt-8 w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                settings.isCafeOpen
                  ? 'border-white/[0.08] bg-[#131425] hover:border-[#00D4FF]/40'
                  : 'border-rose-500/40 bg-rose-500/[0.12] hover:border-rose-400/60'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${
                    settings.isCafeOpen
                      ? 'bg-gradient-to-br from-[#00D4FF]/25 to-[#E040FB]/25 border-white/[0.1]'
                      : 'bg-rose-500/20 border-rose-400/35'
                  }`}
                >
                  {settings.isCafeOpen ? (
                    <Clock className="w-4 h-4 text-[#38BDF8]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold truncate ${
                      settings.isCafeOpen ? 'text-white' : 'text-rose-200'
                    }`}
                  >
                    {settings.isCafeOpen ? 'Open Daily' : 'Currently Closed'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 truncate tabular-nums">
                    {settings.isCafeOpen ? settings.operatingHoursLabel : 'Bookings Paused'}
                  </p>
                </div>
              </div>
            </button>
          </aside>

          {/* CENTER STAGE (Sliding Famous Games Hero + Savage Marvel Promo Showcase) */}
          <div className="lg:col-span-7 xl:col-span-7 px-3.5 py-4 sm:p-6 space-y-5 sm:space-y-8 min-w-0">
            {!settings.isCafeOpen && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-500/45 bg-gradient-to-r from-rose-500/[0.16] via-[#1A1120] to-rose-500/[0.08] px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-3 shadow-[0_10px_30px_rgba(244,63,94,0.16)]"
              >
                <div className="h-9 w-9 rounded-xl border border-rose-400/40 bg-rose-500/20 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-4.5 h-4.5 text-rose-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                    JOYSTIQ is Currently Closed
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-white leading-snug">
                    {settings.closureReason.trim() ||
                      'We are temporarily closed right now. Online bookings will resume once we reopen.'}
                  </p>
                </div>
              </div>
            )}

            {/* SLIDING FAMOUS GAMES HERO CAROUSEL */}
            <section
              id="lounge-hero"
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              onTouchStart={handleHeroTouchStart}
              onTouchEnd={handleHeroTouchEnd}
              onTouchCancel={() => {
                touchStartRef.current = null;
                setHeroPaused(false);
              }}
              className="relative rounded-2xl overflow-hidden border border-white/[0.09] shadow-[0_16px_40px_rgba(0,0,0,0.5)] scroll-mt-20"
            >
              {/* Horizontal Sliding Track */}
              <div
                className="flex transition-transform duration-500 ease-out"
                style={{
                  transform: `translate3d(-${heroIndex * 100}%, 0, 0)`,
                  backfaceVisibility: 'hidden',
                }}
              >
                {HERO_GAME_SLIDES.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className={`relative min-w-full min-h-[max(600px,76svh)] sm:min-h-[450px] lg:min-h-[470px] flex flex-col justify-end overflow-hidden bg-[#0B0C16] ${
                      slide.isPortraitPoster
                        ? 'sm:flex-row sm:items-center sm:justify-between sm:gap-6 lg:gap-10'
                        : ''
                    }`}
                    style={{ backfaceVisibility: 'hidden' }}
                  >
                    {!failedImgs[slide.id] ? (
                      slide.isPortraitPoster ? (
                        <>
                          {/* Mobile: Full-bleed edge-to-edge portrait poster */}
                          <img
                            src={slide.image}
                            alt={`${slide.title} featured at JOYSTIQ`}
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            decoding="async"
                            onError={() =>
                              setFailedImgs((prev) => ({ ...prev, [slide.id]: true }))
                            }
                            className="sm:hidden absolute inset-0 h-full w-full object-cover"
                            style={{ objectPosition: slide.objectPosition }}
                          />
                          {/* Desktop: Atmospheric blurred backdrop so the uncropped portrait poster stands out cleanly */}
                          <img
                            src={slide.image}
                            alt=""
                            aria-hidden="true"
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            decoding="async"
                            className="hidden sm:block absolute inset-0 h-full w-full object-cover object-center scale-110 blur-2xl opacity-45"
                          />
                        </>
                      ) : (
                        <img
                          src={slide.image}
                          alt={`${slide.title} featured at JOYSTIQ`}
                          loading={idx === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={() =>
                            setFailedImgs((prev) => ({ ...prev, [slide.id]: true }))
                          }
                          className="absolute inset-0 h-full w-full object-cover"
                          style={{ objectPosition: slide.objectPosition }}
                        />
                      )
                    ) : (
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(135deg, #1b1138 0%, #0f172a 55%, #090912 100%)',
                        }}
                      />
                    )}

                    {/* Readability Vignettes (Color-matched dark scrim so text pops crisply even over bright posters while upper artwork shines) */}
                    {slide.isPortraitPoster ? (
                      <>
                        <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#090A14]/96 via-[#0C0D1B]/86 to-[#090A14]/45" />
                        <div className="hidden sm:block absolute inset-0 bg-gradient-to-t from-[#0B0C18]/92 via-transparent to-[#0B0C18]/30" />
                      </>
                    ) : (
                      <>
                        <div
                          className="hidden sm:block absolute inset-0"
                          style={{
                            background: slide.isHighlight
                              ? 'linear-gradient(90deg, rgba(9,10,20,0.94) 0%, rgba(12,13,28,0.68) 46%, rgba(16,14,34,0.18) 100%)'
                              : 'linear-gradient(90deg, rgba(9,10,20,0.96) 0%, rgba(12,13,28,0.82) 48%, rgba(16,14,34,0.14) 100%)',
                          }}
                        />
                        <div className="hidden sm:block absolute inset-0 bg-gradient-to-t from-[#0B0C18] via-[#0B0C18]/35 to-[#0B0C18]/15" />
                      </>
                    )}
                    {/* Mobile multi-stop bottom scrim: keeps top ~45% of poster bright while guaranteeing crisp text contrast over bright poster bottoms */}
                    <div
                      className="sm:hidden absolute inset-x-0 bottom-0 h-[58%]"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(9,10,20,0) 0%, rgba(9,10,20,0.58) 28%, rgba(9,10,20,0.9) 56%, rgba(9,10,20,0.98) 100%)',
                      }}
                    />
                    {/* Subtle poster-matched color glow behind text & poster */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(circle at 22% 82%, ${slide.glowRgba}, transparent 54%)`,
                      }}
                    />

                    {/* Slide Content */}
                    <div
                      className={`relative z-10 p-5 pb-12 ${
                        slide.isPortraitPoster
                          ? 'sm:p-0 sm:pl-14 sm:py-10 sm:pb-12 sm:max-w-[56%]'
                          : 'sm:p-8 sm:pl-14 lg:p-10 lg:pl-14 sm:pb-14 max-w-xl'
                      }`}
                    >
                      <p
                        className={`text-[10px] sm:text-[11px] font-bold tracking-[0.15em] uppercase mb-1.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
                          slide.isHighlight
                            ? 'text-transparent bg-clip-text bg-gradient-to-r from-[#FF9A6C] via-[#F472B6] to-[#38BDF8]'
                            : slide.accentTextClass
                        }`}
                      >
                        {slide.kicker}
                      </p>

                      {idx === 0 ? (
                        <h1
                          className="font-extrabold tracking-tight text-white leading-[1.04] drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]"
                          style={{ fontSize: 'clamp(1.75rem, 4.1vw, 3.15rem)' }}
                        >
                          {slide.title}
                        </h1>
                      ) : (
                        <h2
                          className="font-extrabold tracking-tight text-white leading-[1.04] drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]"
                          style={{ fontSize: 'clamp(1.75rem, 4.1vw, 3.15rem)' }}
                        >
                          {slide.title}
                        </h2>
                      )}

                      {/* Savage Game-Matched Caption Line */}
                      <div className="mt-2.5 sm:mt-3 flex items-stretch gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`w-1 rounded-full shrink-0 ${slide.accentBarClass}`}
                        />
                        <p
                          className={`text-sm sm:text-base lg:text-lg font-extrabold tracking-tight leading-snug text-transparent bg-clip-text bg-gradient-to-r ${slide.captionGradientClass} drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]`}
                        >
                          “{slide.savageCaption}”
                        </p>
                      </div>

                      <p className="mt-2 sm:mt-2.5 text-xs sm:text-sm text-slate-200 leading-relaxed max-w-md drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                        {slide.description}
                      </p>

                      <div className="mt-4 sm:mt-6 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBookNow({
                              equipmentId: slide.equipmentId,
                              playersCount: slide.playersCount,
                              durationHours: 2,
                              gameNote: slide.gameNote,
                            })
                          }
                          className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF6B6B] via-[#E040FB] to-[#6366F1] px-5 sm:px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_8px_22px_rgba(224,64,251,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <span>{slide.primaryCta}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => scrollToSection('savage-showcase', 'promo')}
                          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap px-1.5 py-2"
                        >
                          <span className="h-7 w-7 rounded-full border border-white/25 bg-white/[0.08] flex items-center justify-center">
                            <Play className="w-3 h-3 fill-current ml-0.5" />
                          </span>
                          <span>Scroll the Arena</span>
                        </button>
                      </div>
                    </div>

                    {/* Desktop Portrait Poster Showcase (Full, uncropped, natural aspect ratio) */}
                    {slide.isPortraitPoster && !failedImgs[slide.id] && (
                      <div className="hidden sm:flex relative z-10 shrink-0 items-center justify-center sm:pr-14 py-6 pb-11">
                        <img
                          src={slide.image}
                          alt={`${slide.title} featured poster`}
                          loading={idx === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={() =>
                            setFailedImgs((prev) => ({ ...prev, [slide.id]: true }))
                          }
                          className="h-auto w-auto max-h-[345px] md:max-h-[370px] lg:max-h-[395px] max-w-[270px] lg:max-w-[310px] rounded-xl shadow-[0_22px_50px_rgba(0,0,0,0.75)] ring-1 ring-white/15"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Mobile Top-Right Compact Prev / Next Controls (Never overlap hero text) */}
              <div className="sm:hidden absolute top-3 right-3 z-20 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goPrevSlide}
                  aria-label="Previous game slide"
                  className="h-8 w-8 rounded-full border border-white/20 bg-[#0B0C16]/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextSlide}
                  aria-label="Next game slide"
                  className="h-8 w-8 rounded-full border border-white/20 bg-[#0B0C16]/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Desktop Side Prev / Next Controls */}
              <button
                type="button"
                onClick={goPrevSlide}
                aria-label="Previous game slide"
                className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full border border-white/20 bg-[#0B0C16]/70 backdrop-blur-md text-white/90 hover:text-white hover:border-[#00D4FF]/60 hover:bg-[#0B0C16]/90 items-center justify-center transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNextSlide}
                aria-label="Next game slide"
                className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full border border-white/20 bg-[#0B0C16]/70 backdrop-blur-md text-white/90 hover:text-white hover:border-[#00D4FF]/60 hover:bg-[#0B0C16]/90 items-center justify-center transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Bottom Slide Progress Dots */}
              <div className="absolute bottom-3.5 sm:bottom-4 inset-x-0 z-20 flex items-center justify-center gap-1.5 sm:gap-2 px-4">
                {HERO_GAME_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setHeroIndex(idx)}
                    aria-label={`Show ${slide.title}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === heroIndex
                        ? 'w-7 sm:w-9 bg-gradient-to-r from-[#00D4FF] to-[#E040FB]'
                        : 'w-2 sm:w-3 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            </section>

            {/* AD-CAMPAIGN FEATURE SHOWCASE */}
            <ArenaAdShowcase
              settings={settings}
              liveFloorSnapshot={liveFloorSnapshot}
              failedImgs={failedImgs}
              onImageError={(key) => setFailedImgs((prev) => ({ ...prev, [key]: true }))}
              onOpenBookNow={onOpenBookNow}
              onOpenLoyalty={() => setLoyaltyOpen(true)}
            />
          </div>

          {/* RIGHT SIDEBAR (Live Hardware Status + Arena Highlights — ZERO PRICING ON HOME PAGE) */}
          <aside className="lg:col-span-3 xl:col-span-3 border-t lg:border-t-0 lg:border-l border-white/[0.07] bg-[#0B0C16]/85 px-3.5 py-6 sm:p-5 space-y-6 sm:space-y-7">
            {/* Live Floor Availability (Zero Prices) */}
            <div>
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <h2 className="text-sm font-semibold text-white">Live Floor Now</h2>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {todayStr}
                </span>
              </div>

              <div className="space-y-2">
                {liveFloorSnapshot.map(({ eq, available, maxCapacity, openSlotsToday, hourLabel }) => (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => onOpenBookNow({ equipmentId: eq.id })}
                    className="w-full flex items-center gap-3 rounded-xl p-3 sm:p-2.5 text-left bg-white/[0.02] lg:bg-transparent hover:bg-white/[0.05] transition-colors cursor-pointer border border-white/[0.06] lg:border-transparent hover:border-white/[0.08]"
                  >
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#00D4FF]/20 to-[#E040FB]/20 border border-white/[0.1] flex items-center justify-center shrink-0">
                      <Gamepad2 className="w-4 h-4 text-[#38BDF8]" />
                    </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white truncate">{eq.name}</p>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              available > 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {available > 0 ? `${available}/${maxCapacity} open` : 'Full'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                          At {hourLabel} · {openSlotsToday} open hrs today
                        </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Arena Highlights Feed (Zero Prices — Click opens Book Now) */}
            <div className="pt-5 border-t border-white/[0.07]">
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <h2 className="text-sm font-semibold text-white">Inside JOYSTIQ</h2>
                <button
                  type="button"
                  onClick={() => onOpenBookNow()}
                  className="text-[11px] text-[#38BDF8] hover:underline cursor-pointer"
                >
                  Book Now
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {ARENA_HIGHLIGHTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenBookNow({ equipmentId: item.equipmentId })}
                      className="w-full flex items-center gap-3 rounded-xl p-2.5 text-left bg-white/[0.02] lg:bg-transparent hover:bg-white/[0.04] transition-colors cursor-pointer border border-white/[0.05] lg:border-transparent"
                    >
                      <div className="h-9 w-9 rounded-lg bg-[#15172B] border border-white/[0.08] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-[#E879F9]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Direct Book Now Card */}
            <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#161830] to-[#0E0F1D] p-4 space-y-3">
              <p className="text-xs font-semibold text-white">Ready to Lock In?</p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Explore hourly rates, long-session bundles, group deals, and live slots on our
                booking page.
              </p>
              <button
                type="button"
                onClick={() => onOpenBookNow()}
                className="w-full rounded-xl bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] py-2.5 text-xs font-semibold text-white hover:brightness-110 transition-all cursor-pointer"
              >
                Open Book Now
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* Booking Lookup Modal */}
      {lookupOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111222] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Check Booking Status</h2>
              <button
                type="button"
                onClick={() => setLookupOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Enter your JOYSTIQ booking reference and mobile number.
            </p>
            <form onSubmit={handleLookup} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Reference ID (e.g. JSTQ-261206-A1B2)"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-[#090912] px-3.5 py-2.5 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500"
              />
              <input
                type="tel"
                required
                placeholder="10-Digit Mobile Number"
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-[#090912] px-3.5 py-2.5 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="w-full rounded-xl bg-gradient-to-r from-[#00D4FF] via-[#6366F1] to-[#E040FB] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                {lookupLoading ? 'Checking...' : 'Find Booking'}
              </button>
            </form>

            {lookupError && <p className="text-xs text-rose-400">{lookupError}</p>}

            {lookupResult && (
              <div className="rounded-xl border border-white/[0.1] bg-[#090912] p-4 text-xs space-y-1.5">
                <p className="font-mono font-bold text-[#00D4FF]">{lookupResult.id}</p>
                <p className="text-white font-medium">
                  {equipment.find((e) => e.id === lookupResult.equipmentId)?.name} ·{' '}
                  {lookupResult.playersCount}P · {lookupResult.durationHours}h
                </p>
                <p className="font-mono text-slate-300 tabular-nums">
                  {lookupResult.bookingDate} ·{' '}
                  {formatHourRange(lookupResult.startHour, lookupResult.durationHours)}
                </p>
                <p className="text-slate-300 capitalize">
                  Status:{' '}
                  <span className="text-white font-semibold">
                    {lookupResult.status.replace('_', ' ')}
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Portal Floating Bouncing Button & Modal directly to document.body so no container can clip them on mobile */}
      {typeof document !== 'undefined' &&
        settings.freePlayEnabled &&
        createPortal(
          <>
            {!loyaltyOpen && !lookupOpen && (
              <FloatingTenthFreeButton
                onClick={() => setLoyaltyOpen(true)}
                progress={loyaltySummary}
                cycleLength={settings.freePlayCycleLength}
              />
            )}

            <LoyaltyPopupModal
              open={loyaltyOpen}
              equipment={equipment}
              cycleLength={settings.freePlayCycleLength}
              hasCustomLogo={settings.hasCustomLogo}
              logoVersion={settings.logoVersion}
              customLogoDataUrl={settings.customLogoDataUrl}
              onClose={() => setLoyaltyOpen(false)}
              onBookNow={(phone) =>
                onOpenBookNow(phone ? { equipmentId: 'ps5', customerPhone: phone } : undefined)
              }
            />
          </>,
          document.body
        )}
    </div>
  );
}
