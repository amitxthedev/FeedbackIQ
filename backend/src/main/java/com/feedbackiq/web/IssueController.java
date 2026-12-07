package com.feedbackiq.web;

import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.service.IssueGroupService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class IssueController {

    private final IssueGroupService issueGroupService;

    public IssueController(IssueGroupService issueGroupService) {
        this.issueGroupService = issueGroupService;
    }

    @GetMapping("/api/products/{productId}/issues")
    public List<AnalyticsDtos.IssueDto> list(@PathVariable Long productId) {
        return issueGroupService.list(productId);
    }

    @PostMapping("/api/products/{productId}/issues/rebuild")
    public AnalyticsDtos.RebuildIssuesResult rebuild(@PathVariable Long productId) {
        return issueGroupService.rebuild(productId);
    }

    @GetMapping("/api/products/{productId}/issues/duplicates")
    public List<AnalyticsDtos.DuplicateClusterDto> duplicates(
            @PathVariable Long productId,
            @RequestParam(defaultValue = "0.62") double threshold,
            @RequestParam(defaultValue = "10") int limit) {
        return issueGroupService.duplicateClusters(productId, threshold, limit);
    }

    @GetMapping("/api/products/{productId}/issues/{issueId}")
    public AnalyticsDtos.IssueDetailDto detail(@PathVariable Long productId, @PathVariable Long issueId) {
        return issueGroupService.detail(productId, issueId);
    }

    @PatchMapping("/api/products/{productId}/issues/{issueId}/status")
    public AnalyticsDtos.IssueDto updateStatus(@PathVariable Long productId,
                                               @PathVariable Long issueId,
                                               @Valid @RequestBody AnalyticsDtos.IssueStatusRequest request) {
        return issueGroupService.updateStatus(productId, issueId, request.status());
    }
}
