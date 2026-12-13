import { Clock, ExternalLink, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import type { CafeSettings } from '../shared/types';
import { JoystiqLogo } from './JoystiqLogo';

interface FooterProps {
  settings: CafeSettings;
  onOpenAdmin: () => void;
}

// Direct contact phone number appears ONLY in the About Us section at the very bottom footer (no contact person name).
const ABOUT_US_PHONE = '8892662990';

export function Footer({ settings, onOpenAdmin }: FooterProps) {
  const whatsappUrl = `https://wa.me/91${settings.whatsappNumber}?text=${encodeURIComponent(
    settings.whatsappPrefill
  )}`;

  return (
    <footer
      id="about-footer"
      className="mt-2 lg:mt-6 border-t border-white/[0.08] bg-[#07070F] text-slate-400"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 md:grid-cols-12 gap-8 sm:gap-10">
        {/* About Us Column */}
        <div className="md:col-span-5 space-y-4">
          <JoystiqLogo
            hasCustomLogo={settings.hasCustomLogo}
            logoVersion={settings.logoVersion}
            customLogoDataUrl={settings.customLogoDataUrl}
            size="md"
          />
          <div>
            <h2 className="text-base font-semibold text-white">About Us</h2>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed max-w-md">
              JOYSTIQ is a dedicated PlayStation 5 and PlayStation 4 console lounge in
              Bengaluru designed for clean, high-frame-rate gaming sessions with transparent
              multi-hour packages and real-time slot reservations.
            </p>
          </div>
        </div>

        {/* Location & Hours Column */}
        <div className="md:col-span-4 space-y-4">
          <h3 className="text-sm font-semibold text-white">Location &amp; Hours</h3>
          <div className="space-y-3 text-sm">
            <p className="flex items-start gap-2.5 text-slate-300">
              <MapPin className="w-4 h-4 text-[#00D4FF] shrink-0 mt-0.5" />
              <span>{settings.locationAddress}</span>
            </p>
            <p className="flex items-center gap-2.5 text-slate-400">
              <Clock className="w-4 h-4 text-[#00D4FF] shrink-0" />
              <span>Open Daily · {settings.operatingHoursLabel}</span>
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 pt-1">
            <a
              href={settings.mapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-3 sm:py-2 text-xs font-semibold text-[#06111A] hover:bg-[#38E2FF] transition-colors whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Get Directions</span>
            </a>

            <a
              href={settings.mapsSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-3 sm:py-2 text-xs font-medium text-slate-200 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Google Maps</span>
            </a>
          </div>
        </div>

        {/* Contact & WhatsApp Enquiry (Exclusively in About Us Footer) */}
        <div className="md:col-span-3 space-y-4">
          <h3 className="text-sm font-semibold text-white">Contact &amp; Enquiry</h3>

          <div>
            <p className="text-xs text-slate-500">Phone</p>
            <a
              href={`tel:${ABOUT_US_PHONE}`}
              className="mt-1 inline-flex items-center gap-2 font-mono text-lg font-semibold text-white hover:text-[#00D4FF] transition-colors tabular-nums py-1"
            >
              <Phone className="w-4 h-4 text-[#00D4FF]" />
              <span>{ABOUT_US_PHONE}</span>
            </a>
          </div>

          <div className="pt-1">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 sm:py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Enquiry</span>
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/[0.06]">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 text-center sm:text-left">
          <span>© {new Date().getFullYear()} JOYSTIQ. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <span>2G8G+66 Bengaluru, Karnataka, India</span>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-slate-600 hover:text-slate-300 transition-colors cursor-pointer py-1 px-1"
            >
              Staff
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
