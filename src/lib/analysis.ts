import { Results, FaceMesh } from '@mediapipe/face_mesh';

export type Gates = {
  ok: boolean;
  reason: 'ok'|'brightness'|'color'|'sharpness'|'pose'|'no_face';
  Y: number;
  cast: number;
  sharp: number;
  yaw: number;
  pitch: number;
};

export function avgLumaFromImageData(data: ImageData) {
  const p = data.data;
  let sum = 0, n = 0;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i+1], b = p[i+2];
    // Rec.601 luma
    sum += 0.299*r + 0.587*g + 0.114*b;
    n++;
  }
  return sum / n;
}

export function colorCastFromImageData(data: ImageData) {
  const p = data.data;
  let R=0,G=0,B=0, n=0;
  for (let i=0;i<p.length;i+=4){ R+=p[i]; G+=p[i+1]; B+=p[i+2]; n++; }
  R/=n; G/=n; B/=n;
  const maxC = Math.max(R,G,B), minC = Math.min(R,G,B);
  return maxC / Math.max(1,minC); // 1 = neutral, >1 = cast
}

export function laplacianVariance(gray: Uint8ClampedArray, w: number, h: number) {
  // Very light Laplacian var
  const k = [0,-1,0,-1,4,-1,0,-1,0];
  let sum=0, sum2=0, n=0;
  for (let y=1;y<h-1;y++){
    for (let x=1;x<w-1;x++){
      const i = y*w+x;
      const v =
          k[0]*gray[i-w-1] + k[1]*gray[i-w] + k[2]*gray[i-w+1] +
          k[3]*gray[i-1]   + k[4]*gray[i]   + k[5]*gray[i+1]   +
          k[6]*gray[i+w-1] + k[7]*gray[i+w] + k[8]*gray[i+w+1];
      sum += v; sum2 += v*v; n++;
    }
  }
  const mean = sum / Math.max(1,n);
  return sum2/Math.max(1,n) - mean*mean;
}

export function toGray(img: ImageData) {
  const g = new Uint8ClampedArray(img.width*img.height);
  const p = img.data;
  for (let i=0,j=0;i<p.length;i+=4,j++){
    g[j] = (0.299*p[i] + 0.587*p[i+1] + 0.114*p[i+2])|0;
  }
  return g;
}

// Very simple pose approximation from landmarks (yaw/pitch)
export function estimatePose(lm: {x:number;y:number;z:number}[]) {
  // use eye corners & nose for a rough approximation
  const L = lm[33], R = lm[263], N = lm[1];
  const dx = (R.x - L.x);
  const yaw = (N.x - (L.x+R.x)/2) / Math.max(1e-6, Math.abs(dx)) * 30;  // ~degrees
  const pitch = (N.y - (lm[10].y + lm[152].y)/2) * -180; // heuristic
  return { yaw, pitch };
}

// under-eye vs cheek brightness (higher better)
export function underEyeScore(img: ImageData, lm: any[]) {
  const pick = (a:number,b:number) => {
    const p1 = lm[a], p2 = lm[b];
    const cx = Math.round((p1.x + p2.x)/2 * img.width);
    const cy = Math.round((p1.y + p2.y)/2 * img.height + 6);
    const r = 8;
    const patch = new ImageData(img.width, img.height);
    // sample a small square
    let sum=0, n=0;
    for (let y=cy-r;y<=cy+r;y++){
      for (let x=cx-r;x<=cx+r;x++){
        if (x<0||y<0||x>=img.width||y>=img.height) continue;
        const i = (y*img.width + x)*4;
        sum += 0.299*img.data[i] + 0.587*img.data[i+1] + 0.114*img.data[i+2];
        n++;
      }
    }
    return sum/Math.max(1,n);
  };
  const eyeL = pick(145,159), eyeR = pick(374,386);
  const cheekL = pick(205,50), cheekR = pick(425,280);
  const eye = (eyeL+eyeR)/2, cheek=(cheekL+cheekR)/2;
  const delta = Math.max(0, Math.min(1, (cheek-eye)/Math.max(1,cheek)));
  return 1 - delta; // 0(worse)→1(better)
}

// skin smoothness proxy = inverse of HF energy on cheeks
export function smoothnessScore(gray: Uint8ClampedArray, w:number,h:number) {
  // reuse Laplacian variance and invert
  const v = laplacianVariance(gray,w,h);
  // map typical [80..400] → [0..1]
  return Math.max(0, Math.min(1, (400 - Math.min(400, Math.max(80,v))) / 320));
}

export function rednessScore(img: ImageData) {
  const p = img.data; let sum=0, n=0;
  for (let i=0;i<p.length;i+=4){ sum += (p[i] - p[i+1]); n++; }
  const r = sum / Math.max(1,n);
  // Map roughly [-40..40] → [0..1] lower better; we invert so higher=better
  const norm = Math.max(0, Math.min(1, (40 - Math.max(-40, Math.min(40,r))) / 80));
  return norm;
}

export function evennessScore(img: ImageData) {
  const p = img.data;
  let sum=0, sum2=0, n=0;
  for (let i=0;i<p.length;i+=4){
    const y = 0.299*p[i]+0.587*p[i+1]+0.114*p[i+2];
    sum += y; sum2 += y*y; n++;
  }
  const mean = sum/Math.max(1,n);
  const std  = Math.sqrt(Math.max(0, sum2/Math.max(1,n) - mean*mean));
  // Lower std = more even. Map typical [8..28] → [1..0]
  return Math.max(0, Math.min(1, (28 - Math.min(28, Math.max(8,std))) / 20));
}

export function jawlineScore() {
  // Placeholder: returns neutral 0.5 for now; you can refine later
  return 0.5;
}

export function compositeGlow(m: {
  smoothness:number; evenness:number; jawline:number; under_eye:number; redness:number;
}) {
  const glow =
    100 * (
      0.28 * m.smoothness +
      0.20 * m.evenness   +
      0.18 * m.jawline    +
      0.18 * (1 - (1-m.under_eye)) +
      0.16 * (1 - (1-m.redness))
    );
  return Math.max(0, Math.min(100, glow));
}





