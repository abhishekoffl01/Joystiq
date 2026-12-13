import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { BookNowPage } from './components/BookNowPage';
import type { BookNowPrefill } from './components/BookNowPage';
import { Footer } from './components/Footer';
import { LogoLoader } from './components/LogoLoader';
import { LoungeExperience } from './components/LoungeExperience';
import { fetchPublicConfig } from './lib/api';
import { auth } from './lib/firebase';
import { firestoreEnsureDefaultCloseHour22 } from './lib/firestoreStore';
import type { PublicConfigResponse } from './shared/types';

export default function App() {
  const [view, setView] = useState<'home' | 'book'>('home');
  const [bookPrefill, setBookPrefill] = useState<BookNowPrefill | null>(null);
  const [config, setConfig] = useState<PublicConfigResponse | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [realtimeVersion, setRealtimeVersion] = useState(0);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Firebase Auth readiness gate for Owner Admin Dashboard
  const [authReady, setAuthReady] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);

  // Owner-only Admin panel opens discreetly via footer Staff link, /admin path, or #admin hash
  const isAdminUrl = () =>
    window.location.hash === '#admin' ||
    window.location.pathname.replace(/\/+$/, '') === '/admin';
  const [adminOpen, setAdminOpen] = useState(isAdminUrl);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAdminUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      const data = await fetchPublicConfig();
      setConfig(data);
      setConfigError(null);
    } catch (err) {
      let friendly = err instanceof Error ? err.message : 'Unable to connect to JOYSTIQ database.';
      try {
        const parsed = JSON.parse(friendly) as { error?: string };
        if (parsed && typeof parsed.error === 'string') {
          friendly = parsed.error;
        }
      } catch {
        // Keep plain message
      }
      setConfigError(friendly);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    const handleOffline = () => setIsOnline(false);
    const handleOnline = () => {
      setIsOnline(true);
      void loadConfig();
      setRealtimeVersion((v) => v + 1);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [loadConfig]);

  useEffect(() => {
    if (!authReady || !adminUser) return;
    let cancelled = false;
    firestoreEnsureDefaultCloseHour22()
      .then((updated) => {
        if (!cancelled && updated) {
          void loadConfig();
          setRealtimeVersion((v) => v + 1);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authReady, adminUser, loadConfig]);

  useEffect(() => {
    const syncAdminRoute = () => {
      if (isAdminUrl()) {
        setAdminOpen(true);
      }
    };
    window.addEventListener('hashchange', syncAdminRoute);
    window.addEventListener('popstate', syncAdminRoute);
    return () => {
      window.removeEventListener('hashchange', syncAdminRoute);
      window.removeEventListener('popstate', syncAdminRoute);
    };
  }, []);

  const handleOpenBookNow = useCallback((prefill?: BookNowPrefill) => {
    setBookPrefill(prefill ?? null);
    setView('book');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackHome = useCallback(() => {
    setView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (configError && !config) {
    return (
      <LogoLoader
        variant="fullscreen"
        errorMessage={configError}
        onRetry={() => void loadConfig()}
      />
    );
  }

  if (!config) {
    return <LogoLoader variant="fullscreen" />;
  }

  return (
    <div className="min-h-screen flex flex-col text-[#F1F5F9]">
      {!isOnline && (
        <LogoLoader
          variant="overlay"
          hasCustomLogo={config.settings.hasCustomLogo}
          customLogoDataUrl={config.settings.customLogoDataUrl}
          onRetry={() => {
            if (navigator.onLine) {
              setIsOnline(true);
            }
            void loadConfig();
            setRealtimeVersion((v) => v + 1);
          }}
        />
      )}
      <main className="flex-1">
        {view === 'home' ? (
          <LoungeExperience
            settings={config.settings}
            equipment={config.equipment}
            realtimeVersion={realtimeVersion}
            onOpenBookNow={handleOpenBookNow}
          />
        ) : (
          <BookNowPage
            settings={config.settings}
            equipment={config.equipment}
            groupDeals={config.groupDeals}
            prefill={bookPrefill}
            realtimeVersion={realtimeVersion}
            onClearPrefill={() => setBookPrefill(null)}
            onBackHome={handleBackHome}
          />
        )}
      </main>

      <Footer
        settings={config.settings}
        onOpenAdmin={() => setAdminOpen(true)}
      />

      {adminOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#090912]/95 backdrop-blur-md">
          <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-[#0B0C16]">
            <span className="text-sm font-semibold text-white">JOYSTIQ Operations</span>
            <button
              type="button"
              onClick={() => {
                setAdminOpen(false);
                if (isAdminUrl()) {
                  window.history.replaceState(null, '', '/');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
          <AdminDashboard
            authReady={authReady}
            adminUser={adminUser}
            realtimeVersion={realtimeVersion}
            onConfigUpdated={() => {
              void loadConfig();
              setRealtimeVersion((v) => v + 1);
            }}
          />
        </div>
      )}
    </div>
  );
}
