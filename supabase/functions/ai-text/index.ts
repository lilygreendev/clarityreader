import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { text, action } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY is not configured');
    }

    let systemPrompt = '';
    let userPrompt = '';

    if (action === 'define') {
      systemPrompt = `You are a helpful dictionary assistant. Provide clear, simple definitions suitable for ESL learners and people with dyslexia. 

IMPORTANT: If the user has misspelled the word, identify the correct spelling and use that in your response.

Format your response as:
**Word/Phrase**: [the correctly spelled term]
**Definition**: [simple, clear definition]
**Example**: [a simple example sentence]

Keep explanations short and use everyday language.`;
      userPrompt = `Define this word or phrase (correct spelling if misspelled): "${text}"`;
    } else if (action === 'simplify') {
      systemPrompt = `You are an expert at simplifying text for people with dyslexia, ESL learners, and elderly readers. Your task is to:
1. Use shorter, simpler words
2. Break long sentences into shorter ones
3. Keep the same meaning and tone
4. Remove jargon and complex phrases
5. Make it easier to read

Return ONLY the simplified text, nothing else.`;
      userPrompt = `Simplify this text while keeping the same meaning: "${text}"`;
    } else {
      throw new Error('Invalid action. Use "define" or "simplify".');
    }

    console.log(`Processing ${action} request for text: ${text.substring(0, 50)}...`);

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: 'Usage limit reached. Please add credits.' }), {
          status: 402,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const errorText = await response.text();
      console.error('AI gateway error:', response.status, errorText);
      throw new Error('AI service error');
    }

    const data = await response.json();
    const result = data.choices?.[0]?.message?.content || '';

    console.log(`Successfully processed ${action} request`);

    return new Response(JSON.stringify({ result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in ai-text function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
