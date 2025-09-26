import { NextResponse } from 'next/server';
import { sb } from '@/lib/supabase';
import { calculateEMA, capDailyChange, getProgressStatement } from '@/utils/ema';
import { updatePersonalRange, normalizeByPersonalRange, getPersonalRangeFromCaptures } from '@/utils/normalization';

export async function POST(req: Request){
  try {
    // body expected: { metrics, fileName, blobBase64 }
    const { metrics, fileName, blobBase64 } = await req.json();
    const {
      brightness, color_cast, sharpness, pose_yaw, pose_pitch,
      under_eye, smoothness, redness, evenness, jawline,
      glow_raw, confidence
    } = metrics || {};

    // Ensure user (via RLS). We rely on Supabase cookies/session on the client.
    const { data: { user }, error: userErr } = await sb.auth.getUser();
    if (userErr || !user) return NextResponse.json({ ok:false, error:'Not authenticated' }, { status:401 });

    // Post-capture validation: recheck gates to ensure consistency
    const postCaptureConfidence = await validatePostCapture(brightness, color_cast, sharpness, pose_yaw, pose_pitch);
    const finalConfidence = postCaptureConfidence === 'high' ? confidence : 'low';

    // Get user's capture history for EMA calculation
    const { data: recentCaptures } = await sb
      .from('captures')
      .select('glow_raw, glow_ema, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);

    // Calculate EMA
    const previousEMA = recentCaptures?.[0]?.glow_ema || null;
    const rawEMA = calculateEMA(glow_raw, previousEMA);
    const cappedEMA = capDailyChange(rawEMA, previousEMA, 12);

    // Get personal range for normalization
    const personalRange = getPersonalRangeFromCaptures(recentCaptures || []);
    const normalizedGlow = normalizeByPersonalRange(glow_raw, personalRange);

    // Upload image to storage (selfies bucket)
    const path = `user_${user.id}/${fileName}`;
    const bytes = Buffer.from(blobBase64, 'base64');
    const up = await sb.storage.from('selfies').upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    if (up.error) return NextResponse.json({ ok:false, error: up.error.message }, { status: 400 });

    const image_path = path;
    
    // Insert row with EMA
    const ins = await sb.from('captures').insert({
      user_id: user.id,
      image_path,
      brightness,
      color_cast,
      sharpness,
      pose_yaw,
      pose_pitch,
      under_eye,
      smoothness,
      redness,
      evenness,
      jawline,
      glow_raw,
      glow_ema: finalConfidence === 'high' ? cappedEMA : previousEMA, // Only update EMA if high confidence
      confidence: finalConfidence
    }).select('id');

    if (ins.error) return NextResponse.json({ ok:false, error:ins.error.message }, { status:400 });

    // Get progress statement
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const { data: weekAgoCapture } = await sb
      .from('captures')
      .select('glow_ema')
      .eq('user_id', user.id)
      .lt('created_at', weekAgo.toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    const progressStatement = getProgressStatement(
      finalConfidence === 'high' ? cappedEMA : (previousEMA || glow_raw),
      weekAgoCapture?.glow_ema || null,
      finalConfidence
    );

    return NextResponse.json({ 
      ok: true, 
      id: ins.data?.[0]?.id, 
      image_path,
      glow_ema: finalConfidence === 'high' ? cappedEMA : previousEMA,
      progress_statement: progressStatement,
      confidence: finalConfidence
    });
  } catch (e:any) {
    return NextResponse.json({ ok:false, error: e?.message ?? 'Unknown error' }, { status:500 });
  }
}

async function validatePostCapture(
  brightness: number,
  color_cast: number,
  sharpness: number,
  pose_yaw: number,
  pose_pitch: number
): Promise<'high' | 'low'> {
  // Recheck gates post-capture
  const brightOk = brightness >= 65 && brightness <= 185;
  const colorOk = color_cast < 1.25;
  const sharpOk = sharpness > 140;
  const poseOk = Math.abs(pose_yaw) < 10 && Math.abs(pose_pitch) < 10;

  return (brightOk && colorOk && sharpOk && poseOk) ? 'high' : 'low';
}
