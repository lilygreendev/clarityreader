import { Button } from "@/components/ui/button";
import { BookOpen, Settings, Languages, HelpCircle } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TRANSLATE_LANGUAGES = [
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'it', label: 'Italian' },
  { value: 'zh', label: 'Chinese' },
  { value: 'ja', label: 'Japanese' },
  { value: 'ko', label: 'Korean' },
  { value: 'ar', label: 'Arabic' },
  { value: 'hi', label: 'Hindi' },
  { value: 'ru', label: 'Russian' },
  { value: 'nl', label: 'Dutch' },
  { value: 'sv', label: 'Swedish' },
  { value: 'pl', label: 'Polish' },
  { value: 'tr', label: 'Turkish' },
];

interface HeaderProps {
  onShowOnboarding: () => void;
  showSettings: boolean;
  onToggleSettings: () => void;
  translateLang: string;
  onTranslateLangChange: (lang: string) => void;
  onShowHelpMenu: () => void;
}
export function Header({ showSettings, onToggleSettings, translateLang, onTranslateLangChange, onShowHelpMenu }: HeaderProps) {
  return (
    <header className="border-b border-border bg-card sticky top-0 z-40">
      <div className="px-2 sm:px-3">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-display leading-none">Clarity Reader </h1>
              <p className="text-xs text-muted-foreground">Accessible Reading Tool</p>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2">
            {/* Translate Language */}
            <div className="flex items-center gap-1.5" data-tour="translate-lang">
              <Languages className="w-4 h-4 text-muted-foreground hidden sm:block" />
              <span className="text-xs text-muted-foreground hidden sm:inline">Translate →</span>
              <Select value={translateLang} onValueChange={onTranslateLangChange}>
                <SelectTrigger className="h-9 w-[120px] text-xs">
                  <SelectValue placeholder="Language" />
                </SelectTrigger>
                <SelectContent>
                  {TRANSLATE_LANGUAGES.map((lang) => (
                    <SelectItem key={lang.value} value={lang.value} className="text-sm">
                      {lang.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Help / Tour Button */}
            <Button variant="ghost" size="sm" onClick={onShowHelpMenu} className="h-9 w-9 p-0" title="Help & Tour">
              <HelpCircle className="w-4 h-4" />
            </Button>

            {/* Settings Toggle */}
            <Button variant="ghost" size="sm" onClick={onToggleSettings} className="h-9 px-3">
              <Settings className="w-4 h-4 mr-2" />
              <span className="hidden sm:inline">{showSettings ? "Hide Settings" : "Show Settings"}</span>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
