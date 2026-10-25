import { Link } from "react-router-dom";
import { BookOpen, ShieldCheck, Brain, Link2, HardDrive, Trash2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

const SECTIONS = [
  {
    icon: Brain,
    title: "How AI text is handled",
    body: [
      "When you use AI features — simplification, dictionary definitions, translation, or scanned-document text recognition — the text you select is sent to our AI providers over an encrypted connection, processed, and the result is returned to you.",
      "We do not store the text you send to AI features, and it is not used to train AI models. AI requests are only made when you explicitly ask for them, and most AI features require you to be signed in so we can prevent abuse.",
    ],
  },
  {
    icon: Link2,
    title: "Shared links stay private",
    body: [
      "When you share a reading, we generate a link with a random, unguessable address. There is no public list or directory of shared readings — only people you give the link to can open it.",
      "Shared readings can only be read through their exact link. They cannot be searched, browsed, or enumerated by anyone else. You can delete a shared reading at any time, which permanently breaks the link.",
    ],
  },
  {
    icon: HardDrive,
    title: "Local storage stays on your device",
    body: [
      "Clarity Reader works without an account. Your reading text, bookmarks, highlights, annotations, reading goals, and settings are stored in your browser's local storage on your own device.",
      "Local data is never uploaded to our servers. If you clear your browser data or switch devices, that local content is gone — we have no copy of it. Sign in and save sessions to the cloud if you want them synced and backed up.",
    ],
  },
  {
    icon: Lock,
    title: "Your account data",
    body: [
      "If you create an account, we store only your email, display name, and the reading sessions you choose to save. Your saved sessions are protected by row-level security — no other user can read, change, or delete them.",
      "We collect minimal, anonymous usage events (for example, which features are opened) to improve the app. These events contain no reading content and cannot be read back by anyone.",
    ],
  },
  {
    icon: Trash2,
    title: "Delete your data anytime",
    body: [
      "You can permanently delete your account and everything attached to it — your profile, all saved reading sessions, and all shared readings — from the account menu under “Delete account & data”.",
      "Deletion is immediate and irreversible. Local data on your device can be removed by clearing your browser storage.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "How we protect everything",
    body: [
      "All traffic is encrypted with HTTPS. Sign-in uses passwordless email links or Google — we never store passwords. Two-factor authentication is available in the account menu under “Security”.",
      "Uploaded files are size-limited and validated, web content is fetched with protections against internal-network attacks, and all rendered text is sanitized to block malicious code. Our database is backed up automatically every day.",
    ],
  },
];

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-40">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <p className="text-lg font-bold font-display leading-none">Clarity Reader</p>
          </Link>
          <Button variant="outline" size="sm" asChild>
            <Link to="/">Back to reader</Link>
          </Button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10">
        <h1 className="text-3xl font-bold font-display mb-2">Privacy &amp; Your Data</h1>
        <p className="text-muted-foreground mb-10 text-lg">
          Clarity Reader is built privacy-first: you can read without an account, your text stays
          yours, and you can delete everything at any time.
        </p>

        <div className="space-y-8">
          {SECTIONS.map(({ icon: Icon, title, body }) => (
            <section key={title} className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <h2 className="text-xl font-semibold">{title}</h2>
              </div>
              {body.map((paragraph, i) => (
                <p key={i} className="text-muted-foreground leading-relaxed mt-2 first:mt-0">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>

        <p className="text-sm text-muted-foreground mt-10 text-center">
          Questions about your privacy? Use the Help menu in the app to reach us.
        </p>
      </main>
    </div>
  );
}
