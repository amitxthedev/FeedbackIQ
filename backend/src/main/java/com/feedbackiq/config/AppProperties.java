package com.feedbackiq.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private Jwt jwt = new Jwt();
    private Cors cors = new Cors();
    private Demo demo = new Demo();
    private Ai ai = new Ai();
    private BigQuery bigquery = new BigQuery();
    private PubSub pubsub = new PubSub();
    private String publicBaseUrl = "http://localhost:5173";

    @Getter
    @Setter
    public static class Jwt {
        private String secret;
        private long expirationMs = 86_400_000L;
    }

    @Getter
    @Setter
    public static class Cors {
        private String allowedOrigins = "http://localhost:5173";
    }

    @Getter
    @Setter
    public static class Demo {
        private boolean seed = true;
        private String adminEmail = "admin@feedbackiq.local";
        private String adminPassword = "Admin@12345";
        private String demoEmail = "demo@feedbackiq.local";
        private String demoPassword = "Demo@12345";
    }

    @Getter
    @Setter
    public static class Ai {
        private String provider = "local_ml";
        private int batchSize = 8;
        private int maxBatchSize = 20;
        private int requestsPerMinute = 12;
        private long requestTimeoutMs = 90_000;
        private Gemini gemini = new Gemini();
        private Vertex vertex = new Vertex();
        private LocalMl localMl = new LocalMl();
    }

    @Getter
    @Setter
    public static class Gemini {
        private String apiKey;
        private String model = "gemini-2.0-flash";
        private String baseUrl = "https://generativelanguage.googleapis.com/v1beta";
    }

    @Getter
    @Setter
    public static class Vertex {
        private String projectId;
        private String location = "us-central1";
        private String model = "gemini-2.0-flash-001";
        private String credentialsPath;
    }

    @Getter
    @Setter
    public static class LocalMl {
        private boolean enabled = true;
        private String baseUrl = "http://localhost:8000";
        private long timeoutMs = 4000;
        private String apiKey = "";
    }

    @Getter
    @Setter
    public static class BigQuery {
        private boolean enabled;
        private String projectId;
        private String dataset = "feedbackiq_analytics";
        private String location = "US";
        private String credentialsPath;
        private String localExportDir = "./data/bigquery";
    }

    @Getter
    @Setter
    public static class PubSub {
        private boolean enabled;
        private String mode = "local";
        private String projectId;
        private String topic = "feedback-ingestion";
        private String subscription = "feedback-ingestion-worker";
        private String credentialsPath;
    }
}
