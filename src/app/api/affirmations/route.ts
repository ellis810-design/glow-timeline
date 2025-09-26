import { NextResponse } from 'next/server';
import { sb } from '@/lib/supabase';

export async function GET() {
  try {
    const { data, error } = await sb
      .from('affirmations')
      .select('*')
      .order('id');

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, affirmations: data });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? 'Unknown error' }, { status: 500 });
  }
}


