import { useState, useEffect, useCallback } from 'react';
import { Header } from '@/components/Header';
import { OnboardingModal } from '@/components/OnboardingModal';
import { SettingsPanel } from '@/components/SettingsPanel';
import { TextInput } from '@/components/TextInput';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { SessionManager } from '@/components/SessionManager';
import { useReadingSettings } from '@/hooks/useReadingSettings';
import { useSessions } from '@/hooks/useSessions';
import { chunkText } from '@/utils/textProcessor';
import { TextChunk } from '@/types/reading';
import { cn } from '@/lib/utils';

const ONBOARDING_KEY = 'clearread-onboarding-shown';

const Index = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(true);
  const [chunks, setChunks] = useState<TextChunk[]>([]);
  const [currentText, setCurrentText] = useState('');
  const { settings, updateSetting, resetSettings } = useReadingSettings();
  const { 
    sessions, 
    currentSession, 
    createSession, 
    loadSession, 
    deleteSession,
    addBookmark,
    updateProgress 
  } = useSessions();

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

  const handleClear = () => {
    setChunks([]);
    setCurrentText('');
  };

  const handleLoadSession = (id: string) => {
    const session = loadSession(id);
    if (session) {
      setCurrentText(session.text);
      setChunks(chunkText(session.text));
    }
  };

  const handleSaveSession = (name: string, text: string) => {
    createSession(name, text);
  };

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <Header 
        onShowOnboarding={() => setShowOnboarding(true)} 
        showSettings={showSettings}
        onToggleSettings={() => setShowSettings(!showSettings)}
      />
      
      <main className="flex-1 flex overflow-hidden">
        {/* Settings Sidebar */}
        <aside 
          className={cn(
            "bg-card border-r border-border transition-all duration-300 ease-in-out flex-shrink-0",
            showSettings ? "w-60" : "w-0 overflow-hidden"
          )}
        >
          <div className="w-60 h-full p-3 flex flex-col gap-3 overflow-y-auto">
            <SettingsPanel
              settings={settings}
              onUpdateSetting={updateSetting}
              onReset={resetSettings}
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

            <div className="border-t border-border pt-3">
              <TextInput
                onSubmit={handleTextSubmit}
                onClear={handleClear}
                hasContent={chunks.length > 0}
                initialText={currentSession?.text}
              />
            </div>
          </div>
        </aside>

        {/* Reading View */}
        <section className="flex-1 p-3 overflow-hidden">
          <div className="h-full bg-card rounded-xl border border-border p-4 overflow-hidden">
            <ReadingDisplay
              chunks={chunks}
              settings={settings}
              bookmarks={currentSession?.bookmarks}
              onAddBookmark={addBookmark}
              onProgressChange={updateProgress}
            />
          </div>
        </section>
      </main>

      <OnboardingModal
        isOpen={showOnboarding}
        onClose={handleCloseOnboarding}
      />
    </div>
  );
};

export default Index;
