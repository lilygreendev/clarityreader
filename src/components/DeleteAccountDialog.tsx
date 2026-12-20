import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface DeleteAccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DeleteAccountDialog({ isOpen, onClose }: DeleteAccountDialogProps) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke('delete-account');
      if (error || !data?.success) {
        throw new Error(data?.error || error?.message || 'Deletion failed');
      }
      // Account and all cloud data are gone — clear the local session too.
      await supabase.auth.signOut();
      localStorage.clear();
      sessionStorage.removeItem("clearread-draft");
      sessionStorage.removeItem("clearread-open-document");
      toast.success("Your account and all data have been deleted.");
      onClose();
      window.location.href = '/';
    } catch (err) {
      console.error('Delete account failed:', err);
      toast.error("Could not delete your account. Please try again.");
      setDeleting(false);
    }
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && !deleting && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete account &amp; data?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>This permanently deletes:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Your profile and sign-in</li>
                <li>All saved reading sessions and their backups, comments, bookmarks, and highlights</li>
                <li>All shared reading links you created</li>
              </ul>
              <p className="font-medium text-foreground">This cannot be undone.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
            disabled={deleting}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Delete everything
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
