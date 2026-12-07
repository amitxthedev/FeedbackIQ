package com.feedbackiq.service;

import com.feedbackiq.domain.Product;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.security.CurrentUserService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductAccessService {

    private final ProductRepository productRepository;
    private final CurrentUserService currentUserService;

    public ProductAccessService(ProductRepository productRepository, CurrentUserService currentUserService) {
        this.productRepository = productRepository;
        this.currentUserService = currentUserService;
    }

    @Transactional(readOnly = true)
    public Product requireProduct(Long productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new NotFoundException("Product not found"));
        if (currentUserService.isAdmin()) {
            return product;
        }
        Long userId = currentUserService.requireUser().getId();
        if (!product.getOwner().getId().equals(userId)) {
            throw new NotFoundException("Product not found");
        }
        return product;
    }

    @Transactional(readOnly = true)
    public Product requirePublicProduct(String publicKey) {
        Product product = productRepository.findByPublicKey(publicKey)
                .orElseThrow(() -> new NotFoundException("Feedback form not found"));
        if (!product.isWebFormEnabled() || product.getStatus() != com.feedbackiq.domain.enums.ProductStatus.ACTIVE) {
            throw new NotFoundException("This feedback form is not accepting responses");
        }
        return product;
    }
}
