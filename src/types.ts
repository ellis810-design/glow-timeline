export type CaptureRow = {
  id: string;
  user_id: string;
  created_at: string;
  image_path: string;
  brightness: number | null;
  color_cast?: number | null;
  sharpness?: number | null;
  pose_yaw?: number | null;
  pose_pitch?: number | null;
  under_eye?: number | null;
  smoothness?: number | null;
  redness?: number | null;
  evenness?: number | null;
  jawline?: number | null;
  glow_raw?: number | null;
  glow_ema?: number | null;
  confidence?: 'high' | 'low' | null;
};

export type Gates = {
  ok: boolean;
  reason: 'ok' | 'brightness' | 'color' | 'sharpness' | 'pose' | 'no_face';
  brightness: number;
  colorCast: number;
  sharpness: number;
  yaw: number;
  pitch: number;
};


