package com.feedbackiq.web;

import com.feedbackiq.dto.AdminDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.service.AdminService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/users")
    public CommonDtos.PagedResponse<AdminDtos.AdminUserDto> users(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return adminService.listUsers(q, page, size);
    }

    @PutMapping("/users/{id}")
    public AdminDtos.AdminUserDto updateUser(@PathVariable Long id,
                                             @Valid @RequestBody AdminDtos.UpdateUserRequest request) {
        return adminService.updateUser(id, request);
    }

    @GetMapping("/stats")
    public AdminDtos.AdminStatsDto stats() {
        return adminService.stats();
    }

    @GetMapping("/audit-logs")
    public CommonDtos.PagedResponse<AdminDtos.AuditLogDto> auditLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return adminService.auditLogs(page, size);
    }
}
