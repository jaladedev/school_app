-- Behaviour (affective-domain) ratings on the report card.
--
-- The school defines a list of traits (punctuality, neatness, ...). A class teacher rates
-- each student 1 to 5 on each trait, per term. The ratings are part of the report card, so
-- they follow its approval: a student or parent sees them only while the admin has
-- approved that student's report card for the term (report_card_remarks.moderation_status
-- = 'approved'), and changing a rating after approval puts the card back to pending, like
-- editing a remark does.
--
-- Report cards are a core feature, so this is not a licence add-on; the licence write gate
-- still applies (a lapsed school's data is read-only).

create table behaviour_traits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  -- A trait that has ratings is switched off, never deleted, so old report cards keep it.
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint behaviour_traits_name_check check (length(btrim(name)) between 1 and 60)
);
create unique index behaviour_traits_name_unique on behaviour_traits (lower(btrim(name)));

create table behaviour_ratings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references student_profiles (id) on delete cascade,
  trait_id uuid not null references behaviour_traits (id) on delete restrict,
  term integer not null,
  academic_year text not null,
  rating smallint not null,
  rated_by uuid references profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint behaviour_ratings_term_check check (term in (1, 2, 3)),
  constraint behaviour_ratings_rating_check check (rating between 1 and 5),
  constraint behaviour_ratings_unique unique (student_id, trait_id, term, academic_year)
);
create index behaviour_ratings_term_idx on behaviour_ratings (academic_year, term, student_id);

-- A standard starting list; the admin edits it.
insert into behaviour_traits (name, sort_order) values
  ('Punctuality', 1),
  ('Neatness', 2),
  ('Honesty', 3),
  ('Politeness', 4),
  ('Self-control', 5),
  ('Relationship with others', 6),
  ('Attentiveness', 7),
  ('Leadership', 8);

-- ----------------------------------------------------------------------------
-- Who may do what
-- ----------------------------------------------------------------------------

create or replace function is_class_teacher_of(sid uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from student_profiles sp
    join classes c on c.id = sp.class_id
    where sp.id = sid and c.class_teacher_id = auth.uid()
  );
$$;

-- Whether the student's report card for the term has been released. A function, not a
-- sub-select, so it reads report_card_remarks the same way for everyone.
create or replace function behaviour_released(sid uuid, p_term integer, p_year text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from report_card_remarks r
    where r.student_id = sid
      and r.term = p_term
      and r.academic_year = p_year
      and r.moderation_status = 'approved'
  );
$$;

revoke all on function is_class_teacher_of(uuid) from public, anon;
revoke all on function behaviour_released(uuid, integer, text) from public, anon;
grant execute on function is_class_teacher_of(uuid) to authenticated, service_role;
grant execute on function behaviour_released(uuid, integer, text) to authenticated, service_role;

alter table behaviour_traits enable row level security;
alter table behaviour_ratings enable row level security;
revoke all on behaviour_traits, behaviour_ratings from anon;

-- Trait names are shown on every report card; only the admin changes them.
create policy behaviour_traits_select on behaviour_traits
  for select to public using (auth.uid() is not null);
create policy behaviour_traits_admin_write on behaviour_traits
  for all to public using (is_admin()) with check (is_admin());

-- Ratings: the admin and the student's class teacher read and write them; a student or
-- parent reads only the released ones.
create policy behaviour_ratings_select_staff on behaviour_ratings
  for select to public using (is_admin() or is_class_teacher_of(student_id));
create policy behaviour_ratings_select_student on behaviour_ratings
  for select to public
  using (student_id = auth.uid() and behaviour_released(student_id, term, academic_year));
create policy behaviour_ratings_select_parent on behaviour_ratings
  for select to public
  using (is_parent_of(student_id) and behaviour_released(student_id, term, academic_year));
create policy behaviour_ratings_write_staff on behaviour_ratings
  for all to public
  using (is_admin() or is_class_teacher_of(student_id))
  with check (is_admin() or is_class_teacher_of(student_id));

-- ----------------------------------------------------------------------------
-- Editing a rating withdraws the approval
-- ----------------------------------------------------------------------------

-- Whatever route a change takes (the class grid, the admin, a script), an approved report
-- card goes back to pending so a changed rating is never visible without re-approval.
create or replace function behaviour_rating_withdraw_approval()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r behaviour_ratings;
begin
  if tg_op = 'UPDATE' and new.rating = old.rating then
    return new;
  end if;
  r := case when tg_op = 'DELETE' then old else new end;
  update report_card_remarks
     set moderation_status = 'pending', approved_by = null, approved_at = null
   where student_id = r.student_id
     and term = r.term
     and academic_year = r.academic_year
     and moderation_status = 'approved';
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function behaviour_rating_withdraw_approval() from public, anon, authenticated;

create trigger behaviour_ratings_withdraw_approval
  after insert or update or delete on behaviour_ratings
  for each row execute function behaviour_rating_withdraw_approval();

-- A new table needs both write gates: the lapsed-licence one (20261019120000) and the
-- read-only-session one (20261022120000).
select apply_license_write_gate();
select apply_readonly_write_gate();
