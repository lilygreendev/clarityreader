import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SelectionPopupData, SUPPORTED_LANGUAGES } from '@/types/reading';
import { 
  Languages, 
  BookOpen, 
  Sparkles, 
  Loader2,
  ChevronDown,
  X
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { simplifyText } from '@/utils/textProcessor';

interface SelectionPopupProps {
  data: SelectionPopupData;
  onClose: () => void;
}

export function SelectionPopup({ data, onClose }: SelectionPopupProps) {
  const [activeTab, setActiveTab] = useState<'translate' | 'define' | 'simplify'>('simplify');
  const [targetLang, setTargetLang] = useState('es');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleTranslate = async () => {
    setIsLoading(true);
    // Simulate translation API call
    setTimeout(() => {
      // Mock translation - in production, use Google Translate API
      const mockTranslations: Record<string, string> = {
        es: `[Spanish] ${data.text}`,
        fr: `[French] ${data.text}`,
        de: `[German] ${data.text}`,
        it: `[Italian] ${data.text}`,
        pt: `[Portuguese] ${data.text}`,
        zh: `[Chinese] ${data.text}`,
        ja: `[Japanese] ${data.text}`,
        ko: `[Korean] ${data.text}`,
        ar: `[Arabic] ${data.text}`,
        hi: `[Hindi] ${data.text}`,
        ru: `[Russian] ${data.text}`,
      };
      setResult(mockTranslations[targetLang] || data.text);
      setIsLoading(false);
    }, 800);
  };

  const handleDefine = async () => {
    setIsLoading(true);
    setTimeout(() => {
      // Mock definition - in production, use dictionary API
      setResult(`Definition: "${data.text}" refers to a concept or term that requires contextual understanding. In most contexts, it means the subject being discussed or referenced.`);
      setIsLoading(false);
    }, 600);
  };

  const handleSimplify = () => {
    setIsLoading(true);
    setTimeout(() => {
      setResult(simplifyText(data.text));
      setIsLoading(false);
    }, 300);
  };

  const tabs = [
    { id: 'simplify' as const, icon: Sparkles, label: 'Simplify', action: handleSimplify },
    { id: 'translate' as const, icon: Languages, label: 'Translate', action: handleTranslate },
    { id: 'define' as const, icon: BookOpen, label: 'Define', action: handleDefine },
  ];

  return (
    <div
      className="fixed z-50 selection-popup"
      style={{
        left: Math.min(data.x, window.innerWidth - 340),
        top: Math.min(data.y + 10, window.innerHeight - 300),
      }}
    >
      <div className="w-80 bg-popover rounded-xl border border-border shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
          <p className="text-sm font-medium text-muted-foreground truncate flex-1 mr-2">
            "{data.text.slice(0, 40)}{data.text.length > 40 ? '...' : ''}"
          </p>
          <button
            onClick={onClose}
            className="p-1 rounded-md hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          {tabs.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => {
                setActiveTab(id);
                setResult(null);
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
                activeTab === id
                  ? 'text-primary border-b-2 border-primary bg-primary/5'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {activeTab === 'translate' && (
            <Select value={targetLang} onValueChange={setTargetLang}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select language" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGUAGES.filter(l => l.code !== 'en').map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    {lang.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {result ? (
            <div className="p-3 bg-muted/50 rounded-lg">
              <p className="text-sm font-reading leading-relaxed">{result}</p>
            </div>
          ) : (
            <Button
              onClick={tabs.find(t => t.id === activeTab)?.action}
              disabled={isLoading}
              className="w-full"
              size="sm"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  {activeTab === 'translate' && 'Translate'}
                  {activeTab === 'define' && 'Get Definition'}
                  {activeTab === 'simplify' && 'Simplify Text'}
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
