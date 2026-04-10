import { createClient } from 'npm:@supabase/supabase-js@^2';
import { Liveblocks } from 'npm:@liveblocks/node@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) {
    return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  }

  const { data: { user }, error } = await supabase.auth.getUser(jwt);
  if (error || !user) {
    return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  }

  const name = user.user_metadata?.full_name
    || user.email?.split('@')[0]
    || 'Anonymous';
  const avatar = user.user_metadata?.avatar_url || '';

  // Read role from presentation_users; default to 'viewer' if not found
  const { data: pu } = await supabase
    .from('presentation_users')
    .select('role')
    .eq('id', user.id)
    .single();
  const role: string = pu?.role ?? 'viewer';

  // Init inside handler — isolates from module-level cold start failures
  const liveblocks = new Liveblocks({
    secret: Deno.env.get('LIVEBLOCKS_SECRET')!,
  });

  const { body } = await liveblocks.identifyUser(
    { userId: user.id },
    { userInfo: { name, avatar, role } }
  );

  return new Response(body, {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
