package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.ProductStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(
        name = "products",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = "public_key"),
                @UniqueConstraint(columnNames = {"owner_id", "name"})
        },
        indexes = {
                @Index(name = "idx_products_status", columnList = "status"),
                @Index(name = "idx_products_created_at", columnList = "created_at")
        }
)
public class Product extends BaseEntity {

    @Column(name = "name", nullable = false, length = 150)
    private String name;

    @Column(name = "description", length = 2000)
    private String description;

    @Column(name = "category", length = 100)
    private String category;

    @Column(name = "industry", length = 100)
    private String industry;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ProductStatus status = ProductStatus.ACTIVE;

    @Column(name = "public_key", nullable = false, length = 36)
    private String publicKey;

    @Column(name = "auto_analyze", nullable = false)
    private boolean autoAnalyze = true;

    @Column(name = "web_form_enabled", nullable = false)
    private boolean webFormEnabled = true;

    @Column(name = "demo_data", nullable = false)
    private boolean demoData = false;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;
}
