package com.feedbackiq.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.feedbackiq.service.MlService;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administrative ML model management.
 *
 * <p>The {@code /api/admin/**} matcher in {@code SecurityConfig} restricts this
 * controller to users with the ADMIN role, so ordinary users can read the
 * evaluation page but cannot trigger training or roll back a model.</p>
 */
@RestController
@RequestMapping("/api/admin/ml")
public class AdminMlController {

    private final MlService mlService;

    public AdminMlController(MlService mlService) {
        this.mlService = mlService;
    }

    @PostMapping("/retrain")
    public JsonNode retrain(@RequestParam(defaultValue = "false") boolean force) {
        return mlService.retrain(force);
    }

    @PostMapping("/models/{version}/rollback")
    public JsonNode rollback(@PathVariable String version) {
        return mlService.rollback(version);
    }
}
