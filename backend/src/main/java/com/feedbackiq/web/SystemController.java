package com.feedbackiq.web;

import com.feedbackiq.config.AppProperties;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.IntegrationDtos;
import com.feedbackiq.service.BigQueryService;
import com.feedbackiq.service.SystemService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/system")
public class SystemController {

    private final SystemService systemService;
    private final BigQueryService bigQueryService;
    private final AppProperties properties;

    public SystemController(SystemService systemService, BigQueryService bigQueryService,
                            AppProperties properties) {
        this.systemService = systemService;
        this.bigQueryService = bigQueryService;
        this.properties = properties;
    }

    @GetMapping("/status")
    public CommonDtos.SystemStatusDto status() {
        return systemService.status();
    }

    @GetMapping("/ai-providers")
    public List<CommonDtos.AiProviderStatusDto> aiProviders() {
        return systemService.providerStatuses();
    }

    @GetMapping("/bigquery")
    public IntegrationDtos.BigQueryStatusDto bigQueryStatus() {
        return bigQueryService.status();
    }

    @PostMapping("/bigquery/sync")
    public IntegrationDtos.BigQuerySyncResultDto syncToBigQuery(@RequestParam Long productId) {
        return bigQueryService.sync(productId);
    }

    @GetMapping("/pubsub")
    public IntegrationDtos.PubSubStatusDto pubSubStatus() {
        AppProperties.PubSub config = properties.getPubsub();
        boolean googleConfigured = config.getProjectId() != null && !config.getProjectId().isBlank();
        String mode = config.isEnabled() && googleConfigured ? "GOOGLE_PUBSUB" : "LOCAL_EVENT_BUS";
        String detail = "GOOGLE_PUBSUB".equals(mode)
                ? "Feedback ingestion events are published to Google Pub/Sub with a local fallback."
                : "Using the in-process Spring event bus. Enable PUBSUB_ENABLED and configure credentials to use Google Pub/Sub.";
        return new IntegrationDtos.PubSubStatusDto(config.isEnabled(), mode, config.getProjectId(),
                config.getTopic(), config.getSubscription(), googleConfigured, detail);
    }
}
