-- Additive timetable term metadata and account-scoped personal timetable preferences.
-- Depends only on V1 accounts(id) and V5 lecture_sessions(id) for SAAJ main migration portability.

create table academic_terms (
    term_code varchar(40) primary key check (trim(term_code) <> ''),
    term_label varchar(60) not null unique check (trim(term_label) <> ''),
    academic_year varchar(16) not null check (trim(academic_year) <> ''),
    semester varchar(24) not null check (trim(semester) <> ''),
    timetable_version varchar(16) not null check (trim(timetable_version) <> ''),
    starts_on date,
    ends_on date,
    active boolean not null default true,
    check (starts_on is null or ends_on is null or starts_on <= ends_on)
);

-- Official UKH semester start/end dates are intentionally null until verified and configured.
insert into academic_terms (
    term_code, term_label, academic_year, semester, timetable_version, starts_on, ends_on, active
) values (
    'AY26-27-S1-V08',
    'AY26-27 Semester I (V-08)',
    '2026-2027',
    'Semester I',
    'V-08',
    null,
    null,
    true
);

create table student_timetable_preferences (
    user_id bigint primary key references accounts(user_id) on delete cascade,
    department_code varchar(16) not null default '',
    academic_level varchar(40) not null default '',
    major_section varchar(60) not null default '',
    updated_at timestamptz not null default now()
);

create table student_timetable_pinned_sessions (
    user_id bigint not null references accounts(user_id) on delete cascade,
    session_id bigint not null references lecture_sessions(id) on delete cascade,
    primary key (user_id, session_id)
);

create index student_timetable_pinned_by_session on student_timetable_pinned_sessions (session_id);
