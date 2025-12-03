import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Elements to remove entirely (navigation, ads, sidebars, etc.)
const REMOVE_PATTERNS = [
  /<header[^>]*>[\s\S]*?<\/header>/gi,
  /<footer[^>]*>[\s\S]*?<\/footer>/gi,
  /<nav[^>]*>[\s\S]*?<\/nav>/gi,
  /<aside[^>]*>[\s\S]*?<\/aside>/gi,
  /<form[^>]*>[\s\S]*?<\/form>/gi,
  /<iframe[^>]*>[\s\S]*?<\/iframe>/gi,
  /<button[^>]*>[\s\S]*?<\/button>/gi,
  /<script[^>]*>[\s\S]*?<\/script>/gi,
  /<style[^>]*>[\s\S]*?<\/style>/gi,
  /<noscript[^>]*>[\s\S]*?<\/noscript>/gi,
  /<svg[^>]*>[\s\S]*?<\/svg>/gi,
  /<figure[^>]*class="[^"]*(?:ad|advertisement|promo|sidebar|related|social|share|comment)[^"]*"[^>]*>[\s\S]*?<\/figure>/gi,
  /<div[^>]*class="[^"]*(?:ad|advertisement|promo|sidebar|related|social|share|comment|newsletter|subscribe|popup|modal|cookie|banner|menu|nav|footer|header)[^"]*"[^>]*>[\s\S]*?<\/div>/gi,
  /<section[^>]*class="[^"]*(?:ad|advertisement|promo|sidebar|related|social|share|comment|newsletter|subscribe)[^"]*"[^>]*>[\s\S]*?<\/section>/gi,
];

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { url } = await req.json();
    
    if (!url) {
      return new Response(
        JSON.stringify({ error: 'URL is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Fetching URL:', url);

    // Parse the URL to get the hostname for Referer header
    const urlObj = new URL(url);
    const origin = urlObj.origin;

    // Fetch the webpage with comprehensive browser-like headers
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        'Referer': origin,
        'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
      },
    });

    if (!response.ok) {
      // Provide more helpful error message for blocked sites
      if (response.status === 403) {
        throw new Error(`This website (${urlObj.hostname}) blocks automated access. Try copying and pasting the text directly.`);
      }
      throw new Error(`Failed to fetch URL: ${response.status}`);
    }

    const html = await response.text();
    
    // Extract title first
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s*[-|–—]\s*.*$/, '').trim() : '';
    
    // Start with full HTML
    let content = html;
    
    // Remove unwanted elements
    for (const pattern of REMOVE_PATTERNS) {
      content = content.replace(pattern, '');
    }
    
    // Try to extract the main article content using priority order
    let mainContent = '';
    
    // Priority 1: Look for article tag with content
    const articleMatch = content.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch && articleMatch[1].length > 500) {
      mainContent = articleMatch[1];
    }
    
    // Priority 2: Look for specific content containers
    if (!mainContent) {
      const contentPatterns = [
        /<div[^>]*class="[^"]*(?:article-body|article-content|story-body|post-content|entry-content|content-body|main-content)[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
        /<div[^>]*id="[^"]*(?:article-body|article-content|story-body|post-content|entry-content|content-body|main-content)[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
        /<section[^>]*class="[^"]*(?:article|content|story|post)[^"]*"[^>]*>([\s\S]*?)<\/section>/i,
      ];
      
      for (const pattern of contentPatterns) {
        const match = content.match(pattern);
        if (match && match[1].length > 500) {
          mainContent = match[1];
          break;
        }
      }
    }
    
    // Priority 3: Look for main tag
    if (!mainContent) {
      const mainMatch = content.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
      if (mainMatch && mainMatch[1].length > 300) {
        mainContent = mainMatch[1];
      }
    }
    
    // Priority 4: Extract all paragraphs from body
    if (!mainContent) {
      const bodyMatch = content.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      if (bodyMatch) {
        mainContent = bodyMatch[1];
      } else {
        mainContent = content;
      }
    }
    
    // Clean the content and convert to text
    let text = mainContent
      // Keep paragraphs as separate blocks
      .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n$1\n\n')
      .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n$1\n\n')
      .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n$1\n\n')
      .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n\n$1\n\n')
      .replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, '\n\n$1\n\n')
      .replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, '\n\n$1\n\n')
      .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n• $1')
      .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n\n"$1"\n\n')
      // Remove all remaining HTML tags
      .replace(/<[^>]+>/g, '')
      // Decode HTML entities
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'")
      .replace(/&rdquo;/g, '"')
      .replace(/&ldquo;/g, '"')
      .replace(/&mdash;/g, '—')
      .replace(/&ndash;/g, '–')
      .replace(/&hellip;/g, '...')
      .replace(/&#\d+;/g, '')
      // Clean up whitespace
      .replace(/\n\s*\n\s*\n+/g, '\n\n')
      .replace(/[ \t]+/g, ' ')
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n\n')
      .trim();
    
    // Filter out very short lines that are likely navigation/UI text
    const lines = text.split('\n\n');
    const filteredLines = lines.filter(line => {
      const trimmed = line.trim();
      // Keep lines that are reasonably long or are bullet points
      return trimmed.length > 30 || trimmed.startsWith('•');
    });
    text = filteredLines.join('\n\n');
    
    // Add title if found and not already present
    if (title && !text.toLowerCase().startsWith(title.toLowerCase().substring(0, 20))) {
      text = title + '\n\n' + text;
    }
    
    // Limit length
    if (text.length > 50000) {
      text = text.substring(0, 50000) + '\n\n[Content truncated...]';
    }

    console.log('Extracted text length:', text.length);

    return new Response(
      JSON.stringify({ text, title }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('URL extraction error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to extract content';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
