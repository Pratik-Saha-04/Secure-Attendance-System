const loginForm = document.getElementById('login-form');
const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const classroomSelect = document.getElementById('classroom-select');
const markBtn = document.getElementById('mark-btn');
const videoFeed = document.getElementById('video-feed');
const blinkPrompt = document.getElementById('blink-prompt');
const statusMessage = document.getElementById('status-message');
const gpsStatus = document.getElementById('gps-status');
const logoutBtn = document.getElementById('logout-btn');

let jwt = '';
let currentStream = null;
let liveLocation = null;

// 0. PWA & Offline Support
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js');
}

const DB_NAME = 'OfflineAttendanceQueue';
const STORE_NAME = 'attendance';

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

async function queueOfflineAttendance(payload) {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    await store.add(payload);
}

async function syncOfflineAttendance() {
    if (!navigator.onLine || !jwt) return;
    
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = async () => {
        const records = request.result;
        for (const record of records) {
            const formData = new FormData();
            formData.append('classroom_id', record.classroomId);
            formData.append('live_lat', record.lat);
            formData.append('live_lng', record.lng);
            formData.append('video_blob', record.blob, 'liveness.webm');

            try {
                const res = await fetch('/api/attendance/mark', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${jwt}` },
                    body: formData
                });
                if (res.ok) {
                    const deleteTx = db.transaction(STORE_NAME, 'readwrite');
                    deleteTx.objectStore(STORE_NAME).delete(record.id);
                }
            } catch (err) {
                console.error("Sync failed for record", record.id);
            }
        }
    };
}

window.addEventListener('online', syncOfflineAttendance);

// 1. Logout Logic
logoutBtn.addEventListener('click', () => {
    jwt = '';
    localStorage.removeItem('auth_token');
    loginView.classList.remove('hidden');
    dashboardView.classList.add('hidden');
    stopCamera();
});

// 2. Form Submission (Login)
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const identifier = document.getElementById('identifier').value;
    const password = document.getElementById('password').value;
    const errorEl = document.getElementById('login-error');
    const successEl = document.getElementById('login-success');

    errorEl.classList.add('hidden');
    successEl.classList.add('hidden');

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: identifier, password })
        });
        const data = await res.json();

        if (res.ok) {
            jwt = data.access_token;
            localStorage.setItem('auth_token', jwt);
            loginView.classList.add('hidden');
            dashboardView.classList.remove('hidden');
            initDashboard();
        } else {
            errorEl.textContent = data.detail || 'Login failed';
            errorEl.classList.remove('hidden');
        }
    } catch (err) {
        errorEl.textContent = 'Connection error';
        errorEl.classList.remove('hidden');
    }
});

// 2. Dashboard Initialization
async function initDashboard() {
    // Fetch public classrooms
    try {
        const res = await fetch('/api/classrooms/public');
        const classrooms = await res.json();
        classrooms.forEach(cls => {
            const opt = document.createElement('option');
            opt.value = cls.id;
            opt.textContent = cls.name;
            classroomSelect.appendChild(opt);
        });
    } catch (err) {
        console.error("Failed to fetch classrooms");
    }

    // Start GPS
    if (navigator.geolocation) {
        navigator.geolocation.watchPosition(
            (pos) => {
                liveLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                gpsStatus.textContent = `GPS: ${liveLocation.lat.toFixed(4)}, ${liveLocation.lng.toFixed(4)}`;
            },
            (err) => { gpsStatus.textContent = "GPS: Access Denied"; }
        );
    }
}

// 3. Attendance Logic
markBtn.addEventListener('click', async () => {
    const classroomId = classroomSelect.value;
    if (!classroomId || !liveLocation) {
        alert("Please select a classroom and ensure GPS is active.");
        return;
    }

    try {
        // Start Camera
        currentStream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoFeed.srcObject = currentStream;

        // Start Recording
        const mediaRecorder = new MediaRecorder(currentStream, { mimeType: 'video/webm' });
        const chunks = [];

        mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
        mediaRecorder.onstop = async () => {
            const blob = new Blob(chunks, { type: 'video/webm' });
            submitAttendance(blob, classroomId);
        };

        // UI Prompt
        blinkPrompt.classList.remove('hidden');
        statusMessage.textContent = "Please blink now...";
        
        mediaRecorder.start();
        setTimeout(() => {
            mediaRecorder.stop();
            blinkPrompt.classList.add('hidden');
            stopCamera();
        }, 2000);

    } catch (err) {
        statusMessage.textContent = "Hardware access failed.";
    }
});

function stopCamera() {
    if (currentStream) {
        currentStream.getTracks().forEach(t => t.stop());
    }
}

async function submitAttendance(blob, classroomId) {
    if (!navigator.onLine) {
        statusMessage.textContent = "Offline - Attendance Queued Locally.";
        statusMessage.classList.add('text-orange-600');
        await queueOfflineAttendance({
            blob,
            classroomId,
            lat: liveLocation.lat,
            lng: liveLocation.lng,
            timestamp: new Date().toISOString()
        });
        return;
    }

    statusMessage.textContent = "Verifying biometrics...";
    statusMessage.classList.remove('text-red-600', 'text-green-600', 'text-orange-600');
    
    const formData = new FormData();
    formData.append('classroom_id', classroomId);
    formData.append('live_lat', liveLocation.lat);
    formData.append('live_lng', liveLocation.lng);
    formData.append('video_blob', blob, 'liveness.webm');

    try {
        const res = await fetch('/api/attendance/mark', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${jwt}` },
            body: formData
        });
        const data = await res.json();

        if (res.ok) {
            statusMessage.textContent = "Attendance marked successfully.";
            statusMessage.classList.add('text-green-600');
        } else {
            statusMessage.textContent = data.detail || "Verification failed.";
            statusMessage.classList.add('text-red-600');
        }
    } catch (err) {
        statusMessage.textContent = "Network error.";
    }
}
