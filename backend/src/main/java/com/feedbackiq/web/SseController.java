package com.feedbackiq.web;

import com.feedbackiq.domain.User;
import com.feedbackiq.repository.UserRepository;
import com.feedbackiq.security.CurrentUserService;
import com.feedbackiq.service.SseService;
import com.feedbackiq.service.SseTicketService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;

@RestController
public class SseController {

    private final SseService sseService;
    private final SseTicketService sseTicketService;
    private final CurrentUserService currentUserService;
    private final UserRepository userRepository;

    public SseController(SseService sseService, SseTicketService sseTicketService,
                         CurrentUserService currentUserService, UserRepository userRepository) {
        this.sseService = sseService;
        this.sseTicketService = sseTicketService;
        this.currentUserService = currentUserService;
        this.userRepository = userRepository;
    }

    /**
     * Issues a short-lived, single-use SSE ticket. JWT is required for this call (normal Authorization header).
     * The ticket (not the JWT) is then used by EventSource, which cannot set custom headers.
     */
    @PostMapping("/api/events/ticket")
    public Map<String, String> ticket() {
        User user = currentUserService.requireUser();
        return Map.of("ticket", sseTicketService.issue(user), "expiresInSeconds", "60");
    }

    @GetMapping(value = "/api/events/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@RequestParam(name = "ticket", required = false) String ticket) {
        Long userId = sseTicketService.consume(ticket);
        if (userId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Valid SSE ticket required");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return sseService.subscribe(user.getId());
    }
}
