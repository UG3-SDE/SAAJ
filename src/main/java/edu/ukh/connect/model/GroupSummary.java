package edu.ukh.connect.model;

import java.time.LocalDateTime;

/** Public study group details with occupancy and the organizer's display name. */
public record GroupSummary(Long id, String courseTopic, LocalDateTime meetingDateTime,
        String venue, String organizerName, int participantCount, int maxCapacity) {
}
