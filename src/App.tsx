import { ProfileSpriteSync } from './components/ProfileSpriteSync';
/**
 * BOOP
 * "DISCOVER MATTER. CREATE LIFE."
 * Mobile-First AI Crafting & Procedural Genome Sprite Collection Game
 */

import React, { useState, useEffect, useCallback, lazy, Suspense, startTransition } from 'react';
import { GameProvider, useGame } from './lib/gameStore';
import { CloudSaves } from './components/CloudSaves';
import { PlayPolicyPage } from './components/PlayPolicyPage';
import { Header, type SiteTheme } from './components/Header';
import { DiscoveryModal } from './components/DiscoveryModal';
import { BottomNav, type BottomTab } from './components/BottomNav';
import { BACKGROUND_KEY, readBackgroundPreferences, type BackgroundPreferences } from './components/BackgroundControls';

function preloadableView<P extends object>(load: () => Promise<React.ComponentType<P>>) {
  let resolved: React.ComponentType<P> | undefined;
  let pending: Promise<React.ComponentType<P>> | undefined;
  const preload = () => pending ??= load().then(component => {
    resolved = component;
    return component;
  });
  function View(props: P) {
    // Read a warmed module synchronously so the first visit doesn't suspend.
    const Component = resolved ?? React.use(preload());
    return <Component {...props} />;
  }
  return { View, preload };
}

const { View: WorkBench, preload: loadWorkBench } = preloadableView(() => import('./components/WorkBench').then(module => module.WorkBench));
const { View: KitchenView, preload: loadKitchenView } = preloadableView(() => import('./components/KitchenView').then(module => module.KitchenView));
const { View: InfiniteCraftView, preload: loadInfiniteCraftView } = preloadableView(() => import('./components/InfiniteCraftView').then(module => module.InfiniteCraftView));
const { View: CollectionAlbum, preload: loadArchiveView } = preloadableView(() => import('./components/CollectionAlbum').then(module => module.CollectionAlbum));
const { View: SpriteLabModal, preload: loadSpriteLabModal } = preloadableView(() => import('./components/SpriteLabModal').then(module => module.SpriteLabModal));
const { View: PersonalRoom, preload: loadPersonalRoom } = preloadableView(() => import('./components/PersonalRoom').then(module => module.PersonalRoom));
const { View: PlayerProfile, preload: loadPlayerProfile } = preloadableView(() => import('./components/PlayerProfile').then(module => module.PlayerProfile));
const loadNotebookView = () => import('./components/NotebookView');
const loadSeedsModal = () => import('./components/SeedsModal');
const loadVoiceLabModal = () => import('./components/VoiceLabModal');

const tabLoaders = {
  'rooms': loadPersonalRoom, 'infinite-craft': loadInfiniteCraftView,
  'archive': loadArchiveView, 'sprite-lab': loadSpriteLabModal, 'profile': loadPlayerProfile,
  'foundry': loadWorkBench, 'kitchen': loadKitchenView,
};
const warmedTabs = new Set<BottomTab>();
function warmTab(tab: BottomTab) {
  if (warmedTabs.has(tab)) return;
  warmedTabs.add(tab);
  void tabLoaders[tab]().catch(() => { warmedTabs.delete(tab); });
}

const NotebookView = lazy(() => loadNotebookView().then(module => ({ default: module.NotebookView })));
const SeedsModal = lazy(() => loadSeedsModal().then(module => ({ default: module.SeedsModal })));
const VoiceLabModal = lazy(() => loadVoiceLabModal().then(module => ({ default: module.VoiceLabModal })));
const SpriteBackground = lazy(() => import('./components/SpriteBackground').then(module => ({ default: module.SpriteBackground })));
import { SAVE_STATUS_EVENT, getSaveError, getLocalSavePending, waitForLocalSave } from './lib/saveData';
import { sound } from './lib/audio';
import { isAndroidNativeShell, usesNativeAndroidChrome, isNativeTab, sendToAndroid } from './lib/nativeShell';

function GameContent() {
  const { activeTab, setActiveTab, inspectedItem, setInspectedItem } = useGame();
  const nativeShell = isAndroidNativeShell();
  const nativeChrome = usesNativeAndroidChrome();
  const [background, setBackground] = useState(readBackgroundPreferences);
  const changeBackground = useCallback((preferences: BackgroundPreferences) => {
    setBackground(preferences);
    try { localStorage.setItem(BACKGROUND_KEY, JSON.stringify(preferences)); } catch { /* Apply for this session. */ }
  }, []);

  const [siteTheme, setSiteTheme] = useState<SiteTheme>(() =>
    document.documentElement.dataset.boopTheme === 'dark' ? 'dark' : 'light',
  );
  const changeSiteTheme = (theme: SiteTheme) => {
    setSiteTheme(theme);
    document.documentElement.dataset.boopTheme = theme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', `only ${theme}`);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#15171b' : '#ffffff');
    try {
      localStorage.setItem('boop-site-theme', theme);
    } catch {
      // The current page can still switch themes when browser storage is disabled.
    }
  };

  const [showCloud, setShowCloud] = useState(false);
  const [collectionSearch, setCollectionSearch] = useState('');
  const [kitchenOpened, setKitchenOpened] = useState(false);
  const [craftOpened, setCraftOpened] = useState(activeTab === 'infinite-craft');
  // Keep pending sprite jobs progressing regardless of the selected screen.
  // Load after first paint so the sprite queue never competes with tab startup.
  useEffect(() => {
    let disposed = false;
    let stopQueue: (() => void) | undefined;
    let stopRecovery: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      void import('./lib/spriteRecoveryClient').then(({ startSpriteRecovery }) => {
        if (!disposed) stopRecovery = startSpriteRecovery();
      }).catch(() => { /* Keep browsing if background recovery is offline. */ });
      void import('./lib/artworkQueue').then(({ startArtworkQueue }) => {
        if (!disposed) stopQueue = startArtworkQueue();
      }).catch(() => { /* Offline artwork stays queued for the next launch. */ });
    }, 1600);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      stopQueue?.();
      stopRecovery?.();
    };
  }, []);

  useEffect(() => { if (activeTab === 'kitchen') setKitchenOpened(true); }, [activeTab]);
  useEffect(() => { if (activeTab === 'infinite-craft') setCraftOpened(true); }, [activeTab]);

  // Warm the actual navigation destinations, one per idle callback.
  useEffect(() => {
    const tabs: BottomTab[] = ['infinite-craft', 'archive', 'rooms', 'profile', 'sprite-lab', 'kitchen', 'foundry'];
    const hasIdle = typeof window.requestIdleCallback === 'function';
    let id: number;
    const warmNext = () => {
      const tab = tabs.shift();
      if (!tab) return;
      warmTab(tab);
      if (tabs.length) schedule();
    };
    const schedule = () => {
      id = hasIdle ? window.requestIdleCallback(warmNext, { timeout: 1800 }) : window.setTimeout(warmNext, 500);
    };
    schedule();
    return () => {
      if (hasIdle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, []);
  const [saveError, setSaveError] = useState(getSaveError);
  const [savePending,setSavePending]=useState(getLocalSavePending);
  useEffect(() => {
    const update = () => {setSaveError(getSaveError());setSavePending(getLocalSavePending());};
    update();
    window.addEventListener(SAVE_STATUS_EVENT, update);
    return () => window.removeEventListener(SAVE_STATUS_EVENT, update);
  }, []);

  // Pre-warm Web Audio context on first user touch / pointer event for Android Chrome
  useEffect(() => {
    const handleFirstTouch = () => {
      sound.unlock();
      window.removeEventListener('touchstart', handleFirstTouch);
      window.removeEventListener('pointerdown', handleFirstTouch);
    };
    window.addEventListener('touchstart', handleFirstTouch, { once: true, passive: true });
    window.addEventListener('pointerdown', handleFirstTouch, { once: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', handleFirstTouch);
      window.removeEventListener('pointerdown', handleFirstTouch);
    };
  }, []);

  const [showSeedsModal, setShowSeedsModal] = useState<boolean>(false);
  const [showVoiceModal, setShowVoiceModal] = useState<boolean>(false);

  // Android owns the visible toolbar and navigation while the app continues
  // to render the *same live* Cloudflare-backed game and sprite components.
  useEffect(() => {
    if (!nativeShell) return;
    const navigate = (event: Event) => {
      const requested = (event as CustomEvent<string>).detail;
      if (typeof requested === 'string' && isNativeTab(requested)) startTransition(() => setActiveTab(requested));
    };
    const openCloud = () => setActiveTab('profile');
    const handleBack = () => {
      if (showCloud) setShowCloud(false);
      else if (showSeedsModal) setShowSeedsModal(false);
      else if (showVoiceModal) setShowVoiceModal(false);
      else if (inspectedItem) setInspectedItem(null);
    };
    window.addEventListener('boop-native-tab', navigate);
    window.addEventListener('boop-native-profile', openCloud);
    window.addEventListener('boop-native-back', handleBack);
    return () => {
      window.removeEventListener('boop-native-tab', navigate);
      window.removeEventListener('boop-native-profile', openCloud);
      window.removeEventListener('boop-native-back', handleBack);
    };
  }, [nativeShell, setActiveTab, showCloud, showSeedsModal, showVoiceModal, inspectedItem, setInspectedItem, activeTab]);

  useEffect(() => {
    if (nativeShell) sendToAndroid({ type: 'tab', tab: activeTab === 'seeds' ? 'foundry' : activeTab });
  }, [nativeShell, activeTab]);

  return (
    <div id="boop-app" data-palette={siteTheme === 'dark' ? 'charcoal' : 'white'} data-background={background.background} data-theme="quark-light" className="boop-app boop-toybox h-[100dvh] max-h-[100dvh] w-full collection-app bg-white text-neutral-900 flex flex-col justify-between overflow-hidden selection:bg-neutral-900 selection:text-white">
      {background.background === 'sprites' && <Suspense fallback={null}><SpriteBackground rotation={background.rotation} /></Suspense>}
      {/* Top Header */}
      {!nativeChrome && <Header
        onOpenProfile={() => setShowCloud(true)}
        onSearchCollection={query => { setCollectionSearch(query); setActiveTab('archive'); }}
        onOpenSeeds={() => setShowSeedsModal(true)}
        onOpenVoice={() => setShowVoiceModal(true)}
        siteTheme={siteTheme}
        onThemeChange={changeSiteTheme}
        backgroundPreferences={background}
        onBackgroundChange={changeBackground}
      />}

      {/* Main Viewport Content */}
      <main className={`boop-main flex-1 w-full min-h-0 flex flex-col ${activeTab === 'rooms' ? 'boop-main--rooms' : ''} ${(activeTab === 'infinite-craft') ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {saveError && <div role="alert" className="boop-save-alert">{saveError} <button type="button" onClick={()=>void waitForLocalSave().catch(()=>{})}>Retry device save</button></div>}
        {!saveError&&savePending&&<div role="status" style={{fontSize:11,padding:'3px 12px',color:'#66756e'}}>Saving device progress…</div>}
        {kitchenOpened && <div hidden={activeTab !== 'kitchen'}><Suspense fallback={<div className="view-loading-card">Opening Kitchen…</div>}><KitchenView visible={activeTab === 'kitchen'} /></Suspense></div>}


        {activeTab === 'foundry' && <Suspense fallback={<div className="view-loading-card">Opening Foundry…</div>}><WorkBench onInspectMaterial={item => setInspectedItem({ type: 'material', item })} /></Suspense>}

        {/* Retain Craft's live board and decoded sprites between tabs instead of
            remounting the whole collection on each return. display:contents
            preserves the original flex layout while the tab is visible. */}
        {(craftOpened || activeTab === 'infinite-craft') && <div aria-hidden={activeTab !== 'infinite-craft'}
          style={{ display: activeTab === 'infinite-craft' ? 'contents' : 'none' }}>
          <Suspense fallback={<div className="view-loading-card">Warming the Craft lab…</div>}><InfiniteCraftView /></Suspense>
        </div>}

        {activeTab === 'archive' && (
          <Suspense fallback={<div className="view-loading-card">Opening your collection…</div>}>
            <CollectionAlbum
              initialSearch={collectionSearch}
              inspectedItem={inspectedItem}
              onCloseInspect={() => setInspectedItem(null)}
            />
          </Suspense>
        )}

        {activeTab === 'sprite-lab' && (
          <Suspense fallback={<div className="view-loading-card">Opening Sprite Lab…</div>}><SpriteLabModal embedded /></Suspense>
        )}

        {activeTab === 'rooms' && <Suspense fallback={<div className="view-loading-card">Opening your room…</div>}><PersonalRoom onDiscover={()=>setActiveTab('infinite-craft')}/></Suspense>}

        {activeTab === 'profile' && <Suspense fallback={<div className="view-loading-card">Opening profile…</div>}>
          <PlayerProfile onOpenCloud={() => setShowCloud(true)} backgroundPreferences={background} onBackgroundChange={changeBackground} />
        </Suspense>}

        {activeTab === 'notebook' && (
          <Suspense fallback={<div className="view-loading-card">Opening notebook…</div>}><NotebookView /></Suspense>
        )}
      </main>

      {/* Bottom Navigation */}
      {!nativeChrome && <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} onOpenProfile={() => setShowCloud(true)} onTabIntent={warmTab} />}
      <CloudSaves open={showCloud} onClose={() => setShowCloud(false)} />

      {/* Floating Modals */}
      <DiscoveryModal />

      {showSeedsModal && (
        <Suspense fallback={null}><SeedsModal onClose={() => setShowSeedsModal(false)} /></Suspense>
      )}

      {showVoiceModal && (
        <Suspense fallback={null}><VoiceLabModal onClose={() => setShowVoiceModal(false)} /></Suspense>
      )}


    </div>
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '');
  if (path === '/privacy' || path === '/account-deletion') {
    return <PlayPolicyPage deletion={path === '/account-deletion'} />;
  }
  return (
    <GameProvider>
      <ProfileSpriteSync />
      <GameContent />
    </GameProvider>
  );
}

