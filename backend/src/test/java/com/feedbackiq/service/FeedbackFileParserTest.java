package com.feedbackiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FeedbackFileParserTest {

    private final FeedbackFileParser parser = new FeedbackFileParser(new ObjectMapper());

    @Test
    void parsesCsvWithDetectedMappingAndRowErrors() throws Exception {
        String csv = "text,author,email,rating,date\n"
                + "\"Login is broken\",Asha,asha@example.com,2,2026-01-02\n"
                + "\"\",NoText,,4,2026-01-03\n"
                + "\"Great app, very fast\",Ben,ben@example.com,5,2026-01-04\n";
        MockMultipartFile file = new MockMultipartFile("file", "feedback.csv", "text/csv",
                csv.getBytes(StandardCharsets.UTF_8));

        FeedbackFileParser.ParseResult result = parser.parse(file, "feedback.csv");

        assertThat(result.headers()).containsExactly("text", "author", "email", "rating", "date");
        assertThat(result.rows()).hasSize(2);
        assertThat(result.errors()).hasSize(1);
        assertThat(result.rows().get(0).authorName()).isEqualTo("Asha");
        assertThat(result.rows().get(0).rating()).isEqualTo(2);
        assertThat(result.rows().get(1).text()).contains("Great app");
    }

    @Test
    void previewsMappingAndSampleRows() throws Exception {
        String csv = "feedback,reviewer,stars\n"
                + "\"Payment failed twice\",Ravi,1\n"
                + "\"Support was helpful\",Nina,4\n";
        MockMultipartFile file = new MockMultipartFile("file", "preview.csv", "text/csv",
                csv.getBytes(StandardCharsets.UTF_8));

        FeedbackFileParser.PreviewResult preview = parser.preview(file, "preview.csv");

        assertThat(preview.rowCount()).isEqualTo(2);
        assertThat(preview.detectedMapping()).containsEntry("text", "feedback");
        assertThat(preview.detectedMapping()).containsEntry("author", "reviewer");
        assertThat(preview.detectedMapping()).containsEntry("rating", "stars");
        assertThat(preview.sampleRows()).hasSize(2);
        assertThat(preview.sampleRows().get(0)).containsEntry("text", "Payment failed twice");
    }

    @Test
    void parsesXlsxWorkbookWithDetectedMapping() throws Exception {
        try (org.apache.poi.xssf.usermodel.XSSFWorkbook workbook = new org.apache.poi.xssf.usermodel.XSSFWorkbook()) {
            org.apache.poi.ss.usermodel.Sheet sheet = workbook.createSheet("feedback");
            String[] headers = {"text", "author", "rating"};
            String[][] rows = {
                    {"Checkout crashes every time", "Dana", "1"},
                    {"Love the new search", "Owen", "5"},
            };
            org.apache.poi.ss.usermodel.Row header = sheet.createRow(0);
            for (int c = 0; c < headers.length; c++) {
                header.createCell(c).setCellValue(headers[c]);
            }
            for (int r = 0; r < rows.length; r++) {
                org.apache.poi.ss.usermodel.Row row = sheet.createRow(r + 1);
                for (int c = 0; c < rows[r].length; c++) {
                    row.createCell(c).setCellValue(rows[r][c]);
                }
            }
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            workbook.write(out);
            MockMultipartFile file = new MockMultipartFile("file", "feedback.xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", out.toByteArray());

            FeedbackFileParser.ParseResult result = parser.parse(file, "feedback.xlsx");

            assertThat(result.headers()).containsExactly("text", "author", "rating");
            assertThat(result.rows()).hasSize(2);
            assertThat(result.rows().get(0).text()).contains("Checkout crashes");
            assertThat(result.rows().get(0).authorName()).isEqualTo("Dana");
            assertThat(result.rows().get(0).rating()).isEqualTo(1);
            assertThat(result.rows().get(1).text()).contains("new search");
        }
    }

    @Test
    void rejectsFileWithoutTextColumn() {
        String csv = "author,rating\nAsha,4\n";
        MockMultipartFile file = new MockMultipartFile("file", "invalid.csv", "text/csv",
                csv.getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> parser.parse(file, "invalid.csv"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("No feedback text column found");
    }

    @Test
    void rejectsUnsupportedFileType() {
        MockMultipartFile file = new MockMultipartFile("file", "data.pdf", "application/pdf",
                "not a spreadsheet".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> parser.parse(file, "data.pdf"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Only CSV, XLSX, and XLS files are supported");
    }
}
