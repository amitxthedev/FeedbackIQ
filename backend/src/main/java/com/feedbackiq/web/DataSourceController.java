package com.feedbackiq.web;

import com.feedbackiq.dto.SourceDtos;
import com.feedbackiq.service.DataSourceService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/sources")
public class DataSourceController {

    private final DataSourceService dataSourceService;

    public DataSourceController(DataSourceService dataSourceService) {
        this.dataSourceService = dataSourceService;
    }

    @GetMapping
    public List<SourceDtos.SourceDto> list() {
        return dataSourceService.list();
    }

    @GetMapping("/overview")
    public SourceDtos.SourceOverviewDto overview() {
        return dataSourceService.overview();
    }
}
