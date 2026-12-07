package com.feedbackiq.service;

import com.feedbackiq.domain.FeedbackSource;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.dto.SourceDtos;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.FeedbackSourceRepository;
import com.feedbackiq.security.CurrentUserService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

@Service
public class DataSourceService {

    private final FeedbackSourceRepository sourceRepository;
    private final FeedbackRepository feedbackRepository;
    private final CurrentUserService currentUserService;

    public DataSourceService(FeedbackSourceRepository sourceRepository, FeedbackRepository feedbackRepository,
                             CurrentUserService currentUserService) {
        this.sourceRepository = sourceRepository;
        this.feedbackRepository = feedbackRepository;
        this.currentUserService = currentUserService;
    }

    @Transactional(readOnly = true)
    public List<SourceDtos.SourceDto> list() {
        User user = currentUserService.requireUser();
        Long ownerId = currentUserService.isAdmin() ? null : user.getId();
        Map<FeedbackSourceType, Long> counts = new EnumMap<>(FeedbackSourceType.class);
        Map<FeedbackSourceType, Instant> latest = new EnumMap<>(FeedbackSourceType.class);
        for (FeedbackRepository.SourceAggregate aggregate : feedbackRepository.sourceStats(ownerId)) {
            counts.put(aggregate.getSourceType(), aggregate.getFeedbackCount() == null ? 0 : aggregate.getFeedbackCount());
            latest.put(aggregate.getSourceType(), aggregate.getLastIngestedAt());
        }
        return sourceRepository.findAll().stream()
                .sorted(Comparator.comparing(FeedbackSource::getName))
                .map(source -> new SourceDtos.SourceDto(
                        source.getId(),
                        source.getType(),
                        source.getName(),
                        source.getDescription(),
                        source.isActive(),
                        counts.getOrDefault(source.getType(), 0L),
                        latest.get(source.getType())))
                .toList();
    }

    @Transactional(readOnly = true)
    public SourceDtos.SourceOverviewDto overview() {
        List<SourceDtos.SourceDto> sources = list();
        long active = sources.stream().filter(SourceDtos.SourceDto::active).count();
        long feedback = sources.stream().mapToLong(SourceDtos.SourceDto::feedbackCount).sum();
        Instant latest = sources.stream().map(SourceDtos.SourceDto::lastIngestedAt)
                .filter(java.util.Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);
        return new SourceDtos.SourceOverviewDto(sources.size(), active, feedback, latest);
    }
}
