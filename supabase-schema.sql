-- Enhanced Supabase schema for Glow Timeline
-- Run this in your Supabase SQL editor

-- Profiles table for user metadata
CREATE TABLE IF NOT EXISTS profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  display_name TEXT,
  consent BOOLEAN DEFAULT TRUE
);

-- Affirmations table for progress messages
CREATE TABLE IF NOT EXISTS affirmations (
  id SERIAL PRIMARY KEY,
  kind TEXT CHECK (kind IN ('drop','steady','rise')) NOT NULL,
  message TEXT NOT NULL
);

-- Insert default affirmations
INSERT INTO affirmations (kind, message) VALUES
('rise', 'Glow +8 since last week! 🎉'),
('rise', 'Looking radiant! Keep it up! ✨'),
('rise', 'Your skin is glowing brighter! 🌟'),
('steady', 'Glow steady. Conditions changed—try brighter front light.'),
('steady', 'Maintaining your glow. Consistency is key! 💪'),
('steady', 'Steady progress. Keep up the routine!'),
('drop', 'Glow steady (-3). Try better lighting next time.'),
('drop', 'Small dip detected. Check your lighting setup.'),
('drop', 'Minor setback. Your baseline is still strong!');

-- Enhanced captures table (if not exists)
CREATE TABLE IF NOT EXISTS captures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  image_path TEXT NOT NULL,
  brightness NUMERIC,
  color_cast NUMERIC,
  sharpness NUMERIC,
  pose_yaw NUMERIC,
  pose_pitch NUMERIC,
  under_eye NUMERIC,
  smoothness NUMERIC,
  redness NUMERIC,
  evenness NUMERIC,
  jawline NUMERIC,
  glow_raw NUMERIC,
  glow_ema NUMERIC,
  confidence TEXT CHECK (confidence IN ('high','low')) DEFAULT 'high'
);

-- RLS Policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE captures ENABLE ROW LEVEL SECURITY;
ALTER TABLE affirmations ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Captures policies
CREATE POLICY "Users can view own captures" ON captures
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own captures" ON captures
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own captures" ON captures
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own captures" ON captures
  FOR DELETE USING (auth.uid() = user_id);

-- Affirmations policies (public read)
CREATE POLICY "Anyone can view affirmations" ON affirmations
  FOR SELECT USING (true);

-- Storage policies for selfies bucket
CREATE POLICY "Users can upload own selfies" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'selfies' AND 
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can view own selfies" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'selfies' AND 
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can delete own selfies" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'selfies' AND 
    auth.uid()::text = (storage.foldername(name))[1]
  );

-- Indexes for performance
CREATE INDEX IF NOT EXISTS captures_user_id_created_at_idx ON captures(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS captures_glow_ema_idx ON captures(glow_ema) WHERE glow_ema IS NOT NULL;
CREATE INDEX IF NOT EXISTS captures_confidence_idx ON captures(confidence);

-- Function to automatically create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create profile on user signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


