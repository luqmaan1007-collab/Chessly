-- Apply in the Supabase SQL editor. Anonymous Auth must be enabled in
-- Authentication -> Sign In / Providers -> Anonymous sign-ins.

ALTER TABLE public.multiplayer_games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view multiplayer games" ON public.multiplayer_games;
DROP POLICY IF EXISTS "Authenticated users can create games" ON public.multiplayer_games;
DROP POLICY IF EXISTS "Players can join or update games" ON public.multiplayer_games;

-- Lobby entries are visible so players can discover waiting opponents.
CREATE POLICY "Lobby games are readable"
  ON public.multiplayer_games FOR SELECT
  TO anon, authenticated
  USING (true);

-- Signed-in users and Supabase anonymous-auth users both have role authenticated.
CREATE POLICY "Players create their own waiting games"
  ON public.multiplayer_games FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND white_player_id = auth.uid()
    AND black_player_id IS NULL
    AND status = 'waiting'
  );

-- A waiting room may be joined once by a second authenticated identity;
-- after that, only either participant may update the match.
CREATE POLICY "Players can join or update their games"
  ON public.multiplayer_games FOR UPDATE
  TO authenticated
  USING (
    (status = 'waiting' AND white_player_id <> auth.uid())
    OR white_player_id = auth.uid()
    OR black_player_id = auth.uid()
  )
  WITH CHECK (
    white_player_id = auth.uid()
    OR black_player_id = auth.uid()
    OR (status = 'active' AND black_player_id = auth.uid())
  );

GRANT SELECT ON public.multiplayer_games TO anon, authenticated;
GRANT INSERT, UPDATE ON public.multiplayer_games TO authenticated;

-- Required for live match updates if it is not already enabled.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.multiplayer_games;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
