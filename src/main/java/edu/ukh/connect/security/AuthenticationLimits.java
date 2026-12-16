package edu.ukh.connect.security;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Applies bounded, per-client authentication limits for a single application instance. */
@Component
public class AuthenticationLimits {
    private static final long WINDOW = Duration.ofMinutes(1).toNanos();
    private static final int MAX_CLIENTS = 10_000;
    private final Map<String, Integer> attempts = new HashMap<>();
    private long windowStart = System.nanoTime();

    /** Returns false once a client has exhausted the one-minute budget for this action. */
    public synchronized boolean allow(String action, String address, int limit) {
        long now = System.nanoTime();
        if (now - windowStart >= WINDOW) {
            attempts.clear();
            windowStart = now;
        }
        String key = action + ":" + address;
        Integer count = attempts.get(key);
        if ((count == null && attempts.size() >= MAX_CLIENTS) || (count != null && count >= limit)) {
            return false;
        }
        attempts.put(key, count == null ? 1 : count + 1);
        return true;
    }
}
