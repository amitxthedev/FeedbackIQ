package com.feedbackiq.web;

import com.feedbackiq.dto.AuthDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.security.CurrentUserService;
import com.feedbackiq.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final CurrentUserService currentUserService;

    public AuthController(AuthService authService, CurrentUserService currentUserService) {
        this.authService = authService;
        this.currentUserService = currentUserService;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthDtos.AuthResponse> register(@Valid @RequestBody AuthDtos.RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    public AuthDtos.AuthResponse login(@Valid @RequestBody AuthDtos.LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/logout")
    public CommonDtos.ApiMessage logout() {
        return new CommonDtos.ApiMessage("Signed out. Discard the bearer token on the client.");
    }

    @GetMapping("/me")
    public AuthDtos.UserDto me() {
        return authService.currentUser(currentUserService.requireUser());
    }

    @PutMapping("/profile")
    public AuthDtos.AuthResponse updateProfile(@Valid @RequestBody AuthDtos.UpdateProfileRequest request) {
        return authService.updateProfile(currentUserService.requireUser(), request);
    }

    @PutMapping("/password")
    public CommonDtos.ApiMessage changePassword(@Valid @RequestBody AuthDtos.ChangePasswordRequest request) {
        authService.changePassword(currentUserService.requireUser(), request);
        return new CommonDtos.ApiMessage("Password updated successfully");
    }
}
