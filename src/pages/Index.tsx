import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Header } from '@/components/Header';
import { OnboardingModal } from '@/components/OnboardingModal';
import { SettingsPanel } from '@/components/SettingsPanel';
import { DictionaryPanel } from '@/components/DictionaryPanel';
import { TextInput } from '@/components/TextInput';
import { ReadingDisplay, ReadingDisplayRef } from '@/components/ReadingDisplay';
import { SessionManager } from '@/components/SessionManager';
import { FlashcardMode } from '@/components/FlashcardMode';
import { ReadingStatsPanel } from '@/components/ReadingStatsPanel';
import { ExportPanel } from '@/components/ExportPanel';
import { useReadingSettings } from '@/hooks/useReadingSettings';
import { useSessions } from '@/hooks/useSessions';
import { useDictionary } from '@/hooks/useDictionary';
import { useAnnotations } from '@/hooks/useAnnotations';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useReadingStats } from '@/hooks/useReadingStats';
import { useHighlights } from '@/hooks/useHighlights';
import { chunkText } from '@/utils/textProcessor';
import { TextChunk } from '@/types/reading';
import { cn } from '@/lib/utils';
import { Settings, Book, FileText, TrendingUp, Download } from 'lucide-react';

const ONBOARDING_KEY = 'clearread-onboarding-shown';

const Index = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [activeTab, setActiveTab] = useState<'input' | 'settings' | 'dictionary' | 'stats' | 'export'>('input');
  const [chunks, setChunks] = useState<TextChunk[]>([]);
  const [currentText, setCurrentText] = useState('');
  const { settings, updateSetting, resetSettings } = useReadingSettings();
  const { 
    sessions, 
    currentSession, 
    createSession, 
    loadSession, 
    deleteSession,
  } = useSessions();
  const { savedWords, addWord, removeWord } = useDictionary();
  const { annotations, addAnnotation, removeAnnotation } = useAnnotations();
  const { stats, startSession, endSession, recordWordsRead, recordWordAdded, resetStats } = useReadingStats();
  const { highlights, toggleHighlight, isHighlighted } = useHighlights();
  const readingDisplayRef = useRef<ReadingDisplayRef>(null);

  // Memoize highlight texts
  const highlightTexts = useMemo(() => {
    return highlights.map(h => h.text);
  }, [highlights]);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onToggleSpeech: () => readingDisplayRef.current?.toggleSpeech(),
    onToggleFocusMode: () => updateSetting('focusMode', !settings.focusMode),
    onNextParagraph: () => readingDisplayRef.current?.nextParagraph(),
    onPrevParagraph: () => readingDisplayRef.current?.prevParagraph(),
    onToggleSidebar: () => setShowSidebar(!showSidebar),
  });

  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem(ONBOARDING_KEY);
    if (!hasSeenOnboarding) {
      setShowOnboarding(true);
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
    localStorage.setItem(ONBOARDING_KEY, 'true');
  };

  const handleTextSubmit = useCallback((text: string) => {
    setCurrentText(text);
    const processedChunks = chunkText(text);
    setChunks(processedChunks);
  }, []);

  const handleClear = useCallback(() => {
    setChunks([]);
    setCurrentText('');
  }, []);

  const handleLoadSession = useCallback((id: string) => {
    const session = loadSession(id);
    if (session) {
      setCurrentText(session.text);
      setChunks(chunkText(session.text));
    }
  }, [loadSession]);

  const handleSaveSession = useCallback((name: string, text: string) => {
    createSession(name, text);
  }, [createSession]);

  const handleAddWord = useCallback((word: string, definition: string) => {
    addWord(word, definition);
    recordWordAdded();
  }, [addWord, recordWordAdded]);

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
            "bg-card border-r border-border transition-all duration-300 ease-in-out flex-shrink-0",
            showSidebar ? "w-72" : "w-0 overflow-hidden"
          )}
        >
          <div className="w-72 h-full flex flex-col">
            {/* Tabs */}
            <div className="flex border-b border-border">
              <button
                onClick={() => setActiveTab('input')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                  activeTab === 'input' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <FileText className="w-3 h-3" />
                Input
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                  activeTab === 'settings' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Settings className="w-3 h-3" />
                Settings
              </button>
              <button
                onClick={() => setActiveTab('dictionary')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                  activeTab === 'dictionary' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Book className="w-3 h-3" />
                Dictionary
              </button>
              <button
                onClick={() => setActiveTab('stats')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                  activeTab === 'stats' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <TrendingUp className="w-3 h-3" />
                Stats
              </button>
              <button
                onClick={() => setActiveTab('export')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                  activeTab === 'export' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Download className="w-3 h-3" />
                Export
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 p-3 overflow-y-auto">
              {activeTab === 'input' ? (
                <div className="space-y-4">
                  <TextInput
                    onSubmit={handleTextSubmit}
                    onClear={handleClear}
                    hasContent={chunks.length > 0}
                    initialText={currentSession?.text}
                  />
                  
                  <div className="border-t border-border pt-3">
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
              ) : activeTab === 'settings' ? (
                <SettingsPanel
                  settings={settings}
                  onUpdateSetting={updateSetting}
                  onReset={resetSettings}
                />
              ) : activeTab === 'dictionary' ? (
                <DictionaryPanel
                  savedWords={savedWords}
                  onAddWord={handleAddWord}
                  onRemoveWord={removeWord}
                  onOpenFlashcards={() => setShowFlashcards(true)}
                />
              ) : activeTab === 'stats' ? (
                <ReadingStatsPanel
                  stats={stats}
                  onReset={resetStats}
                />
              ) : (
                <ExportPanel
                  sessions={sessions}
                  savedWords={savedWords}
                  annotations={annotations}
                  highlights={highlights}
                />
              )}
            </div>
          </div>
        </aside>

        {/* Reading View */}
        <section className="flex-1 p-4 overflow-hidden">
          <div className="h-full bg-card rounded-xl border border-border p-5 overflow-hidden">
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
            />
          </div>
        </section>
      </main>

      <OnboardingModal
        isOpen={showOnboarding}
        onClose={handleCloseOnboarding}
      />

      {showFlashcards && (
        <FlashcardMode
          words={savedWords}
          onClose={() => setShowFlashcards(false)}
        />
      )}
    </div>
  );
};

export default Index;
