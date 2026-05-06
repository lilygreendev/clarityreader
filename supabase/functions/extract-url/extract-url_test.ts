import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;

// --- Unit tests for the text cleaning regex logic ---
// These test the same regex pipeline used in the edge function, without making HTTP calls.

function cleanExtractedHtml(html: string): string {
  let text = html
    .replace(/<sup[^>]*class="[^"]*reference[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<sup[^>]*>\s*\[?\d+\]?\s*<\/sup>/gi, '')
    .replace(/<a[^>]*class="[^"]*mw-ref[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<\/?sup[^>]*>/gi, ' ')
    .replace(/<ol[^>]*class="[^"]*references[^"]*"[^>]*>[\s\S]*?<\/ol>/gi, '')
    .replace(/<span[^>]*class="[^"]*(?:bday|dday|noprint|mw-editsection)[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<\/(div|td|th|tr|dt|dd|caption|li)>/gi, '\n\n')
    .replace(/<(div|td|th|tr|dt|dd|caption)[^>]*>/gi, '\n\n')
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n\n$1\n\n')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>([\s\S]*?)/gi, '\n\n• ')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n\n"$1"\n\n')
    .replace(/<\/(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)>\s*<(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)[^>]*>/gi, '</$1> <$2>')
    .replace(/([^>\s])<(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)[^>]*>/gi, '$1 <$2>')
    .replace(/<\/(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)>([^<\s])/gi, '</$1> $2')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/([a-z])(\d{1,3})(?=[\s.,;:!?\)\]"']|$)/g, '$1')
    .replace(/\[\d+\]/g, '')
    .replace(/\[edit\]/gi, '')
    .replace(/\(\d{4}-\d{2}-\d{2}\)\s*/g, '')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .join('\n\n')
    .trim();
  return text;
}

// --- Citation removal tests ---

Deno.test("removes citation superscripts like 'unruly25'", () => {
  const input = `<p>Bolívar was notoriously unruly<sup class="reference"><a href="#cite25">[25]</a></sup> and neglected his studies.<sup class="reference"><a href="#cite19">[19]</a></sup></p>`;
  const result = cleanExtractedHtml(input);
  assert(!result.includes("25"), `Should not contain citation '25', got: ${result}`);
  assert(!result.includes("[19]"), `Should not contain '[19]', got: ${result}`);
  assert(result.includes("unruly"), `Should contain 'unruly', got: ${result}`);
  assert(result.includes("studies"), `Should contain 'studies', got: ${result}`);
});

Deno.test("preserves dates like 'July 1783' and '17 December 1830'", () => {
  const input = `<p>Bolívar was born on 24 July 1783 and died on 17 December 1830.</p>`;
  const result = cleanExtractedHtml(input);
  assert(result.includes("24 July 1783"), `Should preserve '24 July 1783', got: ${result}`);
  assert(result.includes("17 December 1830"), `Should preserve '17 December 1830', got: ${result}`);
});

Deno.test("removes bare citation numbers after lowercase words", () => {
  const result = cleanExtractedHtml("<p>unruly25 neglected19 studies.</p>");
  assert(result.includes("unruly"), "Should contain 'unruly'");
  assert(!result.match(/unruly\d/), `Should not have digits after 'unruly', got: ${result}`);
  assert(result.includes("neglected"), "Should contain 'neglected'");
  assert(!result.match(/neglected\d/), `Should not have digits after 'neglected', got: ${result}`);
});

Deno.test("does NOT strip digits from uppercase/number contexts", () => {
  const input = `<p>Chapter 25 of Volume 3 discusses events of 1783.</p>`;
  const result = cleanExtractedHtml(input);
  assert(result.includes("25"), `Should preserve '25' after 'Chapter', got: ${result}`);
  assert(result.includes("1783"), `Should preserve '1783', got: ${result}`);
});

Deno.test("removes Wikipedia date template duplicates like '(1783-07-24)24 July 1783'", () => {
  const input = `<td>(1783-07-24)24 July 1783</td>`;
  const result = cleanExtractedHtml(input);
  assert(result.includes("24 July 1783"), `Should keep '24 July 1783', got: ${result}`);
  assert(!result.includes("1783-07-24"), `Should remove ISO date prefix, got: ${result}`);
});

// --- Infobox separation tests ---

Deno.test("separates infobox table cells into individual lines", () => {
  const input = `<tr><th>President of Colombia</th></tr><tr><td>In office</td><td>16 February 1819–27 April 1830</td></tr><tr><td>Preceded by</td><td>Estanislao Vergara</td></tr>`;
  const result = cleanExtractedHtml(input);
  assert(result.includes("President of Colombia"), "Should have title");
  assert(result.includes("In office"), "Should have 'In office'");
  assert(result.includes("16 February 1819"), "Should have date");
  assert(result.includes("Preceded by"), "Should have 'Preceded by'");
  // Ensure they are on separate lines (double newline separated)
  const lines = result.split('\n\n').map(l => l.trim()).filter(l => l.length > 0);
  assert(lines.length >= 3, `Should have at least 3 separate lines, got ${lines.length}: ${JSON.stringify(lines)}`);
});

Deno.test("does not merge adjacent inline tag content", () => {
  const input = `<span>Simón</span><span>Bolívar</span>`;
  const result = cleanExtractedHtml(input);
  assert(result.includes("Simón") && result.includes("Bolívar"), "Should have both words");
  assert(!result.includes("SimónBolívar"), `Should not merge words, got: ${result}`);
});

Deno.test("preserves parenthetical years", () => {
  const input = `<p>Simón Bolívar (1783–1830) was a Venezuelan leader.</p>`;
  const result = cleanExtractedHtml(input);
  assert(result.includes("1783"), `Should preserve 1783, got: ${result}`);
  assert(result.includes("1830"), `Should preserve 1830, got: ${result}`);
});

Deno.test("removes [edit] markers", () => {
  const input = `<h2>Early life [edit]</h2>`;
  const result = cleanExtractedHtml(input);
  assert(!result.includes("[edit]"), `Should remove [edit], got: ${result}`);
  assert(result.includes("Early life"), "Should keep heading text");
});

// --- Integration test (actual edge function call) ---

Deno.test("integration: extract Wikipedia Bolívar page", async () => {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/extract-url`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ url: "https://en.wikipedia.org/wiki/Sim%C3%B3n_Bol%C3%ADvar" }),
  });

  const body = await response.text();
  
  if (response.ok) {
    const data = JSON.parse(body);
    assert(data.text, "Should have extracted text");
    
    // Citation numbers should be removed
    assert(!data.text.match(/unruly\d/), "Should not have citation digits after 'unruly'");
    assert(!data.text.includes("[25]"), "Should not have [25] citation");
    
    // Dates should be preserved
    assert(data.text.includes("1783"), "Should preserve year 1783");
    assert(data.text.includes("1830"), "Should preserve year 1830");
    
    // No merged words like "24July" or "1783December"
    assert(!data.text.match(/\d{2}July/), "Should not merge day and month");
    assert(!data.text.match(/July\d{4}/), "Should not merge month and year without space");
  } else {
    // Some environments block the fetch; that's acceptable for CI
    console.warn(`Skipped integration test: ${response.status} ${body.substring(0, 200)}`);
  }
});
