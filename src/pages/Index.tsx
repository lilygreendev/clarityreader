import { useState, useEffect } from 'react';
import { Header } from '@/components/Header';
import { OnboardingModal } from '@/components/OnboardingModal';
import { SettingsPanel } from '@/components/SettingsPanel';
import { TextInput } from '@/components/TextInput';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { useReadingSettings } from '@/hooks/useReadingSettings';
import { chunkText } from '@/utils/textProcessor';
import { TextChunk } from '@/types/reading';

const ONBOARDING_KEY = 'clearread-onboarding-shown';

const Index = () => {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [chunks, setChunks] = useState<TextChunk[]>([]);
  const { settings, updateSetting, resetSettings } = useReadingSettings();

  useEffect(() => {
    // Show onboarding on first visit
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
    <div className="min-h-screen bg-background">
      <Header onShowOnboarding={() => setShowOnboarding(true)} />
      
      <main className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid lg:grid-cols-[380px_1fr] gap-8">
          {/* Left Panel - Settings & Input */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <SettingsPanel
              settings={settings}
              onUpdateSetting={updateSetting}
              onReset={resetSettings}
            />
            <TextInput
              onSubmit={handleTextSubmit}
              onClear={handleClear}
              hasContent={chunks.length > 0}
            />
          </aside>

          {/* Right Panel - Reading View */}
          <section className="animate-fade-in">
            <ReadingDisplay
              chunks={chunks}
              settings={settings}
            />
          </section>
        </div>
      </main>

      <OnboardingModal
        isOpen={showOnboarding}
        onClose={handleCloseOnboarding}
      />
    </div>
  );
};

export default Index;
