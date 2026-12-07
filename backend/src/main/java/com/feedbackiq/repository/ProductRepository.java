package com.feedbackiq.repository;

import com.feedbackiq.domain.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {
    Page<Product> findByOwnerId(Long ownerId, Pageable pageable);

    List<Product> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);

    Optional<Product> findByIdAndOwnerId(Long id, Long ownerId);

    Optional<Product> findByPublicKey(String publicKey);

    long countByOwnerId(Long ownerId);

    long countByStatus(com.feedbackiq.domain.enums.ProductStatus status);

    Optional<Product> findFirstByDemoDataTrueOrderByCreatedAtAsc();

    long countByDemoDataTrue();
}
