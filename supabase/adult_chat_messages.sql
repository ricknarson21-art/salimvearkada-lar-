create table if not exists public.adult_chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  author text not null check (char_length(author) between 1 and 80),
  content text not null check (char_length(content) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.adult_chat_messages enable row level security;
revoke all on public.adult_chat_messages from public, anon, authenticated;
grant select, insert on public.adult_chat_messages to service_role;
grant usage, select on sequence public.adult_chat_messages_id_seq to service_role;
