-- 003: security hardening + announcements/sessions features. Run once in the SQL Editor.

-- 1. notify_users() was executable by every logged-in user (security definer) => anyone could spam anyone.
--    Only the trigger functions (owned by postgres) may call it.
revoke all on function notify_users(uuid[], text) from public, anon, authenticated;
-- RLS helper functions: needed by signed-in users only
revoke all on function is_admin() from public, anon;
revoke all on function is_active_student() from public, anon;
grant execute on function is_admin() to authenticated;
grant execute on function is_active_student() to authenticated;

-- 2. Storage: bucket stays public (images load by URL) but nobody can LIST the bucket.
drop policy if exists img_sel on storage.objects;

-- 3. Announcements: priority + published flag; students only see published ones.
alter table announcements add column if not exists priority text not null default 'normal' check (priority in ('normal','important'));
alter table announcements add column if not exists published boolean not null default true;
drop policy if exists a_sel on announcements;
create policy a_sel on announcements for select to authenticated using (is_admin() or (published and is_active_student()));
create or replace function trg_ann() returns trigger language plpgsql security definer set search_path=public as
$$ begin if new.published then perform notify_users(array(select id from students where not blocked),'New announcement: '||new.title); end if; return new; end $$;
drop trigger if exists t_ann_pub on announcements;
create trigger t_ann_pub after update of published on announcements for each row when (old.published=false and new.published=true) execute function trg_ann();

-- 4. Session capacity, enforced in the database (not only in the UI).
alter table sessions add column if not exists capacity int check (capacity is null or capacity > 0);
create or replace function trg_cap() returns trigger language plpgsql security definer set search_path=public as $$
declare c int; n int;
begin
  select capacity into c from sessions where id=new.session_id for update;
  if c is not null then
    select count(*) into n from session_registrations where session_id=new.session_id;
    if n >= c then raise exception 'Session is full'; end if;
  end if; return new;
end $$;
drop trigger if exists t_cap on session_registrations;
create trigger t_cap before insert on session_registrations for each row execute function trg_cap();

-- Registration counts for the "spots left" display (students cannot read other students' rows).
create or replace function session_reg_counts() returns table(session_id uuid, n int) language sql stable security definer set search_path=public as
$$ select r.session_id, count(*)::int from session_registrations r where is_active_student() or is_admin() group by r.session_id $$;
revoke all on function session_reg_counts() from public, anon;
grant execute on function session_reg_counts() to authenticated;

