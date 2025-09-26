// Personal history normalization utilities
export interface PersonalRange {
  min: number;
  max: number;
  sampleCount: number;
}

export function updatePersonalRange(
  currentRange: PersonalRange | null,
  newValue: number,
  maxSamples: number = 3
): PersonalRange {
  if (!currentRange) {
    return {
      min: newValue,
      max: newValue,
      sampleCount: 1
    };
  }
  
  if (currentRange.sampleCount < maxSamples) {
    return {
      min: Math.min(currentRange.min, newValue),
      max: Math.max(currentRange.max, newValue),
      sampleCount: currentRange.sampleCount + 1
    };
  }
  
  // After maxSamples, use established range
  return currentRange;
}

export function normalizeByPersonalRange(
  value: number,
  range: PersonalRange | null
): number {
  if (!range || range.min === range.max) {
    return 0.5; // Default middle value if no range established
  }
  
  return Math.max(0, Math.min(1, (value - range.min) / (range.max - range.min)));
}

export function getPersonalRangeFromCaptures(captures: Array<{ [key: string]: number }>): PersonalRange | null {
  if (captures.length === 0) return null;
  
  const values = captures.map(c => c.glow_raw).filter(v => v !== null && v !== undefined);
  if (values.length === 0) return null;
  
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    sampleCount: values.length
  };
}


