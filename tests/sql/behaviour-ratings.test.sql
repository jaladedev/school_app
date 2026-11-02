-- Behaviour ratings: constraints, who can read and write, release with the report card's
-- approval, and an edit withdrawing that approval.
-- Runs against the fully migrated scratch database (tests/sql/run.sh).
\set ON_ERROR_STOP on
create or replace function pg_temp.assert(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', msg; end if;
end $$;
create or replace function pg_temp.fails(stmt text) returns boolean language plpgsql as $$
begin
  execute stmt;
  return false;
exception when others then
  return true;
end $$;
-- How many rows a query returns to a signed-in user.
create or replace function pg_temp.count_as(uid text, q text) returns integer language plpgsql as $$
declare n integer;
begin
  perform set_config('test.uid', uid, true);
  perform set_config('role', 'authenticated', true);
  execute q into n;
  perform set_config('role', 'postgres', true);
  return n;
end $$;
-- Whether a statement is refused for a signed-in user (an RLS refusal raises; a write that
-- RLS silently filters out shows as 0 rows, which is checked with count_as afterwards).
create or replace function pg_temp.fails_as(uid text, stmt text) returns boolean language plpgsql as $$
begin
  perform set_config('test.uid', uid, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute stmt;
  exception when others then
    perform set_config('role', 'postgres', true);
    return true;
  end;
  perform set_config('role', 'postgres', true);
  return false;
end $$;

begin;
-- Fixtures, inserted as the table owner (RLS does not apply).
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000b0a1'), -- admin
  ('00000000-0000-0000-0000-00000000b0a2'), -- class teacher
  ('00000000-0000-0000-0000-00000000b0a3'), -- another teacher
  ('00000000-0000-0000-0000-00000000b0a4'), -- student in the class
  ('00000000-0000-0000-0000-00000000b0a5'), -- student in another class
  ('00000000-0000-0000-0000-00000000b0a6'), -- parent of the first student
  ('00000000-0000-0000-0000-00000000b0a7'); -- unrelated parent
insert into profiles (id, role, full_name, is_active) values
  ('00000000-0000-0000-0000-00000000b0a1', 'admin', 'Admin', true),
  ('00000000-0000-0000-0000-00000000b0a2', 'teacher', 'Class Teacher', true),
  ('00000000-0000-0000-0000-00000000b0a3', 'teacher', 'Other Teacher', true),
  ('00000000-0000-0000-0000-00000000b0a4', 'student', 'Student A', true),
  ('00000000-0000-0000-0000-00000000b0a5', 'student', 'Student B', true),
  ('00000000-0000-0000-0000-00000000b0a6', 'parent', 'Parent A', true),
  ('00000000-0000-0000-0000-00000000b0a7', 'parent', 'Parent Other', true);
insert into teacher_profiles (id) values
  ('00000000-0000-0000-0000-00000000b0a2'), ('00000000-0000-0000-0000-00000000b0a3');
insert into classes (id, name, academic_year, education_level, level_number, class_teacher_id) values
  ('00000000-0000-0000-0000-00000000b0c1', 'Primary 3', '2026/2027', 'primary', 3, '00000000-0000-0000-0000-00000000b0a2'),
  ('00000000-0000-0000-0000-00000000b0c2', 'Primary 4', '2026/2027', 'primary', 4, '00000000-0000-0000-0000-00000000b0a3');
insert into student_profiles (id, class_id) values
  ('00000000-0000-0000-0000-00000000b0a4', '00000000-0000-0000-0000-00000000b0c1'),
  ('00000000-0000-0000-0000-00000000b0a5', '00000000-0000-0000-0000-00000000b0c2');
insert into guardian_links (parent_id, student_id) values
  ('00000000-0000-0000-0000-00000000b0a6', '00000000-0000-0000-0000-00000000b0a4');

select id as punctual from behaviour_traits where name = 'Punctuality' \gset
select id as neat from behaviour_traits where name = 'Neatness' \gset

-- ------------------------------------------------------------------ the starting list
select pg_temp.assert((select count(*) = 8 and bool_and(is_active) from behaviour_traits), 'eight active starting traits');
select pg_temp.assert((select array_agg(name order by sort_order) = array['Punctuality','Neatness','Honesty','Politeness','Self-control','Relationship with others','Attentiveness','Leadership'] from behaviour_traits), 'in a sensible order');

-- ------------------------------------------------------------------ constraints
select pg_temp.assert(pg_temp.fails($q$ insert into behaviour_traits (name) values ('  punctuality ') $q$), 'a trait name cannot repeat, whatever its case or spacing');
select pg_temp.assert(pg_temp.fails($q$ insert into behaviour_traits (name) values ('   ') $q$), 'a trait needs a name');
select pg_temp.assert(pg_temp.fails($q$ insert into behaviour_traits (name) values (repeat('x', 61)) $q$), 'a trait name has a length limit');
insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating)
  values ('00000000-0000-0000-0000-00000000b0a4', :'punctual', 1, '2026/2027', 4);
select pg_temp.assert(pg_temp.fails(format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 1, '2026/2027', 3) $q$, :'punctual')), 'one rating per student, trait and term');
select pg_temp.assert(pg_temp.fails(format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 1, '2026/2027', 0) $q$, :'neat')), 'a rating below 1 is refused');
select pg_temp.assert(pg_temp.fails(format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 1, '2026/2027', 6) $q$, :'neat')), 'a rating above 5 is refused');
select pg_temp.assert(pg_temp.fails(format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 4, '2026/2027', 3) $q$, :'neat')), 'a fourth term is refused');
select pg_temp.assert(pg_temp.fails(format($q$ delete from behaviour_traits where id = %L $q$, :'punctual')), 'a trait with ratings cannot be deleted, only switched off');

-- ------------------------------------------------------------------ who can write
-- (the rating above is Student A, term 1, rated by nobody; the class is the first one)
select pg_temp.assert(not pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a2', format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 1, '2026/2027', 5) $q$, :'neat')), 'the class teacher rates their own student');
select pg_temp.assert(pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a2', format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a5', %L, 1, '2026/2027', 5) $q$, :'neat')), 'but not a student of another class');
select pg_temp.assert(pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a3', format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 2, '2026/2027', 5) $q$, :'neat')), 'another teacher cannot');
select pg_temp.assert(not pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a1', format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a5', %L, 1, '2026/2027', 2) $q$, :'neat')), 'the admin rates anyone');
select pg_temp.assert(pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a4', format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 3, '2026/2027', 5) $q$, :'neat')), 'a student cannot rate themselves');
select pg_temp.assert(pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a6', format($q$ insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating) values ('00000000-0000-0000-0000-00000000b0a4', %L, 3, '2026/2027', 5) $q$, :'neat')), 'a parent cannot rate their child');
select pg_temp.assert(pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a2', $q$ insert into behaviour_traits (name) values ('Teamwork') $q$), 'a teacher cannot add a trait');
select pg_temp.assert(not pg_temp.fails_as('00000000-0000-0000-0000-00000000b0a1', $q$ insert into behaviour_traits (name, sort_order) values ('Teamwork', 9) $q$), 'the admin adds a trait');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a3', 'select count(*) from behaviour_traits') = 9, 'any signed-in user reads the trait list');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a4', 'select count(*) from behaviour_traits') = 9, 'a student too');

-- ------------------------------------------------------------------ who can read, and release
-- Student A now has two ratings (4 and 5) in term 1; Student B has one (admin's).
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a2', 'select count(*) from behaviour_ratings') = 2, 'the class teacher reads only their own class');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a3', 'select count(*) from behaviour_ratings') = 1, 'the other class teacher reads theirs');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a1', 'select count(*) from behaviour_ratings') = 3, 'the admin reads all');

-- No report card yet, then a pending one: students and parents see nothing.
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a4', 'select count(*) from behaviour_ratings') = 0, 'a student sees nothing before the card exists');
insert into report_card_remarks (student_id, term, academic_year, class_teacher_remark, moderation_status)
  values ('00000000-0000-0000-0000-00000000b0a4', 1, '2026/2027', 'Good term', 'pending');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a4', 'select count(*) from behaviour_ratings') = 0, 'nor while it is pending');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a6', 'select count(*) from behaviour_ratings') = 0, 'nor a parent');

-- Approved: the student and the linked parent see the term's ratings, nobody else.
update report_card_remarks set moderation_status = 'approved',
  approved_by = '00000000-0000-0000-0000-00000000b0a1', approved_at = now()
 where student_id = '00000000-0000-0000-0000-00000000b0a4';
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a4', 'select count(*) from behaviour_ratings') = 2, 'the student sees their released ratings');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a6', 'select count(*) from behaviour_ratings') = 2, 'and so does their parent');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a7', 'select count(*) from behaviour_ratings') = 0, 'an unrelated parent sees none');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a5', 'select count(*) from behaviour_ratings') = 0, 'another student sees none, and not their own: their card is not approved');

-- Approval is per term: a rating in a term that is not approved stays hidden.
insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating)
  values ('00000000-0000-0000-0000-00000000b0a4', :'punctual', 2, '2026/2027', 2);
update report_card_remarks set moderation_status = 'approved' where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1;
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a4', 'select count(*) from behaviour_ratings') = 2, 'a term whose card is not approved stays hidden');

-- ------------------------------------------------------------------ an edit withdraws approval
select pg_temp.assert((select moderation_status = 'approved' from report_card_remarks where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1), 'the term 1 card is approved');
update behaviour_ratings set updated_at = now() where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1;
select pg_temp.assert((select moderation_status = 'approved' from report_card_remarks where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1), 'saving a rating unchanged leaves the approval alone');
update behaviour_ratings set rating = 3 where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1 and trait_id = :'punctual';
select pg_temp.assert((select moderation_status = 'pending' and approved_by is null and approved_at is null from report_card_remarks where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1), 'changing a rating withdraws the approval');
select pg_temp.assert(pg_temp.count_as('00000000-0000-0000-0000-00000000b0a4', 'select count(*) from behaviour_ratings') = 0, 'and the student stops seeing it');

update report_card_remarks set moderation_status = 'approved', approved_by = '00000000-0000-0000-0000-00000000b0a1', approved_at = now() where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1;
delete from behaviour_ratings where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1 and trait_id = :'neat';
select pg_temp.assert((select moderation_status = 'pending' from report_card_remarks where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1), 'removing a rating withdraws it too');

update report_card_remarks set moderation_status = 'approved', approved_by = '00000000-0000-0000-0000-00000000b0a1', approved_at = now() where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1;
insert into behaviour_ratings (student_id, trait_id, term, academic_year, rating)
  select '00000000-0000-0000-0000-00000000b0a4', id, 1, '2026/2027', 5 from behaviour_traits where name = 'Honesty';
select pg_temp.assert((select moderation_status = 'pending' from report_card_remarks where student_id = '00000000-0000-0000-0000-00000000b0a4' and term = 1), 'adding a rating withdraws it too');
select pg_temp.assert((select count(*) = 0 from report_card_remarks where student_id = '00000000-0000-0000-0000-00000000b0a5'), 'a rating never creates a report card row by itself');

-- ------------------------------------------------------------------ the anonymous role
set local role anon;
select pg_temp.assert(pg_temp.fails($q$ select * from behaviour_ratings $q$), 'anon cannot read ratings');
select pg_temp.assert(pg_temp.fails($q$ select * from behaviour_traits $q$), 'anon cannot read traits');
reset role;

rollback;
\echo ALL BEHAVIOUR RATING SQL TESTS PASSED
