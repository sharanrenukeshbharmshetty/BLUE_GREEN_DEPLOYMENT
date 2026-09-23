#!/bin/bash
# =============================================
# Blue-Green Deployment Switch Script (Linux/Mac)
# Swaps Primary (ACTIVE) and Shadow (MIRROR)
# =============================================

set -e

NGINX_CONF="./nginx.conf"

if [ ! -f "$NGINX_CONF" ]; then
    echo -e "\033[0;31mError: $NGINX_CONF not found!\033[0m"
    exit 1
fi

CONTENT=$(cat "$NGINX_CONF")

if echo "$CONTENT" | grep -q "server app-blue:8080;    # <-- ACTIVE"; then
    echo -e "\n  \033[0;34mCurrent Active: BLUE\033[0m"
    echo -e "  \033[0;32mCurrent Shadow: GREEN\033[0m"
    echo -e "  \033[0;33mSwitching: GREEN becomes ACTIVE, BLUE becomes SHADOW...\033[0m\n"

    # Blue -> Shadow
    sed -i.bak -e 's/server app-blue:8080;    # <-- ACTIVE/server app-TEMP:8080;    # <-- ACTIVE/g' "$NGINX_CONF"
    sed -i.bak -e 's/server app-green:8080;   # <-- SHADOW/server app-blue:8080;   # <-- SHADOW/g' "$NGINX_CONF"
    sed -i.bak -e 's/server app-TEMP:8080;    # <-- ACTIVE/server app-green:8080;    # <-- ACTIVE/g' "$NGINX_CONF"
    
    NEW_ENV="GREEN"
    
elif echo "$CONTENT" | grep -q "server app-green:8080;    # <-- ACTIVE"; then
    echo -e "\n  \033[0;32mCurrent Active: GREEN\033[0m"
    echo -e "  \033[0;34mCurrent Shadow: BLUE\033[0m"
    echo -e "  \033[0;33mSwitching: BLUE becomes ACTIVE, GREEN becomes SHADOW...\033[0m\n"

    # Green -> Shadow
    sed -i.bak -e 's/server app-green:8080;    # <-- ACTIVE/server app-TEMP:8080;    # <-- ACTIVE/g' "$NGINX_CONF"
    sed -i.bak -e 's/server app-blue:8080;   # <-- SHADOW/server app-green:8080;   # <-- SHADOW/g' "$NGINX_CONF"
    sed -i.bak -e 's/server app-TEMP:8080;    # <-- ACTIVE/server app-blue:8080;    # <-- ACTIVE/g' "$NGINX_CONF"

    NEW_ENV="BLUE"
else
    echo -e "\033[0;31mError: Could not determine current state from nginx.conf.\033[0m"
    exit 1
fi

rm -f "$NGINX_CONF.bak"

echo -e "  \033[0;36mReloading Nginx configuration...\033[0m"
docker exec nginx-lb nginx -s reload

echo -e "\n  \033[0;32mSwitch complete! Active traffic is now routed to $NEW_ENV\033[0m\n"
