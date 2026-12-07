package com.feedbackiq.service;

import com.feedbackiq.ai.AiProvider;
import com.feedbackiq.ai.AiProviderRouter;
import com.feedbackiq.ai.LocalMlClient;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.repository.FeedbackAnalysisRepository;
import com.feedbackiq.repository.FeedbackRepository;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.time.Instant;
import java.util.List;

@Service
public class SystemService {

    private final Environment environment;
    private final DataSource dataSource;
    private final AiProviderRouter providerRouter;
    private final LocalMlClient mlClient;
    private final AppProperties properties;
    private final FeedbackRepository feedbackRepository;
    private final FeedbackAnalysisRepository analysisRepository;

    public SystemService(Environment environment, DataSource dataSource, AiProviderRouter providerRouter,
                         LocalMlClient mlClient, AppProperties properties, FeedbackRepository feedbackRepository,
                         FeedbackAnalysisRepository analysisRepository) {
        this.environment = environment;
        this.dataSource = dataSource;
        this.providerRouter = providerRouter;
        this.mlClient = mlClient;
        this.properties = properties;
        this.feedbackRepository = feedbackRepository;
        this.analysisRepository = analysisRepository;
    }

    public CommonDtos.SystemStatusDto status() {
        AiProvider provider = providerRouter.activeProvider();
        LocalMlClient.MlHealth health = mlClient.health();
        long pending = feedbackRepository.countByStatus(FeedbackStatus.PENDING)
                + feedbackRepository.countByStatus(FeedbackStatus.FAILED);
        return new CommonDtos.SystemStatusDto(
                "FeedbackIQ",
                "1.0.0",
                String.join(",", environment.getActiveProfiles()),
                databaseDescription(),
                providerRouter.get(AnalysisProvider.GEMINI).available(),
                providerRouter.get(AnalysisProvider.VERTEX_AI).available(),
                provider.provider().name(),
                mlClient.enabled(),
                health.reachable(),
                health.model(),
                properties.getBigquery().isEnabled(),
                properties.getBigquery().getProjectId(),
                properties.getBigquery().getDataset(),
                properties.getPubsub().isEnabled(),
                properties.getPubsub().getMode(),
                feedbackRepository.count(),
                analysisRepository.count(),
                pending,
                Instant.now());
    }

    public List<CommonDtos.AiProviderStatusDto> providerStatuses() {
        return providerRouter.statuses();
    }

    private String databaseDescription() {
        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData metaData = connection.getMetaData();
            return metaData.getDatabaseProductName() + " " + metaData.getDatabaseProductVersion()
                    + " (" + metaData.getURL() + ")";
        } catch (Exception ex) {
            return "Unavailable: " + ex.getMessage();
        }
    }
}
