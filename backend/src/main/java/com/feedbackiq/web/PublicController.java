package com.feedbackiq.web;

import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.dto.ProductDtos;
import com.feedbackiq.service.IngestionService;
import com.feedbackiq.service.ProductService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Anonymous endpoints used by the embeddable feedback form and the public ingestion API.
 * They are intentionally limited to products with an enabled web form and an active public key.
 */
@RestController
@RequestMapping("/api")
public class PublicController {

    private final ProductService productService;
    private final IngestionService ingestionService;

    public PublicController(ProductService productService, IngestionService ingestionService) {
        this.productService = productService;
        this.ingestionService = ingestionService;
    }

    @GetMapping("/public/products/{publicKey}")
    public ProductDtos.PublicProductDto product(@PathVariable String publicKey) {
        return productService.publicProduct(publicKey);
    }

    @PostMapping("/public/products/{publicKey}/feedback")
    public ResponseEntity<CommonDtos.ApiMessage> submit(@PathVariable String publicKey,
                                                       @Valid @RequestBody FeedbackDtos.PublicFeedbackRequest request) {
        ingestionService.ingestPublic(publicKey, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new CommonDtos.ApiMessage("Thank you. Your feedback has been received."));
    }

    @PostMapping("/ingest/{publicKey}")
    public ResponseEntity<CommonDtos.ApiMessage> ingest(@PathVariable String publicKey,
                                                        @Valid @RequestBody FeedbackDtos.ApiIngestionRequest request) {
        ingestionService.ingestApi(publicKey, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new CommonDtos.ApiMessage("Feedback accepted for analysis."));
    }
}
