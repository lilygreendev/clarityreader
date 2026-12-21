import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Mail, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { lovable } from '@/integrations/lovable/index';
import { supabase } from '@/integrations/supabase/client';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMagicLink: (email: string) => Promise<{ error: any }>;
  reason?: string | null;
  /** Where keyboard focus goes when the prompt closes. */
  returnFocus?: () => HTMLElement | null;
}

export function AuthModal({ isOpen, onClose, onMagicLink, reason, returnFocus }: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsLoading(true);
    if (usePassword) {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setIsLoading(false);
      if (error) toast.error('Could not sign in. Check your email and password.');
      else { setPassword(''); onClose(); }
      return;
    }
    const { error } = await onMagicLink(email.trim());
    setIsLoading(false);

    if (error) {
      toast.error(error.message || 'Failed to send magic link');
    } else {
      setMagicLinkSent(true);
      toast.success('Check your email for the login link!');
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth('google', {
        redirect_uri: window.location.origin,
      });

      if (result.error) {
        toast.error('Google sign-in failed. Please try again.');
        setIsLoading(false);
        return;
      }

      if (result.redirected) {
        return; // Browser will redirect
      }

      // Success — session is set
      toast.success('Signed in successfully!');
      onClose();
    } catch {
      toast.error('Google sign-in failed. Please try again.');
    }
    setIsLoading(false);
  };

  const handleClose = () => {
    setEmail('');
    setMagicLinkSent(false);
    setPassword('');
    setUsePassword(false);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[400px]" onCloseAutoFocus={e => { const target = returnFocus?.(); if (target) { e.preventDefault(); target.focus(); } }}>
        <DialogHeader>
          <DialogTitle className="text-xl">
            {reason ? 'Create a free account to continue' : 'Sign in or create an account'}
          </DialogTitle>
          <DialogDescription>
            {reason
              ? <>An account is needed for <strong>{reason}</strong>. It's free and also syncs your sessions, highlights, and notes.</>
              : 'Unlock AI simplification, definitions, and scanned-PDF text recognition, and sync your sessions across devices.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Google Sign-In */}
          <Button
            variant="outline"
            className="w-full h-11 text-sm gap-2"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Continue with Google
          </Button>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">or</span>
            </div>
          </div>

          {/* Magic Link */}
          {magicLinkSent ? (
            <div className="text-center py-4 space-y-2">
              <div className="mx-auto w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                <Check className="w-6 h-6 text-green-600" />
              </div>
              <p className="text-sm font-medium">Magic link sent!</p>
              <p className="text-xs text-muted-foreground">
                Check your email at <strong>{email}</strong> and click the link to sign in.
              </p>
              <Button variant="ghost" size="sm" onClick={() => setMagicLinkSent(false)}>
                Use a different email
              </Button>
            </div>
          ) : (
            <form onSubmit={handleMagicLink} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-sm">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-10"
                />
              </div>
              {usePassword && <div className="space-y-1.5"><Label htmlFor="sign-in-password">Password</Label><Input id="sign-in-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></div>}
              <Button type="submit" className="w-full h-10 gap-2" disabled={isLoading || !email.trim()}>
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mail className="w-4 h-4" />
                )}
                {usePassword ? 'Sign in with password' : 'Continue with email'}
              </Button>
              <Button type="button" variant="ghost" className="w-full" disabled={isLoading} onClick={() => { setUsePassword(previous => !previous); setPassword(''); }}>{usePassword ? 'Use an email sign-in link' : 'Use a password'}</Button>
            </form>
          )}

          <p className="text-xs text-center text-muted-foreground">
            {usePassword ? 'Use the password you set in account settings. You can also sign in with an email link.' : "No password needed. New here? We'll create your account and email you a secure sign-in link."}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
