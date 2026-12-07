package com.feedbackiq.config;

import com.feedbackiq.domain.FeedbackSource;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.repository.FeedbackSourceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

/**
 * Ensures the ten built-in feedback sources exist on a clean database, even when
 * the demo dataset is disabled. Manual ingestion, file import and the public API
 * all resolve their source from these rows.
 */
@Component
@Order(1)
public class SourceInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SourceInitializer.class);

    private final FeedbackSourceRepository sourceRepository;

    public SourceInitializer(FeedbackSourceRepository sourceRepository) {
        this.sourceRepository = sourceRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        int created = 0;
        for (FeedbackSourceType type : FeedbackSourceType.values()) {
            if (sourceRepository.findByType(type).isEmpty()) {
                String label = type.name().replace('_', ' ');
                label = label.charAt(0) + label.substring(1).toLowerCase(Locale.ROOT);
                sourceRepository.save(new FeedbackSource(type, label,
                        "Feedback received through " + label + "."));
                created++;
            }
        }
        if (created > 0) {
            log.info("Created {} built-in feedback sources", created);
        }
    }
}
