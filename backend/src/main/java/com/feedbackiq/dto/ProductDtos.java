package com.feedbackiq.dto;

import com.feedbackiq.domain.enums.ProductStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class ProductDtos {

    private ProductDtos() {
    }

    public record ProductRequest(
            @NotBlank(message = "Product name is required")
            @Size(max = 150, message = "Product name must be at most 150 characters")
            String name,
            @Size(max = 2000, message = "Description must be at most 2000 characters")
            String description,
            @Size(max = 100) String category,
            @Size(max = 100) String industry,
            ProductStatus status,
            Boolean autoAnalyze,
            Boolean webFormEnabled
    ) {
    }

    public record ProductDto(
            Long id,
            String name,
            String description,
            String category,
            String industry,
            ProductStatus status,
            String publicKey,
            boolean autoAnalyze,
            boolean webFormEnabled,
            boolean demoData,
            long feedbackCount,
            long openIssueCount,
            long featureRequestCount,
            String webFormUrl,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record PublicProductDto(
            Long id,
            String name,
            String description,
            String category,
            String industry,
            boolean webFormEnabled
    ) {
    }
}
