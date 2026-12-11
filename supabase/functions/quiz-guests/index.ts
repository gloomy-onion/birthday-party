import { createClient } from 'npm:@supabase/supabase-js@2';

const allowedOrigins = new Set([
  'https://gloomy-onion.github.io',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]);

Deno.serve(async request => {
  const origin = request.headers.get('origin') ?? '';
  if (origin && !allowedOrigins.has(origin)) return new Response('Forbidden', { status: 403 });
  const corsHeaders = {
    'Access-Control-Allow-Origin': origin || 'https://gloomy-onion.github.io',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });

  const expectedKey = Deno.env.get('QUIZ_HOST_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!expectedKey || expectedKey.length < 24 || !serviceKey) return Response.json({ error: 'Function is not configured.' }, { status: 503, headers: corsHeaders });

  try {
    const body = await request.json();
    const suppliedKey = typeof body?.hostKey === 'string' ? body.hostKey : '';
    if (!sameSecret(suppliedKey, expectedKey)) return Response.json({ error: 'Unauthorized.' }, { status: 401, headers: corsHeaders });

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from('guests').select('name, question_ids, answers').eq('completed', true);
    if (error) return Response.json({ error: 'Could not load quiz data.' }, { status: 500, headers: corsHeaders });

    const guests = (data ?? []).filter(guest => guest.name && guest.answers && Object.values(guest.answers).some(answer => typeof answer === 'string' && answer.trim()));
    return Response.json({ guests }, { headers: { ...corsHeaders, 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400, headers: corsHeaders });
  }
});

function sameSecret(supplied: string, expected: string) {
  const encoder = new TextEncoder();
  const left = encoder.encode(supplied);
  const right = encoder.encode(expected);
  let difference = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) difference |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return difference === 0;
}
