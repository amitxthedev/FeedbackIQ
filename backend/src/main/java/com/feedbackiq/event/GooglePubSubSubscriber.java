package com.feedbackiq.event;

import com.feedbackiq.config.AppProperties;
import com.feedbackiq.service.AnalysisService;
import com.google.api.gax.core.FixedCredentialsProvider;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.pubsub.v1.AckReplyConsumer;
import com.google.cloud.pubsub.v1.MessageReceiver;
import com.google.cloud.pubsub.v1.Subscriber;
import com.google.pubsub.v1.ProjectSubscriptionName;
import com.google.pubsub.v1.PubsubMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.io.FileInputStream;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Pulls feedback ids from Google Pub/Sub and runs the existing analysis pipeline.
 * The subscriber is lazy and only active when PUBSUB_MODE=google; if credentials are
 * missing it logs a single warning and leaves local ingestion untouched.
 */
@Component
@ConditionalOnProperty(name = "app.pubsub.mode", havingValue = "google")
public class GooglePubSubSubscriber {

    private static final Logger log = LoggerFactory.getLogger(GooglePubSubSubscriber.class);

    private final AppProperties properties;
    private final AnalysisService analysisService;
    private final AtomicBoolean warned = new AtomicBoolean(false);
    private Subscriber subscriber;

    public GooglePubSubSubscriber(AppProperties properties, AnalysisService analysisService) {
        this.properties = properties;
        this.analysisService = analysisService;
    }

    @Scheduled(initialDelay = 20_000, fixedDelay = 15_000)
    public void poll() {
        AppProperties.PubSub config = properties.getPubsub();
        if (!config.isEnabled()) {
            return;
        }
        if (config.getProjectId() == null || config.getProjectId().isBlank()) {
            warnOnce("PUBSUB_PROJECT_ID is not configured; Pub/Sub subscriber is idle.");
            return;
        }
        try {
            Subscriber current = subscriber();
            if (!current.isRunning()) {
                current.startAsync().awaitRunning();
            }
        } catch (Exception ex) {
            warnOnce("Pub/Sub subscriber could not start: " + ex.getMessage());
        }
    }

    private synchronized Subscriber subscriber() throws Exception {
        if (subscriber != null) {
            return subscriber;
        }
        AppProperties.PubSub config = properties.getPubsub();
        ProjectSubscriptionName subscription =
                ProjectSubscriptionName.of(config.getProjectId(), config.getSubscription());
        MessageReceiver receiver = (PubsubMessage message, AckReplyConsumer consumer) -> {
            try {
                String value = message.getData().toStringUtf8();
                Long feedbackId = Long.parseLong(value.trim());
                analysisService.analyzePending(feedbackId);
                consumer.ack();
            } catch (Exception ex) {
                log.warn("Pub/Sub message rejected: {}", ex.getMessage());
                consumer.nack();
            }
        };
        subscriber = Subscriber.newBuilder(subscription, receiver)
                .setCredentialsProvider(FixedCredentialsProvider.create(credentials(config.getCredentialsPath())))
                .build();
        return subscriber;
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

    private void warnOnce(String message) {
        if (warned.compareAndSet(false, true)) {
            log.warn(message);
        }
    }
}
