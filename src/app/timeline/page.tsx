'use client';
import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';
import { sb } from '@/lib/supabase';
import type { CaptureRow } from '@/types';
import TimelineInsights from '@/components/TimelineInsights';

type TimeFilter = '7d' | '30d' | '90d' | 'all';

interface ChartData {
  date: string;
  glow_raw: number;
  glow_ema: number;
  confidence: 'high' | 'low';
  brightness: number;
  timestamp: number;
}

export default function TimelinePage() {
  const [captures, setCaptures] = useState<CaptureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('30d');
  const [chartData, setChartData] = useState<ChartData[]>([]);

  useEffect(() => {
    fetchCaptures();
  }, [timeFilter]);

  useEffect(() => {
    processChartData();
  }, [captures]);

  async function fetchCaptures() {
    setLoading(true);
    try {
      let query = sb.from('captures')
        .select('*')
        .order('created_at', { ascending: true });

      // Apply time filter
      if (timeFilter !== 'all') {
        const days = timeFilter === '7d' ? 7 : timeFilter === '30d' ? 30 : 90;
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - days);
        query = query.gte('created_at', cutoffDate.toISOString());
      }

      const { data, error } = await query;
      if (error) throw error;
      setCaptures(data as CaptureRow[]);
    } catch (error) {
      console.error('Error fetching captures:', error);
    } finally {
      setLoading(false);
    }
  }

  function processChartData() {
    const processed = captures
      .filter(c => c.glow_raw !== null && c.glow_ema !== null)
      .map(c => ({
        date: new Date(c.created_at).toLocaleDateString(),
        glow_raw: c.glow_raw!,
        glow_ema: c.glow_ema!,
        confidence: c.confidence || 'low',
        brightness: c.brightness || 0,
        timestamp: new Date(c.created_at).getTime()
      }))
      .sort((a, b) => a.timestamp - b.timestamp);

    setChartData(processed);
  }

  function getStats() {
    if (chartData.length === 0) return null;
    
    const latest = chartData[chartData.length - 1];
    const first = chartData[0];
    const trend = latest.glow_ema - first.glow_ema;
    const avgGlow = chartData.reduce((sum, d) => sum + d.glow_ema, 0) / chartData.length;
    
    return {
      current: Math.round(latest.glow_ema),
      trend: Math.round(trend),
      avgGlow: Math.round(avgGlow),
      totalCaptures: chartData.length,
      highConfidenceCount: chartData.filter(d => d.confidence === 'high').length
    };
  }

  const stats = getStats();

  if (loading) {
    return (
      <main className="p-6 space-y-6">
        <h1 className="text-xl font-semibold">Timeline</h1>
        <div className="flex items-center justify-center h-64">
          <div className="text-neutral-400">Loading your glow data...</div>
        </div>
      </main>
    );
  }

  return (
    <main className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Glow Timeline</h1>
        <div className="flex gap-2">
          {(['7d', '30d', '90d', 'all'] as TimeFilter[]).map(filter => (
            <button
              key={filter}
              onClick={() => setTimeFilter(filter)}
              className={`px-3 py-1 rounded text-sm ${
                timeFilter === filter
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {filter === 'all' ? 'All Time' : filter}
            </button>
          ))}
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white/5 rounded-lg p-4">
            <div className="text-2xl font-bold text-green-400">{stats.current}</div>
            <div className="text-sm text-neutral-400">Current Glow</div>
          </div>
          <div className="bg-white/5 rounded-lg p-4">
            <div className={`text-2xl font-bold ${stats.trend >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {stats.trend >= 0 ? '+' : ''}{stats.trend}
            </div>
            <div className="text-sm text-neutral-400">Trend</div>
          </div>
          <div className="bg-white/5 rounded-lg p-4">
            <div className="text-2xl font-bold text-blue-400">{stats.avgGlow}</div>
            <div className="text-sm text-neutral-400">Average</div>
          </div>
          <div className="bg-white/5 rounded-lg p-4">
            <div className="text-2xl font-bold text-purple-400">{stats.totalCaptures}</div>
            <div className="text-sm text-neutral-400">Captures</div>
          </div>
        </div>
      )}

      {/* Glow Chart */}
      <div className="bg-white/5 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Glow Progress</h2>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-green-400 rounded"></div>
              <span>EMA Glow (Smoothed)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-amber-400 rounded" style={{background: 'repeating-linear-gradient(45deg, #f59e0b, #f59e0b 2px, transparent 2px, transparent 4px)'}}></div>
              <span>Raw Glow</span>
            </div>
          </div>
        </div>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
              <XAxis 
                dataKey="date" 
                stroke="rgba(255,255,255,0.6)"
                fontSize={12}
                tickFormatter={(value) => {
                  const date = new Date(value);
                  return `${date.getMonth() + 1}/${date.getDate()}`;
                }}
              />
              <YAxis 
                stroke="rgba(255,255,255,0.6)"
                fontSize={12}
                domain={[0, 100]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(0,0,0,0.8)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  borderRadius: '8px',
                  color: 'white'
                }}
                labelFormatter={(value) => new Date(value).toLocaleDateString()}
                formatter={(value: number, name: string) => [
                  Math.round(value),
                  name === 'glow_raw' ? 'Raw Glow' : 'EMA Glow'
                ]}
              />
              <Area
                type="monotone"
                dataKey="glow_ema"
                stroke="#10b981"
                fill="rgba(16, 185, 129, 0.2)"
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="glow_raw"
                stroke="#f59e0b"
                strokeWidth={1}
                strokeDasharray="5 5"
                dot={{ fill: '#f59e0b', r: 3 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-64 text-neutral-400">
            No glow data available for this time period
          </div>
        )}
      </div>

      {/* Insights */}
      <TimelineInsights captures={captures} />

      {/* Recent Captures Grid */}
      <div>
        <h2 className="text-lg font-semibold mb-4">Recent Captures</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {captures.slice(0, 12).map(r => (
            <div key={r.id} className="rounded border border-white/10 p-3 text-sm bg-white/5">
              <div className="text-neutral-300">{new Date(r.created_at).toLocaleString()}</div>
              <div className="text-neutral-400 mb-2">
                Glow: {r.glow_raw ?? '–'} · EMA: {r.glow_ema?.toFixed(1) ?? '–'} · {r.confidence ?? '–'}
              </div>
              <div className="aspect-video bg-black/50 rounded flex items-center justify-center text-neutral-500">
                {r.image_path ? (
                  <img 
                    alt="capture" 
                    className="w-full h-full object-cover rounded" 
                    src={`/api/selfies/${encodeURIComponent(r.image_path)}`} 
                  />
                ) : (
                  'No image'
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}




