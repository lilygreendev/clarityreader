import { Component, ReactNode } from 'react';
import { safeSession } from '@/lib/safeStorage';

interface State { failed: boolean }

/**
 * Last line of defence: if any part of the app crashes, the reader's own
 * text is still shown as plain, selectable text instead of a blank page.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    // Name only: the message can quote document text.
    console.error('Clarity Reader stopped unexpectedly:', error?.name);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const text = safeSession.getItem('clearread-draft') || '';
    const button = 'min-h-11 rounded-md border border-border px-4 font-medium';
    return (
      <main className="min-h-screen bg-background text-foreground p-4 sm:p-8">
        <div className="mx-auto max-w-2xl space-y-4">
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p role="alert">
            Part of Clarity Reader stopped working. {text ? 'Your text is still here and you can keep reading it below.' : 'Nothing you typed has been sent anywhere.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={`${button} bg-primary text-primary-foreground`} onClick={() => this.setState({ failed: false })}>Try again</button>
            <button className={button} onClick={() => window.location.reload()}>Reload the page</button>
          </div>
          {text && (
            <section aria-label="Your text" className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-lg font-semibold mb-2">Your text</h2>
              <div className="whitespace-pre-wrap text-lg leading-relaxed">{text}</div>
            </section>
          )}
        </div>
      </main>
    );
  }
}
