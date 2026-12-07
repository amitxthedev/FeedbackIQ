package com.feedbackiq.web;

import com.feedbackiq.domain.enums.ProductStatus;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.ProductDtos;
import com.feedbackiq.service.ProductService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    public CommonDtos.PagedResponse<ProductDtos.ProductDto> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) ProductStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        return productService.list(q, status, page, size);
    }

    @GetMapping("/all")
    public List<ProductDtos.ProductDto> listAll() {
        return productService.listAll();
    }

    @GetMapping("/{id}")
    public ProductDtos.ProductDto get(@PathVariable Long id) {
        return productService.get(id);
    }

    @PostMapping
    public ResponseEntity<ProductDtos.ProductDto> create(@Valid @RequestBody ProductDtos.ProductRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.create(request));
    }

    @PutMapping("/{id}")
    public ProductDtos.ProductDto update(@PathVariable Long id, @Valid @RequestBody ProductDtos.ProductRequest request) {
        return productService.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> archive(@PathVariable Long id) {
        productService.archive(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/public-key")
    public ProductDtos.ProductDto regenerateKey(@PathVariable Long id) {
        return productService.regeneratePublicKey(id);
    }
}
