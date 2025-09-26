import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    envLoaded: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    hasUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    hasAnonKey: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    hasServiceKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    urlValue: process.env.NEXT_PUBLIC_SUPABASE_URL ? 'present' : 'missing',
  });
}








