-- Seed default achievements for Sands Arcade
insert into public.achievements (id, title, description, game_id, requirement) values
    ('first_win', 'First Victory', 'Win your first validated online multiplayer race.', null, '{"wins":1}'),
    ('prince_clear', 'Sapphire Reclaimed', 'Complete all 5 levels of Prince of the Sands.', 'prince', '{"completedLevels":5}'),
    ('snake_100', 'Desert Hunter', 'Score 100 or more points in Desert Viper.', 'snake', '{"bestScore":100}'),
    ('snake_250', 'Golden Scarab', 'Score 250 or more points in Desert Viper.', 'snake', '{"bestScore":250}'),
    ('breakout_clear', 'Vault Breaker', 'Clear all 3 levels of Sapphire Breaker.', 'breakout', '{"completedLevels":3}'),
    ('flappy_25', 'Night Flyer', 'Pass 25 points in a single Sky Carpet run.', 'flappy', '{"bestScore":25}')
on conflict (id) do nothing;

