alter table moderation_records
    add column historical_announcement_id bigint;

update moderation_records
set historical_announcement_id = announcement_id
where action = 'HIDE_ANNOUNCEMENT';

alter table moderation_records
    drop constraint moderation_records_announcement_id_fkey,
    drop constraint moderation_records_check,
    add constraint moderation_records_announcement_id_fkey
        foreign key (announcement_id) references announcements on delete set null,
    add constraint moderation_records_target_check check (
        (action = 'HIDE_ANNOUNCEMENT'
            and historical_announcement_id is not null
            and (announcement_id is null or announcement_id = historical_announcement_id)
            and group_id is null)
        or (action in ('CANCEL_GROUP', 'ARCHIVE_GROUP')
            and announcement_id is null
            and historical_announcement_id is null
            and group_id is not null)
    );
