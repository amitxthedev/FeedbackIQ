package com.feedbackiq.service;

import com.feedbackiq.domain.User;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class SseTicketService {

    private static final long TTL_SECONDS = 60;

    private final Map<String, Ticket> tickets = new ConcurrentHashMap<>();

    public String issue(User user) {
        cleanup();
        String value = UUID.randomUUID().toString();
        tickets.put(value, new Ticket(user.getId(), Instant.now().plusSeconds(TTL_SECONDS)));
        return value;
    }

    public Long consume(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        cleanup();
        Ticket ticket = tickets.remove(value);
        if (ticket == null || ticket.expiresAt().isBefore(Instant.now())) {
            return null;
        }
        return ticket.userId();
    }

    private void cleanup() {
        Instant now = Instant.now();
        tickets.entrySet().removeIf(e -> e.getValue().expiresAt().isBefore(now));
    }

    private record Ticket(Long userId, Instant expiresAt) {}
}
