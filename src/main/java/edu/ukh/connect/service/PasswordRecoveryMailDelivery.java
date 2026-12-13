package edu.ukh.connect.service;

import edu.ukh.connect.model.User;
import edu.ukh.connect.service.PasswordRecoveryService.ResetRequested;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/** Queues committed password reset emails for delivery through the configured SMTP server. */
@Component
public class PasswordRecoveryMailDelivery {
    private static final Logger LOG = LoggerFactory.getLogger(PasswordRecoveryMailDelivery.class);
    private static final int MAIL_QUEUE_CAPACITY = 32;

    private final JavaMailSender mailSender;
    private final String from;
    private final URI resetPage;
    private final ThreadPoolExecutor worker = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(MAIL_QUEUE_CAPACITY),
            Thread.ofPlatform().daemon().name("password-recovery-mail-", 0).factory());

    /** Configures an optional transport and builds links from the configured public origin. */
    public PasswordRecoveryMailDelivery(ObjectProvider<JavaMailSender> mailSender,
            @Value("${ukh.recovery.public-base-url:}") String publicBaseUrl,
            @Value("${ukh.recovery.from:}") String from) {
        this.mailSender = mailSender.getIfAvailable();
        if (publicBaseUrl.isBlank() && from.isBlank()) {
            this.from = null;
            this.resetPage = null;
            return;
        }
        if (this.mailSender == null || publicBaseUrl.isBlank() || from.isBlank()) {
            throw new IllegalArgumentException("Set the SMTP host, password recovery sender and public app origin together.");
        }
        User.normalizeEmail(from);
        this.from = from.strip();
        this.resetPage = resetPage(publicBaseUrl);
    }

    /** Schedules delivery only after the recovery token transaction commits. */
    @TransactionalEventListener
    public void deliver(ResetRequested request) {
        if (resetPage == null) {
            return;
        }
        try {
            worker.execute(() -> send(request));
        } catch (RejectedExecutionException busy) {
            LOG.warn("Password recovery email could not be queued.");
        }
    }

    private void send(ResetRequested request) {
        SimpleMailMessage mail = new SimpleMailMessage();
        mail.setFrom(from);
        mail.setTo(request.recipient());
        mail.setSubject("Reset your UKH Connect password");
        mail.setText("Use this link to reset your UKH Connect password. The link expires in 20 minutes.\n\n"
                + resetPage + "#token=" + request.token()
                + "\n\nIf you did not request a password reset, you can ignore this email.");
        try {
            mailSender.send(mail);
        } catch (MailException failure) {
            LOG.warn("Password recovery email could not be delivered.");
        }
    }

    private static URI resetPage(String value) {
        URI origin = URI.create(value.strip());
        String host = origin.getHost();
        boolean loopback = "localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host)
                || "[::1]".equals(host);
        boolean secure = "https".equalsIgnoreCase(origin.getScheme())
                || ("http".equalsIgnoreCase(origin.getScheme()) && loopback);
        if (!secure || host == null || origin.getUserInfo() != null || origin.getQuery() != null
                || origin.getFragment() != null || !origin.getPath().isEmpty() && !"/".equals(origin.getPath())) {
            throw new IllegalArgumentException("Set password recovery to the public HTTPS origin of UKH Connect.");
        }
        return origin.resolve("/update-password");
    }

    @PreDestroy
    void shutdown() {
        worker.shutdownNow();
    }
}
