alter table clubs add column if not exists short_description varchar(160) not null default '';
update clubs set short_description = left(description, 160) where short_description = '';

alter table study_groups
    add column if not exists title varchar(120) check (title is null or trim(title) <> '');
update study_groups set title = left(course_topic, 120) where title is null;

alter table announcements
    add column if not exists author_id bigint references accounts,
    add column if not exists updated_at timestamp;

create index if not exists clubs_active_category on clubs(archived, lower(category), club_id);
create index if not exists club_memberships_by_student on club_memberships(student_id, club_id);
create index if not exists club_leaders_by_student on club_leaders(student_id, club_id);
create index if not exists group_participants_by_student on group_participants(student_id, group_id);
create index if not exists study_groups_directory on study_groups(status, meeting_date_time, id);
create index if not exists study_groups_by_club on study_groups(club_id, meeting_date_time, id) where club_id is not null;
create index if not exists study_groups_by_organizer on study_groups(organizer_id, meeting_date_time, id);
create index if not exists moderation_records_by_group on moderation_records(group_id) where group_id is not null;
