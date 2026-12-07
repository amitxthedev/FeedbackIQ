package com.feedbackiq.event;

import com.feedbackiq.config.AppProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.pubsub.mode", havingValue = "local", matchIfMissing = true)
public class LocalIngestionEventPublisher implements IngestionEventPublisher {

    private final ApplicationEventPublisher eventPublisher;
    private final AppProperties properties;

    public LocalIngestionEventPublisher(ApplicationEventPublisher eventPublisher, AppProperties properties) {
        this.eventPublisher = eventPublisher;
        this.properties = properties;
    }

    @Override
    public void publish(Long feedbackId) {
        // In google mode the Google Pub/Sub adapter publishes the message instead.
        if (properties.getPubsub().isEnabled() && "google".equalsIgnoreCase(properties.getPubsub().getMode())) {
            return;
        }
        eventPublisher.publishEvent(new FeedbackIngestedEvent(feedbackId));
    }
}
