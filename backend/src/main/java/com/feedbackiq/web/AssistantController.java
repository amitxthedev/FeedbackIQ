package com.feedbackiq.web;

import com.feedbackiq.dto.AssistantDtos;
import com.feedbackiq.service.AssistantService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AssistantController {

    private final AssistantService assistantService;

    public AssistantController(AssistantService assistantService) {
        this.assistantService = assistantService;
    }

    @PostMapping("/api/products/{productId}/assistant")
    public AssistantDtos.AssistantResponse ask(@PathVariable Long productId,
                                               @Valid @RequestBody AssistantDtos.AssistantRequest request) {
        return assistantService.ask(productId, request);
    }
}
