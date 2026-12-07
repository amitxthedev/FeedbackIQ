package com.feedbackiq.web;

import com.feedbackiq.dto.AdminDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.security.CurrentUserService;
import com.feedbackiq.service.NotificationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final CurrentUserService currentUserService;

    public NotificationController(NotificationService notificationService,
                                  CurrentUserService currentUserService) {
        this.notificationService = notificationService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public CommonDtos.PagedResponse<AdminDtos.NotificationDto> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return notificationService.list(currentUserService.requireUser(), page, size);
    }

    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount() {
        return Map.of("unread", notificationService.unreadCount(currentUserService.requireUser()));
    }

    @PostMapping("/{id}/read")
    public CommonDtos.ApiMessage markRead(@PathVariable Long id) {
        notificationService.markRead(currentUserService.requireUser(), id);
        return new CommonDtos.ApiMessage("Notification marked as read");
    }

    @PostMapping("/read-all")
    public CommonDtos.ApiMessage markAllRead() {
        notificationService.markAllRead(currentUserService.requireUser());
        return new CommonDtos.ApiMessage("All notifications marked as read");
    }
}
