import { SharedLinks } from "./SharedLinks";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { BookOpen, Languages, HelpCircle, User, LogOut, Shield, Trash2, FileText, Settings } from "lucide-react";
import { SecuritySettings } from "@/components/SecuritySettings";
import { DeleteAccountDialog } from "@/components/DeleteAccountDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { User as SupabaseUser } from '@supabase/supabase-js';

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
  translateLang: string;
  onTranslateLangChange: (lang: string) => void;
  onShowHelpMenu: () => void;
  user?: SupabaseUser | null;
  profile?: { display_name: string | null; avatar_url: string | null } | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
}
export function Header({ translateLang, onTranslateLangChange, onShowHelpMenu, user, profile, onSignIn, onSignOut }: HeaderProps) {
  const [securityOpen, setSecurityOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'User';
  const avatarUrl = profile?.avatar_url || undefined;
  const initials = displayName.substring(0, 2).toUpperCase();

  return (
    <header className="border-b border-border bg-card sticky top-0 z-40">
      <div className="px-2 sm:px-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-h-14 py-1">
          {/* Logo */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="w-9 h-9 shrink-0 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-lg font-bold font-display leading-tight">Clarity Reader</p>
              <p className="hidden md:block text-xs text-muted-foreground">Accessible Reading Tool</p>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* Translate Language */}
            <div className="flex items-center gap-1.5" data-tour="translate-lang">
              <Languages className="w-4 h-4 text-muted-foreground hidden sm:block" />
              <span className="text-xs text-muted-foreground hidden sm:inline">Translate</span>
              <Select value={translateLang} onValueChange={onTranslateLangChange}>
                <SelectTrigger aria-label="Translation language" className="min-h-11 h-auto w-auto min-w-[5.75rem] sm:min-w-[7.5rem] gap-1 text-xs">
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
            <Button variant="ghost" size="sm" onClick={onShowHelpMenu} className="h-11 w-11 shrink-0 p-0" title="Help & Tour" aria-label="Help and tour" id="help-button">
              <HelpCircle className="w-4 h-4" />
            </Button>
            {/* Auth */}
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-11 w-11 shrink-0 p-0 rounded-full" aria-label={`Account menu for ${displayName}`}>
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={avatarUrl} alt={displayName} />
                      <AvatarFallback className="text-xs bg-primary/10 text-primary-strong">{initials}</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <div className="px-2 py-1.5 text-sm font-medium truncate">{displayName}</div>
                  <div className="px-2 pb-1.5 text-xs text-muted-foreground truncate">{user.email}</div>
                  <DropdownMenuItem asChild className="gap-2">
                    <Link to="/settings"><Settings className="w-4 h-4" />Account settings</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setSecurityOpen(true)} className="gap-2">
                    <Shield className="w-4 h-4" />
                    Security
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild className="gap-2">
                    <Link to="/privacy">
                      <FileText className="w-4 h-4" />
                      Privacy
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLinksOpen(true)}>My shared links</DropdownMenuItem>
                  <DropdownMenuItem onClick={onSignOut} className="gap-2">
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setDeleteOpen(true)} className="gap-2 text-destructive focus:text-destructive">
                    <Trash2 className="w-4 h-4" />
                    Delete account &amp; data
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button variant="outline" size="sm" onClick={onSignIn} aria-label="Sign in" className="h-11 min-w-11 px-2 gap-1.5">
                <User className="w-4 h-4" />
                <span className="hidden sm:inline">Sign in</span>
              </Button>
            )}
          </div>
        </div>
      </div>
<Dialog open={linksOpen} onOpenChange={setLinksOpen}><DialogContent aria-describedby={undefined}><DialogTitle>My shared links</DialogTitle>{linksOpen && <SharedLinks userId={user?.id} />}</DialogContent></Dialog>
      <SecuritySettings isOpen={securityOpen} onClose={() => setSecurityOpen(false)} />
      <DeleteAccountDialog isOpen={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </header>
  );
}
