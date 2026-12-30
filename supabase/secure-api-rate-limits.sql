create table if not exists public.api_rate_limits (
  bucket text primary key check (char_length(bucket) between 1 and 100),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

create index if not exists api_rate_limits_window_started_idx
  on public.api_rate_limits (window_started_at);

alter table public.api_rate_limits enable row level security;
revoke all on table public.api_rate_limits from public, anon, authenticated, service_role;

create or replace function public.consume_api_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_cutoff timestamptz;
  v_window_started_at timestamptz;
  v_count integer;
begin
  if p_bucket is null
    or char_length(p_bucket) < 1
    or char_length(p_bucket) > 100
    or p_limit < 1
    or p_limit > 1000
    or p_window_seconds < 1
    or p_window_seconds > 86400 then
    return query select false, 3600;
    return;
  end if;

  v_cutoff := v_now - pg_catalog.make_interval(secs => p_window_seconds);
  delete from public.api_rate_limits
  where window_started_at < v_now - interval '1 day';

  insert into public.api_rate_limits as current_row (bucket, window_started_at, request_count)
  values (p_bucket, v_now, 1)
  on conflict (bucket) do update
  set window_started_at = case
        when current_row.window_started_at <= v_cutoff then v_now
        else current_row.window_started_at
      end,
      request_count = case
        when current_row.window_started_at <= v_cutoff then 1
        else current_row.request_count + 1
      end
  returning request_count, window_started_at into v_count, v_window_started_at;

  if v_count <= p_limit then
    return query select true, 0;
  else
    return query select
      false,
      greatest(
        1,
        ceil(extract(epoch from (v_window_started_at + pg_catalog.make_interval(secs => p_window_seconds) - v_now)))::integer
      );
  end if;
end;
$$;

revoke all on function public.consume_api_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, integer, integer) to service_role;
