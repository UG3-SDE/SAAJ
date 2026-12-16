-- Existing accounts require proof of ownership. Never infer verification from a stored password.
alter table accounts add column email_verified_at timestamptz;

create table email_verifications (
    email varchar(254) primary key,
    flow_id uuid not null unique,
    code_digest bytea,
    sent_at timestamptz not null,
    expires_at timestamptz not null,
    attempts integer not null default 0 check (attempts between 0 and 5),
    verified_at timestamptz,
    window_start timestamptz not null,
    sends integer not null check (sends between 1 and 5),
    check ((verified_at is null) = (code_digest is not null))
);
create index email_verifications_cleanup on email_verifications(window_start);
