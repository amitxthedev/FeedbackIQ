package com.feedbackiq.service;

import com.feedbackiq.domain.AuditLog;
import com.feedbackiq.domain.User;
import com.feedbackiq.repository.AuditLogRepository;
import com.feedbackiq.security.CurrentUserService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditLogRepository auditLogRepository;
    private final CurrentUserService currentUserService;

    public AuditService(AuditLogRepository auditLogRepository, CurrentUserService currentUserService) {
        this.auditLogRepository = auditLogRepository;
        this.currentUserService = currentUserService;
    }

    public void log(String action, String entityType, Object entityId, String details) {
        try {
            AuditLog entry = new AuditLog();
            entry.setUser(currentUserService.currentUser().orElse(null));
            entry.setAction(action);
            entry.setEntityType(entityType);
            entry.setEntityId(entityId == null ? null : String.valueOf(entityId));
            entry.setDetails(details);
            entry.setIpAddress(clientIp());
            auditLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Unable to persist audit log for action {}: {}", action, ex.getMessage());
        }
    }

    public void logForUser(User user, String action, String entityType, Object entityId, String details) {
        try {
            AuditLog entry = new AuditLog();
            entry.setUser(user);
            entry.setAction(action);
            entry.setEntityType(entityType);
            entry.setEntityId(entityId == null ? null : String.valueOf(entityId));
            entry.setDetails(details);
            entry.setIpAddress(clientIp());
            auditLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Unable to persist audit log for action {}: {}", action, ex.getMessage());
        }
    }

    private String clientIp() {
        try {
            ServletRequestAttributes attributes = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attributes == null) {
                return null;
            }
            HttpServletRequest request = attributes.getRequest();
            String forwarded = request.getHeader("X-Forwarded-For");
            return forwarded != null && !forwarded.isBlank() ? forwarded.split(",")[0].trim() : request.getRemoteAddr();
        } catch (Exception ex) {
            return null;
        }
    }
}
