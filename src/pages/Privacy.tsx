import { Link } from "react-router-dom";
import { BookOpen, ShieldCheck, Brain, Link2, HardDrive, Trash2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

const SECTIONS = [
  {
    icon: Brain,
    title: "How AI text is handled",
    body: [
      "When you use AI features — simplification, dictionary definitions, translation, or scanned-document text recognition — the text you select is sent to our AI providers over an encrypted connection, processed, and the result is returned to you.",
      "Simplification and scanned-PDF recognition use the Lovable AI Gateway. Translation first sends text to Google (in a request URL), with an AI fallback. Dictionary words go to dictionaryapi.dev. Provider retention and training policies have not been independently verified here; avoid sending sensitive information. These actions do not save your reading as a session automatically.",
    ],
  },
  { icon: Brain, title: "Speech and voice notes", body: ["Guests use browser speech voices without a MiniMax request. Signed-in users choosing MiniMax send text to MiniMax through Lovable Cloud. Browser speech synthesis and voice-note recognition depend on your browser and selected voice and may use remote services; offline support is not guaranteed."] },
  {
    icon: Link2,
    title: "Shared links stay private",
    body: [
      "When you share a reading, we generate a link with a random, unguessable address. There is no public list or directory of shared readings — anyone with the link can open it, including someone it is forwarded to.",
      "Shared readings can only be read through their exact link. There is no public catalog, but these are not password-protected links. Use “My shared links” in the account menu to delete a link. Links have no automatic expiry.",
      "Passage links for books in “Find a book” work differently: the link holds only the edition and paragraph numbers, never text, notes or translations, and nothing is uploaded. A remembered place in a book is kept in this browser only, with a “Forget my place” button beside it.",
    ],
  },
  {
    icon: HardDrive,
    title: "Local storage stays on your device",
    body: [
      "Clarity Reader works without an account. Saved guest sessions, words, highlights, annotations, goals and settings use browser local storage. Your unsaved draft uses tab storage and survives a reload, but is not a cloud backup.",
      "Pasting and typing alone do not send text to our servers. Text files and PDFs with selectable text are read on your device and are not uploaded. Word and EPUB files, and scanned PDFs (which need an account), are sent whole to Lovable Cloud for extraction; importing a link sends the URL. Signing in automatically uploads locally saved sessions for sync. Browser storage can be read by anyone using the same browser profile; clearing it removes your local copies.",
    ],
  },
  {
    icon: Lock,
    title: "Your account data",
    body: [
      "If you create an account, we store only your email, display name, and the reading sessions you choose to save. Your saved sessions are protected by row-level security — no other user can read, change, or delete them.",
      "Optional extension usage events contain a random browser identifier and user agent, not reading content. You can turn these off in Help. Existing analytics and their backups have no configured automatic expiry. Hosting and request logs are separate; our request logs may contain IP addresses and error details.",
    ],
  },
  {
    icon: Trash2,
    title: "Delete your data anytime",
    body: [
      "You can permanently delete your account and everything attached to it — your profile, all saved reading sessions, and all shared readings — from the account menu under “Delete account & data”.",
      "Account deletion also removes reading backup-table copies. It cannot erase data already sent to providers, forwarded copies, operational logs or any infrastructure recovery snapshots. Local data on this browser is cleared after successful deletion.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "How we protect everything",
    body: [
      "All traffic is encrypted with HTTPS. Sign-in supports email links, Google and passwords handled by Cloud Auth, not application tables. Two-factor authentication is available in the account menu under “Security”.",
      "Uploaded files are size-limited and validated, web content is fetched with protections against internal-network attacks, and all rendered text is sanitized to block malicious code. Reading sessions and usage events are copied nightly into private backup tables in the same database; this is not an independent disaster-recovery copy.",
    ],
  },
];

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-40">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 min-h-11">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <p className="text-lg font-bold font-display leading-none">Clarity Reader</p>
          </Link>
          <Button variant="outline" size="sm" className="min-h-11" asChild>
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
                  <Icon className="w-5 h-5 text-primary-strong" />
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
