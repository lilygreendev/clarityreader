import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft, Loader2, Mail, KeyRound, Database, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { canManageBackups, parseBackupSchedule, type BackupSchedule } from '@/lib/backupSchedule';
import { toast } from 'sonner';

type Job = { jobname: string; schedule: string; active: boolean; value: BackupSchedule | null };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AccountSettings() {
  const { user, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [nonce, setNonce] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [backupLoading, setBackupLoading] = useState(true);
  const [backupError, setBackupError] = useState('');
  const [emailNotice, setEmailNotice] = useState('');

  useEffect(() => {
    setEmail(user?.email ?? '');
    let cancelled = false;
    setAdmin(false);
    setJobs([]);
    setBackupError('');
    setBackupLoading(true);
    if (!user) return () => { cancelled = true; };
    const load = async () => {
      try {
        const roles = await supabase.from('user_roles').select('role').eq('user_id', user.id);
        if (roles.error) throw roles.error;
        const allowed = canManageBackups((roles.data ?? []).map(row => row.role));
        if (cancelled) return;
        setAdmin(allowed);
        if (allowed) {
          const result = await supabase.rpc('get_backup_schedules');
          if (result.error) throw result.error;
          if (!cancelled) setJobs((result.data ?? []).map(job => ({ ...job, value: parseBackupSchedule(job.schedule) })));
        }
      } catch {
        if (!cancelled) setBackupError('Backup settings could not be loaded. Refresh to try again.');
      } finally {
        if (!cancelled) setBackupLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [user?.id, user?.email]);

  const changeEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy('email');
    try {
      const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${window.location.origin}/settings` });
      if (error) throw error;
      setEmailNotice('Check your email to confirm the change. You may need to confirm from both addresses.');
      toast.success('Email change requested.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change your email.');
    } finally { setBusy(null); }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirm) { toast.error('The new passwords do not match.'); return; }
    setBusy('password');
    try {
      const { error } = await supabase.auth.updateUser({ password, ...(currentPassword ? { current_password: currentPassword } : {}), ...(nonce.trim() ? { nonce: nonce.trim() } : {}) });
      if (error) throw error;
      setPassword(''); setConfirm(''); setCurrentPassword(''); setNonce('');
      toast.success('Password saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save your password.');
    } finally { setBusy(null); }
  };

  const reauthenticate = async () => {
    setBusy('verify');
    try {
      const { error } = await supabase.auth.reauthenticate();
      if (error) throw error;
      toast.success('Check your email for a verification code.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not send a verification code.');
    } finally { setBusy(null); }
  };

  const updateJob = (name: string, update: Partial<BackupSchedule>) => {
    setJobs(previous => previous.map(job => job.jobname === name && job.value ? { ...job, value: { ...job.value, ...update } } : job));
  };
  const saveJob = async (job: Job) => {
    if (!job.value) return;
    setBusy(job.jobname);
    try {
      const { error } = await supabase.rpc('set_backup_schedule', { _jobname: job.jobname, _frequency: job.value.frequency, _hour: job.value.hour, _minute: job.value.minute, _weekday: job.value.weekday });
      if (error) throw error;
      const result = await supabase.rpc('get_backup_schedules');
      if (result.error) throw result.error;
      setJobs((result.data ?? []).map(row => ({ ...row, value: parseBackupSchedule(row.schedule) })));
      toast.success('Backup schedule saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the backup schedule.');
    } finally { setBusy(null); }
  };

  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>Account settings | Clarity Reader</title><meta name="robots" content="noindex" /></Helmet>
      <header className="border-b border-border bg-card">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <p className="font-display text-lg font-bold">Clarity Reader</p>
          <Button asChild variant="outline"><Link to="/app"><ArrowLeft className="w-4 h-4 mr-2" />Back to reader</Link></Button>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-display font-bold mb-8">Account settings</h1>
        {loading ? <Loader2 className="animate-spin" aria-label="Loading account" /> : !user ? (
          <div className="space-y-4"><p>Sign in to change your account settings.</p><Button asChild><Link to="/app">Return to sign in</Link></Button></div>
        ) : <div className="space-y-8">
          <section className="border-b border-border pb-8">
            <h2 className="text-xl font-semibold flex items-center gap-2 mb-4"><Mail className="w-5 h-5 text-primary-strong" />Email address</h2>
            <form onSubmit={changeEmail} className="space-y-4">
              <div className="space-y-2"><Label htmlFor="account-email">Email address</Label><Input id="account-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></div>
              <Button disabled={busy !== null || email.trim() === user.email}><Save className="w-4 h-4 mr-2" />Change email</Button>
              {emailNotice && <p role="status" className="text-sm text-muted-foreground">{emailNotice}</p>}
            </form>
          </section>
          <section className="border-b border-border pb-8">
            <h2 className="text-xl font-semibold flex items-center gap-2 mb-4"><KeyRound className="w-5 h-5 text-primary-strong" />Password</h2>
            <form onSubmit={changePassword} className="space-y-4">
              <div className="space-y-2"><Label htmlFor="current-password">Current password (if you have one)</Label><Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" required value={password} onChange={event => setPassword(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="confirm-password">Confirm new password</Label><Input id="confirm-password" type="password" autoComplete="new-password" required value={confirm} onChange={event => setConfirm(event.target.value)} /></div>
              <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Email verification required?</summary><div className="space-y-3 pt-3"><Button type="button" variant="outline" onClick={reauthenticate} disabled={busy !== null}>Send verification code</Button><Label htmlFor="password-nonce" className="block">Email verification code</Label><Input id="password-nonce" autoComplete="one-time-code" value={nonce} onChange={event => setNonce(event.target.value)} /></div></details>
              <Button disabled={busy !== null || !password || !confirm}><Save className="w-4 h-4 mr-2" />Save password</Button>
            </form>
          </section>
          <section>
            <h2 className="text-xl font-semibold flex items-center gap-2 mb-4"><Database className="w-5 h-5 text-primary-strong" />Backup schedule</h2>
            {backupLoading ? <Loader2 className="animate-spin" aria-label="Loading backups" /> : backupError ? <p role="alert" className="text-destructive">{backupError}</p> : !admin ? <p className="text-muted-foreground">Whole-app backup schedules can only be changed by an administrator.</p> : <>
              <p className="text-sm text-muted-foreground mb-6">All times are UTC. These schedules cover everyone’s saved readings and usage events, separately from Lovable Cloud’s automatic daily database backups. Weekly copies can be up to seven days old.</p>
              {jobs.length === 0 && <p role="alert">No backup jobs are available.</p>}
              {jobs.map(job => <div key={job.jobname} className="space-y-4 border-b border-border pb-6 mb-6">
                <h3 className="font-semibold">{job.jobname === 'backup-reading-sessions' ? 'Saved readings' : 'Usage events'}{!job.active && <span className="text-muted-foreground"> — paused</span>}</h3>
                {!job.value ? <p role="alert">This schedule must be adjusted in Lovable Cloud.</p> : <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2"><Label htmlFor={`${job.jobname}-frequency`}>Frequency</Label><Select value={job.value.frequency} onValueChange={value => updateJob(job.jobname, { frequency: value === 'weekly' ? 'weekly' : 'daily' })}><SelectTrigger id={`${job.jobname}-frequency`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekly">Weekly</SelectItem></SelectContent></Select></div>
                    <div className="space-y-2"><Label htmlFor={`${job.jobname}-time`}>Time (UTC)</Label><Input id={`${job.jobname}-time`} type="time" required value={`${String(job.value.hour).padStart(2, '0')}:${String(job.value.minute).padStart(2, '0')}`} onChange={event => { if (/^\d{2}:\d{2}$/.test(event.target.value)) { const [hour, minute] = event.target.value.split(':').map(Number); updateJob(job.jobname, { hour, minute }); } }} /></div>
                  </div>
                  {job.value.frequency === 'weekly' && <div className="space-y-2"><Label htmlFor={`${job.jobname}-day`}>Day</Label><Select value={String(job.value.weekday)} onValueChange={value => updateJob(job.jobname, { weekday: Number(value) })}><SelectTrigger id={`${job.jobname}-day`}><SelectValue /></SelectTrigger><SelectContent>{DAYS.map((day, index) => <SelectItem key={day} value={String(index)}>{day}</SelectItem>)}</SelectContent></Select></div>}
                  <Button onClick={() => saveJob(job)} disabled={busy !== null}><Save className="w-4 h-4 mr-2" />Save schedule</Button>
                </>}
              </div>)}
            </>}
          </section>
        </div>}
      </main>
    </div>
  );
}