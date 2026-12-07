package com.feedbackiq.service;

import com.feedbackiq.domain.Notification;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.NotificationType;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.dto.AdminDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.repository.NotificationRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Transactional
    public void notifyUser(User user, Product product, NotificationType type, String title, String message,
                           Severity severity, String link) {
        if (user == null) {
            return;
        }
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setProduct(product);
        notification.setType(type);
        notification.setTitle(title.length() > 200 ? title.substring(0, 200) : title);
        notification.setMessage(message);
        notification.setSeverity(severity);
        notification.setLink(link);
        notification.setRead(false);
        notificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<AdminDtos.NotificationDto> list(User user, int page, int size) {
        Page<Notification> result = notificationRepository.findByUserIdOrderByCreatedAtDesc(
                user.getId(), PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100)));
        return CommonDtos.PagedResponse.from(result, this::toDto);
    }

    @Transactional(readOnly = true)
    public long unreadCount(User user) {
        return notificationRepository.countByUserIdAndReadFalse(user.getId());
    }

    @Transactional
    public void markRead(User user, Long id) {
        notificationRepository.findByIdAndUserId(id, user.getId()).ifPresent(notification -> {
            notification.setRead(true);
            notificationRepository.save(notification);
        });
    }

    @Transactional
    public void markAllRead(User user) {
        Page<Notification> page = notificationRepository.findByUserIdOrderByCreatedAtDesc(
                user.getId(), PageRequest.of(0, 500));
        page.getContent().forEach(notification -> notification.setRead(true));
        notificationRepository.saveAll(page.getContent());
    }

    public AdminDtos.NotificationDto toDto(Notification notification) {
        return new AdminDtos.NotificationDto(
                notification.getId(),
                notification.getType(),
                notification.getTitle(),
                notification.getMessage(),
                notification.getSeverity(),
                notification.isRead(),
                notification.getLink(),
                notification.getProduct() == null ? null : notification.getProduct().getId(),
                notification.getProduct() == null ? null : notification.getProduct().getName(),
                notification.getCreatedAt());
    }
}
