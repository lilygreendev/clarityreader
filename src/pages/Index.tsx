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
import { CloudImport } from "@/components/CloudImport";
import { FindBook } from "@/components/FindBook";
import { EditionRecord, editionAllows, editionChunks, getEdition } from "@/lib/catalog";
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
import { Settings, Book, FileText, TrendingUp, ChevronLeft, ChevronRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  const [showSidebar, setShowSidebar] = useState(() => window.innerWidth >= 768);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [showHelpMenu, setShowHelpMenu] = useState(false);
  const [showVideoTutorials, setShowVideoTutorials] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [activeTab, setActiveTab] = useState<"input" | "settings" | "dictionary" | "stats">("input");
  const [chunks, setChunks] = useState<TextChunk[]>(() => chunkText(sessionStorage.getItem("clearread-draft") || ""));
  const [currentText, setCurrentText] = useState(() => sessionStorage.getItem("clearread-draft") || "");
  const [draft, setDraft] = useState(() => sessionStorage.getItem("clearread-draft") || "");
  const [ttsState, setTtsState] = useState({ isSpeaking: false, isPaused: false, speed: 1, isLoading: false, browserVoices: [] as SpeechSynthesisVoice[] });
  const [ttsEngine, setTtsEngine] = useState<TTSEngine>(() => (localStorage.getItem('clearread-tts-engine') as TTSEngine) || 'minimax');
  const [minimaxVoice, setMinimaxVoice] = useState(() => localStorage.getItem('clearread-minimax-voice') || 'female-chengshu');
  const { settings, updateSetting, resetSettings } = useReadingSettings();
  const { sessions, currentSession, setCurrentSession, createSession, loadSession, deleteSession, updateSession, updateProgress } = useSessions();
  // A catalog edition shown in the reader. The draft is left untouched while one is open.
  const [book, setBook] = useState<EditionRecord | null>(null);
  const bookRef = useRef<EditionRecord | null>(null);
  bookRef.current = book;
  const [showCatalog, setShowCatalog] = useState(false);
  const { savedWords, addWord, removeWord } = useDictionary();
  const { annotations, setAnnotationsFromSession, addAnnotation, removeAnnotation } = useAnnotations();
  const { stats, recordEncountered, recordWordAdded, resetStats } = useReadingStats();
  const { highlights, setHighlightsFromSession, toggleHighlight, isHighlighted } = useHighlights();
  const readingDisplayRef = useRef<ReadingDisplayRef>(null);
  const readingContainerRef = useRef<HTMLDivElement>(null);

  // Memoize highlight texts
  const highlightTexts = useMemo(() => {
    return highlights.map((h) => h.text);
  }, [highlights]);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onToggleSpeech: () => readingDisplayRef.current?.toggleSpeech(),
    onToggleFocusMode: () => updateSetting("focusMode", !settings.focusMode),
    onNextParagraph: () => readingDisplayRef.current?.nextParagraph(),
    onPrevParagraph: () => readingDisplayRef.current?.prevParagraph(),
    onToggleSidebar: () => setShowSidebar(!showSidebar),
    onSkipForward: () => readingDisplayRef.current?.skipForward(),
    onSkipBackward: () => readingDisplayRef.current?.skipBackward(),
    onStopSpeech: () => readingDisplayRef.current?.stopSpeech(),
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


  useEffect(() => { sessionStorage.setItem("clearread-draft", draft); }, [draft]);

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

  const handleTextSubmit = useCallback((text: string) => {
    setBook(null);
    setCurrentText(text);
    setDraft(text);
    const processedChunks = chunkText(text);
    setChunks(processedChunks);
  }, []);

  // Handle URL params from extension/bookmarklet (?url= or ?text=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get("url");
    const textParam = params.get("text");

    if (textParam) {
      trackEvent("extension_read_selection", { source: "url_param" });
      handleTextSubmit(textParam);
      window.history.replaceState({}, "", window.location.pathname);
    } else if (urlParam) {
      trackEvent("extension_read_page", { source: "url_param" });
      supabase.functions.invoke('extract-url', { body: { url: urlParam } }).then(({ data, error }) => {
        if (!error && data?.text) handleTextSubmit(data.text);
        else toast.error('Could not import this page. Try pasting its text.');
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [handleTextSubmit]);

  // Typing in the draft never replaces an open book.
  const handleDraftSubmit = useCallback((text: string) => {
    if (!bookRef.current) handleTextSubmit(text);
  }, [handleTextSubmit]);

  const handleReadEdition = useCallback((editionId: string) => {
    const record = getEdition(editionId);
    const editionParagraphs = editionChunks(editionId);
    if (!record || !editionParagraphs) {
      toast.error("This title can't be opened in Clarity.");
      return;
    }
    setCurrentSession(null);
    setBook(record);
    setChunks(editionParagraphs);
    setCurrentText(editionParagraphs.map(c => c.content).join("\n\n"));
    setShowCatalog(false);
    if (window.innerWidth < 768) setShowSidebar(false);
  }, [setCurrentSession]);

  const handleCloseBook = useCallback(() => {
    handleTextSubmit(sessionStorage.getItem("clearread-draft") || "");
  }, [handleTextSubmit]);

  const handleOpenOwnFile = useCallback(() => {
    setShowCatalog(false);
    setShowSidebar(true);
    setActiveTab("input");
    document.getElementById("file-upload")?.click();
  }, []);

  const handleClear = useCallback(() => {
    setChunks([]);
    setCurrentText("");
    setDraft("");
  }, []);

  const handleLoadSession = useCallback(
    (id: string) => {
      const session = loadSession(id);
      if (session) {
        setBook(null);
        setCurrentText(session.text);
        setDraft(session.text);
        const restoredChunks = chunkText(session.text);
        setChunks(restoredChunks);
        // Restore annotations and highlights from session
        setAnnotationsFromSession(restoreSessionAnnotations(session.annotations || [], restoredChunks));
        setHighlightsFromSession(session.highlights || []);
      }
    },
    [loadSession, setAnnotationsFromSession, setHighlightsFromSession],
  );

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
    (word: string, definition: string) => {
      addWord(word, definition);
      recordWordAdded();
    },
    [addWord, recordWordAdded],
  );

  const handleScrollToTop = useCallback(() => {
    readingContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleThemeToggle = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    updateSetting('theme', nextTheme);
  }, [settings.theme, updateSetting]);

  // Sync TTS state from ref for toolbar display
  useEffect(() => {
    const interval = setInterval(() => {
      if (readingDisplayRef.current) {
        const { isSpeaking, isPaused, speed, isLoading, browserVoices } = readingDisplayRef.current;
        setTtsState(prev => {
          if (prev.isSpeaking !== isSpeaking || prev.isPaused !== isPaused || prev.speed !== speed || prev.isLoading !== isLoading || prev.browserVoices !== browserVoices) {
            return { isSpeaking, isPaused, speed, isLoading, browserVoices };
          }
          return prev;
        });
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <Header
        onShowOnboarding={() => setShowOnboarding(true)}
        translateLang={settings.lastTranslateLang}
        onTranslateLangChange={(lang) => updateSetting('lastTranslateLang', lang)}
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
          <div 
            className="absolute inset-0 bg-black/50 z-20"
            onClick={() => setShowSidebar(false)}
          />
        )}
        
        {/* Sidebar */}
        <aside
          className={cn(
            "bg-card border-r border-border transition-all duration-300 ease-in-out flex-shrink-0",
            isMobile 
              ? cn(
                  "absolute left-0 top-0 bottom-0 z-30 w-[85vw] max-w-[340px]",
                  showSidebar ? "translate-x-0" : "-translate-x-full"
                )
              : cn(showSidebar ? "w-[340px]" : "w-0 overflow-hidden"),
          )}
        >
          <div className={cn(
            "h-full flex flex-col",
            isMobile ? "w-full" : "w-[340px]"
          )}>
            {/* Tabs */}
            <div role="tablist" aria-label="Reader panels" onKeyDown={e => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                const names = ['input', 'settings', 'dictionary', 'stats'] as const;
                const i = names.indexOf(activeTab);
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? 3 : (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4;
                setActiveTab(names[next]);
                document.getElementById(`tab-${names[next]}`)?.focus();
              }} className="flex border-b border-border bg-muted/30">
              <button
                role="tab" tabIndex={activeTab === "input" ? 0 : -1} id="tab-input" aria-label="Input" aria-selected={activeTab === "input"} aria-controls="tool-panel" onClick={() => setActiveTab("input")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "input"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <FileText className="w-4 h-4" />
                <span className="hidden sm:inline">Input</span>
              </button>
              <button
                role="tab" tabIndex={activeTab === "settings" ? 0 : -1} id="tab-settings" aria-label="Settings" aria-selected={activeTab === "settings"} aria-controls="tool-panel" onClick={() => setActiveTab("settings")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "settings"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <Settings className="w-4 h-4" />
                <span className="hidden sm:inline">Settings</span>
              </button>
              <button
                role="tab" tabIndex={activeTab === "dictionary" ? 0 : -1} id="tab-dictionary" aria-label="Words" aria-selected={activeTab === "dictionary"} aria-controls="tool-panel" onClick={() => setActiveTab("dictionary")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "dictionary"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <Book className="w-4 h-4" />
                <span className="hidden sm:inline">Words</span>
              </button>
              <button
                role="tab" tabIndex={activeTab === "stats" ? 0 : -1} id="tab-stats" aria-label="Stats" aria-selected={activeTab === "stats"} aria-controls="tool-panel" onClick={() => setActiveTab("stats")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "stats"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <TrendingUp className="w-4 h-4" />
                <span className="hidden sm:inline">Stats</span>
              </button>
            </div>

            {/* Tab Content */}
            <div id="tool-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="flex-1 p-4 overflow-y-auto">
              {activeTab === "input" ? (
                <div className="space-y-6" data-tour="text-input">
                  <TextInput
                    onSubmit={handleDraftSubmit}
                    onClear={handleClear}
                    hasContent={!book && chunks.length > 0}
                    value={draft}
                    onChange={setDraft}
                    onImport={handleTextSubmit}
                    onFindBook={() => setShowCatalog(true)}
                  />
                  <CloudImport onTextExtracted={(text, name) => handleTextSubmit(text)} />

                  {/* Sessions Section */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-4 bg-secondary rounded-full" />
                      <h3 className="font-semibold text-sm">Saved Sessions</h3>
                    </div>
                    <div className="bg-muted/30 rounded-lg border border-border p-3">
                      <SessionManager
                        sessions={sessions}
                        currentSession={currentSession}
                        onSave={handleSaveSession}
                        onLoad={handleLoadSession}
                        onDelete={deleteSession}
                        onRename={(id, name) => updateSession(id, { name })}
                        currentText={book && !editionAllows(book, "offlineStorage") ? "" : currentText}
                        currentAnnotations={annotations}
                        currentHighlights={highlights}
                      />
                    </div>
                  </div>
                </div>
              ) : activeTab === "settings" ? (
                <div data-tour="settings-tab">
                  <SettingsPanel 
                    settings={settings} 
                    onUpdateSetting={updateSetting} 
                    onReset={resetSettings}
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

        {/* Sidebar collapse/expand button */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setShowSidebar(!showSidebar)}
          className={cn(
            "absolute z-30 w-8 h-8 rounded-full bg-card border shadow-md hover:bg-muted transition-colors",
            isMobile ? "left-2 bottom-2" : "left-[328px] top-1/2 -translate-y-1/2",
            !showSidebar && !isMobile && "left-2"
          )}
          title={showSidebar ? "Collapse sidebar" : "Expand sidebar"}
          aria-label={showSidebar ? "Collapse sidebar" : "Expand sidebar"}
        >
          {showSidebar ? (
            <ChevronLeft className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </Button>

        {/* Reading View */}
        <section className={cn(
          "flex-1 overflow-hidden",
          isMobile ? "p-2" : "p-6"
        )}>
          <div className="h-full bg-card rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col">
            {/* Reading Header with Toolbar */}
            <div data-tour="reading-toolbar" className={cn(
              "border-b border-border bg-muted/20",
              isMobile ? "px-3 py-2" : "px-6 py-4"
            )}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className={isMobile ? "hidden" : ""}>
                  <p className="text-sm font-medium">Reader tools</p>
                  <p className="text-sm text-muted-foreground">Your accessible reading space</p>
                </div>
                <ReadingToolbar
                  isSpeaking={ttsState.isSpeaking}
                  isPaused={ttsState.isPaused}
                  isLoading={ttsState.isLoading}
                  speed={ttsState.speed}
                  fontSize={settings.fontSize}
                  theme={settings.theme}
                  onToggleSpeech={() => readingDisplayRef.current?.toggleSpeech()}
                  onSpeedChange={(speed) => readingDisplayRef.current?.changeSpeed(speed)}
                  onFontSizeChange={(size) => updateSetting('fontSize', size)}
                  onThemeToggle={handleThemeToggle}
                  onSkipForward={() => readingDisplayRef.current?.skipForward()}
                  onSkipBackward={() => readingDisplayRef.current?.skipBackward()}
                  hasContent={chunks.length > 0}
                  isMobile={isMobile}
                />
                <ExportShare
                  currentText={currentText}
                  settings={settings}
                  hasContent={chunks.length > 0 && (!book || (editionAllows(book, "redistribution") && editionAllows(book, "downloadableFormats")))}
                  isMobile={isMobile}
                  annotations={annotations}
                  highlights={highlights}
                />
              </div>
            </div>
            
            {/* Reading Content */}
            <div className="flex-1 relative overflow-hidden" data-tour="reading-view">
              <div 
                ref={readingContainerRef}
                className="h-full overflow-y-auto"
              >
                <div 
                  className={cn(
                    "mx-auto",
                    isMobile ? "px-3 py-4" : "px-8 py-6"
                  )}
                  style={{ maxWidth: isMobile ? '100%' : `${settings.columnWidth}%` }}
                >
                  {book && (
                    <section aria-label="About this book" className="mb-4 rounded-lg border border-border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-sm min-w-0">
                        <p>{book.author} · {book.languageName}</p>
                        {book.notice && <p>{book.notice}</p>}
                        <p className="text-muted-foreground break-words">
                          Source: {book.sourceUrl
                            ? <a className="underline" href={book.sourceUrl} target="_blank" rel="noopener noreferrer">{book.provider}</a>
                            : book.provider} · Edition {book.editionId}, revision {book.revision}
                        </p>
                      </div>
                      <Button variant="outline" className="min-h-11" onClick={handleCloseBook}>
                        <ArrowLeft aria-hidden="true" className="w-4 h-4 mr-1.5" />
                        Back to my text
                      </Button>
                    </section>
                  )}
                  <ReadingDisplay
                    title={book?.title}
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
                    sessionId={book ? undefined : currentSession?.id}
                    initialProgress={book ? 0 : currentSession?.progress || 0}
                    onPositionChange={updateProgress}
                    onEncounter={recordEncountered}
                    ttsEngine={ttsEngine}
                    minimaxVoice={minimaxVoice}
                  />
                </div>
              </div>
              
              {/* Scroll to Top Button */}
              <ScrollToTopButton onClick={handleScrollToTop} />
            </div>
          </div>
        </section>
      </main>

      <OnboardingModal isOpen={showOnboarding} onClose={handleCloseOnboarding} />
      <InitialSetupModal 
        isOpen={showInitialSetup} 
        onClose={handleCloseInitialSetup}
        onSelectPreset={handleSelectPreset}
        currentPreset={settings.readingMode}
      />

      <FindBook open={showCatalog} onOpenChange={setShowCatalog} onRead={handleReadEdition} onOpenOwnFile={handleOpenOwnFile} />

      {showFlashcards && <FlashcardMode words={savedWords} onClose={() => setShowFlashcards(false)} />}
      <GuidedTour
        isOpen={showTour}
        onClose={() => setShowTour(false)}
        onOpenSidebar={() => setShowSidebar(true)}
        onSetActiveTab={setActiveTab}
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
