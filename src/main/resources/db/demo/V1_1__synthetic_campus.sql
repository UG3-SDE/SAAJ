-- Flyway applies this fixture once to dedicated development and test databases.
do $$
declare
    admin_account bigint;
    first_student bigint;
    second_student bigint;
    movie bigint;
    engineering bigint;
    sports bigint;
    study_id bigint;
begin
    insert into accounts(display_name) values ('Demo administrator') returning user_id into admin_account;
    insert into administrators values (admin_account);
    insert into accounts(display_name) values ('Demo organizer') returning user_id into first_student;
    insert into accounts(display_name) values ('Demo participant') returning user_id into second_student;
    insert into students values (first_student, 'Engineering', 3), (second_student, 'Science', 2);
    insert into clubs(name, category, description)
        values ('UKH Movie Club', 'Movie', 'Weekly film screenings, discussions, and student cinema nights.') returning club_id into movie;
    insert into clubs(name, category, description)
        values ('UKH Engineering Club', 'Engineering', 'Hands-on robotics builds, coding workshops, and technical project talks.') returning club_id into engineering;
    insert into clubs(name, category, description)
        values ('UKH Sports Club', 'Sports', 'Campus football, basketball, and fitness sessions open to all students.') returning club_id into sports;
    insert into clubs(name, category, description)
        values ('UKH Medical Club', 'Medical', 'Campus health awareness campaigns, seminars, and peer study circles.');

    insert into club_memberships(club_id, student_id) values
        (movie, first_student), (movie, second_student), (engineering, second_student),
        (engineering, first_student), (sports, second_student);
    insert into club_leaders values (movie, first_student), (engineering, second_student);
    insert into study_groups(course_topic, meeting_date_time, venue, max_capacity, organizer_id, club_id, status)
        values ('CSE301 Software Engineering Review', date_trunc('day',now() at time zone 'Asia/Baghdad')
            + interval '2 days 14 hours', 'Building B - Room 204', 6, first_student, engineering, 'OPEN')
        returning id into study_id;
    insert into group_participants values (study_id, first_student);
    insert into study_groups(course_topic, meeting_date_time, venue, max_capacity, organizer_id, status)
        values ('MATH201 Linear Algebra Problem Session', date_trunc('day',now() at time zone 'Asia/Baghdad')
            + interval '4 days 16 hours 30 minutes', 'Library Study Room 3', 4, second_student, 'OPEN')
        returning id into study_id;
    insert into group_participants values (study_id, second_student);
end $$;
