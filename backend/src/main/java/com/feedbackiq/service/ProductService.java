package com.feedbackiq.service;

import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.IssueStatus;
import com.feedbackiq.domain.enums.ProductStatus;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.ProductDtos;
import com.feedbackiq.exception.ApiException;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.FeatureRequestRepository;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.IssueGroupRepository;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.security.CurrentUserService;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final FeedbackRepository feedbackRepository;
    private final IssueGroupRepository issueGroupRepository;
    private final FeatureRequestRepository featureRequestRepository;
    private final ProductAccessService productAccessService;
    private final CurrentUserService currentUserService;
    private final AppProperties properties;
    private final AuditService auditService;

    public ProductService(ProductRepository productRepository, FeedbackRepository feedbackRepository,
                          IssueGroupRepository issueGroupRepository, FeatureRequestRepository featureRequestRepository,
                          ProductAccessService productAccessService, CurrentUserService currentUserService,
                          AppProperties properties, AuditService auditService) {
        this.productRepository = productRepository;
        this.feedbackRepository = feedbackRepository;
        this.issueGroupRepository = issueGroupRepository;
        this.featureRequestRepository = featureRequestRepository;
        this.productAccessService = productAccessService;
        this.currentUserService = currentUserService;
        this.properties = properties;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<ProductDtos.ProductDto> list(String q, ProductStatus status, int page, int size) {
        User user = currentUserService.requireUser();
        boolean admin = currentUserService.isAdmin();
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Specification<Product> specification = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (!admin) {
                predicates.add(cb.equal(root.get("owner").get("id"), user.getId()));
            }
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), like),
                        cb.like(cb.lower(root.get("description")), like),
                        cb.like(cb.lower(root.get("category")), like)));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<Product> result = productRepository.findAll(specification, pageable);
        return CommonDtos.PagedResponse.from(result, this::toDto);
    }

    @Transactional(readOnly = true)
    public List<ProductDtos.ProductDto> listAll() {
        User user = currentUserService.requireUser();
        List<Product> products = currentUserService.isAdmin()
                ? productRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt"))
                : productRepository.findByOwnerIdOrderByCreatedAtDesc(user.getId());
        return products.stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public ProductDtos.ProductDto get(Long id) {
        return toDto(productAccessService.requireProduct(id));
    }

    @Transactional
    public ProductDtos.ProductDto create(ProductDtos.ProductRequest request) {
        User user = currentUserService.requireUser();
        String name = request.name().trim();
        if (productRepository.findByOwnerIdOrderByCreatedAtDesc(user.getId()).stream()
                .anyMatch(p -> p.getName().equalsIgnoreCase(name) && p.getStatus() != ProductStatus.ARCHIVED)) {
            throw new ApiException(HttpStatus.CONFLICT, "PRODUCT_EXISTS", "You already have a product with this name");
        }
        Product product = new Product();
        product.setName(name);
        product.setDescription(request.description());
        product.setCategory(request.category());
        product.setIndustry(request.industry());
        product.setStatus(request.status() == null ? ProductStatus.ACTIVE : request.status());
        product.setAutoAnalyze(request.autoAnalyze() == null || request.autoAnalyze());
        product.setWebFormEnabled(request.webFormEnabled() == null || request.webFormEnabled());
        product.setPublicKey(UUID.randomUUID().toString());
        product.setOwner(user);
        product = productRepository.save(product);
        auditService.log("PRODUCT_CREATED", "Product", product.getId(), "Created product " + product.getName());
        return toDto(product);
    }

    @Transactional
    public ProductDtos.ProductDto update(Long id, ProductDtos.ProductRequest request) {
        Product product = productAccessService.requireProduct(id);
        product.setName(request.name().trim());
        product.setDescription(request.description());
        product.setCategory(request.category());
        product.setIndustry(request.industry());
        if (request.status() != null) {
            product.setStatus(request.status());
        }
        if (request.autoAnalyze() != null) {
            product.setAutoAnalyze(request.autoAnalyze());
        }
        if (request.webFormEnabled() != null) {
            product.setWebFormEnabled(request.webFormEnabled());
        }
        product = productRepository.save(product);
        auditService.log("PRODUCT_UPDATED", "Product", product.getId(), "Updated product " + product.getName());
        return toDto(product);
    }

    @Transactional
    public ProductDtos.ProductDto archive(Long id) {
        Product product = productAccessService.requireProduct(id);
        long feedbackCount = feedbackRepository.countByProductId(id);
        if (feedbackCount == 0) {
            productRepository.delete(product);
            auditService.log("PRODUCT_DELETED", "Product", id, "Deleted product with no feedback");
            return null;
        }
        product.setStatus(ProductStatus.ARCHIVED);
        product.setWebFormEnabled(false);
        productRepository.save(product);
        auditService.log("PRODUCT_ARCHIVED", "Product", id, "Archived product " + product.getName());
        return toDto(product);
    }

    @Transactional
    public ProductDtos.ProductDto regeneratePublicKey(Long id) {
        Product product = productAccessService.requireProduct(id);
        product.setPublicKey(UUID.randomUUID().toString());
        productRepository.save(product);
        auditService.log("PRODUCT_KEY_ROTATED", "Product", id, "Rotated public feedback key");
        return toDto(product);
    }

    @Transactional(readOnly = true)
    public ProductDtos.PublicProductDto publicProduct(String publicKey) {
        Product product = productAccessService.requirePublicProduct(publicKey);
        return new ProductDtos.PublicProductDto(product.getId(), product.getName(), product.getDescription(),
                product.getCategory(), product.getIndustry(), product.isWebFormEnabled());
    }

    @Transactional(readOnly = true)
    public Product requireEntity(Long id) {
        return productAccessService.requireProduct(id);
    }

    public ProductDtos.ProductDto toDto(Product product) {
        long feedbackCount = feedbackRepository.countByProductId(product.getId());
        long openIssues = issueGroupRepository.findByProductIdOrderByPriorityScoreDescLastSeenAtDesc(product.getId())
                .stream().filter(issue -> issue.getStatus() != IssueStatus.RESOLVED).count();
        long featureRequests = featureRequestRepository.countByProductId(product.getId());
        return new ProductDtos.ProductDto(
                product.getId(),
                product.getName(),
                product.getDescription(),
                product.getCategory(),
                product.getIndustry(),
                product.getStatus(),
                product.getPublicKey(),
                product.isAutoAnalyze(),
                product.isWebFormEnabled(),
                product.isDemoData(),
                feedbackCount,
                openIssues,
                featureRequests,
                properties.getPublicBaseUrl().replaceAll("/$", "") + "/public/feedback/" + product.getPublicKey(),
                product.getCreatedAt(),
                product.getUpdatedAt());
    }
}
