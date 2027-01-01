-- CAIR To-do database setup. Run once in a new Supabase project.

create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  deadline timestamptz not null,
  completed_at timestamptz
);

create table admins (user_id uuid primary key references auth.users);

create table deadline_changes (
  id bigint generated always as identity primary key,
  task_id uuid not null references tasks(id) on delete cascade,
  old_deadline timestamptz not null,
  new_deadline timestamptz not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

-- Permissions
alter table tasks enable row level security;
alter table admins enable row level security;
alter table deadline_changes enable row level security;

revoke all on tasks, admins, deadline_changes from anon, authenticated;
grant select on tasks to anon, authenticated;
grant insert, update, delete on tasks to authenticated;
grant select on admins, deadline_changes to authenticated;

create policy "read own admin row" on admins for select
  to authenticated using (user_id = auth.uid());

create policy "anyone can view" on tasks for select using (true);

create policy "admin can change" on tasks for all to authenticated
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));

create policy "admin can view history" on deadline_changes for select
  to authenticated
  using (exists (select 1 from admins where user_id = auth.uid()));

-- Record every deadline change
create function log_deadline_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into deadline_changes (task_id, old_deadline, new_deadline, changed_by)
  values (old.id, old.deadline, new.deadline, auth.uid());
  return new;
end;
$$;

create trigger on_deadline_change
after update of deadline on tasks
for each row when (old.deadline is distinct from new.deadline)
execute function log_deadline_change();

-- Live updates
alter publication supabase_realtime add table tasks;

-- Sample tasks
insert into tasks (title, deadline) values
  ('Submit project report', now() + interval '2 hours'),
  ('Prepare presentation', now() + interval '26 hours'),
  ('Review database', now() - interval '1 hour');
