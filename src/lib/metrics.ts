// src/lib/metrics.ts
export type GlowMetrics = {
  brightness: number;     // 0..1
  confidence: "low" | "high";
};

export function computeGlowMetricsFromImageData(data: Uint8ClampedArray): GlowMetrics {
  // data = RGBA bytes from a canvas (client computed), but we keep a fallback
  let brightness = 0.5; // default
  if (data && data.length >= 4) {
    let sum = 0;
    // sample every 16th pixel channel for speed
    for (let i = 0; i < data.length; i += 16 * 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      sum += (0.2126 * r + 0.7152 * g + 0.0722 * b); // perceived luminance
    }
    const avg = sum / Math.ceil(data.length / (16 * 4));
    brightness = Math.max(0, Math.min(1, avg / 255));
  }
  const confidence: GlowMetrics["confidence"] = brightness > 0.35 ? "high" : "low";
  return { brightness, confidence };
}





