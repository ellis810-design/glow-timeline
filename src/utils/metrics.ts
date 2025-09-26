import type { Gates } from '@/types';

// --- helpers ---------------------------------------------------------------
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const inRange = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

// Very light stubs; fill with real MediaPipe image math when ready.
// TODO: Integrate FaceMesh for precise landmark detection and region sampling
export function estimateLighting(video: HTMLVideoElement): { Ymean: number; colorCast: number } {
  // Quick n dirty: sample a tiny canvas from center frame
  const w = 160, h = 90;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.drawImage(video, (video.videoWidth - w)/2, (video.videoHeight - h)/2, w, h, 0, 0, w, h);
  const { data } = g.getImageData(0, 0, w, h);
  let R=0,G=0,B=0, n=w*h;
  for (let i=0;i<data.length;i+=4){R+=data[i];G+=data[i+1];B+=data[i+2];}
  R/=n; G/=n; B/=n;
  // luminance (approx Y from Rec.601)
  const Ymean = 0.299*R + 0.587*G + 0.114*B;
  const maxC = Math.max(R,G,B); const minC = Math.min(R,G,B);
  const colorCast = maxC / Math.max(1, minC);
  return { Ymean, colorCast };
}

export function laplacianVarianceOf(video: HTMLVideoElement): number {
  // placeholder; returns medium sharpness while you wire real Laplacian
  return 150; // treat as "good" default
}

export function gatesFrom(video: HTMLVideoElement, pose: {yaw:number;pitch:number} | null): Gates {
  const { Ymean, colorCast } = estimateLighting(video);
  const sharp = laplacianVarianceOf(video);
  const yaw = pose?.yaw ?? 0;
  const pitch = pose?.pitch ?? 0;

  const brightOk = inRange(Ymean, 65, 185);
  const colorOk = colorCast < 1.25;
  const sharpOk = sharp > 140;
  // More forgiving pose requirements - adjust for your setup
  const poseOk = Math.abs(yaw) < 25 && Math.abs(pitch) < 30;

  const ok = brightOk && colorOk && sharpOk && poseOk;
  const reason = ok ? 'ok' : !poseOk ? 'pose' : !brightOk ? 'brightness' : !colorOk ? 'color' : 'sharpness';

  return { ok, reason, brightness: Ymean, colorCast, sharpness: sharp, yaw, pitch };
}

export type Metrics = {
  brightness: number;
  color_cast: number;
  sharpness: number;
  pose_yaw: number;
  pose_pitch: number;
  under_eye: number; // 0..1 (1 better)
  smoothness: number; // 0..1 (1 better)
  redness: number;    // 0..1 (1 worse)
  evenness: number;   // 0..1 (1 better)
  jawline: number;    // 0..1 (1 better)
  glow_raw: number;   // 0..100
  confidence: 'high' | 'low';
}

export function computeMetricsStub(g: Gates, faceLandmarks?: any[]): Metrics {
  // Session normalization: normalize by capture conditions
  const brightnessNorm = clamp((g.brightness - 65) / (185 - 65), 0, 1); // 0-1 range
  const colorNorm = clamp(1 - (g.colorCast - 1) / 0.25, 0, 1); // 1.0 = perfect, 1.25 = bad
  
  // Enhanced metrics calculation with FaceMesh landmarks if available
  let under_eye, smoothness, redness, evenness, jawline;
  
  if (faceLandmarks && faceLandmarks.length >= 468) {
    // Use FaceMesh landmarks for more accurate region analysis
    under_eye = analyzeUnderEyeRegion(faceLandmarks, g.brightness);
    smoothness = analyzeSmoothness(faceLandmarks, g.sharpness);
    redness = analyzeRedness(faceLandmarks, g.colorCast);
    evenness = analyzeEvenness(faceLandmarks, g.brightness);
    jawline = analyzeJawline(faceLandmarks, g.yaw, g.pitch);
  } else {
    // Fallback to gate-based estimation
    under_eye = clamp(1 - (185 - g.brightness)/185, 0, 1);
    smoothness = clamp(g.sharpness/220, 0, 1);
    redness = clamp((g.colorCast-1)/0.3, 0, 1);
    evenness = clamp(1 - redness*0.6, 0, 1);
    jawline = clamp(1 - (Math.abs(g.yaw)+Math.abs(g.pitch))/20, 0, 1);
  }

  // Apply session normalization to reduce lighting variance impact
  const under_eye_norm = under_eye * brightnessNorm;
  const smoothness_norm = smoothness * brightnessNorm;
  const redness_norm = redness * colorNorm;
  const evenness_norm = evenness * brightnessNorm;
  const jawline_norm = jawline * brightnessNorm;

  // Composite Glow score with proper weighting
  const glow = 100 * (
    0.28 * smoothness_norm +      // 28% - skin smoothness
    0.20 * evenness_norm +        // 20% - skin evenness  
    0.18 * jawline_norm +         // 18% - jawline definition
    0.18 * (1 - under_eye_norm) + // 18% - under-eye darkness (inverted)
    0.16 * (1 - redness_norm)     // 16% - redness (inverted)
  );

  return {
    brightness: g.brightness,
    color_cast: g.colorCast,
    sharpness: g.sharpness,
    pose_yaw: g.yaw,
    pose_pitch: g.pitch,
    under_eye: under_eye_norm,
    smoothness: smoothness_norm,
    redness: redness_norm,
    evenness: evenness_norm,
    jawline: jawline_norm,
    glow_raw: Math.round(glow),
    confidence: g.ok ? 'high' : 'low'
  };
}

// FaceMesh-based region analysis functions
function analyzeUnderEyeRegion(landmarks: any[], brightness: number): number {
  // Analyze under-eye regions (landmarks 243-250 for left, 463-470 for right)
  const leftUnderEye = landmarks.slice(243, 250);
  const rightUnderEye = landmarks.slice(463, 470);
  
  // Calculate average Y position (darkness indicator)
  const leftAvgY = leftUnderEye.reduce((sum, lm) => sum + lm.y, 0) / leftUnderEye.length;
  const rightAvgY = rightUnderEye.reduce((sum, lm) => sum + lm.y, 0) / rightUnderEye.length;
  const avgY = (leftAvgY + rightAvgY) / 2;
  
  // Normalize based on brightness and position
  const darkness = clamp(avgY * (1 - brightness/255), 0, 1);
  return 1 - darkness; // Invert so higher = better
}

function analyzeSmoothness(landmarks: any[], sharpness: number): number {
  // Analyze cheek regions for smoothness
  const leftCheek = landmarks.slice(116, 125);
  const rightCheek = landmarks.slice(345, 354);
  
  // Calculate variation in landmark positions as smoothness indicator
  const leftVariation = calculateVariation(leftCheek);
  const rightVariation = calculateVariation(rightCheek);
  const avgVariation = (leftVariation + rightVariation) / 2;
  
  // Combine with sharpness metric
  const smoothness = clamp((sharpness/220) * (1 - avgVariation), 0, 1);
  return smoothness;
}

function analyzeRedness(landmarks: any[], colorCast: number): number {
  // Analyze cheek regions for redness
  const leftCheek = landmarks.slice(116, 125);
  const rightCheek = landmarks.slice(345, 354);
  
  // Use color cast as primary indicator, enhanced by landmark analysis
  const baseRedness = clamp((colorCast-1)/0.3, 0, 1);
  
  // Add landmark-based variation (more variation might indicate unevenness)
  const leftVariation = calculateVariation(leftCheek);
  const rightVariation = calculateVariation(rightCheek);
  const variationFactor = clamp((leftVariation + rightVariation) / 2, 0, 0.3);
  
  return clamp(baseRedness + variationFactor, 0, 1);
}

function analyzeEvenness(landmarks: any[], brightness: number): number {
  // Analyze overall face symmetry and evenness
  const leftFace = landmarks.slice(33, 42); // Left eye region
  const rightFace = landmarks.slice(362, 371); // Right eye region
  
  // Calculate symmetry between left and right sides
  const symmetry = calculateSymmetry(leftFace, rightFace);
  
  // Factor in brightness consistency
  const brightnessFactor = clamp(brightness/185, 0, 1);
  
  return clamp(symmetry * brightnessFactor, 0, 1);
}

function analyzeJawline(landmarks: any[], yaw: number, pitch: number): number {
  // Analyze jawline definition using landmarks 172-180
  const jawline = landmarks.slice(172, 180);
  
  // Calculate jawline definition based on landmark curvature
  const definition = calculateCurvature(jawline);
  
  // Factor in pose angles
  const poseFactor = clamp(1 - (Math.abs(yaw) + Math.abs(pitch))/20, 0, 1);
  
  return clamp(definition * poseFactor, 0, 1);
}

// Utility functions for landmark analysis
function calculateVariation(landmarks: any[]): number {
  if (landmarks.length < 2) return 0;
  
  const avgX = landmarks.reduce((sum, lm) => sum + lm.x, 0) / landmarks.length;
  const avgY = landmarks.reduce((sum, lm) => sum + lm.y, 0) / landmarks.length;
  
  const variance = landmarks.reduce((sum, lm) => {
    const dx = lm.x - avgX;
    const dy = lm.y - avgY;
    return sum + (dx * dx + dy * dy);
  }, 0) / landmarks.length;
  
  return Math.sqrt(variance);
}

function calculateSymmetry(leftLandmarks: any[], rightLandmarks: any[]): number {
  if (leftLandmarks.length !== rightLandmarks.length) return 0.5;
  
  let totalDiff = 0;
  for (let i = 0; i < leftLandmarks.length; i++) {
    const dx = Math.abs(leftLandmarks[i].x - (1 - rightLandmarks[i].x)); // Mirror right side
    const dy = Math.abs(leftLandmarks[i].y - rightLandmarks[i].y);
    totalDiff += dx + dy;
  }
  
  const avgDiff = totalDiff / leftLandmarks.length;
  return clamp(1 - avgDiff * 2, 0, 1); // Convert difference to similarity
}

function calculateCurvature(landmarks: any[]): number {
  if (landmarks.length < 3) return 0.5;
  
  // Calculate how well-defined the curve is
  let curvature = 0;
  for (let i = 1; i < landmarks.length - 1; i++) {
    const prev = landmarks[i - 1];
    const curr = landmarks[i];
    const next = landmarks[i + 1];
    
    // Simple curvature estimation
    const angle1 = Math.atan2(curr.y - prev.y, curr.x - prev.x);
    const angle2 = Math.atan2(next.y - curr.y, next.x - curr.x);
    const angleDiff = Math.abs(angle1 - angle2);
    
    curvature += angleDiff;
  }
  
  const avgCurvature = curvature / (landmarks.length - 2);
  return clamp(avgCurvature / Math.PI, 0, 1);
}
