package com.feedbackiq.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.Set;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank(message = "Full name is required")
            @Size(max = 120, message = "Full name must be at most 120 characters")
            String fullName,
            @NotBlank(message = "Email is required")
            @Email(message = "Enter a valid email address")
            @Size(max = 190)
            String email,
            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 72, message = "Password must be between 8 and 72 characters")
            @Pattern(regexp = ".*[A-Za-z].*", message = "Password must contain a letter")
            @Pattern(regexp = ".*\\d.*", message = "Password must contain a number")
            String password
    ) {
    }

    public record LoginRequest(
            @NotBlank(message = "Email is required") @Email(message = "Enter a valid email address") String email,
            @NotBlank(message = "Password is required") String password
    ) {
    }

    public record AuthResponse(String token, String tokenType, long expiresIn, UserDto user) {
    }

    public record UserDto(
            Long id,
            String fullName,
            String email,
            Set<String> roles,
            boolean enabled,
            Instant createdAt,
            Instant lastLoginAt
    ) {
    }

    public record UpdateProfileRequest(
            @NotBlank(message = "Full name is required")
            @Size(max = 120)
            String fullName,
            @NotBlank(message = "Email is required")
            @Email(message = "Enter a valid email address")
            String email
    ) {
    }

    public record ChangePasswordRequest(
            @NotBlank(message = "Current password is required") String currentPassword,
            @NotBlank(message = "New password is required")
            @Size(min = 8, max = 72, message = "Password must be between 8 and 72 characters")
            @Pattern(regexp = ".*[A-Za-z].*", message = "Password must contain a letter")
            @Pattern(regexp = ".*\\d.*", message = "Password must contain a number")
            String newPassword
    ) {
    }
}
