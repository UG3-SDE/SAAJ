package edu.ukh.connect.repository;

import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Stores reset-token digests and updates account credentials within the recovery transaction. */
@Repository
@Transactional(propagation = Propagation.MANDATORY)
public class PasswordRecoveryRepository {
    private final JdbcTemplate sql;

    /** Creates the recovery repository on the application's PostgreSQL data source. */
    public PasswordRecoveryRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /**
     * Replaces an account's prior token after the cooldown and returns its stored email if issued.
     * An absent account or a request during the cooldown produces no recipient.
     */
    public Optional<String> issue(String normalizedEmail, String digest, int lifetimeMinutes, int cooldownSeconds) {
        return sql.queryForList("""
                with issued as (
                    insert into password_recovery (user_id, token_digest, requested_at, expires_at)
                    select user_id, ?, current_timestamp, current_timestamp + ? * interval '1 minute'
                    from accounts where lower(email) = ? and password_hash is not null and email_verified_at is not null
                    on conflict (user_id) do update set token_digest = excluded.token_digest,
                        requested_at = excluded.requested_at, expires_at = excluded.expires_at
                    where password_recovery.requested_at <= excluded.requested_at - ? * interval '1 second'
                    returning user_id
                )
                select accounts.email from accounts join issued using (user_id)
                """, String.class, digest, lifetimeMinutes, normalizedEmail, cooldownSeconds).stream().findFirst();
    }

    /** Removes one unexpired token and returns its account ID only once, even across parallel requests. */
    public Optional<Long> consume(String digest) {
        return sql.queryForList("""
                delete from password_recovery r where token_digest = ? and expires_at > current_timestamp
                    and exists (select 1 from accounts a where a.user_id = r.user_id and a.email_verified_at is not null)
                returning user_id
                """, Long.class, digest).stream().findFirst();
    }

    /** Stores the new password hash and advances the version that invalidates existing sign-in sessions. */
    public void replacePassword(Long accountId, String hash) {
        int updated = sql.update("""
                update accounts set password_hash = ?, credential_version = credential_version + 1
                where user_id = ? and email is not null
                """, hash, accountId);
        if (updated != 1) {
            throw new IllegalStateException("Unable to update the recovery account.");
        }
    }
}
