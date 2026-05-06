import { useNavigate } from "react-router-dom";
import { BookOpen, Sparkles, Eye, Ear, Brain, Accessibility, FileText, Languages, ArrowRight, Star } from "lucide-react";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: Brain,
    title: "AI-Powered Text Processing",
    description: "Paste any URL, upload PDFs or DOCX files — our AI extracts and formats text for optimal readability, with OCR fallback for scanned documents.",
  },
  {
    icon: Ear,
    title: "Natural Text-to-Speech",
    description: "Listen to any text with high-quality AI voices. Adjust speed, skip sentences, and follow along with real-time word highlighting.",
  },
  {
    icon: Eye,
    title: "Reading Mode Presets",
    description: "One-click presets for Dyslexia, ADHD, and Low Vision. Each preset adjusts font, spacing, colors, and focus mode to your needs.",
  },
  {
    icon: Accessibility,
    title: "Customizable Accessibility",
    description: "Control font size, line height, letter spacing, column width, contrast, and bionic reading — every parameter is adjustable.",
  },
  {
    icon: FileText,
    title: "Smart Document Parsing",
    description: "Upload PDFs, DOCX, or paste URLs. Clarity Reader strips noise, removes citations, and preserves formatting so you read content — not clutter.",
  },
  {
    icon: Languages,
    title: "Instant Translation & Dictionary",
    description: "Select any word to get definitions, translations, and add it to your personal dictionary with flashcard review.",
  },
];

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

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold font-display">Clarity Reader</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/app")}>
              Sign In
            </Button>
            <Button size="sm" onClick={() => navigate("/app")} className="gap-1.5">
              Open App <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-20 sm:py-32 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
            <Sparkles className="w-4 h-4" />
            AI-Powered Accessible Reading
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-display leading-tight tracking-tight mb-6">
            Read anything,{" "}
            <span className="text-primary">your way.</span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            Clarity Reader transforms any text into a personalized, accessible reading experience.
            Built for dyslexia, ADHD, low vision, and ESL readers — powered by AI.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button size="lg" onClick={() => navigate("/app")} className="text-base px-8 h-12 gap-2">
              Start Reading Free <ArrowRight className="w-5 h-5" />
            </Button>
            <Button variant="outline" size="lg" onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })} className="text-base px-8 h-12">
              See Features
            </Button>
          </div>
        </div>
        {/* Decorative gradient */}
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] rounded-full bg-primary/5 blur-3xl" />
        </div>
      </section>

      {/* App Preview */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-20">
        <div className="rounded-2xl border-2 border-border bg-card shadow-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/30">
            <div className="w-3 h-3 rounded-full bg-destructive/60" />
            <div className="w-3 h-3 rounded-full bg-yellow-400/60" />
            <div className="w-3 h-3 rounded-full bg-green-500/60" />
            <span className="ml-2 text-xs text-muted-foreground">clarityreader.app</span>
          </div>
          <div className="p-6 sm:p-10 space-y-4">
            <div className="flex gap-3 items-center mb-4">
              <div className="h-8 w-20 rounded bg-primary/20 animate-pulse-soft" />
              <div className="h-8 w-16 rounded bg-muted animate-pulse-soft" />
              <div className="h-8 w-16 rounded bg-muted animate-pulse-soft" />
            </div>
            <div className="space-y-3 max-w-2xl">
              <div className="h-5 bg-foreground/10 rounded w-full" />
              <div className="h-5 bg-foreground/10 rounded w-11/12" />
              <div className="h-5 bg-primary/15 rounded w-3/4" />
              <div className="h-5 bg-foreground/10 rounded w-full" />
              <div className="h-5 bg-foreground/10 rounded w-5/6" />
            </div>
            <p className="text-xs text-muted-foreground pt-2 italic">
              ↑ Live reading view with adjustable font, spacing, and focus mode
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-muted/30 border-y border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
              Everything you need to read comfortably
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              AI does the heavy lifting — you just read.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feature, i) => (
              <div
                key={i}
                className="p-6 rounded-xl border border-border bg-card hover:shadow-md transition-shadow"
              >
                <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <feature.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
            Loved by readers who need it most
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Real stories from our community of diverse readers.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t, i) => (
            <div
              key={i}
              className={`p-6 rounded-xl border border-border bg-card flex flex-col ${i >= 3 ? "sm:col-span-1 lg:col-span-1" : ""}`}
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
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-border bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
            Ready to read without barriers?
          </h2>
          <p className="text-muted-foreground text-lg mb-8">
            No account required. Just paste, upload, or type — and start reading.
          </p>
          <Button size="lg" onClick={() => navigate("/app")} className="text-base px-10 h-12 gap-2">
            Open Clarity Reader <ArrowRight className="w-5 h-5" />
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">Clarity Reader</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Free, open accessibility tool. Built for everyone who reads differently.
          </p>
        </div>
      </footer>
    </div>
  );
}
