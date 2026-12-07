package com.feedbackiq.seed;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies that the synthetic demo dataset is seeded and that every analytics surface returns
 * values computed from that real (if synthetic) data. Nothing is mocked here.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:feedbackiq-seed;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE",
        "app.demo.seed=true",
        "app.ai.local-ml.enabled=false"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DemoSeedIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void seededDemoWorkspaceProducesAnalyticsIssuesAndFeatureRequests() throws Exception {
        String token = login("demo@test.local", "Demo@12345");

        MvcResult productsResult = mockMvc.perform(get("/api/products/all")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode products = objectMapper.readTree(productsResult.getResponse().getContentAsString());
        assertThat(products.isArray()).isTrue();
        assertThat(products.size()).isGreaterThanOrEqualTo(1);
        JsonNode demo = products.get(0);
        assertThat(demo.path("demoData").asBoolean()).isTrue();
        long productId = demo.path("id").asLong();
        assertThat(demo.path("feedbackCount").asLong()).isEqualTo(56);

        mockMvc.perform(get("/api/products/" + productId + "/analytics/overview")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalFeedback").value(56))
                .andExpect(jsonPath("$.analyzedFeedback").value(56))
                .andExpect(jsonPath("$.sentiment.total").value(56))
                .andExpect(jsonPath("$.topCategories.length()").isNotEmpty());

        mockMvc.perform(get("/api/products/" + productId + "/analytics/trends")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").isNotEmpty());

        mockMvc.perform(get("/api/products/" + productId + "/issues")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").isNotEmpty());

        mockMvc.perform(get("/api/products/" + productId + "/features")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").isNotEmpty());

        mockMvc.perform(get("/api/products/" + productId + "/analytics/anomalies")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/products/" + productId + "/assistant")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "question", "What are the biggest negative issues right now?"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.generatedBy").isNotEmpty())
                .andExpect(jsonPath("$.answer").isNotEmpty());

        mockMvc.perform(get("/api/ml/metrics").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.notes").isNotEmpty());

        String adminToken = login("admin@test.local", "Admin@12345");
        mockMvc.perform(get("/api/admin/stats").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(2))
                .andExpect(jsonPath("$.totalFeedback").value(56))
                .andExpect(jsonPath("$.localAnalyses").value(56));
    }

    private String login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        String token = objectMapper.readTree(result.getResponse().getContentAsString()).path("token").asText();
        assertThat(token).isNotBlank();
        return token;
    }
}
