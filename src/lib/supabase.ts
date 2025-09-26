import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anon) {
  throw new Error('supabaseUrl is required. Check .env.local (UTF-8) and restart dev server.');
}

export const sb = createClient(url, anon);

// Upload a Blob to the selfies bucket and return the storage path
export async function uploadSelfie(userId: string, blob: Blob) {
  const key = `user_${userId}/${Date.now()}.jpg`;
  const { error } = await sb.storage.from('selfies').upload(key, blob, {
    cacheControl: '3600',
    contentType: 'image/jpeg',
    upsert: false
  });
  if (error) throw error;
  return key; // store this in captures.image_path
}

// Insert a capture row (metrics + path)
export async function insertCapture(row: {
  user_id: string;
  image_path: string;
  brightness: number;
  color_cast: number;
  sharpness: number;
  pose_yaw: number;
  pose_pitch: number;
  under_eye: number;
  smoothness: number;
  redness: number;
  evenness: number;
  jawline: number;
  glow_raw: number;
  glow_ema: number;
  confidence: 'high' | 'low';
}) {
  const { error } = await sb.from('captures').insert(row);
  if (error) throw error;
}

export function sbAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!key) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key);
}
