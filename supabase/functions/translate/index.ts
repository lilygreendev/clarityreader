import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_TEXT_LENGTH = 50000;
const VALID_LANG_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { text, targetLang, sourceLang = 'en' } = body;

    // Input validation
    if (!text || typeof text !== 'string') {
      return new Response(JSON.stringify({ error: 'Text parameter is required and must be a string' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return new Response(JSON.stringify({ error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!targetLang || typeof targetLang !== 'string' || !VALID_LANG_PATTERN.test(targetLang)) {
      return new Response(JSON.stringify({ error: 'Invalid target language code' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (typeof sourceLang !== 'string' || !VALID_LANG_PATTERN.test(sourceLang)) {
      return new Response(JSON.stringify({ error: 'Invalid source language code' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    console.log(`Translating from ${sourceLang} to ${targetLang}: ${text.substring(0, 50)}...`);

    // Use Google Translate API (free tier via unofficial endpoint)
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      console.error('Translation API error:', response.status);
      throw new Error('Translation service unavailable');
    }

    const data = await response.json();
    
    // Extract translated text from Google's response format
    let translatedText = '';
    if (data && data[0]) {
      for (const segment of data[0]) {
        if (segment[0]) {
          translatedText += segment[0];
        }
      }
    }

    if (!translatedText) {
      throw new Error('Could not parse translation response');
    }

    console.log(`Translation successful: ${translatedText.substring(0, 50)}...`);

    return new Response(JSON.stringify({ result: translatedText }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in translate function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});