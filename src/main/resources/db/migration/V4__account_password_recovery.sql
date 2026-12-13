alter table accounts add column credential_version bigint not null default 0;

create table password_recovery (
    user_id bigint primary key references accounts(user_id) on delete cascade,
    token_digest text not null unique check (token_digest ~ '^[0-9a-f]{64}$'),
    requested_at timestamptz not null,
    expires_at timestamptz not null,
    check (expires_at > requested_at)
);
