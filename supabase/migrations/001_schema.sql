create extension if not exists pgcrypto;
create type app_role as enum ('student','mentor','admin','super_admin');

-- Super-admin bootstrap: only emails listed here may ever receive the super_admin role.
create table admin_allowlist(email text primary key);
insert into admin_allowlist values ('aryankpatil0786@gmail.com');

create table profiles(id uuid primary key references auth.users on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  email text not null unique, created_at timestamptz not null default now());
create table students(id uuid primary key references profiles on delete cascade,
  branch text not null, section text not null, blocked boolean not null default false);
create table user_roles(user_id uuid references auth.users on delete cascade, role app_role not null, primary key(user_id,role));
create table questions(id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  title text not null check (char_length(title) between 8 and 140),
  description text not null check (char_length(description) between 10 and 2000),
  image_path text, anonymous boolean not null default false, hidden boolean not null default false,
  created_at timestamptz not null default now());
create index on questions(created_at desc);
create table question_likes(question_id uuid references questions on delete cascade,
  student_id uuid references profiles on delete cascade, created_at timestamptz default now(),
  primary key(question_id,student_id));
create table sessions(id uuid primary key default gen_random_uuid(), title text not null, subject text, topic text,
  description text, faculty text, location text, starts_at timestamptz not null,
  target_branch text not null default 'All', target_section text not null default 'All',
  status text not null default 'scheduled' check (status in ('scheduled','rescheduled','cancelled','completed')),
  created_at timestamptz default now());
create table session_questions(session_id uuid references sessions on delete cascade, question_id uuid references questions on delete cascade, primary key(session_id,question_id));
create table session_registrations(session_id uuid references sessions on delete cascade, student_id uuid references profiles on delete cascade, created_at timestamptz default now(), primary key(session_id,student_id));
create table session_attendance(session_id uuid references sessions on delete cascade, student_id uuid references profiles on delete cascade, attended boolean not null default false, rating int check (rating between 1 and 5), primary key(session_id,student_id));
create table announcements(id uuid primary key default gen_random_uuid(), title text not null, body text not null, created_at timestamptz default now());
create table feedback(id uuid primary key default gen_random_uuid(), student_id uuid not null references profiles on delete cascade, session_id uuid references sessions on delete set null, rating int check (rating between 1 and 5), message text not null check (char_length(message) between 5 and 1000), created_at timestamptz default now());
create table notifications(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, message text not null, read boolean not null default false, created_at timestamptz default now());
create index on notifications(user_id, created_at desc);

create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from user_roles where user_id=auth.uid() and role in ('admin','super_admin')) $$;
create function is_active_student() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from students where id=auth.uid() and not blocked) $$;

-- Students need branch metadata; only allowlisted emails may sign up as admin
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb := coalesce(new.raw_user_meta_data,'{}'); adm boolean;
begin
  adm := exists(select 1 from admin_allowlist where lower(email)=lower(new.email));
  if not adm and (m->>'branch') is null then raise exception 'Email not authorised'; end if;
  insert into profiles(id,full_name,email) values(new.id, left(coalesce(nullif(m->>'full_name',''),'Administrator'),80), lower(new.email));
  if adm then insert into user_roles values(new.id,'super_admin'); end if;
  if (m->>'branch') is not null then
    insert into students(id,branch,section) values(new.id,m->>'branch',coalesce(m->>'section','A'));
    insert into user_roles values(new.id,'student');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Feed: never exposes email; hides identity of anonymous posts
create view question_feed as
select q.id,q.title,q.description,q.image_path,q.created_at,
  case when q.anonymous then 'Anonymous student' else p.full_name end as author,
  (select count(*) from question_likes l where l.question_id=q.id)::int as like_count,
  exists(select 1 from question_likes l where l.question_id=q.id and l.student_id=auth.uid()) as liked_by_me
from questions q join profiles p on p.id=q.student_id
where not q.hidden and (is_active_student() or is_admin());
revoke all on question_feed from anon; grant select on question_feed to authenticated;

create function notify_users(uids uuid[], msg text) returns void language sql security definer set search_path=public as
$$ insert into notifications(user_id,message) select unnest(uids), msg $$;
create function trg_q() returns trigger language plpgsql security definer set search_path=public as
$$ begin perform notify_users(array[new.student_id],'Your question was submitted: '||new.title); return new; end $$;
create trigger t_q after insert on questions for each row execute function trg_q();
create function trg_s_new() returns trigger language plpgsql security definer set search_path=public as
$$ begin perform notify_users(array(select id from students where not blocked),'New session scheduled: '||new.title); return new; end $$;
create trigger t_s_new after insert on sessions for each row execute function trg_s_new();
create function trg_s_upd() returns trigger language plpgsql security definer set search_path=public as
$$ begin
  if new.status='cancelled' and old.status<>'cancelled' then
    perform notify_users(array(select student_id from session_registrations where session_id=new.id),'Session cancelled: '||new.title);
  elsif new.starts_at<>old.starts_at then
    perform notify_users(array(select student_id from session_registrations where session_id=new.id),'Session rescheduled: '||new.title);
  end if; return new; end $$;
create trigger t_s_upd after update on sessions for each row execute function trg_s_upd();
create function trg_reg() returns trigger language plpgsql security definer set search_path=public as
$$ begin perform notify_users(array[new.student_id],'Registration confirmed: '||(select title from sessions where id=new.session_id)); return new; end $$;
create trigger t_reg after insert on session_registrations for each row execute function trg_reg();
create function trg_ann() returns trigger language plpgsql security definer set search_path=public as
$$ begin perform notify_users(array(select id from students where not blocked),'New announcement: '||new.title); return new; end $$;
create trigger t_ann after insert on announcements for each row execute function trg_ann();

do $$ declare t text; begin foreach t in array array['profiles','students','user_roles','questions','question_likes','sessions','session_questions','session_registrations','session_attendance','announcements','feedback','notifications','admin_allowlist'] loop
  execute format('alter table %I enable row level security',t); end loop; end $$;
create policy p_sel on profiles for select to authenticated using (id=auth.uid() or is_admin());
create policy s_sel on students for select to authenticated using (id=auth.uid() or is_admin());
create policy s_upd on students for update to authenticated using (is_admin());
create policy r_sel on user_roles for select to authenticated using (user_id=auth.uid() or is_admin());
create policy q_sel on questions for select to authenticated using ((student_id=auth.uid() and is_active_student()) or is_admin());
create policy q_ins on questions for insert to authenticated with check (student_id=auth.uid() and is_active_student());
create policy q_del on questions for delete to authenticated using (student_id=auth.uid() or is_admin());
create policy q_upd on questions for update to authenticated using (is_admin());
create policy l_sel on question_likes for select to authenticated using (is_active_student() or is_admin());
create policy l_ins on question_likes for insert to authenticated with check (student_id=auth.uid() and is_active_student());
create policy l_del on question_likes for delete to authenticated using (student_id=auth.uid());
create policy se_sel on sessions for select to authenticated using (is_active_student() or is_admin());
create policy se_adm on sessions for all to authenticated using (is_admin()) with check (is_admin());
create policy sq_sel on session_questions for select to authenticated using (is_active_student() or is_admin());
create policy sq_adm on session_questions for all to authenticated using (is_admin()) with check (is_admin());
create policy sr_sel on session_registrations for select to authenticated using (student_id=auth.uid() or is_admin());
create policy sr_ins on session_registrations for insert to authenticated with check (student_id=auth.uid() and is_active_student());
create policy sr_del on session_registrations for delete to authenticated using (student_id=auth.uid() or is_admin());
create policy sa_sel on session_attendance for select to authenticated using (student_id=auth.uid() or is_admin());
create policy sa_adm on session_attendance for all to authenticated using (is_admin()) with check (is_admin());
create policy a_sel on announcements for select to authenticated using (is_active_student() or is_admin());
create policy a_adm on announcements for all to authenticated using (is_admin()) with check (is_admin());
create policy f_ins on feedback for insert to authenticated with check (student_id=auth.uid() and is_active_student());
create policy f_sel on feedback for select to authenticated using (student_id=auth.uid() or is_admin());
create policy n_sel on notifications for select to authenticated using (user_id=auth.uid());
create policy n_upd on notifications for update to authenticated using (user_id=auth.uid());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('question-images','question-images',true,2097152,array['image/png','image/jpeg','image/webp']) on conflict do nothing;
create policy img_ins on storage.objects for insert to authenticated with check (bucket_id='question-images' and (storage.foldername(name))[1]=auth.uid()::text and is_active_student());
create policy img_sel on storage.objects for select using (bucket_id='question-images');
alter publication supabase_realtime add table questions, question_likes;
