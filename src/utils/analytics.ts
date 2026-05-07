import { supabase } from "@/integrations/supabase/client";

let sessionId: string | null = null;

function getSessionId(): string {
  if (!sessionId) {
    sessionId = localStorage.getItem("clarity-analytics-session") || crypto.randomUUID();
    localStorage.setItem("clarity-analytics-session", sessionId);
  }
  return sessionId;
}

export function trackEvent(eventName: string, properties: Record<string, unknown> = {}) {
  try {
    supabase
      .from("analytics_events")
      .insert([{
        event_name: eventName,
        properties: properties as Record<string, unknown>,
        session_id: getSessionId(),
        user_agent: navigator.userAgent,
      }])
      .then(({ error }) => {
        if (error) console.warn("[analytics]", error.message);
      });
  } catch {
    // silently ignore
  }
}
