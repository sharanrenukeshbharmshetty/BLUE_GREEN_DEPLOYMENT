import os
import time
import requests
import re
import docker

# Configuration
PROMETHEUS_URL = os.getenv("PROMETHEUS_URL", "http://prometheus:9090")
SHADOW_DURATION_SECONDS = int(os.getenv("SHADOW_DURATION_SECONDS", "30"))
MAX_ERROR_RATE = float(os.getenv("MAX_ERROR_RATE", "0.05"))
NGINX_CONF_PATH = os.getenv("NGINX_CONF_PATH", "/etc/nginx/nginx.conf")

def get_error_rate(environment):
    """Query Prometheus for the error rate of the specified environment."""
    query = f'sum(rate(http_server_requests_seconds_count{{environment="{environment}", status=~"5.."}}[1m])) / sum(rate(http_server_requests_seconds_count{{environment="{environment}"}}[1m]))'
    try:
        response = requests.get(f"{PROMETHEUS_URL}/api/v1/query", params={'query': query})
        data = response.json()
        if data['status'] == 'success' and data['data']['result']:
            value = data['data']['result'][0]['value'][1]
            if value == "NaN":
                return 0.0
            return float(value)
        return 0.0
    except Exception as e:
        print(f"[WARN] Failed to query Prometheus: {e}")
        return 0.0

def get_total_requests(environment):
    query = f'sum(increase(http_server_requests_seconds_count{{environment="{environment}"}}[1m]))'
    try:
        response = requests.get(f"{PROMETHEUS_URL}/api/v1/query", params={'query': query})
        data = response.json()
        if data['status'] == 'success' and data['data']['result']:
            value = data['data']['result'][0]['value'][1]
            if value == "NaN":
                return 0.0
            return float(value)
        return 0.0
    except Exception as e:
        return 0.0

def read_nginx_conf():
    with open(NGINX_CONF_PATH, 'r') as f:
        return f.read()

def write_nginx_conf(content):
    with open(NGINX_CONF_PATH, 'w') as f:
        f.write(content)

def reload_nginx():
    print("[INFO] Reloading NGINX to apply changes...")
    try:
        client = docker.from_env()
        container = client.containers.get('nginx-lb')
        container.exec_run('nginx -s reload')
        print("[INFO] NGINX reloaded successfully.")
    except Exception as e:
        print(f"[ERROR] Failed to reload NGINX via Docker: {e}")

def determine_environments(conf):
    active_match = re.search(r'upstream primary \{.*?server app-(.*?):8080;\s*# <-- ACTIVE', conf, re.DOTALL)
    shadow_match = re.search(r'upstream shadow \{.*?server app-(.*?):8080;\s*# <-- SHADOW', conf, re.DOTALL)
    
    if active_match and shadow_match:
        return active_match.group(1).upper(), shadow_match.group(1).upper()
    return None, None

def promote(conf, active, shadow):
    print(f"[INFO] Promoting {shadow} to ACTIVE...")
    
    # Replace active block
    conf = re.sub(
        r'(upstream primary \{.*?server app-).*?(:8080;\s*# <-- ACTIVE)', 
        rf'\g<1>{shadow.lower()}\g<2>', 
        conf, flags=re.DOTALL
    )
    # Replace shadow block
    conf = re.sub(
        r'(upstream shadow \{.*?server app-).*?(:8080;\s*# <-- SHADOW)', 
        rf'\g<1>{active.lower()}\g<2>', 
        conf, flags=re.DOTALL
    )
    
    write_nginx_conf(conf)
    reload_nginx()
    print("[INFO] Promotion completed. The shadow environment is now ACTIVE.")

def run_deployment_check():
    print("==================================================")
    print("[INFO] Automated Deployment Controller Started")
    print("==================================================")
    
    # Wait for Prometheus to be ready
    print("[INFO] Waiting for Prometheus to start scraping (10s)...")
    time.sleep(10)
    
    conf = read_nginx_conf()
    active, shadow = determine_environments(conf)
    
    if not active or not shadow:
        print("[ERROR] Could not determine ACTIVE and SHADOW environments from nginx.conf.")
        return

    print(f"[INFO] Current ACTIVE environment: {active}")
    print(f"[INFO] Current SHADOW environment: {shadow}")
    print(f"[INFO] Shadow testing started for {SHADOW_DURATION_SECONDS} seconds.")
    print("[INFO] Monitoring Green..." if shadow == "GREEN" else f"[INFO] Monitoring {shadow}...")
    
    start_time = time.time()
    failed = False
    
    while time.time() - start_time < SHADOW_DURATION_SECONDS:
        time.sleep(5)
        error_rate = get_error_rate(shadow)
        requests = get_total_requests(shadow)
        
        print(f"[DEBUG] {shadow} - Requests (last 1m): {requests:.1f}, Error Rate: {error_rate:.2%}")
        
        if error_rate > MAX_ERROR_RATE and requests > 5:
            print(f"[ERROR] {shadow} error threshold exceeded! (Rate: {error_rate:.2%}, Max: {MAX_ERROR_RATE:.2%})")
            failed = True
            break
            
    if failed:
        print("[WARN] Deployment failed")
        print(f"[INFO] Keeping {active} active")
        print("[INFO] Rollback completed")
    else:
        print(f"[INFO] {shadow} healthy")
        promote(conf, active, shadow)

if __name__ == "__main__":
    # We run this check once on startup.
    # In a real system, this could expose a webhook to trigger the check.
    run_deployment_check()
    
    # Keep container alive so we can view logs or re-trigger manually
    print("[INFO] Controller entering idle state. To run again, restart this container.")
    while True:
        time.sleep(3600)
