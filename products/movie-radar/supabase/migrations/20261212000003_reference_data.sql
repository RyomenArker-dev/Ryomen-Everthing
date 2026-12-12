-- =====================================================================
-- Movie Radar — reference data (safe to re-run).
-- Contains only facts that do not need verification: city names and
-- TMDB's published movie genre ids. Cinemas are NOT seeded: they are added
-- by admins or cinema owners and verified before they appear publicly.
-- =====================================================================

insert into public.cities (slug, name, state, primary_language, is_active) values
  ('visakhapatnam', 'Visakhapatnam', 'Andhra Pradesh', 'te', true),
  ('vijayawada', 'Vijayawada', 'Andhra Pradesh', 'te', false),
  ('guntur', 'Guntur', 'Andhra Pradesh', 'te', false),
  ('rajahmundry', 'Rajahmundry', 'Andhra Pradesh', 'te', false),
  ('kakinada', 'Kakinada', 'Andhra Pradesh', 'te', false),
  ('tirupati', 'Tirupati', 'Andhra Pradesh', 'te', false)
on conflict (slug) do nothing;

insert into public.genres (id, name) values
  (28, 'Action'), (12, 'Adventure'), (16, 'Animation'), (35, 'Comedy'), (80, 'Crime'),
  (99, 'Documentary'), (18, 'Drama'), (10751, 'Family'), (14, 'Fantasy'), (36, 'History'),
  (27, 'Horror'), (10402, 'Music'), (9648, 'Mystery'), (10749, 'Romance'),
  (878, 'Science Fiction'), (10770, 'TV Movie'), (53, 'Thriller'), (10752, 'War'), (37, 'Western')
on conflict (id) do update set name = excluded.name;
