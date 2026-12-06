-- Chessly starts new rating pools at 100 Elo. Preserve established ratings.
alter table public.profiles
  alter column elo_bullet set default 100,
  alter column elo_blitz set default 100,
  alter column elo_rapid set default 100,
  alter column elo_classical set default 100,
  alter column elo_fischer set default 100;

update public.profiles
set elo_bullet = 100,
    elo_blitz = 100,
    elo_rapid = 100,
    elo_classical = 100,
    elo_fischer = 100
where coalesce(games_played, 0) = 0
  and elo_bullet = 1200 and elo_blitz = 1200
  and elo_rapid = 1200 and elo_classical = 1200
  and elo_fischer = 1200;
