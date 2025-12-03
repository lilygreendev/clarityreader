import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Header } from '@/components/Header';
import { OnboardingModal } from '@/components/OnboardingModal';
import { SettingsPanel } from '@/components/SettingsPanel';
import { DictionaryPanel } from '@/components/DictionaryPanel';
import { TextInput } from '@/components/TextInput';
import { ReadingDisplay, ReadingDisplayRef } from '@/components/ReadingDisplay';
import { SessionManager } from '@/components/SessionManager';
import { FlashcardMode } from '@/components/FlashcardMode';
import { useReadingSettings } from '@/hooks/useReadingSettings';
import { useSessions } from '@/hooks/useSessions';
import { useDictionary } from '@/hooks/useDictionary';
import { useBookmarks } from '@/hooks/useBookmarks';
import { useAnnotations } from '@/hooks/useAnnotations';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { chunkText } from '@/utils/textProcessor';
import { TextChunk } from '@/types/reading';
import { cn } from '@/lib/utils';
import { Settings, Book, FileText } from 'lucide-react';

const ONBOARDING_KEY = 'clearread-onboarding-shown';

const Index = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [activeTab, setActiveTab] = useState<'input' | 'settings' | 'dictionary'>('input');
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
  const { bookmarks, addBookmark, isBookmarked } = useBookmarks();
  const { annotations, addAnnotation, removeAnnotation } = useAnnotations();
  const readingDisplayRef = useRef<ReadingDisplayRef>(null);

  // Memoize bookmarked chunk IDs for performance
  const bookmarkedChunkIds = useMemo(() => {
    return bookmarks.map(b => b.chunkId);
  }, [bookmarks]);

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

  const handleToggleBookmark = useCallback((chunkId: string, text: string) => {
    addBookmark(chunkId, text);
  }, [addBookmark]);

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
                  "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
                  activeTab === 'input' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                Input
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
                  activeTab === 'settings' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
              <button
                onClick={() => setActiveTab('dictionary')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
                  activeTab === 'dictionary' 
                    ? "text-primary border-b-2 border-primary bg-primary/5" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Book className="w-3.5 h-3.5" />
                Dictionary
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
              ) : (
                <DictionaryPanel
                  savedWords={savedWords}
                  onAddWord={addWord}
                  onRemoveWord={removeWord}
                  onOpenFlashcards={() => setShowFlashcards(true)}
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
              bookmarks={bookmarkedChunkIds}
              onToggleBookmark={handleToggleBookmark}
              annotations={annotations}
              onAddAnnotation={addAnnotation}
              onRemoveAnnotation={removeAnnotation}
              onUpdateSetting={updateSetting}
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
