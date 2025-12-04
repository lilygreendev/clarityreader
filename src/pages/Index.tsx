import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Header } from "@/components/Header";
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
import { ScrollToTopButton } from "@/components/ScrollToTopButton";
import { useReadingSettings } from "@/hooks/useReadingSettings";
import { useSessions } from "@/hooks/useSessions";
import { useDictionary } from "@/hooks/useDictionary";
import { useAnnotations } from "@/hooks/useAnnotations";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useReadingStats } from "@/hooks/useReadingStats";
import { useHighlights } from "@/hooks/useHighlights";
import { chunkText } from "@/utils/textProcessor";
import { TextChunk, READING_MODE_PRESETS, ReadingSettings } from "@/types/reading";
import { cn } from "@/lib/utils";
import { Settings, Book, FileText, TrendingUp, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

const ONBOARDING_KEY = "clearread-onboarding-shown";
const INITIAL_SETUP_KEY = "clearread-initial-setup-shown";

const Index = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [activeTab, setActiveTab] = useState<"input" | "settings" | "dictionary" | "stats">("input");
  const [chunks, setChunks] = useState<TextChunk[]>([]);
  const [isSimplifyingAll, setIsSimplifyingAll] = useState(false);
  const [currentText, setCurrentText] = useState("");
  const { settings, updateSetting, resetSettings } = useReadingSettings();
  const { sessions, currentSession, createSession, loadSession, deleteSession } = useSessions();
  const { savedWords, addWord, removeWord } = useDictionary();
  const { annotations, addAnnotation, removeAnnotation } = useAnnotations();
  const { stats, startSession, endSession, recordWordsRead, recordWordAdded, resetStats } = useReadingStats();
  const { highlights, toggleHighlight, isHighlighted } = useHighlights();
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
  });

  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem(ONBOARDING_KEY);
    const hasSeenInitialSetup = localStorage.getItem(INITIAL_SETUP_KEY);
    
    if (!hasSeenOnboarding) {
      setShowOnboarding(true);
    } else if (!hasSeenInitialSetup) {
      setShowInitialSetup(true);
    }
  }, []);

  // Track reading session
  useEffect(() => {
    if (chunks.length > 0) {
      startSession();
      const wordCount = chunks.reduce((acc, chunk) => acc + chunk.content.split(/\s+/).length, 0);
      recordWordsRead(wordCount);
    }
    return () => {
      if (chunks.length > 0) {
        endSession();
      }
    };
  }, [chunks.length]);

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
    setCurrentText(text);
    const processedChunks = chunkText(text);
    setChunks(processedChunks);
  }, []);

  const handleClear = useCallback(() => {
    setChunks([]);
    setCurrentText("");
  }, []);

  const handleLoadSession = useCallback(
    (id: string) => {
      const session = loadSession(id);
      if (session) {
        setCurrentText(session.text);
        setChunks(chunkText(session.text));
      }
    },
    [loadSession],
  );

  const handleSaveSession = useCallback(
    (name: string, text: string) => {
      createSession(name, text);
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

  const handleSimplifyAll = useCallback(async () => {
    if (chunks.length === 0) return;
    setIsSimplifyingAll(true);
    
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { toast } = await import('sonner');
      
      // Process chunks sequentially to avoid rate limits
      for (const chunk of chunks) {
        const { data, error } = await supabase.functions.invoke('ai-text', {
          body: { text: chunk.content, action: 'simplify' }
        });
        
        if (error) {
          toast.error('Failed to simplify some text');
          break;
        }
        
        // Update the chunk content with simplified version
        setChunks(prev => prev.map(c => 
          c.id === chunk.id 
            ? { ...c, content: data.result, simplifiedContent: data.result }
            : c
        ));
      }
      
      toast.success('All text simplified!');
    } catch (err) {
      const { toast } = await import('sonner');
      toast.error('Failed to simplify text');
    } finally {
      setIsSimplifyingAll(false);
    }
  }, [chunks]);

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <Header
        onShowOnboarding={() => setShowOnboarding(true)}
        showSettings={showSidebar}
        onToggleSettings={() => setShowSidebar(!showSidebar)}
      />

      <main className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside
          className={cn(
            "bg-card border-r border-border transition-all duration-300 ease-in-out flex-shrink-0 relative",
            showSidebar ? "w-[340px]" : "w-0 overflow-hidden",
          )}
        >
          <div className="w-[340px] h-full flex flex-col">
            {/* Tabs */}
            <div className="flex border-b border-border bg-muted/30">
              <button
                onClick={() => setActiveTab("input")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-colors",
                  activeTab === "input"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <FileText className="w-4 h-4" />
                Input
              </button>
              <button
                onClick={() => setActiveTab("settings")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-colors",
                  activeTab === "settings"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <Settings className="w-4 h-4" />
                Settings
              </button>
              <button
                onClick={() => setActiveTab("dictionary")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-colors",
                  activeTab === "dictionary"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <Book className="w-4 h-4" />
                Words
              </button>
              <button
                onClick={() => setActiveTab("stats")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-colors",
                  activeTab === "stats"
                    ? "text-primary border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <TrendingUp className="w-4 h-4" />
                Stats
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 p-4 overflow-y-auto">
              {activeTab === "input" ? (
                <div className="space-y-6">
                  <TextInput
                    onSubmit={handleTextSubmit}
                    onClear={handleClear}
                    hasContent={chunks.length > 0}
                    initialText={currentSession?.text}
                  />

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
                        currentText={currentText}
                      />
                    </div>
                  </div>
                </div>
              ) : activeTab === "settings" ? (
                <SettingsPanel settings={settings} onUpdateSetting={updateSetting} onReset={resetSettings} />
              ) : activeTab === "dictionary" ? (
                <DictionaryPanel
                  savedWords={savedWords}
                  onAddWord={handleAddWord}
                  onRemoveWord={removeWord}
                  onOpenFlashcards={() => setShowFlashcards(true)}
                />
              ) : (
                <ReadingStatsPanel stats={stats} onReset={resetStats} />
              )}
            </div>
          </div>
        </aside>

        {/* Sidebar Toggle when closed */}
        {!showSidebar && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowSidebar(true)}
            className="absolute left-2 top-20 z-30 w-10 h-10 rounded-full bg-card border shadow-md"
          >
            <PanelLeft className="w-5 h-5" />
          </Button>
        )}

        {/* Reading View */}
        <section className="flex-1 p-6 overflow-hidden">
          <div className="h-full bg-card rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col">
            {/* Reading Header with Toolbar */}
            <div className="px-6 py-4 border-b border-border bg-muted/20">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h2 className="text-xl font-bold">Reading View</h2>
                  <p className="text-sm text-muted-foreground">Your accessible reading space</p>
                </div>
                <ReadingToolbar
                  isSpeaking={readingDisplayRef.current?.isSpeaking || false}
                  isPaused={readingDisplayRef.current?.isPaused || false}
                  speed={readingDisplayRef.current?.speed || 1}
                  fontSize={settings.fontSize}
                  theme={settings.theme}
                  onToggleSpeech={() => readingDisplayRef.current?.toggleSpeech()}
                  onSpeedChange={(speed) => readingDisplayRef.current?.changeSpeed(speed)}
                  onFontSizeChange={(size) => updateSetting('fontSize', size)}
                  onThemeToggle={handleThemeToggle}
                  onSkipForward={() => readingDisplayRef.current?.skipForward()}
                  onSkipBackward={() => readingDisplayRef.current?.skipBackward()}
                  hasContent={chunks.length > 0}
                  onSimplifyAll={handleSimplifyAll}
                  isSimplifyingAll={isSimplifyingAll}
                />
              </div>
            </div>
            
            {/* Reading Content */}
            <div className="flex-1 relative overflow-hidden">
              <div 
                ref={readingContainerRef}
                className="h-full overflow-y-auto"
              >
                <div 
                  className="mx-auto px-8 py-6"
                  style={{ maxWidth: `${settings.columnWidth}%` }}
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

      {showFlashcards && <FlashcardMode words={savedWords} onClose={() => setShowFlashcards(false)} />}
    </div>
  );
};

export default Index;
