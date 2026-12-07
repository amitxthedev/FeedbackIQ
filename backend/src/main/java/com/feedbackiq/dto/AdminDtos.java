package com.feedbackiq.dto;

import com.feedbackiq.domain.enums.NotificationType;
import com.feedbackiq.domain.enums.Severity;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;

public final class AdminDtos {

    private AdminDtos() {
    }

    public record AdminUserDto(
            Long id,
            String fullName,
            String email,
            List<String> roles,
            boolean enabled,
            long productCount,
            Instant createdAt,
            Instant lastLoginAt
    ) {
    }

    public record UpdateUserRequest(
            @NotNull(message = "Roles are required") List<String> roles,
            @NotNull(message = "Enabled flag is required") Boolean enabled
    ) {
    }

    public record AdminStatsDto(
            long totalUsers,
            long activeUsers,
            long totalProducts,
            long totalFeedback,
            long totalAnalyses,
            long geminiAnalyses,
            long localAnalyses,
            long failedAnalyses,
            long totalNotifications
    ) {
    }

    public record AuditLogDto(
            Long id,
            String user,
            String action,
            String entityType,
            String entityId,
            String details,
            String ipAddress,
            Instant createdAt
    ) {
    }

    public record NotificationDto(
            Long id,
            NotificationType type,
            String title,
            String message,
            Severity severity,
            boolean read,
            String link,
            Long productId,
            String productName,
            Instant createdAt
    ) {
    }
}
