# =============================================
# Blue-Green Deployment Switch Script (Windows)
# Swaps Primary (ACTIVE) and Shadow (MIRROR)
# =============================================

$ErrorActionPreference = "Stop"
$nginxConf = "./nginx.conf"

if (-not (Test-Path $nginxConf)) {
    Write-Host "Error: $nginxConf not found!" -ForegroundColor Red
    exit 1
}

$content = Get-Content $nginxConf -Raw

if ($content -match "(?ms)upstream primary \{.*?server app-blue:8080;\s*# <-- ACTIVE") {
    Write-Host "`n  Current Active: BLUE" -ForegroundColor Blue
    Write-Host "  Current Shadow: GREEN" -ForegroundColor Green
    Write-Host "  Switching: GREEN becomes ACTIVE, BLUE becomes SHADOW...`n" -ForegroundColor Yellow

    # Blue -> Shadow
    $content = $content -replace '(?s)(upstream primary \{.*?server app-)blue(:8080;\s*# <-- ACTIVE)', '${1}TEMP_GREEN$2'
    $content = $content -replace '(?s)(upstream shadow \{.*?server app-)green(:8080;\s*# <-- SHADOW)', '${1}blue$2'
    $content = $content -replace 'TEMP_GREEN', 'green'
    
    $newEnv = "GREEN"
}
elseif ($content -match "(?ms)upstream primary \{.*?server app-green:8080;\s*# <-- ACTIVE") {
    Write-Host "`n  Current Active: GREEN" -ForegroundColor Green
    Write-Host "  Current Shadow: BLUE" -ForegroundColor Blue
    Write-Host "  Switching: BLUE becomes ACTIVE, GREEN becomes SHADOW...`n" -ForegroundColor Yellow

    # Green -> Shadow
    $content = $content -replace '(?s)(upstream primary \{.*?server app-)green(:8080;\s*# <-- ACTIVE)', '${1}TEMP_BLUE$2'
    $content = $content -replace '(?s)(upstream shadow \{.*?server app-)blue(:8080;\s*# <-- SHADOW)', '${1}green$2'
    $content = $content -replace 'TEMP_BLUE', 'blue'

    $newEnv = "BLUE"
}
else {
    Write-Host "Error: Could not determine current state from nginx.conf." -ForegroundColor Red
    exit 1
}

$content | Set-Content $nginxConf -NoNewline

Write-Host "  Reloading Nginx configuration..." -ForegroundColor Cyan
docker exec nginx-lb nginx -s reload

Write-Host "`n  Switch complete! Active traffic is now routed to $newEnv`n" -ForegroundColor Green
