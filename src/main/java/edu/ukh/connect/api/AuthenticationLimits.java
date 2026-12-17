package edu.ukh.connect.api;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Applies bounded, per-client authentication limits for a single application instance. */
@Component
class AuthenticationLimits {
    static final long WINDOW = Duration.ofMinutes(1).toNanos();
    static final int MAX_CLIENTS = 10_000;

    private final Map<String, Integer> attempts = new HashMap<>();
    private long windowStart = System.nanoTime();

    synchronized boolean allow(String action, String address, int limit) {
        if (limit <= 0) {
            return false;
        }
        long now = System.nanoTime();
        if (now - windowStart >= WINDOW) {
            attempts.clear();
            windowStart = now;
        }
        String key = action + ":" + (address == null ? "unknown" : address);
        Integer count = attempts.get(key);
        if ((count == null && attempts.size() >= MAX_CLIENTS) || (count != null && count >= limit)) {
            return false;
        }
        attempts.put(key, count == null ? 1 : count + 1);
        return true;
    }

    synchronized void reset() {
        attempts.clear();
        windowStart = System.nanoTime();
    }
}
