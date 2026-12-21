import { flushSync } from "react-dom";
import { safeLocal, safeSession } from '@/lib/safeStorage';
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { REQUIRE_AUTH_EVENT } from "@/lib/requireAuth";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { TTSEngine } from "@/hooks/useSpeech";
import { useAuth } from "@/hooks/useAuth";
import { Header } from "@/components/Header";
import { AuthModal } from "@/components/AuthModal";
import { GuidedTour } from "@/components/GuidedTour";
import { HelpMenu } from "@/components/HelpMenu";
import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal";
import { VideoTutorials } from "@/components/VideoTutorials";
import { OnboardingModal } from "@/components/OnboardingModal";
import { InitialSetupModal } from "@/components/InitialSetupModal";
import { SettingsPanel } from "@/components/SettingsPanel";
import { DictionaryPanel } from "@/components/DictionaryPanel";
import { TextInput } from "@/components/TextInput";
import { ReadingDisplay, ReadingDisplayRef } from "@/components/ReadingDisplay";
import { SessionManager } from "@/components/SessionManager";
import { FlashcardMode } from "@/components/FlashcardMode";
import { ReadingStatsPanel } from "@/components/ReadingStatsPanel";
import { ReadingToolbar } from "@/components/ReadingToolbar";
import { ExportShare } from "@/components/ExportShare";
import { CloudImport } from "@/components/CloudImport";
import { FindBook } from "@/components/FindBook";
import { EditionRecord, editionAllows, editionChunks, getEdition, loadEditionText } from "@/lib/catalog";
import { SharePassage } from "@/components/SharePassage";
import { PASSAGE_PROBLEM_TEXT, buildPassageLink, canSharePassage, forgetPlace, readPlace, resolvePassage, savePlace, startingParagraph } from "@/lib/passage";
import { ScrollToTopButton } from "@/components/ScrollToTopButton";
import { useReadingSettings } from "@/hooks/useReadingSettings";
import { useSessions } from "@/hooks/useSessions";
import { useDictionary } from "@/hooks/useDictionary";
import { useAnnotations } from "@/hooks/useAnnotations";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useReadingStats } from "@/hooks/useReadingStats";
import { useHighlights } from "@/hooks/useHighlights";
import { useIsMobile } from "@/hooks/use-mobile";
import { chunkText, restoreSessionAnnotations } from "@/utils/textProcessor";
import { TextChunk, READING_MODE_PRESETS, ReadingSettings } from "@/types/reading";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/utils/analytics";
import { Settings, Book, FileText, TrendingUp, ChevronLeft, ChevronRight, ArrowLeft, Share2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

const ONBOARDING_KEY = "clearread-onboarding-shown";
const INITIAL_SETUP_KEY = "clearread-initial-setup-shown";

// Keeps keyboard focus and screen readers out of a part of the page that is covered or closed.
const inertWhen = (hidden: boolean) => (hidden ? { inert: "" } : {}) as Record<string, string>;

const Index = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { editionId: routeEdition } = useParams();
  const [searchParams] = useSearchParams();
  const linkFrom = searchParams.get("from");
  const linkTo = searchParams.get("to");
  // A /read/<edition> address, checked against the catalog. null on every other page.
  const link = useMemo(() => (routeEdition ? resolvePassage(routeEdition, linkFrom, linkTo) : null), [routeEdition, linkFrom, linkTo]);
  const canonicalPath = location.pathname === "/app" ? "/app" : routeEdition ? location.pathname : "/";
  const { user, profile, signInWithMagicLink, signOut, isAuthenticated } = useAuth();
  // The hook reports false on the very first render; reading the width directly avoids the tools panel sliding across a phone screen on load.
  const isMobile = useIsMobile() || window.innerWidth < 768;
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  // The control that had focus when the sign-in prompt opened, so closing the prompt returns there.
  const authReturnFocus = useRef<HTMLElement | null>(null);
  const rememberAuthFocus = () => { authReturnFocus.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null; };
  const findAuthReturnFocus = () => {
    const usable = (el: HTMLElement | null) => !!el && el.isConnected && !el.closest('[inert]') && el.getClientRects().length > 0 && !(el as HTMLButtonElement).disabled;
    const candidates = [authReturnFocus.current, document.getElementById('upload-button'), document.querySelector<HTMLElement>('button[aria-label="Expand sidebar"]'), document.getElementById('reading-text')];
    return candidates.find(usable) ?? null;
  };
  // The tour, shortcuts list and videos open from the Help window, which is gone by the time they close, so focus returns to the Help button.
  const focusHelpButton = () => window.setTimeout(() => { if (!document.querySelector('[role="dialog"][data-state="open"]')) document.getElementById('help-button')?.focus(); }, 250);
  useEffect(() => {
    const onRequire = (e: Event) => {
      rememberAuthFocus();
      setAuthReason((e as CustomEvent<{ feature: string }>).detail?.feature ?? null);
      setShowAuthModal(true);
    };
    window.addEventListener(REQUIRE_AUTH_EVENT, onRequire);
    return () => window.removeEventListener(REQUIRE_AUTH_EVENT, onRequire);
  }, []);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [showSidebar, setShowSidebar] = useState(() => window.innerWidth >= 768 && !window.location.pathname.startsWith("/read/"));
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [showHelpMenu, setShowHelpMenu] = useState(false);
  const [showVideoTutorials, setShowVideoTutorials] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [activeTab, setActiveTab] = useState<"input" | "settings" | "dictionary" | "stats">("input");
  const [chunks, setChunks] = useState<TextChunk[]>(() => chunkText(safeSession.getItem("clearread-draft") || ""));
  const [currentText, setCurrentText] = useState(() => safeSession.getItem("clearread-draft") || "");
  const [draft, setDraft] = useState(() => safeSession.getItem("clearread-draft") || "");
  const [ttsState, setTtsState] = useState({ isSpeaking: false, isPaused: false, speed: 1, isLoading: false, browserVoices: [] as SpeechSynthesisVoice[] });
  const [ttsEngine, setTtsEngine] = useState<TTSEngine>(() => (safeLocal.getItem('clearread-tts-engine') as TTSEngine) || 'minimax');
  const [minimaxVoice, setMinimaxVoice] = useState(() => safeLocal.getItem('clearread-minimax-voice') || 'female-chengshu');
  const { settings, updateSetting, resetSettings } = useReadingSettings();
  const { sessions, currentSession, setCurrentSession, createSession, loadSession, deleteSession, updateSession, updateProgress } = useSessions();
  // A catalog edition shown in the reader. The draft is left untouched while one is open.
  const [book, setBook] = useState<EditionRecord | null>(null);
  const bookRef = useRef<EditionRecord | null>(null);
  bookRef.current = book;
  const [showCatalog, setShowCatalog] = useState(false);
  type ParagraphRange = { fromIndex: number; toIndex: number };
  // A shared range shown on its own; null shows the whole edition.
  const [passage, setPassage] = useState<ParagraphRange | null>(null);
  const [anchor, setAnchor] = useState<{ id: string; token: number } | undefined>();
  const goToParagraph = useCallback((id: string) => setAnchor(a => ({ id, token: (a?.token ?? 0) + 1 })), []);
  // Paragraph ID remembered for the open edition, on this device only.
  const [savedPlace, setSavedPlace] = useState<string | null>(null);
  const [placeOffered, setPlaceOffered] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [printRequest, setPrintRequest] = useState<ParagraphRange | null>(null);
  const openedFromLink = useRef(false);
  const { savedWords, addWord, removeWord } = useDictionary();
  const { annotations, setAnnotationsFromSession, addAnnotation, removeAnnotation } = useAnnotations();
  const { stats, recordEncountered, recordWordAdded, resetStats } = useReadingStats();
  const { highlights, setHighlightsFromSession, toggleHighlight, isHighlighted } = useHighlights();
  // Notes follow their paragraph when paragraph positions change (text edited, or a reload after short paragraphs started to be shown).
  useEffect(() => {
    if (!annotations.length || !chunks.length || chunks.some(c => !c.id.startsWith('chunk-'))) return;
    const remapped = restoreSessionAnnotations(annotations, chunks);
    if (remapped.some((a, i) => a !== annotations[i])) setAnnotationsFromSession(remapped);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunks]);
  const readingDisplayRef = useRef<ReadingDisplayRef>(null);
  const readingContainerRef = useRef<HTMLDivElement>(null);

  // Memoize highlight texts
  const highlightTexts = useMemo(() => {
    return highlights.map((h) => h.text);
  }, [highlights]);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onToggleSpeech: () => readingDisplayRef.current?.toggleSpeech(),
    onToggleFocusMode: () => updateSetting("focusMode", !settings.focusMode),
    onNextParagraph: () => readingDisplayRef.current?.nextParagraph(),
    onPrevParagraph: () => readingDisplayRef.current?.prevParagraph(),
    onToggleSidebar: () => setShowSidebar(!showSidebar),
    onSkipForward: () => readingDisplayRef.current?.skipForward(),
    onSkipBackward: () => readingDisplayRef.current?.skipBackward(),
    onStopSpeech: () => readingDisplayRef.current?.stopSpeech(),
    onShowShortcuts: () => setShowShortcuts(true),
  });

  useEffect(() => {
    // A shared passage opens straight on the text; first-visit setup waits for a normal visit.
    if (window.location.pathname.startsWith("/read/")) return;
    const hasSeenOnboarding = safeLocal.getItem(ONBOARDING_KEY);
    const hasSeenInitialSetup = safeLocal.getItem(INITIAL_SETUP_KEY);
    
    if (!hasSeenOnboarding) {
      setShowInitialSetup(true);
    } else if (!hasSeenInitialSetup) {
      setShowInitialSetup(true);
    }
  }, []);


  useEffect(() => { safeSession.setItem("clearread-draft", draft); }, [draft]);

  const handleCloseOnboarding = () => {
    setShowOnboarding(false);
    safeLocal.setItem(ONBOARDING_KEY, "true");
    
    // Show initial setup after onboarding
    const hasSeenInitialSetup = safeLocal.getItem(INITIAL_SETUP_KEY);
    if (!hasSeenInitialSetup) {
      setShowInitialSetup(true);
    }
  };

  const handleCloseInitialSetup = () => {
    setShowInitialSetup(false);
    safeLocal.setItem(INITIAL_SETUP_KEY, "true");
    safeLocal.setItem(ONBOARDING_KEY, "true");
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = READING_MODE_PRESETS.find(p => p.id === presetId);
    if (preset) {
      updateSetting('readingMode', preset.id);
      Object.entries(preset.settings).forEach(([key, value]) => {
        updateSetting(key as keyof ReadingSettings, value);
      });
    }
  };

  const handleTextSubmit = useCallback((text: string) => {
    setBook(null);
    setCurrentText(text);
    setDraft(text);
    const processedChunks = chunkText(text);
    setChunks(processedChunks);
  }, []);

  // Handle URL params from extension/bookmarklet (?url= or ?text=).
  // A /read address always opens the passage it names; it never imports other text.
  useEffect(() => {
    if (window.location.pathname.startsWith("/read/")) return;
    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get("url");
    const textParam = params.get("text");

    if (textParam) {
      trackEvent("extension_read_selection", { source: "url_param" });
      handleTextSubmit(textParam);
      window.history.replaceState({}, "", window.location.pathname);
    } else if (urlParam) {
      trackEvent("extension_read_page", { source: "url_param" });
      supabase.functions.invoke('extract-url', { body: { url: urlParam } }).then(({ data, error }) => {
        if (!error && data?.text) handleTextSubmit(data.text);
        else toast.error('Could not import this page. Try pasting its text.');
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [handleTextSubmit]);

  // Imports, Clear and Undo need the reader's latest state without re-creating their callbacks.
  const latest = useRef({ draft, currentText, annotations, highlights, currentSession, book });
  latest.current = { draft, currentText, annotations, highlights, currentSession, book };
  // Set when the text on screen came from AI text recognition of a scan.
  const [recognised, setRecognised] = useState(false);
  // Only the newest Undo offer stays on screen, so an old one cannot bring back older text.
  const undoToast = useRef<string | number | undefined>();

  const restoreSnapshot = useCallback((snap: typeof latest.current) => {
    setBook(null);
    setCurrentText(snap.currentText);
    setDraft(snap.draft);
    const restored = chunkText(snap.currentText);
    setChunks(restored);
    setAnnotationsFromSession(restoreSessionAnnotations(snap.annotations, restored));
    setHighlightsFromSession(snap.highlights);
    setCurrentSession(snap.currentSession);
  }, [setAnnotationsFromSession, setHighlightsFromSession, setCurrentSession]);

  // A sample, file, link or cloud import: replaces the reader's text, and can be undone.
  const handleImport = useCallback((text: string, info?: { recognised?: boolean }) => {
    // While a book is open the reader's own text is the hidden draft, and that is what an import replaces.
    const snap = latest.current.book
      ? { ...latest.current, book: null, currentText: latest.current.draft, currentSession: null }
      : latest.current;
    const replaced = snap.currentText.trim() && snap.currentText !== text;
    // New text is not the saved reading that was open, so later notes must not be written into it.
    setCurrentSession(null);
    handleTextSubmit(text);
    setRecognised(Boolean(info?.recognised));
    if (info?.recognised) {
      toast.warning('This text was recognised by AI from a scan and may contain mistakes. You can correct it in the text box.', { duration: 12000 });
    }
    if (replaced) {
      if (undoToast.current !== undefined) toast.dismiss(undoToast.current);
      undoToast.current = toast('Your previous text was replaced.', {
        duration: 12000,
        action: { label: 'Undo', onClick: () => { restoreSnapshot(snap); setRecognised(false); } },
      });
    }
  }, [handleTextSubmit, restoreSnapshot, setCurrentSession]);

  const handleCorrectText = useCallback(() => {
    setShowSidebar(true);
    setActiveTab("input");
    window.setTimeout(() => document.getElementById("reading-text")?.focus(), 50);
  }, []);

  // Typing in the draft never replaces an open book.
  const handleDraftSubmit = useCallback((text: string) => {
    if (!bookRef.current) handleTextSubmit(text);
  }, [handleTextSubmit]);

  const openEdition = useCallback((editionId: string, range: ParagraphRange | null) => {
    const record = getEdition(editionId);
    const editionParagraphs = editionChunks(editionId);
    if (!record || !editionParagraphs) return false;
    setCurrentSession(null);
    setBook(record);
    setChunks(editionParagraphs);
    setCurrentText(editionParagraphs.map(c => c.content).join("\n\n"));
    setPassage(range);
    setShowShare(false);
    // A shared link wins over a remembered place: the place is only offered when no range was asked for.
    const remembered = readPlace(safeLocal, editionId, loadEditionText(editionId) ?? []);
    const start = startingParagraph(range ? editionParagraphs[range.fromIndex].id : null, remembered);
    setSavedPlace(remembered);
    setPlaceOffered(start.source === "resume");
    if (start.id) goToParagraph(start.id);
    else readingContainerRef.current?.scrollTo({ top: 0 });
    return true;
  }, [setCurrentSession, goToParagraph]);

  const handleReadEdition = useCallback((editionId: string) => {
    if (!openEdition(editionId, null)) {
      toast.error("This title can't be opened in Clarity.");
      return;
    }
    openedFromLink.current = false;
    if (routeEdition) navigate("/");
    setShowCatalog(false);
    if (window.innerWidth < 768) setShowSidebar(false);
  }, [openEdition, routeEdition, navigate]);

  const handleCloseBook = useCallback(() => {
    if (routeEdition) navigate("/");
    else handleTextSubmit(safeSession.getItem("clearread-draft") || "");
  }, [handleTextSubmit, routeEdition, navigate]);

  // Follow the address: open the linked passage, show why it can't be opened, or
  // return to the draft when the reader leaves /read (Back included).
  useEffect(() => {
    if (!link) {
      if (openedFromLink.current) {
        openedFromLink.current = false;
        handleTextSubmit(safeSession.getItem("clearread-draft") || "");
      }
      return;
    }
    openedFromLink.current = true;
    if (link.ok === false) {
      // Never fall through to some other text.
      setBook(null);
      setChunks([]);
      setCurrentText("");
      setPassage(null);
      return;
    }
    // Drop anything in the address that is not an edition or paragraph ID.
    if (location.pathname + location.search !== link.canonicalPath) navigate(link.canonicalPath, { replace: true });
    openEdition(link.edition.editionId, link.range);
  }, [link]);

  const range = book ? passage : null;
  const shownChunks = useMemo(() => (range ? chunks.slice(range.fromIndex, range.toIndex + 1) : chunks), [chunks, range]);
  const shareParagraphs = useMemo(() => (book && canSharePassage(book.editionId) ? loadEditionText(book.editionId) : null), [book]);
  const savedPlaceIndex = book && savedPlace ? chunks.findIndex(c => c.id === `${book.editionId}-${savedPlace}`) : -1;

  const handleFirstVisible = (chunkId: string) => {
    if (!book || range || placeOffered) return;
    const index = chunks.findIndex(c => c.id === chunkId);
    const paragraphId = chunkId.slice(book.editionId.length + 1);
    // The top of the book is not a place worth remembering; an earlier place stays until the reader forgets it.
    if (index > 0 && paragraphId !== savedPlace) {
      savePlace(safeLocal, book.editionId, paragraphId);
      setSavedPlace(paragraphId);
    }
  };

  const handleForgetPlace = () => {
    if (book) forgetPlace(safeLocal, book.editionId);
    setSavedPlace(null);
    setPlaceOffered(false);
  };

  const showFullText = (startAt: number) => {
    setPassage(null);
    if (chunks[startAt]) goToParagraph(chunks[startAt].id);
  };

  // Print: the chosen range, else what is on screen, with the same paragraph numbers.
  const printRange = printRequest ?? range ?? { fromIndex: 0, toIndex: chunks.length - 1 };
  const printLink = book && printRange.toIndex >= printRange.fromIndex && chunks.length
    ? buildPassageLink({
        editionId: book.editionId,
        from: chunks[printRange.fromIndex].id.slice(book.editionId.length + 1),
        to: chunks[printRange.toIndex].id.slice(book.editionId.length + 1),
        origin: window.location.origin,
      })
    : null;
  useEffect(() => {
    if (!printRequest) return;
    const done = () => setPrintRequest(null);
    window.addEventListener("afterprint", done, { once: true });
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [printRequest]);

  const handleOpenOwnFile = useCallback(() => {
    // The panel must be open (and no longer inert) before its file picker is clicked.
    flushSync(() => {
      setShowCatalog(false);
      setShowSidebar(true);
      setActiveTab("input");
    });
    document.getElementById("file-upload")?.click();
  }, []);

  // Clear removes the text and the notes and highlights made on it, on this
  // device. A saved reading keeps its own copy, and Undo brings everything back.
  const handleClear = useCallback(() => {
    const snap = latest.current;
    setCurrentSession(null);
    setChunks([]);
    setCurrentText("");
    setDraft("");
    setAnnotationsFromSession([]);
    setHighlightsFromSession([]);
    setRecognised(false);
    if (undoToast.current !== undefined) toast.dismiss(undoToast.current);
    undoToast.current = toast('Text, notes and highlights cleared.', {
      duration: 12000,
      action: { label: 'Undo', onClick: () => restoreSnapshot(snap) },
    });
  }, [restoreSnapshot, setAnnotationsFromSession, setHighlightsFromSession, setCurrentSession]);

  const handleLoadSession = useCallback(
    (id: string) => {
      const session = loadSession(id);
      if (session) {
        setRecognised(false);
        setBook(null);
        setCurrentText(session.text);
        setDraft(session.text);
        const restoredChunks = chunkText(session.text);
        setChunks(restoredChunks);
        // Restore annotations and highlights from session
        setAnnotationsFromSession(restoreSessionAnnotations(session.annotations || [], restoredChunks));
        setHighlightsFromSession(session.highlights || []);
      }
    },
    [loadSession, setAnnotationsFromSession, setHighlightsFromSession],
  );

  useEffect(() => {
    if (currentSession) updateSession(currentSession.id, { annotations, highlights });
  }, [annotations, highlights]);

  const handleSaveSession = useCallback(
    (name: string, text: string, sessionAnnotations: typeof annotations, sessionHighlights: typeof highlights) => {
      createSession(name, text, sessionAnnotations, sessionHighlights);
    },
    [createSession],
  );

  const handleAddWord = useCallback(
    (word: string, definition: string) => {
      addWord(word, definition);
      recordWordAdded();
    },
    [addWord, recordWordAdded],
  );

  const handleScrollToTop = useCallback(() => {
    readingContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleThemeToggle = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    updateSetting('theme', nextTheme);
  }, [settings.theme, updateSetting]);

  // Sync TTS state from ref for toolbar display
  useEffect(() => {
    const interval = setInterval(() => {
      if (readingDisplayRef.current) {
        const { isSpeaking, isPaused, speed, isLoading, browserVoices } = readingDisplayRef.current;
        setTtsState(prev => {
          if (prev.isSpeaking !== isSpeaking || prev.isPaused !== isPaused || prev.speed !== speed || prev.isLoading !== isLoading || prev.browserVoices !== browserVoices) {
            return { isSpeaking, isPaused, speed, isLoading, browserVoices };
          }
          return prev;
        });
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className={cn("h-screen flex flex-col bg-background overflow-hidden", book && "print:block print:h-auto print:overflow-visible")}>
      {book && (
        <article data-print-passage className="hidden print:block p-8 text-black bg-white">
          <h1 className="text-2xl font-bold">{book.title}</h1>
          <p>{book.author} · {book.languageName}</p>
          {book.notice && <p>{book.notice}</p>}
          <p>Source: {book.provider}{book.sourceUrl ? ` (${book.sourceUrl})` : ""} · Edition {book.editionId}, revision {book.revision}</p>
          <p className="mt-2 font-semibold">
            {printRange.fromIndex === printRange.toIndex ? `Paragraph ${printRange.fromIndex + 1}` : `Paragraphs ${printRange.fromIndex + 1} to ${printRange.toIndex + 1}`} of {chunks.length}
          </p>
          <ol className="mt-4 space-y-3">
            {chunks.slice(printRange.fromIndex, printRange.toIndex + 1).map((c, i) => (
              <li key={c.id} className="flex gap-3">
                <span className="shrink-0 tabular-nums">{printRange.fromIndex + i + 1}.</span>
                <span className="whitespace-pre-wrap">{c.content}</span>
              </li>
            ))}
          </ol>
          {printLink?.ok && <p className="mt-6 text-sm break-all">{printLink.url}</p>}
        </article>
      )}
      <div className={book ? "contents print:hidden" : "contents"}>
      <Header
        onShowOnboarding={() => setShowOnboarding(true)}
        translateLang={settings.lastTranslateLang}
        onTranslateLangChange={(lang) => updateSetting('lastTranslateLang', lang)}
        onShowHelpMenu={() => setShowHelpMenu(true)}
        user={user}
        profile={profile}
        onSignIn={() => { rememberAuthFocus(); setAuthReason(null); setShowAuthModal(true); }}
        onSignOut={signOut}
      />

      <main className="flex-1 flex overflow-hidden relative">
        <Helmet>
          <link rel="canonical" href={`https://clarityreader.app${canonicalPath}`} />
        </Helmet>
        <h1 className="sr-only">Clarity Reader — accessible reading tool for dyslexia, ADHD, low vision, and ESL readers</h1>
        {/* Mobile overlay backdrop */}
        {isMobile && showSidebar && (
          <div 
            className="absolute inset-0 bg-black/50 z-20"
            onClick={() => setShowSidebar(false)}
          />
        )}
        
        {/* Sidebar */}
        <aside
          {...inertWhen(!showSidebar)}
          className={cn(
            "bg-card border-r border-border transition-all duration-300 ease-in-out flex-shrink-0",
            isMobile 
              ? cn(
                  "absolute left-0 top-0 bottom-0 z-30 w-[85vw] max-w-[340px]",
                  showSidebar ? "translate-x-0" : "-translate-x-full"
                )
              : cn(showSidebar ? "w-[340px]" : "w-0 overflow-hidden"),
          )}
        >
          <div className={cn(
            "h-full flex flex-col",
            isMobile ? "w-full" : "w-[340px]"
          )}>
            {/* Tabs */}
            <div role="tablist" aria-label="Reader panels" onKeyDown={e => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                const names = ['input', 'settings', 'dictionary', 'stats'] as const;
                const i = names.indexOf(activeTab);
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? 3 : (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4;
                setActiveTab(names[next]);
                document.getElementById(`tab-${names[next]}`)?.focus();
              }} className="flex border-b border-border bg-muted/30">
              <button
                role="tab" tabIndex={activeTab === "input" ? 0 : -1} id="tab-input" aria-label="Input" aria-selected={activeTab === "input"} aria-controls="tool-panel" onClick={() => setActiveTab("input")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "input"
                    ? "text-primary-strong border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <FileText className="w-4 h-4" />
                <span className="hidden sm:inline">Input</span>
              </button>
              <button
                role="tab" tabIndex={activeTab === "settings" ? 0 : -1} id="tab-settings" aria-label="Settings" aria-selected={activeTab === "settings"} aria-controls="tool-panel" onClick={() => setActiveTab("settings")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "settings"
                    ? "text-primary-strong border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <Settings className="w-4 h-4" />
                <span className="hidden sm:inline">Settings</span>
              </button>
              <button
                role="tab" tabIndex={activeTab === "dictionary" ? 0 : -1} id="tab-dictionary" aria-label="Words" aria-selected={activeTab === "dictionary"} aria-controls="tool-panel" onClick={() => setActiveTab("dictionary")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "dictionary"
                    ? "text-primary-strong border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <Book className="w-4 h-4" />
                <span className="hidden sm:inline">Words</span>
              </button>
              <button
                role="tab" tabIndex={activeTab === "stats" ? 0 : -1} id="tab-stats" aria-label="Stats" aria-selected={activeTab === "stats"} aria-controls="tool-panel" onClick={() => setActiveTab("stats")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 py-3 text-sm font-medium transition-colors",
                  activeTab === "stats"
                    ? "text-primary-strong border-b-2 border-primary bg-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <TrendingUp className="w-4 h-4" />
                <span className="hidden sm:inline">Stats</span>
              </button>
            </div>

            {/* Tab Content */}
            <div id="tool-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="flex-1 p-4 overflow-y-auto">
              {activeTab === "input" ? (
                <div className="space-y-6" data-tour="text-input">
                  <TextInput
                    onSubmit={handleDraftSubmit}
                    onClear={handleClear}
                    hasContent={!book && chunks.length > 0}
                    value={draft}
                    onChange={setDraft}
                    onImport={handleImport}
                    onFindBook={() => setShowCatalog(true)}
                  />
                  <CloudImport onTextExtracted={(text) => handleImport(text)} />

                  {/* Sessions Section */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-4 bg-secondary rounded-full" />
                      <h3 className="font-semibold text-sm">Saved Sessions</h3>
                    </div>
                    <div className="bg-muted/30 rounded-lg border border-border p-3">
                      <SessionManager
                        sessions={sessions}
                        currentSession={currentSession}
                        onSave={handleSaveSession}
                        onLoad={handleLoadSession}
                        onDelete={deleteSession}
                        onRename={(id, name) => updateSession(id, { name })}
                        currentText={book && !editionAllows(book, "offlineStorage") ? "" : currentText}
                        currentAnnotations={annotations}
                        currentHighlights={highlights}
                      />
                    </div>
                  </div>
                </div>
              ) : activeTab === "settings" ? (
                <div data-tour="settings-tab">
                  <SettingsPanel 
                    settings={settings} 
                    onUpdateSetting={updateSetting} 
                    onReset={resetSettings}
                    ttsEngine={ttsEngine}
                    onTtsEngineChange={(e) => { setTtsEngine(e); safeLocal.setItem('clearread-tts-engine', e); }}
                    minimaxVoice={minimaxVoice}
                    onMinimaxVoiceChange={(v) => { setMinimaxVoice(v); safeLocal.setItem('clearread-minimax-voice', v); }}
                    browserVoices={ttsState.browserVoices}
                  />
                </div>
              ) : activeTab === "dictionary" ? (
                <div data-tour="dictionary-tab">
                  <DictionaryPanel
                    savedWords={savedWords}
                    onAddWord={handleAddWord}
                    onRemoveWord={removeWord}
                    onOpenFlashcards={() => setShowFlashcards(true)}
                  />
                </div>
              ) : (
                <div data-tour="stats-tab">
                  <ReadingStatsPanel stats={stats} onReset={resetStats} />
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Sidebar collapse/expand button */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setShowSidebar(!showSidebar)}
          className={cn(
            "absolute z-30 w-11 h-11 rounded-full bg-card border shadow-md hover:bg-muted transition-colors",
            isMobile ? "left-2 bottom-2" : "left-[318px] top-1/2 -translate-y-1/2",
            !showSidebar && !isMobile && "left-2"
          )}
          title={showSidebar ? "Collapse sidebar" : "Expand sidebar"}
          aria-label={showSidebar ? "Collapse sidebar" : "Expand sidebar"}
        >
          {showSidebar ? (
            <ChevronLeft className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </Button>

        {/* Reading View */}
        <section {...inertWhen(isMobile && showSidebar)} className={cn(
          "flex-1 overflow-hidden",
          isMobile ? "p-2" : "p-6"
        )}>
          <div className="h-full bg-card rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col">
            {/* Reading Header with Toolbar */}
            <div data-tour="reading-toolbar" className={cn(
              "border-b border-border bg-muted/20",
              isMobile ? "px-3 py-2" : "px-6 py-4"
            )}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className={isMobile ? "hidden" : ""}>
                  <p className="text-sm font-medium">Reader tools</p>
                  <p className="text-sm text-muted-foreground">Your accessible reading space</p>
                </div>
                <ReadingToolbar
                  isSpeaking={ttsState.isSpeaking}
                  isPaused={ttsState.isPaused}
                  isLoading={ttsState.isLoading}
                  speed={ttsState.speed}
                  fontSize={settings.fontSize}
                  theme={settings.theme}
                  onToggleSpeech={() => readingDisplayRef.current?.toggleSpeech()}
                  onSpeedChange={(speed) => readingDisplayRef.current?.changeSpeed(speed)}
                  onFontSizeChange={(size) => updateSetting('fontSize', size)}
                  onThemeToggle={handleThemeToggle}
                  onSkipForward={() => readingDisplayRef.current?.skipForward()}
                  onSkipBackward={() => readingDisplayRef.current?.skipBackward()}
                  hasContent={chunks.length > 0}
                  isMobile={isMobile}
                />
                <ExportShare
                  currentText={currentText}
                  settings={settings}
                  hasContent={chunks.length > 0 && (!book || (editionAllows(book, "redistribution") && editionAllows(book, "downloadableFormats")))}
                  isMobile={isMobile}
                  annotations={annotations}
                  highlights={highlights}
                />
              </div>
            </div>
            
            {/* Reading Content */}
            <div className="flex-1 relative overflow-hidden" data-tour="reading-view">
              <div 
                ref={readingContainerRef}
                className="h-full overflow-y-auto"
              >
                <div 
                  className={cn(
                    "mx-auto",
                    isMobile ? "px-3 py-4" : "px-8 py-6"
                  )}
                  style={{ maxWidth: isMobile ? '100%' : `${settings.columnWidth}%` }}
                >
                  {link && link.ok === false && (
                    <section role="alert" aria-labelledby="passage-problem" className="rounded-lg border border-border bg-muted/40 p-4 space-y-3">
                      <h2 id="passage-problem" className="text-lg font-semibold">This passage can’t be opened</h2>
                      <p>{PASSAGE_PROBLEM_TEXT[link.problem]}</p>
                      <p className="text-muted-foreground">Nothing else has been opened in its place. Your own text is untouched.</p>
                      <div className="flex flex-wrap gap-2">
                        {(link.related ?? (link.problem !== "not-available" ? link.edition : undefined)) && (
                          <Button className="min-h-11" onClick={() => navigate(`/read/${(link.related ?? link.edition)!.editionId}`)}>
                            Open “{(link.related ?? link.edition)!.title}” from the start
                          </Button>
                        )}
                        {link.problem === "not-available" && link.edition?.sourceUrl && (
                          <Button variant="outline" className="min-h-11" asChild>
                            <a href={link.edition.sourceUrl} target="_blank" rel="noopener noreferrer">View at {link.edition.provider}</a>
                          </Button>
                        )}
                        <Button variant="outline" className="min-h-11" onClick={() => setShowCatalog(true)}>Find a book</Button>
                        <Button variant="ghost" className="min-h-11" onClick={() => navigate("/")}>
                          <ArrowLeft aria-hidden="true" className="w-4 h-4 mr-1.5" />
                          Back to my text
                        </Button>
                      </div>
                    </section>
                  )}
                  {recognised && !book && chunks.length > 0 && (
                    <section aria-label="Recognised text" className="mb-4 rounded-lg border border-border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <p>This text was recognised by AI from a scanned file and may contain mistakes.</p>
                      <Button variant="outline" className="min-h-11" onClick={handleCorrectText}>Correct the text</Button>
                    </section>
                  )}
                  {book && (
                    <section aria-label="About this book" className="mb-4 rounded-lg border border-border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-sm min-w-0">
                        <p>{book.author} · {book.languageName}</p>
                        {book.notice && <p>{book.notice}</p>}
                        <p className="text-muted-foreground break-words">
                          Source: {book.sourceUrl
                            ? <a className="underline" href={book.sourceUrl} target="_blank" rel="noopener noreferrer">{book.provider}</a>
                            : book.provider} · Edition {book.editionId}, revision {book.revision}
                        </p>
                      </div>
                      <Button variant="outline" className="min-h-11" onClick={handleCloseBook}>
                        <ArrowLeft aria-hidden="true" className="w-4 h-4 mr-1.5" />
                        Back to my text
                      </Button>
                    </section>
                  )}
                  {book && range && (
                    <section aria-label="Shared passage" className="mb-4 rounded-lg border border-primary/40 bg-primary/5 p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <p>
                        Shared passage: {range.fromIndex === range.toIndex ? `paragraph ${range.fromIndex + 1}` : `paragraphs ${range.fromIndex + 1} to ${range.toIndex + 1}`} of {chunks.length}.
                      </p>
                      <Button variant="outline" className="min-h-11" onClick={() => showFullText(range.fromIndex)}>See full text</Button>
                    </section>
                  )}
                  {book && !range && savedPlaceIndex > 0 && (
                    <section aria-label="Remembered place" className="mb-4 rounded-lg border border-border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <p>
                        {placeOffered ? `Last time you stopped at paragraph ${savedPlaceIndex + 1}.` : `Your place, paragraph ${savedPlaceIndex + 1}, is remembered.`} It is kept in this browser only.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {placeOffered && (
                          <Button variant="outline" className="min-h-11" onClick={() => { setPlaceOffered(false); goToParagraph(chunks[savedPlaceIndex].id); }}>
                            Go to paragraph {savedPlaceIndex + 1}
                          </Button>
                        )}
                        <Button variant="ghost" className="min-h-11" onClick={handleForgetPlace}>Forget my place</Button>
                      </div>
                    </section>
                  )}
                  {book && shareParagraphs && (
                    <div className="mb-4 flex flex-wrap gap-2">
                          <Button variant="outline" className="min-h-11" onClick={() => setShowShare(true)}>
                            <Share2 aria-hidden="true" className="w-4 h-4 mr-1.5" />
                            Share passage
                          </Button>
                          <Button variant="outline" className="min-h-11" onClick={() => setPrintRequest(range ?? { fromIndex: 0, toIndex: chunks.length - 1 })}>
                            <Printer aria-hidden="true" className="w-4 h-4 mr-1.5" />
                            Print
                          </Button>
                    </div>
                  )}
                  {!(link && link.ok === false) && <ReadingDisplay
                    title={book?.title}
                    ref={readingDisplayRef}
                    firstParagraphNumber={book ? (range?.fromIndex ?? 0) + 1 : undefined}
                    anchor={anchor}
                    translationLabel={book ? "Machine translation you asked for. Not part of this edition." : undefined}
                    allowAdaptation={!book || editionAllows(book, "adaptation")}
                    onFirstVisible={handleFirstVisible}
                    chunks={shownChunks}
                    settings={settings}
                    annotations={annotations}
                    onAddAnnotation={addAnnotation}
                    onRemoveAnnotation={removeAnnotation}
                    onUpdateSetting={updateSetting}
                    userHighlights={highlightTexts}
                    onToggleHighlight={toggleHighlight}
                    isHighlighted={isHighlighted}
                    scrollContainerRef={readingContainerRef}
                    onAddToDictionary={handleAddWord}
                    sessionId={book ? undefined : currentSession?.id}
                    initialProgress={book ? 0 : currentSession?.progress || 0}
                    onPositionChange={updateProgress}
                    onEncounter={recordEncountered}
                    ttsEngine={ttsEngine}
                    minimaxVoice={minimaxVoice}
                  />}
                  {book && range && (
                    <section aria-label="End of shared passage" className="mt-4 rounded-lg border border-border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <p>The shared passage ends here, and reading aloud stops here too.</p>
                      {range.toIndex < chunks.length - 1 && (
                        <Button variant="outline" className="min-h-11" onClick={() => showFullText(range.toIndex + 1)}>
                          Continue reading from paragraph {range.toIndex + 2}
                        </Button>
                      )}
                    </section>
                  )}
                </div>
              </div>
              
              {/* Scroll to Top Button */}
              <ScrollToTopButton onClick={handleScrollToTop} />
            </div>
          </div>
        </section>
      </main>

      <OnboardingModal isOpen={showOnboarding} onClose={handleCloseOnboarding} />
      <InitialSetupModal 
        isOpen={showInitialSetup} 
        onClose={handleCloseInitialSetup}
        onSelectPreset={handleSelectPreset}
        currentPreset={settings.readingMode}
      />

      {book && shareParagraphs && (
        <SharePassage open={showShare} onOpenChange={setShowShare} edition={book} paragraphs={shareParagraphs}
          initialRange={range} onPrint={setPrintRequest} />
      )}
      <FindBook open={showCatalog} onOpenChange={setShowCatalog} onRead={handleReadEdition} onOpenOwnFile={handleOpenOwnFile} />

      {showFlashcards && <FlashcardMode words={savedWords} onClose={() => { setShowFlashcards(false); window.setTimeout(() => document.getElementById('open-flashcards')?.focus(), 50); }} />}
      <GuidedTour
        isOpen={showTour}
        onClose={() => { setShowTour(false); focusHelpButton(); }}
        onOpenSidebar={() => setShowSidebar(true)}
        onSetActiveTab={setActiveTab}
      />
      <HelpMenu
        isOpen={showHelpMenu}
        onClose={() => setShowHelpMenu(false)}
        onStartTour={() => setShowTour(true)}
        onShowVideos={() => setShowVideoTutorials(true)}
        onShowShortcuts={() => setShowShortcuts(true)}
      />
      <KeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => { setShowShortcuts(false); focusHelpButton(); }}
      />
      <VideoTutorials
        isOpen={showVideoTutorials}
        onClose={() => { setShowVideoTutorials(false); focusHelpButton(); }}
      />
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => { setShowAuthModal(false); setAuthReason(null); }}
        reason={authReason}
        returnFocus={findAuthReturnFocus}
        onMagicLink={signInWithMagicLink}
      />
      </div>
    </div>
  );
};

export default Index;
