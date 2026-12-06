alter table public.room_music_session
  add column if not exists muted boolean not null default false;
