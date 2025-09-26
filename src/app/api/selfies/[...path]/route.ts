import { NextResponse } from 'next/server';
import { sb } from '@/lib/supabase';

// Simple passthrough to get a signed URL for a stored image (dev helper)
export async function GET(_: Request, { params }: { params: { path: string[] } }){
  const path = params.path.join('/');
  const { data, error } = await sb.storage.from('selfies').createSignedUrl(path, 60 * 5);
  if (error || !data?.signedUrl) return NextResponse.json({ ok:false, error: error?.message ?? 'no url' }, { status:404 });
  return NextResponse.redirect(data.signedUrl);
}


