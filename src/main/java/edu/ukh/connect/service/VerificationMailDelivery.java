package edu.ukh.connect.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/** Sends registration codes using the configured Spring SMTP transport. */
@Component
public class VerificationMailDelivery {
    private final JavaMailSender sender;
    private final String from;

    /** Reuses the recovery sender unless a separate verification address is configured. */
    public VerificationMailDelivery(ObjectProvider<JavaMailSender> sender,
            @Value("${ukh.verification.from:${ukh.recovery.from:}}") String from) {
        this.sender = sender.getIfAvailable();
        this.from = from.isBlank() ? null : from.strip();
    }

    /** Delivers a committed challenge. Missing mail configuration fails closed. */
    public void send(String email, String code) {
        if (sender == null || from == null) {
            throw new MailSendException("Verification mail is unavailable.");
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Verify your UKH Connect email");
        message.setText("Your UKH Connect verification code is " + code
                + ".\n\nIt expires in 10 minutes. Enter it only in the browser where you requested it."
                + " Never share this code.\n\nIf you did not request this code, you can ignore this email.");
        sender.send(message);
    }
}
