package com.feedbackiq.web;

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

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:feedbackiq-api;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE",
        "app.demo.seed=false"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FeedbackIqApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void registerLoginCreateProductIngestAndQueryAnalytics() throws Exception {
        String token = register("flow.user@example.com");
        assertThat(token).isNotBlank();

        MvcResult productResult = mockMvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Integration Product",
                                "description", "Created by an integration test",
                                "autoAnalyze", false))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Integration Product"))
                .andExpect(jsonPath("$.publicKey").isNotEmpty())
                .andReturn();
        JsonNode product = objectMapper.readTree(productResult.getResponse().getContentAsString());
        long productId = product.path("id").asLong();
        String publicKey = product.path("publicKey").asText();

        mockMvc.perform(post("/api/products/" + productId + "/feedback")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "text", "Login is broken and the password reset email never arrives. I am locked out.",
                                "rating", 1,
                                "authorName", "Integration Tester"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.originalText").value(org.hamcrest.Matchers.containsString("Login is broken")));

        mockMvc.perform(get("/api/products/" + productId + "/feedback")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].authorName").value("Integration Tester"));

        mockMvc.perform(get("/api/products/" + productId + "/analytics/overview")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalFeedback").value(1))
                .andExpect(jsonPath("$.productName").value("Integration Product"));

        mockMvc.perform(post("/api/products/" + productId + "/assistant")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "question", "Compare the last 30 days with the previous 30 days."))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answer", org.hamcrest.Matchers.containsString("Comparing")))
                .andExpect(jsonPath("$.provider").value("LOCAL_GROUNDED"));

        mockMvc.perform(get("/api/sources").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(10));

        mockMvc.perform(get("/api/system/status").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.application").value("FeedbackIQ"))
                .andExpect(jsonPath("$.profile").value("test"));

        mockMvc.perform(post("/api/public/products/" + publicKey + "/feedback")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "text", "The new dashboard is fast and easy to use. Thank you!",
                                "rating", 5))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/products/" + productId + "/feedback")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void rejectsUnauthenticatedAndAdminRequestsFromNormalUsers() throws Exception {
        mockMvc.perform(get("/api/products"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/ingest/jobs"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/ingest/preview"))
                .andExpect(status().isUnauthorized());

        String token = register("non.admin@example.com");
        mockMvc.perform(get("/api/admin/stats").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        // Cross-product ingestion-job listing is an administrator-only endpoint.
        mockMvc.perform(get("/api/ingest/jobs").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void mlManagementEndpointsAreProtectedAndDegradeWithoutTheMlService() throws Exception {
        mockMvc.perform(get("/api/ml/training/status"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/ml/models/history"))
                .andExpect(status().isUnauthorized());

        String token = register("ml.user@example.com");

        // Read endpoints are available to any authenticated user and report an
        // explicit unavailable state instead of fabricating model data.
        mockMvc.perform(get("/api/ml/training/status").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false));
        mockMvc.perform(get("/api/ml/models/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.history").isArray());

        // Model mutations are administrator-only.
        mockMvc.perform(post("/api/admin/ml/retrain").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/ml/models/v1/rollback").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginReturnsJwtForRegisteredUser() throws Exception {
        String token = register("login.user@example.com");
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "login.user@example.com",
                                "password", "Secret123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value("login.user@example.com"))
                .andReturn();
        String loginToken = objectMapper.readTree(result.getResponse().getContentAsString()).path("token").asText();
        assertThat(loginToken).isNotBlank().isNotEqualTo(token);

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + loginToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("login.user@example.com"));
    }

    private String register(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Integration User",
                                "email", email,
                                "password", "Secret123"))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).path("token").asText();
    }
}
