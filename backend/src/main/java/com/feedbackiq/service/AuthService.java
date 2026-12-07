package com.feedbackiq.service;

import com.feedbackiq.domain.Role;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.RoleName;
import com.feedbackiq.dto.AuthDtos;
import com.feedbackiq.exception.ApiException;
import com.feedbackiq.repository.RoleRepository;
import com.feedbackiq.repository.UserRepository;
import com.feedbackiq.security.JwtService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final AuditService auditService;

    public AuthService(UserRepository userRepository, RoleRepository roleRepository, PasswordEncoder passwordEncoder,
                       AuthenticationManager authenticationManager, JwtService jwtService, AuditService auditService) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.auditService = auditService;
    }

    @Transactional
    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_IN_USE", "An account with this email already exists");
        }
        User user = new User();
        user.setFullName(request.fullName().trim());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        Role role = roleRepository.findByName(RoleName.PRODUCT_MANAGER)
                .orElseThrow(() -> new IllegalStateException("PRODUCT_MANAGER role is missing"));
        user.setRoles(new LinkedHashSet<>(Set.of(role)));
        try {
            // saveAndFlush makes the unique-email constraint fail inside this
            // block instead of at transaction commit, so a concurrent signup
            // gets a clear 409 instead of a generic 500.
            user = userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException ex) {
            String cause = ex.getMostSpecificCause().getMessage();
            if (cause != null && cause.toLowerCase(Locale.ROOT).contains("email")) {
                throw new ApiException(HttpStatus.CONFLICT, "EMAIL_IN_USE",
                        "An account with this email already exists");
            }
            throw ex;
        }
        auditService.logForUser(user, "USER_REGISTERED", "User", user.getId(), "Self-service registration");
        return buildAuthResponse(user);
    }

    @Transactional
    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        try {
            authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(email, request.password()));
        } catch (AuthenticationException ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid email or password");
        }
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid email or password"));
        if (!user.isEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_DISABLED", "This account has been disabled");
        }
        user.setLastLoginAt(Instant.now());
        userRepository.save(user);
        auditService.logForUser(user, "USER_LOGIN", "User", user.getId(), "Successful login");
        return buildAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserDto currentUser(User user) {
        return toDto(user);
    }

    @Transactional
    public AuthDtos.AuthResponse updateProfile(User current, AuthDtos.UpdateProfileRequest request) {
        String newEmail = request.email().trim().toLowerCase(Locale.ROOT);
        Long currentId = current.getId();
        userRepository.findByEmailIgnoreCase(newEmail)
                .filter(existing -> !existing.getId().equals(currentId))
                .ifPresent(existing -> {
                    throw new ApiException(HttpStatus.CONFLICT, "EMAIL_IN_USE", "An account with this email already exists");
                });
        current.setFullName(request.fullName().trim());
        current.setEmail(newEmail);
        current = userRepository.save(current);
        auditService.logForUser(current, "PROFILE_UPDATED", "User", current.getId(), "Profile details updated");
        return buildAuthResponse(current);
    }

    @Transactional
    public void changePassword(User current, AuthDtos.ChangePasswordRequest request) {
        if (!passwordEncoder.matches(request.currentPassword(), current.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "The current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), current.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SAME_PASSWORD", "The new password must be different");
        }
        current.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(current);
        auditService.logForUser(current, "PASSWORD_CHANGED", "User", current.getId(), "Password updated");
    }

    public AuthDtos.UserDto toDto(User user) {
        List<String> roleNames = user.getRoles().stream()
                .map(role -> role.getName().name())
                .sorted(Comparator.naturalOrder())
                .toList();
        return new AuthDtos.UserDto(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                new LinkedHashSet<>(roleNames),
                user.isEnabled(),
                user.getCreatedAt(),
                user.getLastLoginAt());
    }

    private AuthDtos.AuthResponse buildAuthResponse(User user) {
        List<String> roles = user.getRoles().stream().map(role -> role.getName().name()).toList();
        String token = jwtService.generateToken(user.getId(), user.getEmail(), roles);
        return new AuthDtos.AuthResponse(token, "Bearer", jwtService.expirationSeconds(), toDto(user));
    }
}
