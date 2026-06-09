const socket = io();
const gridEl = document.querySelector("#grid");
const statusEl = document.querySelector("#status");
const logEl = document.querySelector("#log");
const statsEls = {
  total: document.querySelector("#stat-total"),
  active: document.querySelector("#stat-active"),
  fill_percent: document.querySelector("#stat-fill"),
  entropy: document.querySelector("#stat-entropy"),
};
let cells = [];

function createGrid(rows, cols) {
  gridEl.innerHTML = "";
  cells = Array.from({ length: rows }, () => Array(cols));
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) {
    const cell = document.createElement("button");
    cell.className = "cell";
    cell.addEventListener("click", () => socket.emit("toggle_cell", { row, col }));
    cells[row][col] = cell;
    gridEl.appendChild(cell);
  }
}
function renderStats(stats) {
  statsEls.total.textContent = stats.total;
  statsEls.active.textContent = stats.active;
  statsEls.fill_percent.textContent = `${stats.fill_percent}%`;
  statsEls.entropy.textContent = stats.entropy;
}
function applyCell(row, col, state) {
  const cell = cells[row]?.[col];
  if (cell) cell.classList.toggle("active", Boolean(state));
}
socket.on("connect", () => { statusEl.textContent = "Підключено"; });
socket.on("disconnect", () => { statusEl.textContent = "Відключено"; });
socket.on("state_init", (payload) => {
  createGrid(payload.rows, payload.cols);
  payload.active.forEach(({ row, col }) => applyCell(row, col, 1));
  renderStats(payload.stats);
  logEl.textContent = "Стан і кешована статистика отримані.";
});
socket.on("cell_updated", ({ row, col, state }) => applyCell(row, col, state));
socket.on("stats_updated", renderStats);
socket.on("server_error", ({ message }) => { logEl.textContent = message; });


const enablePushBtn = document.querySelector("#enable-push");

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function requestNotificationPermission() {
  return Promise.race([
    Notification.requestPermission(),
    new Promise((resolve) => {
      setTimeout(() => resolve("timeout"), 4000);
    })
  ]);
}

function waitForServiceWorkerReady() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("service worker не готовий. Онови сторінку або очисти кеш PWA.")), 5000);
    })
  ]);
}

async function showLocalNotification(registration, body) {
  await registration.showNotification("Collaborative Grid", {
    body,
    icon: "/static/icons/icon-192.png"
  });
}

async function saveSubscription(subscription) {
  await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription)
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    logEl.textContent = "Service worker не підтримується цим браузером.";
    return null;
  }
  await navigator.serviceWorker.register("/service-worker.js");
  const registration = await waitForServiceWorkerReady();
  logEl.textContent = "Service worker зареєстровано, app shell кешується.";
  return registration;
}

async function enablePush() {
  enablePushBtn.disabled = true;
  try {
    if (!("Notification" in window)) {
      logEl.textContent = "Сповіщення не підтримуються цим браузером.";
      return;
    }
    if (!("serviceWorker" in navigator)) {
      logEl.textContent = "Push потребує service worker, але браузер його не підтримує.";
      return;
    }

    logEl.textContent = "Перевірка service worker...";
    const registration = await waitForServiceWorkerReady();
    const { publicKey } = await fetch("/vapid-public-key").then((r) => r.json());

    if (Notification.permission === "denied") {
      logEl.textContent = "Сповіщення вже заблоковані. Дозволь їх у налаштуваннях сайту біля адресного рядка.";
      return;
    }

    const permission = Notification.permission === "granted"
      ? "granted"
      : await requestNotificationPermission();

    if (permission === "timeout") {
      logEl.textContent = "Браузер не показав запит. Натисни значок біля адреси сайту та дозволь сповіщення вручну.";
      return;
    }

    if (permission !== "granted") {
      logEl.textContent = "Дозвіл на сповіщення не надано.";
      return;
    }

    if (!publicKey) {
      await showLocalNotification(registration, "PWA працює. Локальне сповіщення показано без VAPID-ключів.");
      logEl.textContent = "Локальне PWA-сповіщення показано. Для справжнього Web Push потрібні VAPID-ключі.";
      return;
    }

    if (!("PushManager" in window)) {
      logEl.textContent = "Push API не підтримується цим браузером.";
      return;
    }

    logEl.textContent = "Створення Web Push-підписки...";
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });
      } catch (error) {
        await showLocalNotification(registration, "Локальне PWA-сповіщення працює, але push-сервіс браузера не зареєстрував підписку.");
        logEl.textContent = `Push-сервіс браузера відхилив реєстрацію: ${error.message}. Перевір інтернет, Chrome/Edge push service або спробуй Firefox.`;
        return;
      }
    }

    await saveSubscription(subscription);

    const response = await fetch("/api/push/startup", { method: "POST" });
    const result = await response.json();
    logEl.textContent = result.ok
      ? "Push-підписку створено, сповіщення про запуск відправлено."
      : result.message;
  } catch (error) {
    logEl.textContent = `Push не запущено: ${error.message}`;
  } finally {
    enablePushBtn.disabled = false;
  }
}

enablePushBtn.addEventListener("click", enablePush);
registerServiceWorker();

