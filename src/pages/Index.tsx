import { useState, useEffect } from 'react';
import { Header } from '@/components/Header';
import { OnboardingModal } from '@/components/OnboardingModal';
import { SettingsPanel } from '@/components/SettingsPanel';
import { TextInput } from '@/components/TextInput';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { useReadingSettings } from '@/hooks/useReadingSettings';
import { chunkText } from '@/utils/textProcessor';
import { TextChunk } from '@/types/reading';
import { cn } from '@/lib/utils';

const ONBOARDING_KEY = 'clearread-onboarding-shown';

const Index = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(true);
  const [chunks, setChunks] = useState<TextChunk[]>([]);
  const { settings, updateSetting, resetSettings } = useReadingSettings();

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

  const handleTextSubmit = (text: string) => {
    const processedChunks = chunkText(text);
    setChunks(processedChunks);
  };

  const handleClear = () => {
    setChunks([]);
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
            "bg-card border-r border-border transition-all duration-300 ease-in-out overflow-hidden flex flex-col",
            showSettings ? "w-80" : "w-0"
          )}
        >
          <div className="flex-1 p-5 overflow-hidden flex flex-col min-w-80">
            <SettingsPanel
              settings={settings}
              onUpdateSetting={updateSetting}
              onReset={resetSettings}
            />
            <div className="border-t border-border mt-5 pt-5">
              <TextInput
                onSubmit={handleTextSubmit}
                onClear={handleClear}
                hasContent={chunks.length > 0}
              />
            </div>
          </div>
        </aside>

        {/* Reading View */}
        <section className="flex-1 p-6 overflow-hidden">
          <div className="h-full bg-card rounded-2xl border border-border p-6">
            <ReadingDisplay
              chunks={chunks}
              settings={settings}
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
