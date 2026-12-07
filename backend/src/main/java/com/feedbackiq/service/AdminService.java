package com.feedbackiq.service;

import com.feedbackiq.domain.AuditLog;
import com.feedbackiq.domain.Role;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.RoleName;
import com.feedbackiq.dto.AdminDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.exception.ApiException;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.AnalysisJobRepository;
import com.feedbackiq.repository.AuditLogRepository;
import com.feedbackiq.repository.FeedbackAnalysisRepository;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.NotificationRepository;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.repository.RoleRepository;
import com.feedbackiq.repository.UserRepository;
import com.feedbackiq.security.CurrentUserService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class AdminService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final ProductRepository productRepository;
    private final FeedbackRepository feedbackRepository;
    private final FeedbackAnalysisRepository analysisRepository;
    private final NotificationRepository notificationRepository;
    private final AuditLogRepository auditLogRepository;
    private final CurrentUserService currentUserService;

    public AdminService(UserRepository userRepository, RoleRepository roleRepository,
                        ProductRepository productRepository, FeedbackRepository feedbackRepository,
                        FeedbackAnalysisRepository analysisRepository, NotificationRepository notificationRepository,
                        AuditLogRepository auditLogRepository, CurrentUserService currentUserService) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.productRepository = productRepository;
        this.feedbackRepository = feedbackRepository;
        this.analysisRepository = analysisRepository;
        this.notificationRepository = notificationRepository;
        this.auditLogRepository = auditLogRepository;
        this.currentUserService = currentUserService;
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<AdminDtos.AdminUserDto> listUsers(String q, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<User> users = q == null || q.isBlank()
                ? userRepository.findAll(pageable)
                : userRepository.findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCase(q.trim(), q.trim(), pageable);
        return CommonDtos.PagedResponse.from(users, this::toDto);
    }

    @Transactional
    public AdminDtos.AdminUserDto updateUser(Long id, AdminDtos.UpdateUserRequest request) {
        User user = userRepository.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
        Set<RoleName> requested = request.roles().stream()
                .filter(java.util.Objects::nonNull)
                .map(value -> {
                    try {
                        return RoleName.valueOf(value.trim().toUpperCase(Locale.ROOT).replace('-', '_'));
                    } catch (IllegalArgumentException ex) {
                        throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_ROLE",
                                "Unknown role: " + value + ". Allowed roles: ADMIN, PRODUCT_MANAGER");
                    }
                })
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (requested.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "ROLE_REQUIRED", "At least one role is required");
        }
        User current = currentUserService.requireUser();
        boolean self = user.getId().equals(current.getId());
        if (self && (!request.enabled() || !requested.contains(RoleName.ADMIN))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SELF_LOCKOUT",
                    "You cannot disable your own account or remove your own ADMIN role");
        }
        List<Role> roles = requested.stream()
                .map(name -> roleRepository.findByName(name)
                        .orElseThrow(() -> new IllegalStateException("Role " + name + " is missing")))
                .toList();
        user.setRoles(new LinkedHashSet<>(roles));
        user.setEnabled(request.enabled());
        userRepository.save(user);
        return toDto(user);
    }

    @Transactional(readOnly = true)
    public AdminDtos.AdminStatsDto stats() {
        long gemini = analysisRepository.countByProvider(AnalysisProvider.GEMINI)
                + analysisRepository.countByProvider(AnalysisProvider.VERTEX_AI);
        long local = analysisRepository.countByProvider(AnalysisProvider.LOCAL_ML)
                + analysisRepository.countByProvider(AnalysisProvider.RULE_BASELINE);
        return new AdminDtos.AdminStatsDto(
                userRepository.count(),
                userRepository.countByEnabledTrue(),
                productRepository.count(),
                feedbackRepository.count(),
                analysisRepository.count(),
                gemini,
                local,
                analysisRepository.countBySuccessFalse(),
                notificationRepository.count());
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<AdminDtos.AuditLogDto> auditLogs(int page, int size) {
        Page<AuditLog> logs = auditLogRepository.findAllByOrderByCreatedAtDesc(
                PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 200)));
        return CommonDtos.PagedResponse.from(logs, log -> new AdminDtos.AuditLogDto(
                log.getId(),
                log.getUser() == null ? "System" : log.getUser().getFullName(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getDetails(),
                log.getIpAddress(),
                log.getCreatedAt()));
    }

    private AdminDtos.AdminUserDto toDto(User user) {
        return new AdminDtos.AdminUserDto(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRoles().stream()
                        .map(role -> role.getName().name())
                        .sorted(Comparator.naturalOrder())
                        .toList(),
                user.isEnabled(),
                productRepository.countByOwnerId(user.getId()),
                user.getCreatedAt(),
                user.getLastLoginAt());
    }
}
