package com.feedbackiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.Credentials;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.bigquery.BigQuery;
import com.google.cloud.bigquery.BigQueryException;
import com.google.cloud.bigquery.BigQueryOptions;
import com.google.cloud.bigquery.DatasetId;
import com.google.cloud.bigquery.DatasetInfo;
import com.google.cloud.bigquery.Field;
import com.google.cloud.bigquery.InsertAllRequest;
import com.google.cloud.bigquery.InsertAllResponse;
import com.google.cloud.bigquery.Schema;
import com.google.cloud.bigquery.StandardSQLTypeName;
import com.google.cloud.bigquery.StandardTableDefinition;
import com.google.cloud.bigquery.TableId;
import com.google.cloud.bigquery.TableInfo;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.Feedback;
import com.feedbackiq.dto.IntegrationDtos;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.util.TextUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * BigQuery analytics export. When BIGQUERY_ENABLED=true and a project id is configured the
 * adapter streams rows to a BigQuery table using Application Default Credentials or the
 * configured service-account file. Without cloud configuration the same rows are written as
 * newline-delimited JSON to the local export directory so the pipeline is still demonstrable.
 * The result always states which mode actually ran.
 */
@Service
public class BigQueryService {

    private static final Logger log = LoggerFactory.getLogger(BigQueryService.class);
    private static final String TABLE = "feedback_events";

    private final AppProperties properties;
    private final FeedbackRepository feedbackRepository;
    private final ProductAccessService productAccessService;
    private final ObjectMapper objectMapper;

    public BigQueryService(AppProperties properties, FeedbackRepository feedbackRepository,
                           ProductAccessService productAccessService, ObjectMapper objectMapper) {
        this.properties = properties;
        this.feedbackRepository = feedbackRepository;
        this.productAccessService = productAccessService;
        this.objectMapper = objectMapper;
    }

    public IntegrationDtos.BigQueryStatusDto status() {
        AppProperties.BigQuery config = properties.getBigquery();
        boolean configured = config.getProjectId() != null && !config.getProjectId().isBlank();
        String mode = config.isEnabled() && configured ? "GOOGLE_BIGQUERY" : "LOCAL_NDJSON_EXPORT";
        String detail = config.isEnabled()
                ? configured
                ? "BigQuery is enabled and project " + config.getProjectId() + " is configured."
                : "BIGQUERY_ENABLED is true but BIGQUERY_PROJECT_ID is empty. Local export fallback will be used."
                : "BigQuery is disabled. Sync writes NDJSON files to " + config.getLocalExportDir() + ".";
        return new IntegrationDtos.BigQueryStatusDto(config.isEnabled(), configured, config.getProjectId(),
                config.getDataset(), config.getLocation(), mode, detail, Instant.now());
    }

    @Transactional(readOnly = true)
    public IntegrationDtos.BigQuerySyncResultDto sync(Long productId) {
        productAccessService.requireProduct(productId);
        List<Feedback> feedback = feedbackRepository.findByProductIdOrderBySubmittedAtDesc(
                productId, PageRequest.of(0, 5000));
        List<Map<String, Object>> rows = feedback.stream().map(this::row).toList();
        int analysisRows = (int) feedback.stream().filter(item -> item.getAnalyzedAt() != null).count();
        AppProperties.BigQuery config = properties.getBigquery();
        boolean configured = config.getProjectId() != null && !config.getProjectId().isBlank();
        if (config.isEnabled() && configured) {
            return uploadToBigQuery(productId, rows, analysisRows);
        }
        return writeLocal(productId, rows, analysisRows);
    }

    private IntegrationDtos.BigQuerySyncResultDto uploadToBigQuery(Long productId, List<Map<String, Object>> rows,
                                                                    int analysisRows) {
        AppProperties.BigQuery config = properties.getBigquery();
        try {
            BigQuery bigQuery = bigQuery();
            DatasetId datasetId = DatasetId.of(config.getProjectId(), config.getDataset());
            if (bigQuery.getDataset(datasetId) == null) {
                bigQuery.create(DatasetInfo.newBuilder(datasetId).setLocation(config.getLocation()).build());
            }
            TableId tableId = TableId.of(config.getProjectId(), config.getDataset(), TABLE);
            if (bigQuery.getTable(tableId) == null) {
                Schema schema = Schema.of(
                        Field.of("feedback_id", StandardSQLTypeName.INT64),
                        Field.of("product_id", StandardSQLTypeName.INT64),
                        Field.of("product_name", StandardSQLTypeName.STRING),
                        Field.of("source_type", StandardSQLTypeName.STRING),
                        Field.of("text", StandardSQLTypeName.STRING),
                        Field.of("sentiment", StandardSQLTypeName.STRING),
                        Field.of("category", StandardSQLTypeName.STRING),
                        Field.of("topic", StandardSQLTypeName.STRING),
                        Field.of("urgency", StandardSQLTypeName.STRING),
                        Field.of("severity", StandardSQLTypeName.STRING),
                        Field.of("rating", StandardSQLTypeName.INT64),
                        Field.of("submitted_at", StandardSQLTypeName.TIMESTAMP),
                        Field.of("analysis_provider", StandardSQLTypeName.STRING),
                        Field.of("analysis_confidence", StandardSQLTypeName.FLOAT64),
                        Field.of("summary", StandardSQLTypeName.STRING));
                bigQuery.create(TableInfo.newBuilder(tableId, StandardTableDefinition.of(schema)).build());
            }
            int uploaded = 0;
            for (int start = 0; start < rows.size(); start += 500) {
                List<Map<String, Object>> chunk = rows.subList(start, Math.min(start + 500, rows.size()));
                List<InsertAllRequest.RowToInsert> insertRows = chunk.stream()
                        .map(InsertAllRequest.RowToInsert::of)
                        .toList();
                InsertAllRequest request = InsertAllRequest.newBuilder(tableId).setRows(insertRows).build();
                InsertAllResponse response = bigQuery.insertAll(request);
                if (response.hasErrors()) {
                    String detail = response.getInsertErrors().entrySet().stream().limit(3)
                            .map(entry -> "row " + entry.getKey() + ": " + entry.getValue())
                            .reduce((a, b) -> a + "; " + b).orElse("unknown insert error");
                    return new IntegrationDtos.BigQuerySyncResultDto("GOOGLE_BIGQUERY", false,
                            config.getProjectId() + "." + config.getDataset() + "." + TABLE,
                            uploaded, analysisRows, "BigQuery rejected rows: " + detail, Instant.now());
                }
                uploaded += chunk.size();
            }
            return new IntegrationDtos.BigQuerySyncResultDto("GOOGLE_BIGQUERY", true,
                    config.getProjectId() + "." + config.getDataset() + "." + TABLE,
                    uploaded, analysisRows, "Streamed " + uploaded + " feedback rows to BigQuery.",
                    Instant.now());
        } catch (Exception ex) {
            log.warn("BigQuery sync failed for product {}: {}", productId, ex.getMessage());
            return new IntegrationDtos.BigQuerySyncResultDto("GOOGLE_BIGQUERY", false,
                    config.getProjectId() + "." + config.getDataset() + "." + TABLE,
                    0, analysisRows, "BigQuery sync failed: " + ex.getMessage(), Instant.now());
        }
    }

    private IntegrationDtos.BigQuerySyncResultDto writeLocal(Long productId, List<Map<String, Object>> rows,
                                                              int analysisRows) {
        try {
            Path directory = Paths.get(properties.getBigquery().getLocalExportDir());
            Files.createDirectories(directory);
            String timestamp = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss")
                    .withZone(java.time.ZoneOffset.UTC).format(Instant.now());
            Path target = directory.resolve("feedback-product-" + productId + "-" + timestamp + ".ndjson");
            StringBuilder builder = new StringBuilder();
            for (Map<String, Object> row : rows) {
                builder.append(objectMapper.writeValueAsString(row)).append('\n');
            }
            Files.writeString(target, builder.toString(), StandardCharsets.UTF_8);
            return new IntegrationDtos.BigQuerySyncResultDto("LOCAL_NDJSON_EXPORT", false,
                    target.toAbsolutePath().toString(), rows.size(), analysisRows,
                    "BigQuery is not configured, so " + rows.size() + " rows were exported as NDJSON to "
                            + target.toAbsolutePath() + ". Configure BIGQUERY_ENABLED and BIGQUERY_PROJECT_ID "
                            + "with Google credentials to stream to BigQuery.", Instant.now());
        } catch (Exception ex) {
            return new IntegrationDtos.BigQuerySyncResultDto("LOCAL_NDJSON_EXPORT", false, null,
                    0, analysisRows, "Local export failed: " + ex.getMessage(), Instant.now());
        }
    }

    private BigQuery bigQuery() throws Exception {
        AppProperties.BigQuery config = properties.getBigquery();
        BigQueryOptions.Builder builder = BigQueryOptions.newBuilder().setProjectId(config.getProjectId());
        if (config.getCredentialsPath() != null && !config.getCredentialsPath().isBlank()) {
            try (FileInputStream stream = new FileInputStream(config.getCredentialsPath())) {
                Credentials credentials = GoogleCredentials.fromStream(stream)
                        .createScoped("https://www.googleapis.com/auth/cloud-platform");
                builder.setCredentials(credentials);
            }
        } else {
            builder.setCredentials(GoogleCredentials.getApplicationDefault()
                    .createScoped("https://www.googleapis.com/auth/cloud-platform"));
        }
        return builder.build().getService();
    }

    private Map<String, Object> row(Feedback feedback) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("feedback_id", feedback.getId());
        row.put("product_id", feedback.getProduct().getId());
        row.put("product_name", feedback.getProduct().getName());
        row.put("source_type", feedback.getSource().getType().name());
        row.put("text", feedback.getOriginalText());
        row.put("sentiment", feedback.getSentiment() == null ? null : feedback.getSentiment().name());
        row.put("category", feedback.getCategory() == null ? null : feedback.getCategory().name());
        row.put("topic", feedback.getTopic());
        row.put("urgency", feedback.getUrgency() == null ? null : feedback.getUrgency().name());
        row.put("severity", feedback.getSeverity() == null ? null : feedback.getSeverity().name());
        row.put("rating", feedback.getRating());
        row.put("submitted_at", feedback.getSubmittedAt() == null ? null : feedback.getSubmittedAt().toString());
        row.put("analysis_provider", feedback.getAnalysisProvider() == null
                ? null : feedback.getAnalysisProvider().name());
        row.put("analysis_confidence", feedback.getAnalysisConfidence());
        row.put("summary", TextUtils.truncate(feedback.getSummary(), 1000));
        return row;
    }
}
