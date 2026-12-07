package com.feedbackiq.event;

public interface IngestionEventPublisher {
    void publish(Long feedbackId);
}
