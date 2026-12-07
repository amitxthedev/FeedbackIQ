package com.feedbackiq.event;

import com.google.api.core.ApiFuture;
import com.google.api.gax.core.FixedCredentialsProvider;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.pubsub.v1.Publisher;
import com.google.common.util.concurrent.MoreExecutors;
import com.google.protobuf.ByteString;
import com.google.pubsub.v1.TopicName;
import com.feedbackiq.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.io.FileInputStream;

/**
 * Google Pub/Sub publishing adapter. Activate with PUBSUB_ENABLED=true and PUBSUB_MODE=google.
 * If publishing fails the feedback event falls back to the in-process listener so that a
 * temporary cloud outage does not silently drop customer feedback.
 */
@Component
@ConditionalOnProperty(name = "app.pubsub.mode", havingValue = "google")
public class GooglePubSubIngestionEventPublisher implements IngestionEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(GooglePubSubIngestionEventPublisher.class);

    private final AppProperties properties;
    private final ApplicationEventPublisher fallback;
    private Publisher publisher;

    public GooglePubSubIngestionEventPublisher(AppProperties properties, ApplicationEventPublisher fallback) {
        this.properties = properties;
        this.fallback = fallback;
    }

    @Override
    public void publish(Long feedbackId) {
        if (!properties.getPubsub().isEnabled()) {
            fallback.publishEvent(new FeedbackIngestedEvent(feedbackId));
            return;
        }
        try {
            ApiFuture<String> future = publisher().publish(
                    com.google.pubsub.v1.PubsubMessage.newBuilder()
                            .setData(ByteString.copyFromUtf8(String.valueOf(feedbackId)))
                            .putAttributes("type", "feedback.ingested")
                            .build());
            // Fire-and-forget: a real-time ingest must never block the request thread waiting on
            // the network. On failure we fall back to the in-process analysis event.
            future.addListener(() -> {
                try {
                    future.get();
                } catch (Exception ex) {
                    log.warn("Pub/Sub publish failed for feedback {} ({}). Falling back to local analysis event.",
                            feedbackId, ex.getMessage());
                    fallback.publishEvent(new FeedbackIngestedEvent(feedbackId));
                }
            }, MoreExecutors.directExecutor());
        } catch (Exception ex) {
            log.warn("Pub/Sub publish failed for feedback {} ({}). Falling back to local analysis event.",
                    feedbackId, ex.getMessage());
            fallback.publishEvent(new FeedbackIngestedEvent(feedbackId));
        }
    }

    private synchronized Publisher publisher() throws Exception {
        if (publisher != null) {
            return publisher;
        }
        AppProperties.PubSub config = properties.getPubsub();
        if (config.getProjectId() == null || config.getProjectId().isBlank()) {
            throw new IllegalStateException("PUBSUB_PROJECT_ID is not configured");
        }
        GoogleCredentials credentials = credentials(config.getCredentialsPath());
        TopicName topic = TopicName.of(config.getProjectId(), config.getTopic());
        publisher = Publisher.newBuilder(topic)
                .setCredentialsProvider(FixedCredentialsProvider.create(credentials))
                .build();
        return publisher;
    }

    private GoogleCredentials credentials(String path) throws Exception {
        if (path != null && !path.isBlank()) {
            try (FileInputStream stream = new FileInputStream(path)) {
                return GoogleCredentials.fromStream(stream)
                        .createScoped("https://www.googleapis.com/auth/pubsub");
            }
        }
        return GoogleCredentials.getApplicationDefault()
                .createScoped("https://www.googleapis.com/auth/pubsub");
    }
}
