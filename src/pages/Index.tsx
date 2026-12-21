import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { REQUIRE_AUTH_EVENT } from "@/lib/requireAuth";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { TTSEngine } from "@/hooks/useSpeech";
import { useAuth } from "@/hooks/useAuth";
import { Header } from "@/components/Header";
import { AuthModal } from "@/components/AuthModal";
import { GuidedTour } from "@/components/GuidedTour";
import { HelpMenu } from "@/components/HelpMenu";
import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal";
import { VideoTutorials } from "@/components/VideoTutorials";
import { OnboardingModal } from "@/components/OnboardingModal";
import { InitialSetupModal } from "@/components/InitialSetupModal";
import { SettingsPanel } from "@/components/SettingsPanel";
import { DictionaryPanel } from "@/components/DictionaryPanel";
import { TextInput } from "@/components/TextInput";
import { ReadingDisplay, ReadingDisplayRef } from "@/components/ReadingDisplay";
import { SessionManager } from "@/components/SessionManager";
import { FlashcardMode } from "@/components/FlashcardMode";
import { ReadingStatsPanel } from "@/components/ReadingStatsPanel";
import { ReadingToolbar } from "@/components/ReadingToolbar";
import { ExportShare } from "@/components/ExportShare";
import { ScrollToTopButton } from "@/components/ScrollToTopButton";
import { useReadingSettings } from "@/hooks/useReadingSettings";
import { useSessions } from "@/hooks/useSessions";
import { useDictionary } from "@/hooks/useDictionary";
import { useAnnotations } from "@/hooks/useAnnotations";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useReadingStats } from "@/hooks/useReadingStats";
import { useHighlights } from "@/hooks/useHighlights";
import { useIsMobile } from "@/hooks/use-mobile";
import { chunkText, restoreSessionAnnotations } from "@/utils/textProcessor";
import { TextChunk, READING_MODE_PRESETS, ReadingSettings } from "@/types/reading";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/utils/analytics";
import { Settings, Book, TrendingUp, X, Plus, Pencil, FolderOpen } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DocSource, OpenDoc, DRAFT_KEY, VIEW_KEY, documentTitle, loadOpenDoc, saveOpenDoc, readingMeasure, prefersReducedMotion, safeSessionSet } from "@/lib/readerEntry";
import { Button } from "@/components/ui/button";

/** The only source that is an app-provided public text today. A catalog edition would be added here. */
const PUBLIC_EDITION = "sample" as const;

const ONBOARDING_KEY = "clearread-onboarding-shown";
const INITIAL_SETUP_KEY = "clearread-initial-setup-shown";

const Index = () => {
  const location = useLocation();
  const canonicalPath = location.pathname === "/app" ? "/app" : "/";
  const { user, profile, signInWithMagicLink, signOut, isAuthenticated } = useAuth();
  const isMobile = useIsMobile();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  useEffect(() => {
    const onRequire = (e: Event) => {
      setAuthReason((e as CustomEvent<{ feature: string }>).detail?.feature ?? null);
      setShowAuthModal(true);
    };
    window.addEventListener(REQUIRE_AUTH_EVENT, onRequire);
    return () => window.removeEventListener(REQUIRE_AUTH_EVENT, onRequire);
  }, []);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [showHelpMenu, setShowHelpMenu] = useState(false);
  const [showVideoTutorials, setShowVideoTutorials] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [activeTab, setActiveTab] = useState<"settings" | "dictionary" | "stats">("settings");
  // The draft is what the person is typing; the open document is what the reader shows.
  const [draft, setDraft] = useState(() => sessionStorage.getItem(DRAFT_KEY) || "");
  const [doc, setDoc] = useState<OpenDoc | null>(loadOpenDoc);
  const [isReading, setIsReading] = useState(() => !!loadOpenDoc() && sessionStorage.getItem(VIEW_KEY) !== "start");
  const [scrolled, setScrolled] = useState(false);
  const currentText = doc?.text || "";
  const chunks = useMemo<TextChunk[]>(() => chunkText(currentText), [currentText]);
  const pendingFocus = useRef<string | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const [ttsState, setTtsState] = useState({ isSpeaking: false, isPaused: false, speed: 1, isLoading: false, browserVoices: [] as SpeechSynthesisVoice[], translatedCount: 0, isTranslatingAll: false });
  const [ttsEngine, setTtsEngine] = useState<TTSEngine>(() => (localStorage.getItem('clearread-tts-engine') as TTSEngine) || 'minimax');
  const [minimaxVoice, setMinimaxVoice] = useState(() => localStorage.getItem('clearread-minimax-voice') || 'female-chengshu');
  const { settings, updateSetting, applyPreset, resetSettings, undoSettings, canUndo } = useReadingSettings();
  const { sessions, currentSession, setCurrentSession, createSession, loadSession, deleteSession, updateSession, updateProgress } = useSessions();
  const { savedWords, addWord, removeWord, restoreWord } = useDictionary();
  const { annotations, setAnnotationsFromSession, addAnnotation, removeAnnotation } = useAnnotations();
  const { stats, recordRead, creditedToday, recordWordAdded, resetStats } = useReadingStats();
  const { highlights, setHighlightsFromSession, toggleHighlight, isHighlighted } = useHighlights();
  const readingDisplayRef = useRef<ReadingDisplayRef>(null);
  const readingContainerRef = useRef<HTMLDivElement>(null);

  // Memoize highlight texts
  const highlightTexts = useMemo(() => {
    return highlights.map((h) => h.text);
  }, [highlights]);

  const openTools = useCallback((tab?: "settings" | "dictionary" | "stats") => {
    if (tab) setActiveTab(tab);
    setShowSidebar(true);
    pendingFocus.current = `tab-${tab || activeTab}`;
  }, [activeTab]);

  const closeTools = useCallback(() => {
    setShowSidebar(false);
    pendingFocus.current = "tools-toggle";
  }, []);

  // Move keyboard focus to the part of the screen that just changed.
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    pendingFocus.current = null;
    const timer = window.setTimeout(() => document.getElementById(id)?.focus({ preventScroll: id === "reader-title" }), 60);
    return () => clearTimeout(timer);
  }, [showSidebar, isReading, doc, activeTab]);

  // Keyboard shortcuts act on the reader only while it is on screen.
  const reader = () => (isReading ? readingDisplayRef.current : null);
  useKeyboardShortcuts({
    onToggleSpeech: () => reader()?.toggleSpeech(),
    onToggleFocusMode: () => updateSetting("focusMode", !settings.focusMode),
    onNextParagraph: () => reader()?.nextParagraph(),
    onPrevParagraph: () => reader()?.prevParagraph(),
    onToggleSidebar: () => (showSidebar ? closeTools() : openTools()),
    onSkipForward: () => reader()?.skipForward(),
    onSkipBackward: () => reader()?.skipBackward(),
    onStopSpeech: () => reader()?.stopSpeech(),
    onShowShortcuts: () => setShowShortcuts(true),
  });

  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem(ONBOARDING_KEY);
    const hasSeenInitialSetup = localStorage.getItem(INITIAL_SETUP_KEY);
    
    if (!hasSeenOnboarding) {
      setShowInitialSetup(true);
    } else if (!hasSeenInitialSetup) {
      setShowInitialSetup(true);
    }
  }, []);


  useEffect(() => { safeSessionSet(DRAFT_KEY, draft); }, [draft]);
  useEffect(() => { saveOpenDoc(doc); }, [doc]);
  useEffect(() => { safeSessionSet(VIEW_KEY, isReading ? "reading" : "start"); }, [isReading]);
  // After a reload, link the open text to its saved reading again so notes and position keep saving.
  useEffect(() => {
    if (!doc?.sessionId || currentSession) return;
    const saved = sessions.find((s) => s.id === doc.sessionId);
    if (saved && saved.text === doc.text) setCurrentSession(saved);
  }, [doc, sessions, currentSession, setCurrentSession]);
  // Remember which saved reading the open text belongs to (also after it is first saved).
  useEffect(() => {
    if (currentSession && doc && currentSession.text === doc.text && doc.sessionId !== currentSession.id) {
      setDoc({ ...doc, sessionId: currentSession.id });
    }
  }, [currentSession, doc]);

  const handleCloseOnboarding = () => {
    setShowOnboarding(false);
    localStorage.setItem(ONBOARDING_KEY, "true");
    
    // Show initial setup after onboarding
    const hasSeenInitialSetup = localStorage.getItem(INITIAL_SETUP_KEY);
    if (!hasSeenInitialSetup) {
      setShowInitialSetup(true);
    }
  };

  const handleCloseInitialSetup = () => {
    setShowInitialSetup(false);
    localStorage.setItem(INITIAL_SETUP_KEY, "true");
    localStorage.setItem(ONBOARDING_KEY, "true");
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = READING_MODE_PRESETS.find(p => p.id === presetId);
    if (preset) {
      updateSetting('readingMode', preset.id);
      Object.entries(preset.settings).forEach(([key, value]) => {
        updateSetting(key as keyof ReadingSettings, value);
      });
    }
  };

  // Opens text in the reader. The draft is left exactly as it is.
  const openDocument = useCallback((text: string, source: DocSource, name?: string, sessionId?: string) => {
    if (!text.trim()) return;
    const linked = source === "session" ? sessionId : currentSession?.text === text ? currentSession.id : undefined;
    setDoc({ text, source, title: documentTitle(source, name), sessionId: linked });
    setIsReading(true);
    setScrolled(false);
    if (source !== "session") setCurrentSession((prev) => (prev && prev.text === text ? prev : null));
    pendingFocus.current = "reader-title";
  }, [setCurrentSession, currentSession]);

  const handleStart = useCallback(() => openDocument(draft, "paste"), [draft, openDocument]);

  // Leaves the reader without closing the document, so it can be reopened.
  const showStart = useCallback((focusId: string) => {
    readingDisplayRef.current?.stopSpeech();
    setIsReading(false);
    pendingFocus.current = focusId;
  }, []);

  const backToReading = useCallback(() => {
    setIsReading(true);
    pendingFocus.current = "reader-title";
  }, []);

  // Handle URL params from extension/bookmarklet (?url= or ?text=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get("url");
    const textParam = params.get("text");

    if (textParam) {
      trackEvent("extension_read_selection", { source: "url_param" });
      const hadDraft = !!sessionStorage.getItem(DRAFT_KEY);
      if (!hadDraft) setDraft(textParam);
      openDocument(textParam, hadDraft ? "link" : "paste");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (urlParam) {
      trackEvent("extension_read_page", { source: "url_param" });
      supabase.functions.invoke('extract-url', { body: { url: urlParam } }).then(({ data, error }) => {
        if (!error && data?.text) openDocument(data.text, "link", urlParam);
        else toast.error('Could not import this page. Try pasting its text.');
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [openDocument]);

  const handleClear = useCallback(() => {
    setDraft("");
    draftRef.current?.focus();
  }, []);

  const handleLoadSession = useCallback(
    (id: string) => {
      const session = loadSession(id);
      if (session) {
        // Restore annotations and highlights from session
        setAnnotationsFromSession(restoreSessionAnnotations(session.annotations || [], chunkText(session.text)));
        setHighlightsFromSession(session.highlights || []);
        setShowSaved(false);
        openDocument(session.text, "session", session.name, session.id);
      }
    },
    [loadSession, setAnnotationsFromSession, setHighlightsFromSession, openDocument],
  );

  const latestSession = useMemo(() => [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)[0], [sessions]);

  useEffect(() => {
    if (currentSession) updateSession(currentSession.id, { annotations, highlights });
  }, [annotations, highlights]);

  const handleSaveSession = useCallback(
    (name: string, text: string, sessionAnnotations: typeof annotations, sessionHighlights: typeof highlights) => {
      createSession(name, text, sessionAnnotations, sessionHighlights);
    },
    [createSession],
  );

  const handleAddWord = useCallback(
    (word: string, definition: string, chunkId?: string | null) => {
      // A link back to the paragraph is kept only for a text the app itself provides (today, the sample).
      // It stays in this browser with the word and is never sent anywhere.
      const source = chunkId && isReading && doc?.source === PUBLIC_EDITION ? { edition: PUBLIC_EDITION, chunkId } : undefined;
      const added = addWord(word, definition, source);
      if (added) recordWordAdded();
      return added;
    },
    [addWord, recordWordAdded, doc, isReading],
  );

  const wordLinkTarget = useMemo(
    () => (isReading && doc?.source === PUBLIC_EDITION ? { edition: PUBLIC_EDITION, paragraphIds: new Set(chunks.map((c) => c.id)) } : null),
    [isReading, doc, chunks],
  );

  const goToParagraph = useCallback((chunkId: string) => {
    if (isMobile) setShowSidebar(false);
    window.setTimeout(() => {
      const el = Array.from(document.querySelectorAll<HTMLElement>("[data-paragraph-id]")).find((p) => p.dataset.paragraphId === chunkId);
      if (!el) return;
      el.scrollIntoView({ block: "start", behavior: "auto" });
      el.focus({ preventScroll: true });
    }, 60);
  }, [isMobile]);

  const handleScrollToTop = useCallback(() => {
    readingContainerRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    document.getElementById("reader-title")?.focus({ preventScroll: true });
  }, []);

  const handleThemeToggle = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    updateSetting('theme', nextTheme);
  }, [settings.theme, updateSetting]);

  // Sync TTS state from ref for toolbar display
  useEffect(() => {
    const interval = setInterval(() => {
      if (readingDisplayRef.current) {
        const { isSpeaking, isPaused, speed, isLoading, browserVoices, translatedCount, isTranslatingAll } = readingDisplayRef.current;
        setTtsState(prev => {
          if (prev.isSpeaking !== isSpeaking || prev.isPaused !== isPaused || prev.speed !== speed || prev.isLoading !== isLoading || prev.browserVoices !== browserVoices || prev.translatedCount !== translatedCount || prev.isTranslatingAll !== isTranslatingAll) {
            return { isSpeaking, isPaused, speed, isLoading, browserVoices, translatedCount, isTranslatingAll };
          }
          return prev;
        });
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const toolbar = (
    <ReadingToolbar
      isSpeaking={ttsState.isSpeaking}
      isPaused={ttsState.isPaused}
      isLoading={ttsState.isLoading}
      speed={ttsState.speed}
      fontSize={settings.fontSize}
      theme={settings.theme}
      onToggleSpeech={() => readingDisplayRef.current?.toggleSpeech()}
      onStopSpeech={() => readingDisplayRef.current?.stopSpeech()}
      onSpeedChange={(speed) => readingDisplayRef.current?.changeSpeed(speed)}
      onFontSizeChange={(size) => updateSetting('fontSize', size)}
      onThemeToggle={handleThemeToggle}
      onSkipForward={() => readingDisplayRef.current?.skipForward()}
      onSkipBackward={() => readingDisplayRef.current?.skipBackward()}
      onOpenSettings={() => openTools("settings")}
      translateLang={settings.lastTranslateLang}
      onTranslateLangChange={(lang) => updateSetting('lastTranslateLang', lang)}
      onTranslateAll={() => readingDisplayRef.current?.translateAll()}
      onHideTranslations={() => readingDisplayRef.current?.hideTranslations()}
      translatedCount={ttsState.translatedCount}
      isTranslating={ttsState.isTranslatingAll}
      cloudVoice={isAuthenticated && ttsEngine === 'minimax'}
      hasContent={chunks.length > 0}
      isMobile={isMobile}
    />
  );

  const tabs = [
    { id: "settings", label: "Settings", Icon: Settings },
    { id: "dictionary", label: "Words", Icon: Book },
    { id: "stats", label: "Stats", Icon: TrendingUp },
  ] as const;

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <Header
        toolsOpen={showSidebar}
        onToggleTools={() => (showSidebar ? closeTools() : openTools())}
        onShowHelpMenu={() => setShowHelpMenu(true)}
        user={user}
        profile={profile}
        onSignIn={() => { setAuthReason(null); setShowAuthModal(true); }}
        onSignOut={signOut}
      />

      <main className="flex-1 flex overflow-hidden relative">
        <Helmet>
          <link rel="canonical" href={`https://clarityreader.app${canonicalPath}`} />
        </Helmet>
        <h1 className="sr-only">Clarity Reader — accessible reading tool for dyslexia, ADHD, low vision, and ESL readers</h1>
        {/* Mobile overlay backdrop */}
        {isMobile && showSidebar && (
          <div className="absolute inset-0 bg-black/50 z-20" onClick={closeTools} />
        )}

        {/* Tools panel: optional on every screen, a dismissible sheet on a phone */}
        <aside
          id="reader-tools"
          aria-label="Reader tools"
          onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented && !(e.target as HTMLElement).closest('[role="dialog"], [role="listbox"], [role="menu"]')) closeTools(); }}
          className={cn(
            "bg-card border-r border-border transition-all duration-300 ease-in-out flex-shrink-0",
            !showSidebar && "invisible",
            isMobile
              ? cn(
                  "absolute left-0 top-0 bottom-0 z-30 w-[85vw] max-w-[340px]",
                  showSidebar ? "translate-x-0" : "-translate-x-full"
                )
              : cn(showSidebar ? "w-[340px]" : "w-0 overflow-hidden"),
          )}
        >
          <div className={cn("h-full flex flex-col", isMobile ? "w-full" : "w-[340px]")}>
            <div className="flex border-b border-border bg-muted">
              <div role="tablist" aria-label="Reader tools" className="flex flex-1 min-w-0" onKeyDown={e => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                const i = tabs.findIndex(t => t.id === activeTab);
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
                setActiveTab(tabs[next].id);
                document.getElementById(`tab-${tabs[next].id}`)?.focus();
              }}>
                {tabs.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    role="tab" tabIndex={activeTab === id ? 0 : -1} id={`tab-${id}`} aria-selected={activeTab === id} aria-controls="tool-panel" onClick={() => setActiveTab(id)}
                    className={cn(
                      "flex-1 min-h-11 flex items-center justify-center gap-1.5 py-3 text-sm font-medium transition-colors border-b-2",
                      activeTab === id
                        ? "text-foreground border-primary bg-background"
                        : "text-muted-foreground border-transparent hover:text-foreground",
                    )}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={closeTools}
                aria-label="Close tools"
                title="Close tools"
                className="w-11 min-h-11 shrink-0 inline-flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div id="tool-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="flex-1 p-4 overflow-y-auto">
              {activeTab === "settings" ? (
                <div data-tour="settings-tab">
                  <SettingsPanel
                    settings={settings}
                    onUpdateSetting={updateSetting}
                    onApplyPreset={applyPreset}
                    onReset={resetSettings}
                    onUndo={undoSettings}
                    canUndo={canUndo}
                    showPreview={!isReading || chunks.length === 0}
                    ttsEngine={ttsEngine}
                    onTtsEngineChange={(e) => { setTtsEngine(e); localStorage.setItem('clearread-tts-engine', e); }}
                    minimaxVoice={minimaxVoice}
                    onMinimaxVoiceChange={(v) => { setMinimaxVoice(v); localStorage.setItem('clearread-minimax-voice', v); }}
                    browserVoices={ttsState.browserVoices}
                  />
                </div>
              ) : activeTab === "dictionary" ? (
                <div data-tour="dictionary-tab">
                  <DictionaryPanel
                    savedWords={savedWords}
                    onAddWord={handleAddWord}
                    onRemoveWord={removeWord}
                    onRestoreWord={restoreWord}
                    linkTarget={wordLinkTarget}
                    onGoToParagraph={goToParagraph}
                    onOpenFlashcards={() => setShowFlashcards(true)}
                  />
                </div>
              ) : (
                <div data-tour="stats-tab">
                  <ReadingStatsPanel stats={stats} onReset={resetStats} />
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Start: one centered place to add text */}
        <section aria-labelledby="start-heading" className={cn("flex-1 min-w-0 overflow-y-auto", isReading && "hidden")}>
          <TextInput
            ref={draftRef}
            value={draft}
            onChange={setDraft}
            onStart={handleStart}
            onOpen={(text, source, name) => openDocument(text, source, name)}
            onClear={handleClear}
            onBackToReading={doc ? backToReading : undefined}
            savedCount={sessions.length}
            lastSavedLabel={latestSession ? new Date(latestSession.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : undefined}
            onContinue={() => latestSession && handleLoadSession(latestSession.id)}
            onShowSaved={() => setShowSaved(true)}
          />
        </section>

        {/* Reader */}
        <section aria-labelledby="reader-title" className={cn("flex-1 min-w-0 overflow-hidden", !isReading && "hidden", !isMobile && "p-4 lg:p-6")}>
          <div className={cn("h-full bg-card overflow-hidden flex flex-col", !isMobile && "rounded-2xl border border-border shadow-sm")}>
            <div className="reader-bar border-b border-border px-3 md:px-6 py-2 md:py-3 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="reader-title" tabIndex={-1} title={doc?.title} className="flex-1 min-w-[7rem] truncate text-base md:text-lg font-semibold">
                  {doc?.title}
                </h2>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button variant="outline" onClick={() => showStart("start-heading")} aria-label="New reading" className="h-11 px-2.5 gap-1.5">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline text-sm">New reading</span>
                  </Button>
                  {doc?.source === "paste" && (
                    <Button variant="outline" onClick={() => showStart("reading-text")} aria-label="Edit text" className="h-11 px-2.5 gap-1.5">
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline text-sm">Edit text</span>
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setShowSaved(true)} aria-label="Save or open saved readings" className="h-11 px-2.5 gap-1.5">
                    <FolderOpen className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden lg:inline text-sm">Saved</span>
                  </Button>
                  <ExportShare
                    currentText={currentText}
                    settings={settings}
                    hasContent={chunks.length > 0}
                    isMobile={isMobile}
                    annotations={annotations}
                    highlights={highlights}
                  />
                </div>
              </div>
              {!isMobile && <div data-tour="reading-toolbar">{toolbar}</div>}
            </div>

            {/* Reading Content */}
            <div className="flex-1 relative overflow-hidden" data-tour="reading-view">
              <div
                ref={readingContainerRef}
                onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 240)}
                className="h-full overflow-y-auto"
              >
                <div
                  className={cn("mx-auto", isMobile ? "px-3 py-4" : "px-8 py-6")}
                  style={{ maxWidth: isMobile ? '100%' : readingMeasure(settings.columnWidth, settings.fontSize, settings.letterSpacing) }}
                >
                  <ReadingDisplay
                    ref={readingDisplayRef}
                    chunks={chunks}
                    settings={settings}
                    annotations={annotations}
                    onAddAnnotation={addAnnotation}
                    onRemoveAnnotation={removeAnnotation}
                    onUpdateSetting={updateSetting}
                    userHighlights={highlightTexts}
                    onToggleHighlight={toggleHighlight}
                    isHighlighted={isHighlighted}
                    scrollContainerRef={readingContainerRef}
                    onAddToDictionary={handleAddWord}
                    sessionId={currentSession?.id}
                    initialProgress={currentSession?.progress || 0}
                    onPositionChange={updateProgress}
                    onRead={recordRead}
                    creditedToday={creditedToday}
                    ttsEngine={ttsEngine}
                    minimaxVoice={minimaxVoice}
                  />
                </div>
              </div>

              {chunks.length > 0 && scrolled && <ScrollToTopButton onClick={handleScrollToTop} />}
            </div>

            {/* On a phone the controls sit in their own bar below the text, above the safe area */}
            {isMobile && (
              <div data-tour="reading-toolbar" className="reader-bar border-t border-border px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                {toolbar}
              </div>
            )}
          </div>
        </section>
      </main>

      <Dialog open={showSaved} onOpenChange={setShowSaved}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto w-[calc(100%-2rem)]">
          <DialogTitle>Saved readings</DialogTitle>
          <DialogDescription>
            Save the open reading with its notes and highlights, or open one you saved earlier.
          </DialogDescription>
          <SessionManager
            sessions={sessions}
            currentSession={currentSession}
            onSave={handleSaveSession}
            onLoad={handleLoadSession}
            onDelete={deleteSession}
            onRename={(id, name) => updateSession(id, { name })}
            currentText={isReading ? currentText : ""}
            currentAnnotations={annotations}
            currentHighlights={highlights}
            defaultExpanded
          />
        </DialogContent>
      </Dialog>

      <OnboardingModal isOpen={showOnboarding} onClose={handleCloseOnboarding} />
      <InitialSetupModal 
        isOpen={showInitialSetup} 
        onClose={handleCloseInitialSetup}
        onSelectPreset={handleSelectPreset}
        currentPreset={settings.readingMode}
      />

      {showFlashcards && <FlashcardMode words={savedWords} onClose={() => setShowFlashcards(false)} />}
      <GuidedTour
        isOpen={showTour}
        onClose={() => setShowTour(false)}
        onOpenSidebar={() => setShowSidebar(true)}
        onSetActiveTab={setActiveTab}
        onShowView={(view) => { if (view === "start") setIsReading(false); else if (doc) setIsReading(true); }}
      />
      <HelpMenu
        isOpen={showHelpMenu}
        onClose={() => setShowHelpMenu(false)}
        onStartTour={() => setShowTour(true)}
        onShowVideos={() => setShowVideoTutorials(true)}
        onShowShortcuts={() => setShowShortcuts(true)}
      />
      <KeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />
      <VideoTutorials
        isOpen={showVideoTutorials}
        onClose={() => setShowVideoTutorials(false)}
      />
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => { setShowAuthModal(false); setAuthReason(null); }}
        reason={authReason}
        onMagicLink={signInWithMagicLink}
      />
    </div>
  );
};

export default Index;
