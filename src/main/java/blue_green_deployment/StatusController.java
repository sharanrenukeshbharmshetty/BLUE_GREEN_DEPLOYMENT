package blue_green_deployment;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import java.lang.management.ManagementFactory;
import java.net.InetAddress;
import java.time.Instant;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class StatusController {

    private final Instant startTime = Instant.now();

    @Value("${app.version:1.0}")
    private String appVersion;

    @Value("${app.environment:BLUE}")
    private String environment;

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("environment", environment);
        response.put("version", appVersion);
        response.put("status", "UP");
        response.put("uptime", getUptime());
        response.put("uptimeSeconds", Duration.between(startTime, Instant.now()).getSeconds());
        response.put("hostname", getHostname());
        response.put("timestamp", Instant.now().toString());

        Map<String, Object> memory = new LinkedHashMap<>();
        Runtime runtime = Runtime.getRuntime();
        memory.put("totalMB", runtime.totalMemory() / (1024 * 1024));
        memory.put("freeMB", runtime.freeMemory() / (1024 * 1024));
        memory.put("usedMB", (runtime.totalMemory() - runtime.freeMemory()) / (1024 * 1024));
        memory.put("maxMB", runtime.maxMemory() / (1024 * 1024));
        response.put("memory", memory);

        response.put("javaVersion", System.getProperty("java.version"));
        response.put("processors", runtime.availableProcessors());

        return response;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        Map<String, String> response = new LinkedHashMap<>();
        response.put("status", "UP");
        response.put("environment", environment);
        response.put("version", appVersion);
        return response;
    }

    @GetMapping("/info")
    public Map<String, String> info() {
        if (simulateError) {
            throw new RuntimeException("Simulated error for testing rollback!");
        }
        Map<String, String> response = new LinkedHashMap<>();
        response.put("app", "Blue-Green Deployment Demo");
        response.put("environment", environment);
        response.put("version", appVersion);
        response.put("hostname", getHostname());
        response.put("uptime", getUptime());
        return response;
    }

    private boolean simulateError = false;

    @GetMapping("/simulate-error")
    public Map<String, String> simulateError() {
        this.simulateError = !this.simulateError;
        Map<String, String> response = new LinkedHashMap<>();
        response.put("message", "Error simulation is now " + (this.simulateError ? "ON" : "OFF"));
        response.put("environment", environment);
        return response;
    }

    private String getUptime() {
        Duration uptime = Duration.between(startTime, Instant.now());
        long hours = uptime.toHours();
        long minutes = uptime.toMinutesPart();
        long seconds = uptime.toSecondsPart();
        return String.format("%02dh %02dm %02ds", hours, minutes, seconds);
    }

    private String getHostname() {
        try {
            return InetAddress.getLocalHost().getHostName();
        } catch (Exception e) {
            return "unknown";
        }
    }
}
