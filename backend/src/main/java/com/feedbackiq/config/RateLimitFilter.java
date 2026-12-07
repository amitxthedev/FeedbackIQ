package com.feedbackiq.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.feedbackiq.dto.common.ApiError;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lightweight in-memory rate limiter for public/high-risk endpoints.
 *
 * <p>This protects anonymous feedback/auth surfaces from accidental or abusive bursts.
 * It is intentionally simple (single-node, fixed window) and should be replaced by a
 * shared limiter (e.g. gateway/Redis) for multi-instance production deployments.</p>
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;
    private static final int PUBLIC_POST_LIMIT = 30;   // per IP per minute
    private static final int AUTH_POST_LIMIT = 20;     // per IP per minute

    private final ObjectMapper objectMapper;
    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public RateLimitFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI();
        return !(isPublicFeedbackPost(request, path) || isAuthPost(request, path));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        int limit = isAuthPost(request, path) ? AUTH_POST_LIMIT : PUBLIC_POST_LIMIT;
        String key = (isAuthPost(request, path) ? "auth:" : "public:") + clientIp(request);

        boolean allowed;
        synchronized (hits.computeIfAbsent(key, k -> new ArrayDeque<>())) {
            Deque<Long> q = hits.get(key);
            long now = System.currentTimeMillis();
            while (!q.isEmpty() && now - q.peekFirst() > WINDOW_MS) {
                q.pollFirst();
            }
            allowed = q.size() < limit;
            if (allowed) {
                q.addLast(now);
            }
        }

        if (!allowed) {
            response.setStatus(429);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");
            objectMapper.writeValue(response.getWriter(),
                    new ApiError(Instant.now(), 429, "RATE_LIMITED",
                            "Too many requests. Please wait a moment and try again.", path, null));
            return;
        }
        filterChain.doFilter(request, response);
    }

    private boolean isPublicFeedbackPost(HttpServletRequest request, String path) {
        return "POST".equalsIgnoreCase(request.getMethod())
                && (path.startsWith("/api/public/") || path.startsWith("/api/ingest/"));
    }

    private boolean isAuthPost(HttpServletRequest request, String path) {
        return "POST".equalsIgnoreCase(request.getMethod())
                && ("/api/auth/login".equals(path) || "/api/auth/register".equals(path));
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            // A reverse proxy appends the address it observed, so the last entry is
            // the trustworthy one. Taking the first entry would let a client spoof
            // its own key and bypass the limiter.
            String[] parts = forwarded.split(",");
            String candidate = parts[parts.length - 1].trim();
            if (!candidate.isEmpty()) {
                return candidate;
            }
        }
        return request.getRemoteAddr() == null ? "unknown" : request.getRemoteAddr();
    }
}
