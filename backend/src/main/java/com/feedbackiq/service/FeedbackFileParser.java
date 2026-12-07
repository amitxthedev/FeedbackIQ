package com.feedbackiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.feedbackiq.dto.FeedbackDtos;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Component
public class FeedbackFileParser {

    private static final int MAX_ROWS = 5000;
    private static final Set<String> TEXT_COLUMNS = Set.of("text", "feedback", "comment", "review", "message", "content");
    private static final Set<String> AUTHOR_COLUMNS = Set.of("author", "name", "customer", "username", "reviewer");
    private static final Set<String> EMAIL_COLUMNS = Set.of("email", "author_email", "customer_email");
    private static final Set<String> RATING_COLUMNS = Set.of("rating", "stars", "score");
    private static final Set<String> DATE_COLUMNS = Set.of("date", "submittedat", "submitted_at", "created_at", "timestamp", "review_date");
    private static final Set<String> EXTERNAL_COLUMNS = Set.of("externalid", "external_id", "id", "reference");
    private static final Set<String> LANGUAGE_COLUMNS = Set.of("language", "lang", "language_code");

    private static final List<DateTimeFormatter> DATE_FORMATS = List.of(
            DateTimeFormatter.ISO_INSTANT,
            DateTimeFormatter.ISO_LOCAL_DATE_TIME,
            DateTimeFormatter.ISO_LOCAL_DATE,
            DateTimeFormatter.ofPattern("dd/MM/yyyy"),
            DateTimeFormatter.ofPattern("MM/dd/yyyy"),
            DateTimeFormatter.ofPattern("yyyy/MM/dd"),
            DateTimeFormatter.ofPattern("dd-MM-yyyy"),
            DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH),
            DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.ENGLISH));

    private final ObjectMapper objectMapper;

    public FeedbackFileParser(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public record ParsedRow(String text, String authorName, String authorEmail, Integer rating,
                            Instant submittedAt, String externalId, String language) {
    }

    public record ParseResult(List<ParsedRow> rows, List<FeedbackDtos.RowError> errors, List<String> headers) {
    }

    public record PreviewResult(List<String> headers, Map<String, String> detectedMapping,
                                List<Map<String, String>> sampleRows, int rowCount) {
    }

    /**
     * Reads the uploaded file and returns the detected column mapping plus a small sample.
     * The preview is generated from the same validation path as the real import so the
     * numbers shown in the UI match what the import will actually process.
     */
    public PreviewResult preview(MultipartFile file, String filename) throws Exception {
        ParseResult result = parse(file, filename);
        List<String> headers = result.headers();
        Map<String, Integer> mapping = detectMapping(headers);
        Map<String, String> detected = new LinkedHashMap<>();
        mapping.forEach((key, index) -> {
            if (index != null && index >= 0 && index < headers.size()) {
                detected.put(key, headers.get(index));
            }
        });
        List<Map<String, String>> sample = new ArrayList<>();
        for (ParsedRow row : result.rows()) {
            if (sample.size() >= 10) {
                break;
            }
            Map<String, String> values = new LinkedHashMap<>();
            values.put("text", row.text());
            putIfPresent(values, "author", row.authorName());
            putIfPresent(values, "email", row.authorEmail());
            putIfPresent(values, "rating", row.rating() == null ? null : String.valueOf(row.rating()));
            putIfPresent(values, "date", row.submittedAt() == null ? null : row.submittedAt().toString());
            putIfPresent(values, "externalId", row.externalId());
            putIfPresent(values, "language", row.language());
            sample.add(values);
        }
        return new PreviewResult(headers, detected, sample, result.rows().size() + result.errors().size());
    }

    private void putIfPresent(Map<String, String> target, String key, String value) {
        if (value != null && !value.isBlank()) {
            target.put(key, value);
        }
    }

    public ParseResult parse(MultipartFile file, String filename) throws Exception {
        String lower = filename.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
            return parseCsv(file);
        }
        if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
            return parseExcel(file);
        }
        throw new IllegalArgumentException("Only CSV, XLSX, and XLS files are supported");
    }

    private ParseResult parseCsv(MultipartFile file) throws Exception {
        List<ParsedRow> rows = new ArrayList<>();
        List<FeedbackDtos.RowError> errors = new ArrayList<>();
        List<String> headerNames = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String headerLine = reader.readLine();
            if (headerLine == null || headerLine.isBlank()) {
                throw new IllegalArgumentException("The file is empty");
            }
            headerLine = headerLine.replace("\uFEFF", "");
            CSVFormat format = CSVFormat.DEFAULT.builder()
                    .setHeader()
                    .setSkipHeaderRecord(true)
                    .setIgnoreEmptyLines(true)
                    .setTrim(true)
                    .build();
            try (CSVParser parser = CSVParser.parse(headerLine + "\n" + readRemaining(reader), format)) {
                List<String> headers = parser.getHeaderNames();
                headerNames.addAll(headers);
                Map<String, Integer> mapping = detectMapping(headers);
                if (!mapping.containsKey("text")) {
                    throw new IllegalArgumentException("No feedback text column found. Include a 'text', 'feedback', 'comment', or 'review' column.");
                }
                int rowNumber = 1;
                for (CSVRecord record : parser) {
                    rowNumber++;
                    if (rowNumber > MAX_ROWS + 1) {
                        throw new IllegalArgumentException("The file exceeds the maximum of " + MAX_ROWS + " data rows");
                    }
                    Map<String, String> values = new LinkedHashMap<>();
                    for (String header : headers) {
                        values.put(header, record.isSet(header) ? record.get(header) : null);
                    }
                    ParsedRow row = mapRow(values, mapping, rowNumber, errors);
                    if (row != null) {
                        rows.add(row);
                    }
                }
            }
        }
        if (rows.isEmpty() && errors.isEmpty()) {
            throw new IllegalArgumentException("The file contains no data rows");
        }
        return new ParseResult(rows, errors, headerNames);
    }

    private String readRemaining(BufferedReader reader) throws Exception {
        StringBuilder builder = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) {
            builder.append(line).append('\n');
        }
        return builder.toString();
    }

    private ParseResult parseExcel(MultipartFile file) throws Exception {
        List<ParsedRow> rows = new ArrayList<>();
        List<FeedbackDtos.RowError> errors = new ArrayList<>();
        List<String> headerNames = new ArrayList<>();
        DataFormatter formatter = new DataFormatter();
        try (Workbook workbook = WorkbookFactory.create(file.getInputStream())) {
            if (workbook.getNumberOfSheets() == 0) {
                throw new IllegalArgumentException("The workbook has no sheets");
            }
            Sheet sheet = workbook.getSheetAt(0);
            Row headerRow = sheet.getRow(sheet.getFirstRowNum());
            if (headerRow == null) {
                throw new IllegalArgumentException("The workbook has no header row");
            }
            List<String> headers = new ArrayList<>();
            for (int i = 0; i < headerRow.getLastCellNum(); i++) {
                String header = formatter.formatCellValue(headerRow.getCell(i)).trim();
                headers.add(header);
                headerNames.add(header);
            }
            Map<String, Integer> mapping = detectMapping(headers);
            if (!mapping.containsKey("text")) {
                throw new IllegalArgumentException("No feedback text column found. Include a 'text', 'feedback', 'comment', or 'review' column.");
            }
            int lastRow = sheet.getLastRowNum();
            if (lastRow - sheet.getFirstRowNum() > MAX_ROWS) {
                throw new IllegalArgumentException("The file exceeds the maximum of " + MAX_ROWS + " data rows");
            }
            for (int i = sheet.getFirstRowNum() + 1; i <= lastRow; i++) {
                Row row = sheet.getRow(i);
                if (row == null) {
                    continue;
                }
                Map<String, String> values = new LinkedHashMap<>();
                for (int c = 0; c < headers.size(); c++) {
                    values.put(headers.get(c), formatter.formatCellValue(row.getCell(c)).trim());
                }
                ParsedRow parsed = mapRow(values, mapping, i + 1, errors);
                if (parsed != null) {
                    rows.add(parsed);
                }
            }
        }
        if (rows.isEmpty() && errors.isEmpty()) {
            throw new IllegalArgumentException("The file contains no data rows");
        }
        return new ParseResult(rows, errors, headerNames);
    }

    private Map<String, Integer> detectMapping(List<String> headers) {
        Map<String, Integer> mapping = new HashMap<>();
        for (int i = 0; i < headers.size(); i++) {
            String key = normalizeHeader(headers.get(i));
            if (mapping.containsKey("text") && TEXT_COLUMNS.contains(key)) {
                continue;
            }
            if (TEXT_COLUMNS.contains(key)) {
                mapping.putIfAbsent("text", i);
            } else if (AUTHOR_COLUMNS.contains(key)) {
                mapping.putIfAbsent("author", i);
            } else if (EMAIL_COLUMNS.contains(key)) {
                mapping.putIfAbsent("email", i);
            } else if (RATING_COLUMNS.contains(key)) {
                mapping.putIfAbsent("rating", i);
            } else if (DATE_COLUMNS.contains(key)) {
                mapping.putIfAbsent("date", i);
            } else if (EXTERNAL_COLUMNS.contains(key)) {
                mapping.putIfAbsent("externalId", i);
            } else if (LANGUAGE_COLUMNS.contains(key)) {
                mapping.putIfAbsent("language", i);
            }
        }
        return mapping;
    }

    private ParsedRow mapRow(Map<String, String> values, Map<String, Integer> mapping, int rowNumber,
                             List<FeedbackDtos.RowError> errors) {
        String text = get(values, mapping, "text");
        if (text == null || text.isBlank()) {
            addError(errors, rowNumber, "Feedback text is empty");
            return null;
        }
        text = text.trim();
        if (text.length() < 3) {
            addError(errors, rowNumber, "Feedback text must be at least 3 characters");
            return null;
        }
        if (text.length() > 5000) {
            addError(errors, rowNumber, "Feedback text exceeds 5000 characters");
            return null;
        }
        Integer rating = null;
        String ratingValue = get(values, mapping, "rating");
        if (ratingValue != null && !ratingValue.isBlank()) {
            try {
                double parsed = Double.parseDouble(ratingValue.trim());
                rating = (int) Math.round(parsed);
                if (rating < 1 || rating > 5) {
                    addError(errors, rowNumber, "Rating must be between 1 and 5");
                    return null;
                }
            } catch (NumberFormatException ex) {
                addError(errors, rowNumber, "Rating is not a number: " + ratingValue);
                return null;
            }
        }
        Instant submittedAt = parseDate(get(values, mapping, "date"));
        if (submittedAt == null) {
            submittedAt = Instant.now();
        }
        String email = get(values, mapping, "email");
        if (email != null && !email.isBlank() && !email.matches("^[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}$")) {
            addError(errors, rowNumber, "Author email is invalid");
            return null;
        }
        return new ParsedRow(text,
                limit(get(values, mapping, "author"), 150),
                limit(email, 200),
                rating,
                submittedAt,
                limit(get(values, mapping, "externalId"), 150),
                limit(get(values, mapping, "language"), 12));
    }

    private String get(Map<String, String> values, Map<String, Integer> mapping, String key) {
        Integer index = mapping.get(key);
        if (index == null) {
            return null;
        }
        int current = 0;
        for (Map.Entry<String, String> entry : values.entrySet()) {
            if (current == index) {
                return entry.getValue();
            }
            current++;
        }
        return null;
    }

    private Instant parseDate(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        for (DateTimeFormatter formatter : DATE_FORMATS) {
            try {
                if (formatter == DateTimeFormatter.ISO_INSTANT) {
                    return Instant.parse(trimmed);
                }
                if (formatter == DateTimeFormatter.ISO_LOCAL_DATE) {
                    return LocalDate.parse(trimmed, formatter).atStartOfDay().toInstant(ZoneOffset.UTC);
                }
                if (formatter == DateTimeFormatter.ISO_LOCAL_DATE_TIME) {
                    return LocalDateTime.parse(trimmed, formatter).toInstant(ZoneOffset.UTC);
                }
                return LocalDate.parse(trimmed, formatter).atStartOfDay().toInstant(ZoneOffset.UTC);
            } catch (Exception ignored) {
                // Try next format.
            }
        }
        return null;
    }

    private void addError(List<FeedbackDtos.RowError> errors, int row, String message) {
        if (errors.size() < 200) {
            errors.add(new FeedbackDtos.RowError(row, message));
        }
    }

    private String normalizeHeader(String header) {
        return header == null ? "" : header.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_]", "");
    }

    private String limit(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }

    @SuppressWarnings("unused")
    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            return "[]";
        }
    }
}
