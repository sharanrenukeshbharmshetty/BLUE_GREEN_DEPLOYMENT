/* ============================================
   Admin Control Plane — Logic
   SPA Routing, Status Polling, Drag-to-Switch
   ============================================ */

const BLUE_URL = '/proxy/blue';
const GREEN_URL = '/proxy/green';
const REFRESH_INTERVAL = 4000;

let currentActive = null;
let historyLog = JSON.parse(localStorage.getItem('bg-history') || '[]');

// ============================================
// SPA Navigation
// ============================================
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        
        // Update nav styling
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        
        // Switch sections
        const targetId = item.getAttribute('data-target');
        document.querySelectorAll('.view-section').forEach(sec => {
            sec.classList.remove('active-section');
        });
        
        document.getElementById(targetId).classList.add('active-section');
    });
});

// ============================================
// Status Polling
// ============================================
async function fetchEnvStatus(url, env) {
    try {
        const response = await fetch(url + '/api/status', { signal: AbortSignal.timeout(3000) });
        return { ...(await response.json()), online: true };
    } catch {
        return { environment: env, online: false };
    }
}

async function detectActiveEnvironment() {
    try {
        const response = await fetch('/proxy/active/api/status', { signal: AbortSignal.timeout(3000) });
        return (await response.json()).environment;
    } catch {
        return null;
    }
}

async function refreshAll() {
    const [blue, green, active] = await Promise.all([
        fetchEnvStatus(BLUE_URL, 'BLUE'),
        fetchEnvStatus(GREEN_URL, 'GREEN'),
        detectActiveEnvironment()
    ]);
    
    currentActive = active;
    
    updateGlobalStatus(blue, green, active);
    updateOverview(blue, green, active);
    updateMetrics(blue, green, active);
    updateSwitcherUI(active);
}

function updateGlobalStatus(blue, green, active) {
    const globalEl = document.getElementById('globalStatus');
    if (active && (blue.online || green.online)) {
        globalEl.textContent = 'System Healthy';
        globalEl.style.color = 'var(--green)';
    } else {
        globalEl.textContent = 'System Degraded';
        globalEl.style.color = 'var(--amber)';
    }
}

function updateOverview(blue, green, active) {
    // Topology Target
    const topoTarget = document.getElementById('topologyTarget');
    if (active === 'BLUE') {
        topoTarget.innerHTML = '🔵 Blue App';
        topoTarget.style.borderColor = 'rgba(59, 130, 246, 0.4)';
        topoTarget.style.background = 'var(--blue-glow)';
    } else if (active === 'GREEN') {
        topoTarget.innerHTML = '🟢 Green App';
        topoTarget.style.borderColor = 'rgba(34, 197, 94, 0.4)';
        topoTarget.style.background = 'var(--green-glow)';
    } else {
        topoTarget.innerHTML = '❓ Unknown';
    }

    // Quick Stats Cards
    const updateOverviewCard = (envStr, data) => {
        const idPrefix = envStr.toLowerCase();
        const status = document.getElementById(`${idPrefix}OverviewStatus`);
        const version = document.getElementById(`${idPrefix}OverviewVersion`);
        
        if (data.online) {
            status.textContent = 'Online';
            status.className = 'status-pill online';
            version.textContent = 'v' + (data.version || '?');
        } else {
            status.textContent = 'Offline';
            status.className = 'status-pill offline';
            version.textContent = '—';
        }
    };
    
    updateOverviewCard('blue', blue);
    updateOverviewCard('green', green);
}

function updateMetrics(blue, green, active) {
    const updateMetricsCard = (envStr, data) => {
        const idPrefix = envStr.toLowerCase();
        const isActive = active === envStr.toUpperCase();
        
        const roleEl = document.getElementById(`${idPrefix}MetricsRole`);
        roleEl.textContent = isActive ? 'Active' : 'Standby';
        roleEl.className = isActive ? 'role-tag active' : 'role-tag';
        
        document.getElementById(`${idPrefix}MetricsVersion`).textContent = data.online ? data.version : '—';
        document.getElementById(`${idPrefix}MetricsUptime`).textContent = data.online ? data.uptime : '—';
        document.getElementById(`${idPrefix}MetricsHost`).textContent = data.online ? (data.hostname || '—') : '—';
        
        const memText = document.getElementById(`${idPrefix}MetricsMemText`);
        const memBar = document.getElementById(`${idPrefix}MetricsMemBar`);
        
        if (data.online && data.memory) {
            memText.textContent = `${data.memory.usedMB} / ${data.memory.maxMB} MB`;
            const pct = Math.min(100, Math.round((data.memory.usedMB / data.memory.maxMB) * 100));
            memBar.style.width = pct + '%';
        } else {
            memText.textContent = '—';
            memBar.style.width = '0%';
        }
    };
    
    updateMetricsCard('blue', blue);
    updateMetricsCard('green', green);
}

// ============================================
// Drag-to-Switch Logic
// ============================================
const track = document.getElementById('dragTrack');
const knob = document.getElementById('dragKnob');
const fill = document.getElementById('dragFill');
const dragText = document.getElementById('dragText');
const feedback = document.getElementById('switchFeedback');

let isDragging = false;
let startX = 0;
let currentX = 0;
const trackWidth = 400; // max width roughly
let knobWidth = 50;

// Update UI text based on active env
function updateSwitcherUI(active) {
    if (isDragging) return; // don't update while user is interacting
    
    const curIcon = document.getElementById('switchCurrentIcon');
    const curName = document.getElementById('switchCurrentName');
    const tgtIcon = document.getElementById('switchTargetIcon');
    const tgtName = document.getElementById('switchTargetName');
    
    if (active === 'BLUE') {
        curIcon.textContent = '🔵'; curName.textContent = 'BLUE';
        tgtIcon.textContent = '🟢'; tgtName.textContent = 'GREEN';
    } else if (active === 'GREEN') {
        curIcon.textContent = '🟢'; curName.textContent = 'GREEN';
        tgtIcon.textContent = '🔵'; tgtName.textContent = 'BLUE';
    }
}

// Drag Events
knob.addEventListener('mousedown', dragStart);
document.addEventListener('mousemove', drag);
document.addEventListener('mouseup', dragEnd);

knob.addEventListener('touchstart', dragStart, {passive: true});
document.addEventListener('touchmove', drag, {passive: false});
document.addEventListener('touchend', dragEnd);

function dragStart(e) {
    if (!currentActive) return;
    isDragging = true;
    startX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    knob.style.transition = 'none';
    fill.style.transition = 'none';
    dragText.style.opacity = '0';
}

function drag(e) {
    if (!isDragging) return;
    e.preventDefault(); // prevent scrolling on touch
    
    const clientX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    const diff = clientX - startX;
    const maxDrag = track.offsetWidth - knob.offsetWidth - 8;
    
    currentX = Math.max(0, Math.min(diff, maxDrag));
    
    knob.style.left = `calc(4px + ${currentX}px)`;
    const fillPct = (currentX / maxDrag) * 100;
    fill.style.width = `${fillPct}%`;
}

function dragEnd(e) {
    if (!isDragging) return;
    isDragging = false;
    
    const maxDrag = track.offsetWidth - knob.offsetWidth - 8;
    
    knob.style.transition = 'left 0.3s ease';
    fill.style.transition = 'width 0.3s ease';
    
    // If dragged more than 80%, trigger switch
    if (currentX > maxDrag * 0.8) {
        triggerSwitch();
    }
    
    // Snap back
    knob.style.left = '4px';
    fill.style.width = '0%';
    dragText.style.opacity = '0.6';
    currentX = 0;
}

async function triggerSwitch() {
    const fromEnv = currentActive;
    const toEnv = fromEnv === 'BLUE' ? 'GREEN' : 'BLUE';
    
    feedback.className = 'switch-feedback loading';
    feedback.textContent = `🚀 Switching traffic to ${toEnv}...`;
    
    try {
        await fetch('/api/switch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ target: toEnv.toLowerCase() })
        });
        
        feedback.className = 'switch-feedback success';
        feedback.innerHTML = `✅ Successfully switched to ${toEnv}. (Requires switch.ps1 to apply in this demo)`;
        addHistory(fromEnv, toEnv);
        
        setTimeout(() => {
            refreshAll();
            feedback.textContent = 'Ready';
            feedback.className = 'switch-feedback';
        }, 3000);
        
    } catch (err) {
        feedback.className = 'switch-feedback error';
        feedback.textContent = '❌ Switch failed: ' + err.message;
        setTimeout(() => { feedback.textContent = 'Ready'; feedback.className = 'switch-feedback'; }, 4000);
    }
}

// ============================================
// History
// ============================================
function addHistory(from, to) {
    historyLog.unshift({
        from, to,
        time: new Date().toISOString()
    });
    if (historyLog.length > 50) historyLog = historyLog.slice(0, 50);
    localStorage.setItem('bg-history', JSON.stringify(historyLog));
    renderHistory();
}

function renderHistory() {
    const container = document.getElementById('historyTimeline');
    if (historyLog.length === 0) {
        container.innerHTML = '<div class="empty-state">No deployment history found.</div>';
        return;
    }
    
    container.innerHTML = historyLog.map(item => {
        const d = new Date(item.time);
        const timeStr = `${d.toLocaleDateString()} ${d.toLocaleTimeString()}`;
        return `
            <div class="history-entry">
                <div class="history-time">${timeStr}</div>
                <div class="history-route">${item.from === 'BLUE' ? '🔵 Blue' : '🟢 Green'} → ${item.to === 'BLUE' ? '🔵 Blue' : '🟢 Green'}</div>
                <div class="history-status">Success</div>
            </div>
        `;
    }).join('');
}

window.clearHistory = function() {
    historyLog = [];
    localStorage.removeItem('bg-history');
    renderHistory();
};

// ============================================
// Init
// ============================================
renderHistory();
refreshAll();
setInterval(refreshAll, REFRESH_INTERVAL);
