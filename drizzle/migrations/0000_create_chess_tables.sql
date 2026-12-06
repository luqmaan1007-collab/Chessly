CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Chess Player',
  avatar_url TEXT,
  country TEXT NOT NULL DEFAULT 'US',
  elo_bullet INTEGER NOT NULL DEFAULT 1200,
  elo_blitz INTEGER NOT NULL DEFAULT 1200,
  elo_rapid INTEGER NOT NULL DEFAULT 1200,
  elo_classical INTEGER NOT NULL DEFAULT 1200,
  elo_fischer INTEGER NOT NULL DEFAULT 1200,
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view profiles"
  ON public.profiles FOR SELECT
  USING (true);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, country, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'display_name', ''), split_part(NEW.email, '@', 1)),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'country', ''), 'US'),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.multiplayer_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  white_player_id UUID,
  black_player_id UUID,
  white_name TEXT NOT NULL DEFAULT 'Waiting...',
  black_name TEXT NOT NULL DEFAULT 'Waiting...',
  white_country TEXT NOT NULL DEFAULT 'US',
  black_country TEXT NOT NULL DEFAULT 'US',
  white_elo INTEGER NOT NULL DEFAULT 1200,
  black_elo INTEGER NOT NULL DEFAULT 1200,
  mode TEXT NOT NULL DEFAULT 'blitz',
  time_control TEXT NOT NULL DEFAULT '3+0',
  initial_fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  current_fen TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'waiting',
  winner TEXT,
  result_reason TEXT,
  white_time_ms INTEGER NOT NULL DEFAULT 180000,
  black_time_ms INTEGER NOT NULL DEFAULT 180000,
  white_checks INTEGER NOT NULL DEFAULT 0,
  black_checks INTEGER NOT NULL DEFAULT 0,
  last_move_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.multiplayer_games TO anon;
GRANT SELECT, INSERT, UPDATE ON public.multiplayer_games TO authenticated;
GRANT ALL ON public.multiplayer_games TO service_role;

ALTER TABLE public.multiplayer_games ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view multiplayer games"
  ON public.multiplayer_games FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create games"
  ON public.multiplayer_games FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = white_player_id);

CREATE POLICY "Players can join or update games"
  ON public.multiplayer_games FOR UPDATE
  TO authenticated
  USING (
    status = 'waiting'
    OR auth.uid() = white_player_id
    OR auth.uid() = black_player_id
  );

ALTER PUBLICATION supabase_realtime ADD TABLE public.multiplayer_games;