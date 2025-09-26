'use client';
import React from 'react';
import { CameraView } from '@/components/CameraView';

async function toBase64(blob: Blob): Promise<string> {
  const buf = Buffer.from(await blob.arrayBuffer());
  return buf.toString('base64');
}

export default function CapturePage(){
  const [saved, setSaved] = React.useState<'idle'|'ok'|'err'|'unauth'>('idle');
  const [progressStatement, setProgressStatement] = React.useState<string>('');
  const [glowEMA, setGlowEMA] = React.useState<number | null>(null);
  
  const onSnap = async (blob: Blob, metrics: any) => {
    setSaved('idle');
    setProgressStatement('');
    const b64 = await toBase64(blob);
    const fileName = `${Date.now()}.jpg`;
    const res = await fetch('/api/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metrics, fileName, blobBase64: b64 })
    });
    if (res.status === 401) { setSaved('unauth'); return; }
    const json = await res.json();
    if (json.ok) {
      setSaved('ok');
      setProgressStatement(json.progress_statement || '');
      setGlowEMA(json.glow_ema || null);
    } else {
      setSaved('err');
    }
  };

  return (
    <main className="p-6 space-y-4">
      <h1 className="text-xl font-semibold">Capture</h1>
      <CameraView onSnap={onSnap} />
      <div className="space-y-2">
        <div className="text-sm text-neutral-400">
          {saved==='ok' && 'Saved ✓'}
          {saved==='err' && 'Save failed'}
          {saved==='unauth' && 'Not authenticated'}
        </div>
        {glowEMA !== null && (
          <div className="text-sm text-blue-400">
            Glow EMA: {glowEMA.toFixed(1)}
          </div>
        )}
        {progressStatement && (
          <div className="text-sm bg-blue-900/30 text-blue-200 px-3 py-2 rounded">
            {progressStatement}
          </div>
        )}
      </div>
    </main>
  );
}



