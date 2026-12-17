package edu.ukh.connect.repository;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** PostgreSQL serializes sends, guesses and proof consumption for each normalized address. */
@Repository
public class EmailVerificationRepository {
    private final JdbcTemplate sql;

    public EmailVerificationRepository(JdbcTemplate sql) {
        this.sql = sql;
    }

    /** Reserves the address's send budget before SMTP. A resend replaces the previous proof. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean issue(String email, UUID id, byte[] digest) {
        sql.update("delete from email_verifications where window_start < now() - interval '1 day'");
        return sql.update("""
                insert into email_verifications as v
                    (email, flow_id, code_digest, sent_at, expires_at, window_start, sends)
                values (?, ?, ?, now(), now() + interval '10 minutes', now(), 1)
                on conflict (email) do update set flow_id = excluded.flow_id,
                    code_digest = excluded.code_digest, sent_at = now(), expires_at = excluded.expires_at,
                    attempts = 0, verified_at = null,
                    sends = case when v.window_start <= now() - interval '1 hour' then 1 else v.sends + 1 end,
                    window_start = case when v.window_start <= now() - interval '1 hour' then now() else v.window_start end
                where v.sent_at <= now() - interval '1 minute'
                    and (v.sends < 5 or v.window_start <= now() - interval '1 hour')
                    and (v.verified_at is null or v.expires_at <= now())
                """, email, id, digest) == 1;
    }

    /** Invalidate a failed delivery without touching another request or resetting the send budget. */
    public void deliveryFailed(UUID id) {
        sql.update("update email_verifications set expires_at = now() where flow_id = ?", id);
    }

    /** Failed attempts must commit even when the caller returns a validation error. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean verify(UUID id, byte[] candidate) {
        return sql.queryForList("""
                update email_verifications set
                    attempts = attempts + 1,
                    verified_at = case when code_digest = ? then now() end,
                    expires_at = case when code_digest = ? then now() + interval '10 minutes' else expires_at end,
                    code_digest = case when code_digest = ? then null else code_digest end
                where flow_id = ? and verified_at is null and expires_at > clock_timestamp() and attempts < 5
                returning verified_at is not null
                """, Boolean.class, candidate, candidate, candidate, id).stream().findFirst().orElse(false);
    }

    /** Reports remaining time without revealing account existence before proof. */
    public Optional<Challenge> status(UUID id) {
        return sql.query("""
                select v.email, ceil(extract(epoch from (v.expires_at - now()))) as expires,
                       greatest(0, ceil(extract(epoch from (v.sent_at + interval '1 minute' - now())))) as cooldown,
                       case when v.verified_at is null then 'CODE'
                            when a.user_id is null then 'REGISTER'
                            when a.email_verified_at is null then 'EXISTING'
                            else 'LOGIN' end as step
                from email_verifications v left join accounts a on lower(a.email) = v.email
                where v.flow_id = ? and v.expires_at > now()
                """, (rs, row) -> new Challenge(rs.getString("email"), rs.getString("step"),
                        rs.getInt("cooldown"), rs.getInt("expires")), id).stream().findFirst();
    }

    /** Deletion and account registration or activation must commit or roll back together. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<String> consume(UUID id) {
        return sql.queryForList("""
                delete from email_verifications
                where flow_id = ? and verified_at is not null and expires_at > clock_timestamp()
                returning email
                """, String.class, id).stream().findFirst();
    }

    /** Verification state for the current browser only. */
    public record Challenge(String email, String step, int cooldown, int expires) {}
}
