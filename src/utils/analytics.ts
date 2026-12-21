import { safeLocal } from '@/lib/safeStorage';
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

let sessionId: string | null = null;

function getSessionId(): string {
  if (!sessionId) {
    sessionId = safeLocal.getItem("clarity-analytics-session") || crypto.randomUUID();
    safeLocal.setItem("clarity-analytics-session", sessionId);
  }
  return sessionId;
}

export function trackEvent(eventName: string, properties: Record<string, unknown> = {}) {
  if (safeLocal.getItem("clearread-analytics-consent") !== "yes" || navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
  try {
    supabase
      .from("analytics_events")
      .insert([{
        event_name: eventName,
        properties: properties as unknown as Json,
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
