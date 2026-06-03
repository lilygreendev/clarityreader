import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen, Sparkles, Eye, Ear, Brain, Accessibility, FileText, Languages,
  ArrowRight, Star, ChevronDown, Keyboard, ScanText, HelpCircle, Play,
  MousePointerClick, Download, Bookmark, Smartphone, Chrome, Moon, Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/utils/analytics";

/* ─── Feature data ─── */
const FEATURES = [
  {
    icon: Brain,
    title: "AI-Powered Text Processing",
    description: "Paste any URL, upload PDFs or DOCX files — our AI extracts and formats text for optimal readability, with OCR fallback for scanned documents.",
    color: "from-orange-500/20 to-amber-500/20",
  },
  {
    icon: Ear,
    title: "Natural Text-to-Speech",
    description: "Listen to any text with high-quality AI voices. Adjust speed, skip sentences, and follow along with real-time word highlighting.",
    color: "from-blue-500/20 to-cyan-500/20",
  },
  {
    icon: Eye,
    title: "Reading Mode Presets",
    description: "One-click presets for Dyslexia, ADHD, and Low Vision. Each preset adjusts font, spacing, colors, and focus mode to your needs.",
    color: "from-emerald-500/20 to-teal-500/20",
  },
  {
    icon: Accessibility,
    title: "Customizable Accessibility",
    description: "Control font size, line height, letter spacing, column width, contrast, and bionic reading — every parameter is adjustable.",
    color: "from-purple-500/20 to-violet-500/20",
  },
  {
    icon: FileText,
    title: "Smart Document Parsing",
    description: "Upload PDFs, DOCX, or paste URLs. Clarity Reader strips noise, removes citations, and preserves formatting so you read content — not clutter.",
    color: "from-rose-500/20 to-pink-500/20",
  },
  {
    icon: Languages,
    title: "Instant Translation & Dictionary",
    description: "Select any word to get definitions, translations, and add it to your personal dictionary with flashcard review.",
    color: "from-indigo-500/20 to-sky-500/20",
  },
];

/* ─── Testimonials ─── */
const TESTIMONIALS = [
  {
    quote: "I have dyslexia and reading online was always exhausting. With Clarity Reader's OpenDyslexic font and spacing adjustments, I can finally read for pleasure without getting lost in lines.",
    name: "Jordan M.",
    role: "College Student, Dyslexia",
    avatar: "JM",
  },
  {
    quote: "The ADHD focus mode is a game-changer. It dims everything except the paragraph I'm reading, and the TTS keeps me on track. I've actually finished reading assignments for the first time in years.",
    name: "Priya K.",
    role: "Graduate Student, ADHD",
    avatar: "PK",
  },
  {
    quote: "As a non-native English speaker, the instant word definitions and translation save me so much time. I no longer have to switch between tabs constantly to understand academic papers.",
    name: "Carlos R.",
    role: "ESL Reader & Researcher",
    avatar: "CR",
  },
  {
    quote: "The large font presets and high contrast mode make screen reading possible for me again. I especially love that I can adjust everything — no other tool gives me this level of control.",
    name: "Margaret H.",
    role: "Retiree, Low Vision",
    avatar: "MH",
  },
  {
    quote: "I use Clarity Reader to convert research PDFs into a readable format. The AI text-to-speech lets me 'read' papers while commuting. It's become essential to my workflow.",
    name: "David L.",
    role: "PhD Candidate, Visual Processing Disorder",
    avatar: "DL",
  },
];

/* ─── FAQ ─── */
const FAQ_ITEMS = [
  {
    icon: BookOpen,
    question: "What dyslexia-friendly fonts are available?",
    answer: "Clarity Reader includes OpenDyslexic, Lexend, and Atkinson Hyperlegible — all designed for maximum readability. The Dyslexia reading preset automatically applies OpenDyslexic with optimized letter spacing, line height, and word spacing. You can also manually mix and match any font with your preferred spacing settings.",
  },
  {
    icon: Languages,
    question: "How does instant translation work?",
    answer: "Select any word or phrase in the reading view, and a popup will appear with a one-click Translate option. You can choose from 15+ languages including Spanish, French, Chinese, Arabic, and more. Translations are powered by AI for natural, context-aware results.",
  },
  {
    icon: ScanText,
    question: "Can I read scanned PDFs and image-based documents?",
    answer: "Yes! When Clarity Reader detects that a PDF contains images instead of selectable text (common with scanned documents), it automatically activates AI-powered OCR using Google Gemini. The OCR preserves paragraph structure and line breaks so the extracted text reads naturally in the reader view.",
  },
  {
    icon: Keyboard,
    question: "What keyboard shortcuts are available?",
    answer: "The entire app is keyboard-navigable. Press Space to play/pause TTS, arrow keys to skip forward/backward or navigate paragraphs, Escape to stop speech, Ctrl+B to toggle the sidebar, and ? to view all shortcuts. All dialogs support Tab, Shift+Tab, and Escape for full keyboard accessibility.",
  },
  {
    icon: Ear,
    question: "How does text-to-speech work?",
    answer: "Clarity Reader offers two TTS engines: a high-quality AI voice (MiniMax) that sounds natural and human-like, and your browser's built-in voices for offline use. You can adjust speed from 0.5× to 3×, skip sentences with arrow keys, and the current word is highlighted as it's spoken.",
  },
  {
    icon: HelpCircle,
    question: "Is Clarity Reader free? Do I need an account?",
    answer: "Clarity Reader is completely free to use with no account required. You can just paste text, a URL, or upload a document and start reading immediately. You can also optionally sign in with a magic link or Google to sync your sessions, annotations, and highlights across devices.",
  },
];

/* ─── Intersection observer hook ─── */
function useInView(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); obs.disconnect(); } }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, inView };
}

/* ─── FAQ Accordion Item ─── */
function FAQItem({ item, index }: { item: typeof FAQ_ITEMS[0]; index: number }) {
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const { ref, inView } = useInView();

  return (
    <div
      ref={ref}
      className={cn(
        "border border-border rounded-xl overflow-hidden transition-all duration-500 bg-card hover:shadow-md",
        inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6",
      )}
      style={{ transitionDelay: `${index * 80}ms` }}
    >
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-4 p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset transition-colors hover:bg-muted/30"
        aria-expanded={open}
      >
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
          <item.icon className="w-5 h-5 text-primary" />
        </div>
        <span className="font-semibold text-sm sm:text-base flex-1">{item.question}</span>
        <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform duration-300 flex-shrink-0", open && "rotate-180")} />
      </button>
      <div
        ref={contentRef}
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{ maxHeight: open ? contentRef.current?.scrollHeight ?? 200 : 0 }}
      >
        <div className="px-5 pb-5 pl-[4.5rem]">
          <p className="text-sm text-muted-foreground leading-relaxed">{item.answer}</p>
        </div>
      </div>
    </div>
  );
}

/* ─── Animated Section Wrapper ─── */
function AnimatedSection({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const { ref, inView } = useInView();
  return (
    <div
      ref={ref}
      className={cn(
        "transition-all duration-700",
        inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10",
        className,
      )}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/* ─── Stats Counter ─── */
function StatNumber({ value, label }: { value: string; label: string }) {
  const { ref, inView } = useInView();
  return (
    <div ref={ref} className={cn("text-center transition-all duration-500", inView ? "opacity-100 scale-100" : "opacity-0 scale-90")}>
      <div className="text-3xl sm:text-4xl font-bold text-primary font-display">{value}</div>
      <div className="text-sm text-muted-foreground mt-1">{label}</div>
    </div>
  );
}

/* ─── Main ─── */
export default function Landing() {
  const navigate = useNavigate();
  const [showEmbed, setShowEmbed] = useState(false);
  const [activeFeature, setActiveFeature] = useState(0);
  const [isDark, setIsDark] = useState(false);

  // Rotate features every 4s
  useEffect(() => {
    const id = setInterval(() => setActiveFeature(i => (i + 1) % FEATURES.length), 4000);
    return () => clearInterval(id);
  }, []);

  // Dark mode init + toggle
  useEffect(() => {
    const stored = localStorage.getItem("landing-theme");
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const dark = stored ? stored === "dark" : prefersDark;
    setIsDark(dark);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("theme-dark");
    if (isDark) root.classList.add("theme-dark");
    return () => { root.classList.remove("theme-dark"); };
  }, [isDark]);


  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur-md">
        <nav className="max-w-6xl mx-auto flex items-center justify-between h-16 px-4 sm:px-6">
          <a href="/" className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg p-1 -m-1">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold font-display">Clarity Reader</span>
          </a>
          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="sm" onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })} className="hidden sm:inline-flex">
              Features
            </Button>
            <Button variant="ghost" size="sm" onClick={() => document.getElementById("faq")?.scrollIntoView({ behavior: "smooth" })} className="hidden sm:inline-flex">
              FAQ
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => {
                const next = !isDark;
                setIsDark(next);
                localStorage.setItem("landing-theme", next ? "dark" : "light");
              }}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate("/app")}>
              Sign In
            </Button>
            <Button size="sm" onClick={() => navigate("/app")} className="gap-1.5">
              Open App <ArrowRight className="w-4 h-4" />
            </Button>
          </div>

        </nav>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-12 text-center">
          <AnimatedSection>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-8 border border-primary/20">
              <Sparkles className="w-4 h-4" />
              AI-Powered Accessible Reading
            </div>
          </AnimatedSection>
          <AnimatedSection delay={100}>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-display leading-tight tracking-tight mb-6">
              Read anything,{" "}
              <span className="text-primary relative">
                your way.
                <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 8" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M2 6C50 2 150 2 198 6" stroke="hsl(var(--primary))" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
                </svg>
              </span>
            </h1>
          </AnimatedSection>
          <AnimatedSection delay={200}>
            <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
              Clarity Reader transforms any text into a personalized, accessible reading experience.
              Built for dyslexia, ADHD, low vision, and ESL readers — powered by AI.
            </p>
          </AnimatedSection>
          <AnimatedSection delay={300}>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" onClick={() => navigate("/app")} className="text-base px-8 h-12 gap-2 shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-shadow">
                Start Reading Free <ArrowRight className="w-5 h-5" />
              </Button>
              <Button variant="outline" size="lg" onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })} className="text-base px-8 h-12">
                See Features
              </Button>
            </div>
          </AnimatedSection>
        </div>
        {/* Decorative gradients */}
        <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
          <div className="absolute top-1/3 left-1/4 w-[500px] h-[400px] rounded-full bg-primary/5 blur-3xl" />
          <div className="absolute top-1/2 right-1/4 w-[400px] h-[300px] rounded-full bg-accent/5 blur-3xl" />
        </div>
      </section>

      {/* Live App Embed */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-16">
        <AnimatedSection>
          <div className="rounded-2xl border-2 border-border bg-card shadow-2xl overflow-hidden">
            {/* Browser chrome */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/30">
              <div className="w-3 h-3 rounded-full bg-destructive/60" />
              <div className="w-3 h-3 rounded-full bg-yellow-400/60" />
              <div className="w-3 h-3 rounded-full bg-green-500/60" />
              <div className="flex-1 mx-3">
                <div className="bg-background rounded-md px-3 py-1 text-xs text-muted-foreground border border-border max-w-xs mx-auto text-center">
                  clarityreader.app/app
                </div>
              </div>
            </div>

            {showEmbed ? (
              <div className="relative" style={{ height: "520px" }}>
                <iframe
                  src="/app"
                  className="w-full h-full border-0"
                  title="Clarity Reader — Live Demo"
                  loading="lazy"
                />
              </div>
            ) : (
              <div
                className="relative group cursor-pointer"
                style={{ height: "520px" }}
                onClick={() => setShowEmbed(true)}
              >
                {/* Interactive skeleton preview */}
                <div className="absolute inset-0 p-6 sm:p-10 flex">
                  {/* Sidebar skeleton */}
                  <div className="w-[280px] border-r border-border pr-6 hidden sm:block space-y-4">
                    <div className="flex gap-2">
                      <div className="h-9 w-16 rounded-md bg-primary/15" />
                      <div className="h-9 w-16 rounded-md bg-muted" />
                      <div className="h-9 w-16 rounded-md bg-muted" />
                      <div className="h-9 w-12 rounded-md bg-muted" />
                    </div>
                    <div className="space-y-3 pt-2">
                      <div className="h-24 rounded-lg bg-muted/60 border border-border" />
                      <div className="h-10 rounded-lg bg-primary/10" />
                      <div className="space-y-2 pt-4">
                        <div className="h-3 bg-muted rounded w-20" />
                        <div className="h-10 rounded-lg bg-muted/40 border border-border" />
                        <div className="h-10 rounded-lg bg-muted/40 border border-border" />
                      </div>
                    </div>
                  </div>
                  {/* Reading area skeleton */}
                  <div className="flex-1 sm:pl-6 space-y-3 flex flex-col">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <div className="h-5 w-28 bg-foreground/10 rounded mb-1" />
                        <div className="h-3 w-40 bg-muted rounded" />
                      </div>
                      <div className="flex gap-2">
                        <div className="h-9 w-9 rounded-md bg-muted" />
                        <div className="h-9 w-9 rounded-md bg-muted" />
                        <div className="h-9 w-20 rounded-md bg-muted" />
                      </div>
                    </div>
                    <div className="flex-1 space-y-3 pt-4 max-w-lg">
                      <div className="h-[18px] bg-foreground/8 rounded w-full" />
                      <div className="h-[18px] bg-foreground/8 rounded w-[95%]" />
                      <div className="h-[18px] bg-primary/12 rounded w-[80%]" />
                      <div className="h-[18px] bg-foreground/8 rounded w-full" />
                      <div className="h-[18px] bg-foreground/8 rounded w-[88%]" />
                      <div className="h-[18px] bg-foreground/8 rounded w-[72%]" />
                      <div className="h-5" />
                      <div className="h-[18px] bg-foreground/8 rounded w-full" />
                      <div className="h-[18px] bg-foreground/8 rounded w-[90%]" />
                      <div className="h-[18px] bg-primary/12 rounded w-[65%]" />
                      <div className="h-[18px] bg-foreground/8 rounded w-[93%]" />
                      <div className="h-[18px] bg-foreground/8 rounded w-[78%]" />
                    </div>
                  </div>
                </div>
                {/* Overlay CTA */}
                <div className="absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-[2px] group-hover:bg-background/40 transition-all duration-300">
                  <div className="flex flex-col items-center gap-3 transform group-hover:scale-105 transition-transform duration-300">
                    <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/30 group-hover:shadow-xl group-hover:shadow-primary/40 transition-shadow">
                      <Play className="w-7 h-7 text-primary-foreground ml-0.5" />
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-lg">Try it live</p>
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <MousePointerClick className="w-3.5 h-3.5" />
                        Click to launch the full app
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </AnimatedSection>
      </section>

      {/* Stats bar */}
      <section className="border-y border-border bg-muted/20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-2 sm:grid-cols-4 gap-8">
          <StatNumber value="6+" label="Reading presets" />
          <StatNumber value="15+" label="Translation languages" />
          <StatNumber value="100%" label="Free to use" />
          <StatNumber value="No" label="Account required" />
        </div>
      </section>

      {/* Features — interactive carousel style */}
      <section id="features" className="relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
          <AnimatedSection className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
              Everything you need to read comfortably
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              {" "}
            </p>
          </AnimatedSection>

          {/* Desktop: interactive feature selector */}
          <div className="hidden lg:grid lg:grid-cols-5 gap-8 items-start">
            {/* Left: feature list */}
            <div className="col-span-2 space-y-2">
              {FEATURES.map((feature, i) => (
                <button
                  key={i}
                  onClick={() => setActiveFeature(i)}
                  className={cn(
                    "w-full flex items-center gap-3 p-4 rounded-xl text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    activeFeature === i
                      ? "bg-primary/10 border-2 border-primary/30 shadow-sm"
                      : "border-2 border-transparent hover:bg-muted/50",
                  )}
                >
                  <div className={cn(
                    "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors",
                    activeFeature === i ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}>
                    <feature.icon className="w-5 h-5" />
                  </div>
                  <span className={cn(
                    "font-medium text-sm transition-colors",
                    activeFeature === i ? "text-foreground" : "text-muted-foreground",
                  )}>
                    {feature.title}
                  </span>
                </button>
              ))}
            </div>
            {/* Right: feature detail */}
            <div className="col-span-3 relative min-h-[320px]">
              {FEATURES.map((feature, i) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={i}
                    className={cn(
                      "absolute inset-0 p-8 rounded-2xl border border-border bg-gradient-to-br transition-all duration-500",
                      feature.color,
                      activeFeature === i ? "opacity-100 translate-x-0 scale-100" : "opacity-0 translate-x-8 scale-95 pointer-events-none",
                    )}
                  >
                    <div className="w-14 h-14 rounded-xl bg-primary/15 flex items-center justify-center mb-6">
                      <Icon className="w-7 h-7 text-primary" />
                    </div>
                    <h3 className="text-2xl font-bold mb-4">{feature.title}</h3>
                    <p className="text-muted-foreground leading-relaxed text-base max-w-md">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
              {/* Progress dots */}
              <div className="absolute bottom-4 right-8 flex gap-2">
                {FEATURES.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveFeature(i)}
                    className={cn(
                      "w-2 h-2 rounded-full transition-all",
                      activeFeature === i ? "bg-primary w-6" : "bg-primary/30 hover:bg-primary/50",
                    )}
                    aria-label={`Feature ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Mobile/tablet: card grid */}
          <div className="grid sm:grid-cols-2 gap-5 lg:hidden">
            {FEATURES.map((feature, i) => {
              const { ref, inView } = useInView();
              return (
                <div
                  key={i}
                  ref={ref}
                  className={cn(
                    "p-6 rounded-xl border border-border bg-gradient-to-br hover:shadow-lg transition-all duration-500",
                    feature.color,
                    inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6",
                  )}
                  style={{ transitionDelay: `${i * 100}ms` }}
                >
                  <div className="w-11 h-11 rounded-lg bg-primary/15 flex items-center justify-center mb-4">
                    <feature.icon className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-muted/20 border-y border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
          <AnimatedSection className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
              Loved by readers who need it most
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Real stories from our community of diverse readers.
            </p>
          </AnimatedSection>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t, i) => {
              const { ref, inView } = useInView();
              return (
                <div
                  key={i}
                  ref={ref}
                  className={cn(
                    "p-6 rounded-xl border border-border bg-card flex flex-col hover:shadow-lg hover:-translate-y-1 transition-all duration-500",
                    inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8",
                  )}
                  style={{ transitionDelay: `${i * 100}ms` }}
                >
                  <div className="flex gap-1 mb-3">
                    {[...Array(5)].map((_, j) => (
                      <Star key={j} className="w-4 h-4 fill-primary text-primary" />
                    ))}
                  </div>
                  <blockquote className="text-sm text-foreground leading-relaxed flex-1 mb-4">
                    "{t.quote}"
                  </blockquote>
                  <div className="flex items-center gap-3 pt-3 border-t border-border">
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                      {t.avatar}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.role}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      {/* Get Clarity Everywhere */}
      <section className="border-y border-border bg-muted/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
          <AnimatedSection className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
              Get Clarity Everywhere
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Read any page in Clarity with one click. You can install the browser extension, drag the bookmarklet, or add to your home screen.
            </p>
          </AnimatedSection>
          <div className="grid sm:grid-cols-3 gap-6 max-w-4xl mx-auto">
            {/* Extension */}
            <AnimatedSection delay={0}>
              <div className="bg-card border border-border rounded-xl p-6 text-center h-full flex flex-col">
                <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Chrome className="w-12 h-12 text-primary" />
                </div>
                <h3 className="font-semibold text-lg mb-2">Browser Extension</h3>
                <p className="text-sm text-muted-foreground mb-4 flex-1">
                  One-click "Read in Clarity" button for Chrome, Edge, and Brave. Send any page or selected text.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => {
                    trackEvent("extension_download", { source: "landing" });
                    fetch("/clarity-reader-extension.zip")
                      .then(r => { if (!r.ok) throw new Error("Download failed"); return r.blob(); })
                      .then(b => {
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(b);
                        a.download = "clarity-reader-extension.zip";
                        a.click();
                        URL.revokeObjectURL(a.href);
                      })
                      .catch(() => alert("Download failed — please try again."));
                  }}
                >
                  <Download className="w-4 h-4" /> Download Extension
                </Button>
              </div>
            </AnimatedSection>

            {/* Bookmarklet */}
            <AnimatedSection delay={100}>
              <div className="bg-card border border-border rounded-xl p-6 text-center h-full flex flex-col">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
                  <Bookmark className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-semibold text-lg mb-2">Bookmarklet</h3>
                <p className="text-sm text-muted-foreground mb-4 flex-1">
                  Works in any browser — drag this link to your bookmarks bar, then click it on any page.
                </p>
                {/* eslint-disable-next-line no-script-url */}
                <a
                  href={`javascript:void(window.open('https://clarityreader.app/app?url='+encodeURIComponent(location.href),'_blank'))`}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md text-sm font-medium border-2 border-dashed border-primary bg-primary/5 text-primary hover:bg-primary/10 transition-colors cursor-grab active:cursor-grabbing"
                  onClick={(e) => { e.preventDefault(); trackEvent("bookmarklet_click", { source: "landing" }); alert("Drag this button to your bookmarks bar to use it!"); }}
                >
                  <BookOpen className="w-4 h-4" /> 📖 Read in Clarity
                </a>
              </div>
            </AnimatedSection>

            {/* PWA */}
            <AnimatedSection delay={200}>
              <div className="bg-card border border-border rounded-xl p-6 text-center h-full flex flex-col">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
                  <Smartphone className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-semibold text-lg mb-2">Mobile App</h3>
                <p className="text-sm text-muted-foreground mb-4 flex-1">
                  Add Clarity Reader to your home screen for instant access and offline reading — no app store needed.
                </p>
                <Button variant="outline" size="sm" className="gap-2" onClick={() => { trackEvent("pwa_install_click", { source: "landing" }); navigate("/app"); }}>
                  <ArrowRight className="w-4 h-4" /> Open & Install
                </Button>
              </div>
            </AnimatedSection>
          </div>
        </div>
      </section>

      <section id="faq">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
          <AnimatedSection className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
              Frequently Asked Questions
            </h2>
            <p className="text-muted-foreground text-lg">
              ​Contact us if you have any more questions.
            </p>
          </AnimatedSection>
          <div className="space-y-3">
            {FAQ_ITEMS.map((item, i) => (
              <FAQItem key={i} item={item} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-border bg-gradient-to-b from-muted/30 to-background">
        <AnimatedSection className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
            Ready to read without barriers?
          </h2>
          <p className="text-muted-foreground text-lg mb-8">
            No account required. Just paste, upload, or type and start your reading.
          </p>
          <Button size="lg" onClick={() => navigate("/app")} className="text-base px-10 h-12 gap-2 shadow-lg shadow-primary/20">
            Open Clarity Reader <ArrowRight className="w-5 h-5" />
          </Button>
        </AnimatedSection>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">Clarity Reader</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Free, open accessibility tool.
          </p>
        </div>
      </footer>
    </div>
  );
}
