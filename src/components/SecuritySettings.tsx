import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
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
import { Shield, ShieldCheck, Loader2, Copy, Check } from 'lucide-react';
import { toast } from 'sonner';

interface SecuritySettingsProps {
  isOpen: boolean;
  onClose: () => void;
}

type MfaFactor = { id: string; status: string; friendly_name?: string };

export function SecuritySettings({ isOpen, onClose }: SecuritySettingsProps) {
  const [factors, setFactors] = useState<MfaFactor[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollData, setEnrollData] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadFactors = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (!error && data) {
      setFactors(data.totp.filter((f) => f.status === 'verified'));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setEnrollData(null);
      setVerifyCode('');
      loadFactors();
    }
  }, [isOpen, loadFactors]);

  const has2FA = factors.length > 0;

  const startEnroll = async () => {
    setBusy(true);
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Clarity Reader authenticator',
    });
    setBusy(false);
    if (error || !data) {
      toast.error('Could not start two-factor setup. Please try again.');
      return;
    }
    setEnrollData({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  };

  const confirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollData || verifyCode.trim().length !== 6) return;
    setBusy(true);
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: enrollData.id,
    });
    if (challengeError || !challenge) {
      setBusy(false);
      toast.error('Verification failed. Please try again.');
      return;
    }
    const { error } = await supabase.auth.mfa.verify({
      factorId: enrollData.id,
      challengeId: challenge.id,
      code: verifyCode.trim(),
    });
    setBusy(false);
    if (error) {
      toast.error('That code did not match. Check your authenticator app and try again.');
      return;
    }
    toast.success('Two-factor authentication is now on.');
    setEnrollData(null);
    setVerifyCode('');
    loadFactors();
  };

  const disable2FA = async () => {
    if (factors.length === 0) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factors[0].id });
    setBusy(false);
    if (error) {
      toast.error('Could not turn off two-factor authentication.');
      return;
    }
    toast.success('Two-factor authentication turned off.');
    loadFactors();
  };

  const copySecret = () => {
    if (!enrollData) return;
    navigator.clipboard.writeText(enrollData.secret).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary-strong" />
            Account security
          </DialogTitle>
          <DialogDescription>
            Add a second layer of protection with an authenticator app (like Google Authenticator or Authy).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : has2FA && !enrollData ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-green-500/10 border border-green-500/30">
                <ShieldCheck className="w-6 h-6 text-green-600 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Two-factor authentication is on</p>
                  <p className="text-xs text-muted-foreground">
                    Your account asks for a code from your authenticator app when you sign in.
                  </p>
                </div>
              </div>
              <Button variant="outline" className="w-full" onClick={disable2FA} disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Turn off two-factor authentication'}
              </Button>
            </div>
          ) : enrollData ? (
            <form onSubmit={confirmEnroll} className="space-y-4">
              <ol className="text-sm space-y-1.5 list-decimal list-inside text-muted-foreground">
                <li>Open your authenticator app and scan this code.</li>
                <li>Enter the 6-digit code it shows.</li>
              </ol>
              <div className="flex justify-center p-3 bg-white rounded-lg">
                <img src={enrollData.qr} alt="QR code for authenticator app" className="w-44 h-44" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Can't scan? Enter this key manually:</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-muted px-2 py-1.5 rounded break-all select-all">
                    {enrollData.secret}
                  </code>
                  <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={copySecret} aria-label="Copy setup key">
                    {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="totp-code" className="text-sm">6-digit code</Label>
                <Input
                  id="totp-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                  className="h-10 text-center tracking-[0.5em] text-lg"
                />
              </div>
              <Button type="submit" className="w-full h-10" disabled={busy || verifyCode.length !== 6}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Turn on two-factor authentication'}
              </Button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <Shield className="w-6 h-6 text-muted-foreground shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground">
                  Two-factor authentication is off. Turning it on means signing in also requires a
                  time-based code from your phone, so a stolen password alone is not enough.
                </p>
              </div>
              <Button className="w-full h-10" onClick={startEnroll} disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Set up two-factor authentication'}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
