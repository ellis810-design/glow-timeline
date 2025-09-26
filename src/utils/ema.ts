// EMA (Exponential Moving Average) utilities for glow score smoothing
export const EMA_ALPHA = 0.35; // Smoothing factor for day-to-day noise reduction

export interface EMAData {
  glow_ema: number;
  last_updated: string;
  sample_count: number;
}

export function calculateEMA(
  currentValue: number, 
  previousEMA: number | null, 
  alpha: number = EMA_ALPHA
): number {
  if (previousEMA === null) {
    return currentValue; // First sample
  }
  return alpha * currentValue + (1 - alpha) * previousEMA;
}

export function capDailyChange(
  newEMA: number, 
  previousEMA: number | null, 
  maxChange: number = 12
): number {
  if (previousEMA === null) {
    return newEMA; // First sample, no cap needed
  }
  
  const change = newEMA - previousEMA;
  const cappedChange = Math.max(-maxChange, Math.min(maxChange, change));
  return previousEMA + cappedChange;
}

export function getProgressStatement(
  currentEMA: number,
  weekAgoEMA: number | null,
  confidence: 'high' | 'low'
): string {
  if (confidence === 'low') {
    return "Score not updated due to inconsistent lighting/pose.";
  }
  
  if (weekAgoEMA === null) {
    return "Building your baseline...";
  }
  
  const change = currentEMA - weekAgoEMA;
  const roundedChange = Math.round(change);
  
  if (roundedChange >= 8) {
    return `Glow +${roundedChange} since last week! 🎉`;
  } else if (roundedChange <= -3) {
    return `Glow steady (${roundedChange}). Conditions changed—try brighter front light.`;
  } else {
    return `Glow steady (${roundedChange >= 0 ? '+' : ''}${roundedChange}).`;
  }
}


