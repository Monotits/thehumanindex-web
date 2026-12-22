/**
 * GET /api/cron/history/structural — structural index for every World Bank
 * economy without the full composite. Resumable: returns done=false when the
 * time budget ran out; call it again to continue (the cron fires daily on the
 * 3rd–8th of each month and is a no-op once done).
 * `?force=1` reloads every series. Auth: Bearer CRON_SECRET. Needs migration 037.
 */

import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { IndicatorRegistryRow } from '@/lib/indicators/types';
import { refreshStructural } from '@/lib/history/structuralPipeline';
import { STRUCTURAL_ONLY } from '@/lib/history/universe';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: 'Missing env vars' }, { status: 500 });
  const sb = createClient(url, key);
  const started = Date.now();

  try {
    const iRes = await sb.from('indicators').select('*').eq('active', true);
    if (iRes.error) throw new Error(`indicators: ${iRes.error.message}`);
    const result = await refreshStructural(sb, (iRes.data ?? []) as IndicatorRegistryRow[], STRUCTURAL_ONLY, {
      force: new URL(request.url).searchParams.get('force') === '1',
    });
    if (result.scored) {
      revalidatePath('/country/[code]', 'page');
      revalidatePath('/countries');
      revalidatePath('/countries/structural');
      revalidatePath('/countries/structural/[region]', 'page');
      revalidatePath('/sitemap.xml');
    }
    return NextResponse.json({ ok: true, duration_ms: Date.now() - started, ...result, next: result.done ? null : 'call again to continue' });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
