'use client';
import React from 'react';
import type { CaptureRow } from '@/types';

interface TimelineInsightsProps {
  captures: CaptureRow[];
}

interface Insight {
  type: 'positive' | 'negative' | 'neutral';
  title: string;
  description: string;
  icon: string;
}

export default function TimelineInsights({ captures }: TimelineInsightsProps) {
  function generateInsights(): Insight[] {
    const insights: Insight[] = [];
    
    if (captures.length === 0) return insights;

    // Filter captures with valid glow data
    const validCaptures = captures.filter(c => c.glow_raw !== null && c.glow_ema !== null);
    if (validCaptures.length < 2) return insights;

    // Sort by date
    const sortedCaptures = validCaptures.sort((a, b) => 
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    const latest = sortedCaptures[sortedCaptures.length - 1];
    const first = sortedCaptures[0];
    const trend = latest.glow_ema! - first.glow_ema!;

    // Trend insights
    if (trend >= 5) {
      insights.push({
        type: 'positive',
        title: 'Great Progress!',
        description: `Your glow has improved by ${Math.round(trend)} points since you started tracking.`,
        icon: '📈'
      });
    } else if (trend <= -3) {
      insights.push({
        type: 'negative',
        title: 'Room for Improvement',
        description: `Your glow has decreased by ${Math.round(Math.abs(trend))} points. Consider better lighting conditions.`,
        icon: '📉'
      });
    }

    // Consistency insights
    const highConfidenceCount = validCaptures.filter(c => c.confidence === 'high').length;
    const consistencyRatio = highConfidenceCount / validCaptures.length;

    if (consistencyRatio >= 0.8) {
      insights.push({
        type: 'positive',
        title: 'Excellent Consistency',
        description: `${Math.round(consistencyRatio * 100)}% of your captures have high confidence scores.`,
        icon: '🎯'
      });
    } else if (consistencyRatio < 0.5) {
      insights.push({
        type: 'negative',
        title: 'Inconsistent Conditions',
        description: 'Try to capture in more consistent lighting and pose conditions.',
        icon: '⚠️'
      });
    }

    // Frequency insights
    const daysSinceStart = Math.ceil(
      (new Date(latest.created_at).getTime() - new Date(first.created_at).getTime()) / (1000 * 60 * 60 * 24)
    );
    const capturesPerWeek = (validCaptures.length / daysSinceStart) * 7;

    if (capturesPerWeek >= 3) {
      insights.push({
        type: 'positive',
        title: 'Great Tracking Frequency',
        description: `You're capturing ${capturesPerWeek.toFixed(1)} times per week on average.`,
        icon: '📅'
      });
    } else if (capturesPerWeek < 1) {
      insights.push({
        type: 'neutral',
        title: 'Increase Tracking',
        description: 'Consider capturing more frequently to better track your progress.',
        icon: '📊'
      });
    }

    // Recent performance
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    const recentCaptures = validCaptures.filter(c => 
      new Date(c.created_at) >= lastWeek
    );

    if (recentCaptures.length > 0) {
      const recentAvg = recentCaptures.reduce((sum, c) => sum + c.glow_ema!, 0) / recentCaptures.length;
      const overallAvg = validCaptures.reduce((sum, c) => sum + c.glow_ema!, 0) / validCaptures.length;
      
      if (recentAvg > overallAvg + 2) {
        insights.push({
          type: 'positive',
          title: 'Recent Improvement',
          description: 'Your recent captures show above-average performance.',
          icon: '✨'
        });
      }
    }

    return insights.slice(0, 3); // Limit to 3 insights
  }

  const insights = generateInsights();

  if (insights.length === 0) {
    return null;
  }

  return (
    <div className="bg-white/5 rounded-lg p-6">
      <h2 className="text-lg font-semibold mb-4">Insights</h2>
      <div className="space-y-3">
        {insights.map((insight, index) => (
          <div
            key={index}
            className={`flex items-start gap-3 p-3 rounded-lg ${
              insight.type === 'positive'
                ? 'bg-green-500/10 border border-green-500/20'
                : insight.type === 'negative'
                ? 'bg-red-500/10 border border-red-500/20'
                : 'bg-blue-500/10 border border-blue-500/20'
            }`}
          >
            <div className="text-2xl">{insight.icon}</div>
            <div>
              <div className="font-medium">{insight.title}</div>
              <div className="text-sm text-neutral-400">{insight.description}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

