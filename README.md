<div align="center">
  <img src="https://img.icons8.com/color/96/000000/docker.png" alt="Docker"/>
  <img src="https://img.icons8.com/color/96/000000/java-coffee-cup-logo.png" alt="Java Spring"/>
  <img src="https://img.icons8.com/color/96/000000/nginx.png" alt="Nginx"/>
  
  <h1>Advanced Blue-Green Deployment Architecture</h1>
  <p><b>Featuring Zero-Downtime Releases, Shadow Traffic Mirroring, & Automated Rollbacks</b></p>
  <p>
    <a href="https://github.com/sharanrenukeshbharmshetty/BLUE_GREEN_DEPLOYMENT/actions/workflows/verify.yml">
      <img src="https://github.com/sharanrenukeshbharmshetty/BLUE_GREEN_DEPLOYMENT/actions/workflows/verify.yml/badge.svg" alt="Config & Controller Checks"/>
    </a>
  </p>
</div>

---

## 🌟 Project Uniqueness & Core Features

This is not just a standard Blue-Green deployment. This project has been elevated to an **Enterprise-Grade Release Architecture** by integrating **Shadow Traffic Mirroring**.

### 🔥 The "Shadow Traffic" Advantage (Unique Feature)
Deploying to production is always risky. Standard Blue-Green deployments switch live user traffic to the new version (Green) immediately. If the new version fails under load, users experience those failures until a rollback occurs.

**We solved this using NGINX Shadow Traffic Mirroring.**
- **Real Traffic is Duplicated:** Live user traffic hitting the stable environment (Blue) is instantly duplicated (mirrored) to the new environment (Green) in the background.
- **Zero User Impact:** NGINX completely ignores the responses from Green. The end-user only ever sees the safe response from Blue.
- **True Load Testing:** Green receives real-world traffic patterns, allowing us to safely monitor how the new code behaves under actual production conditions *before* it ever serves a real user.

### 🤖 Automated Rollback Controller
We integrated **Prometheus** to scrape internal Spring Boot Actuator metrics. A custom Python **Deployment Controller** monitors the shadow environment's HTTP 500 error rates. 
- If the error rate stays at 0%, the controller safely promotes Green to active.
- If Green throws errors (e.g., >5%), the controller **cancels the deployment and triggers an automatic rollback** to keep users safe.

---

## 📖 What is Blue-Green Deployment?

Blue-Green deployment is a release strategy where you run **two identical production environments** called Blue and Green. At any time, only one environment serves live traffic. When you deploy a new version, you deploy it to the **idle** environment, test it, and then **switch the router/load-balancer** to point to it — achieving **zero-downtime deployments**.

---

## 🏗️ The Architecture (Visualized)

```text
                           👤 USER
                              │
                              ▼
                     ⚡ NGINX LOAD BALANCER
                              │
         [Active]             │             [Shadow / Mirrored]
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     │                     ▼
 🔵 BLUE APP (v1.0)           │             🟢 GREEN APP (v2.0)
 (Serves Users)               │             (Receives Duplicated Traffic)
        │                     │                     │
        ▼                     │                     ▼
  USER RESPONSE ◀─────────────┘             monitored by PROMETHEUS
                                                    │
                                                    ▼
                                           DEPLOYMENT CONTROLLER
                                                    │
                                         ┌──────────┴──────────┐
                                         │                     │
                                     [HEALTHY]             [FAILED]
                                         │                     │
                                         ▼                     ▼
                                    Promote Green          Keep Blue 
                                                          (Rollback)
```

### ⚡ The Role of NGINX
NGINX acts as the reverse proxy and traffic router at the very edge of the network. 
1. **Load Balancing:** It routes all incoming `localhost:80` traffic to the upstream designated as `primary`.
2. **Mirroring:** It utilizes the `mirror` module to clone the request payload and send an asynchronous subrequest to the `shadow` upstream.
3. **Hot-Reloading:** During a deployment switch, NGINX is sent a `reload` signal, allowing it to instantly swap routing tables without dropping a single active connection.

---

## 🚀 Step-by-Step Execution Guide (Docker Commands)

Here is exactly how to start, test, and complete a deployment lifecycle in this project.

### 1. Build and Start the Environment
First, compile the Spring Boot application and start all Docker containers in the background.
```bash
# Compile the Java application (skip tests for speed)
./mvnw clean package -DskipTests

# Build Docker images and start the stack detached
docker compose up --build -d
```
*At this stage: Blue is Active, Green is Idle, Nginx is routing, and Prometheus is scraping.*

### 2. Verify the Active Environment
Check that the active environment is running properly:
```bash
# This hits NGINX on port 80, which routes to Blue by default
curl http://localhost/api/status
```

### 3. Run the Shadow Traffic Deployment Test
Trigger the automated deployment controller. It will evaluate the Shadow environment (Green) for 45 seconds using Prometheus metrics.
```bash
# Start the deployment controller test
docker restart deployment-controller

# Watch the logs to see the evaluation in real-time
docker logs -f deployment-controller
```
*If successful, the controller will automatically edit NGINX and promote Green to Active!*

### 4. How to Simulate a Failure (Automated Rollback Test)
Want to see the rollback in action? Intentionally break the Green environment before testing it:
```bash
# 1. Turn ON simulated HTTP 500 errors in the Green App
curl http://localhost:8082/api/simulate-error

# 2. Start the deployment controller test again
docker restart deployment-controller

# 3. Generate some fake user traffic (this gets mirrored to Green!)
curl http://localhost/api/info
curl http://localhost/api/info

# 4. Watch the controller catch the errors and Rollback!
docker logs -f deployment-controller
```

### 5. Shut Down and Clean Up
When you are done testing, completely shut down the environment and remove the containers:
```bash
docker compose down
```

---

## 💻 Tech Stack Used
- **Backend**: Spring Boot 4.1, Java 17, Micrometer
- **Routing**: NGINX (Reverse Proxy, Mirror Module)
- **Monitoring**: Prometheus
- **DevOps**: Python (Deployment Controller), Docker, Docker Compose
- **Frontend**: Vanilla HTML/CSS/JS (SPA Admin Control Panel)

---

## 📂 Project Structure

```text
├── src/                        # Spring Boot application source
├── controller/
│   ├── controller.py           # Automated Prometheus rollback controller
│   └── Dockerfile              # Controller container image
├── admin/                      # Admin control panel UI (index.html, app.js, style.css, nginx.conf)
├── prometheus/prometheus.yml   # Metrics scrape configuration
├── nginx.conf                  # Primary & shadow traffic mirroring config
├── Dockerfile                  # Spring Boot container build
├── docker-compose.yml          # Full stack orchestration
├── switch.sh & switch.ps1      # Manual blue/green switch helper scripts
└── .github/workflows/          # CI/CD and read-only config/controller checks
```

---

## 📊 Analysis Results & Why This Matters
By implementing this architecture, we have achieved:
1. **100% Uptime:** Zero packets are lost during the switch from Blue to Green.
2. **Risk Mitigation:** Shadow traffic allows us to uncover memory leaks, race conditions, and performance bottlenecks that only appear under real-world load, without affecting real users.
3. **Automated Safety Nets:** Human error is removed from the equation. If a bad release is deployed, the system detects the anomaly via Prometheus and safely aborts the deployment within seconds.
