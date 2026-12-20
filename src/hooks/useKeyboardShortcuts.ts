import { useEffect, useCallback } from "react";

interface KeyboardShortcutsOptions {
  onToggleSpeech: () => void;
  onToggleFocusMode: () => void;
  onNextParagraph: () => void;
  onPrevParagraph: () => void;
  onToggleSidebar: () => void;
  onSkipForward?: () => void;
  onSkipBackward?: () => void;
  onStopSpeech?: () => void;
  onShowShortcuts?: () => void;
}

export function useKeyboardShortcuts({
  onToggleSpeech,
  onToggleFocusMode,
  onNextParagraph,
  onPrevParagraph,
  onToggleSidebar,
  onSkipForward,
  onSkipBackward,
  onStopSpeech,
  onShowShortcuts,
}: KeyboardShortcutsOptions) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Ignore if typing in input/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }

      // Ignore all shortcuts when a dialog/modal is open — let Radix handle focus & Escape
      const dialogOpen = document.querySelector('[role="dialog"]');
      if (dialogOpen) {
        return;
      }

      if (target.closest("button, [role=button], [role=tab], [role=combobox]")) return;

      // Space - toggle speech (when not in text field)
      if (e.code === "Space" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        onToggleSpeech();
        return;
      }

      // Arrow Right - skip forward in TTS
      if (e.code === "ArrowRight" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        onSkipForward?.();
        return;
      }

      // Arrow Left - skip backward in TTS
      if (e.code === "ArrowLeft" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        onSkipBackward?.();
        return;
      }

      // Escape - stop TTS
      if (e.code === "Escape") {
        e.preventDefault();
        onStopSpeech?.();
        return;
      }

      // Arrow Down or J - next paragraph
      if ((e.code === "ArrowDown" || e.code === "KeyJ") && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        onNextParagraph();
        return;
      }

      // Arrow Up or K - previous paragraph
      if ((e.code === "ArrowUp" || e.code === "KeyK") && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        onPrevParagraph();
        return;
      }

      // Ctrl/Cmd + B - toggle sidebar
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyB") {
        e.preventDefault();
        onToggleSidebar();
        return;
      }

      // ? - show keyboard shortcuts
      if (e.key === "?" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        onShowShortcuts?.();
        return;
      }
    },
    [
      onToggleSpeech,
      onToggleFocusMode,
      onNextParagraph,
      onPrevParagraph,
      onToggleSidebar,
      onSkipForward,
      onSkipBackward,
      onStopSpeech,
      onShowShortcuts,
    ],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);
}
