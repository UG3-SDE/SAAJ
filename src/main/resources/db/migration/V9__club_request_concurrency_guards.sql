-- Concurrency and uniqueness guards for US-11 club creation proposals.
-- Prevents concurrent submissions or approvals from creating duplicate pending proposals
-- or linking two proposals to the same created club, while preserving SAAJ's clubs table constraints.

create unique index if not exists uq_pending_club_request_name
    on club_creation_requests (lower(trim(name)))
    where status = 'PENDING';

create unique index if not exists uq_club_request_created_club
    on club_creation_requests (created_club_id)
    where created_club_id is not null;
