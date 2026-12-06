alter table public.room_music_session
  add column if not exists volume smallint not null default 100
  check (volume between 0 and 100);
