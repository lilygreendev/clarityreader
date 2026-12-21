import { useEffect } from 'react';
import { toast } from 'sonner';
import { STORAGE_PROBLEM_EVENT, storageDegraded } from '@/lib/safeStorage';

/** Says once, plainly, when this browser will not keep the reader's settings and text. */
export function StorageNotice() {
  useEffect(() => {
    let told = false;
    const tell = () => {
      if (told) return;
      told = true;
      toast.warning('This browser is not saving changes right now. Your text and settings will stay until you close this tab.', {
        id: 'storage-problem', duration: 12000,
      });
    };
    if (storageDegraded()) tell();
    window.addEventListener(STORAGE_PROBLEM_EVENT, tell);
    return () => window.removeEventListener(STORAGE_PROBLEM_EVENT, tell);
  }, []);
  return null;
}
