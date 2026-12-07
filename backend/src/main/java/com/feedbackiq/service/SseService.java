package com.feedbackiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class SseService {

    private static final Logger log = LoggerFactory.getLogger(SseService.class);
    private static final long TIMEOUT_MS = 5 * 60 * 1000L;

    private final ObjectMapper objectMapper;
    private final Map<Long, CopyOnWriteArrayList<SseEmitter>> emittersByUser = new ConcurrentHashMap<>();

    public SseService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public SseEmitter subscribe(Long userId) {
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        emittersByUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>()).add(emitter);
        emitter.onCompletion(() -> remove(userId, emitter));
        emitter.onTimeout(() -> remove(userId, emitter));
        emitter.onError(e -> remove(userId, emitter));
        send(emitter, "system.status", Map.of(
                "type", "system.status",
                "eventId", UUID.randomUUID().toString(),
                "timestamp", Instant.now().toString(),
                "status", "connected"
        ));
        return emitter;
    }

    public void sendToUsers(Set<Long> userIds, String type, Map<String, Object> payload) {
        if (userIds == null || userIds.isEmpty()) return;
        Map<String, Object> event = new ConcurrentHashMap<>(payload);
        event.put("type", type);
        event.putIfAbsent("eventId", UUID.randomUUID().toString());
        event.putIfAbsent("timestamp", Instant.now().toString());
        for (Long userId : userIds) {
            List<SseEmitter> list = emittersByUser.get(userId);
            if (list == null) continue;
            for (SseEmitter emitter : list) {
                send(emitter, type, event);
            }
        }
    }

    @Scheduled(fixedRate = 25000)
    public void heartbeat() {
        if (emittersByUser.isEmpty()) return;
        Map<String, Object> payload = Map.of(
                "type", "system.heartbeat",
                "eventId", UUID.randomUUID().toString(),
                "timestamp", Instant.now().toString()
        );
        emittersByUser.forEach((userId, list) -> {
            for (SseEmitter emitter : list) {
                send(emitter, "system.heartbeat", payload);
            }
        });
    }

    private void send(SseEmitter emitter, String name, Object payload) {
        try {
            emitter.send(SseEmitter.event().name(name).data(objectMapper.writeValueAsString(payload)));
        } catch (Exception e) {
            try { emitter.complete(); } catch (Exception ignored) { }
        }
    }

    private void remove(Long userId, SseEmitter emitter) {
        List<SseEmitter> list = emittersByUser.get(userId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByUser.remove(userId);
            }
        }
    }
}
