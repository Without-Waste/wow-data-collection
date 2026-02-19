/* WOW Event Waste Logger (offline-first PWA)
   Data is stored locally in IndexedDB on a single device.
*/

const $ = (id) => document.getElementById(id);
const toastEl = $("toast");

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  setTimeout(() => toastEl.classList.remove("show"), 1700);
}

function uuidv4() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function toIsoLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function parseNumber(val) {
  if (!val) return NaN;
  let s = String(val).trim();
  if (s.includes(",") && !s.includes(".")) s = s.replace(",", ".");
  s = s.replace(/[^0-9.]/g, "");
  return Number(s);
}

/* ---------- IndexedDB ---------- */
const DB_NAME = "wow_event_logger";
const DB_VERSION = 1;
const STORE = "records";
let db;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE)) {
        const store = d.createObjectStore(STORE, { keyPath: "record_id" });
        store.createIndex("recorded_at", "recorded_at");
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(storeName, mode = "readonly") {
  const t = db.transaction(storeName, mode);
  return t.objectStore(storeName);
}

function dbPut(record) {
  return new Promise((resolve, reject) => {
    const req = tx(STORE, "readwrite").put(record);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

function dbGetAll() {
  return new Promise((resolve, reject) => {
    const req = tx(STORE, "readonly").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function dbDelete(id) {
  return new Promise((resolve, reject) => {
    const req = tx(STORE, "readwrite").delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

function dbClear() {
  return new Promise((resolve, reject) => {
    const req = tx(STORE, "readwrite").clear();
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

/* ---------- Defaults ---------- */
const STREAMS = [
  "Mixed recycling",
  "Landfill (general waste)",
  "Organics (food waste)",
  "Glass",
  "Cardboard",
  "Soft plastics",
  "Scrap metal",
  "E-waste",
  "Other"
];

const CONTAINERS = [
  "Plastic bag",
  "240L wheelie bin",
  "120L wheelie bin",
  "Bucket",
  "Small flexibucket",
  "Large flexibucket",
  "Crate",
  "Skip",
  "Other"
];

function fillSelect(selectEl, values) {
  selectEl.innerHTML = "";
  for (const v of values) {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = v;
    selectEl.appendChild(opt);
  }
}

/* ---------- UI / State ---------- */
const statusPill = $("statusPill");
const eventNameEl = $("eventName");
const recorderEl = $("recorder");
const streamEl = $("stream");
const containerEl = $("container");
const weightEl = $("weight");
const recordedAtEl = $("recordedAt");
const notesEl = $("notes");
const rowsEl = $("rows");
const countLineEl = $("countLine");

function setOnlineStatus() {
  const online = navigator.onLine;
  statusPill.textContent = online ? "Online" : "Offline";
  statusPill.style.background = online ? "rgba(0,255,136,.15)" : "rgba(255,180,0,.18)";
}

window.addEventListener("online", setOnlineStatus);
window.addEventListener("offline", setOnlineStatus);

function loadSettings() {
  eventNameEl.value = localStorage.getItem("wow_event_name") || "";
  recorderEl.value = localStorage.getItem("wow_recorder") || "";
  streamEl.value = localStorage.getItem("wow_last_stream") || STREAMS[0];
  containerEl.value = localStorage.getItem("wow_last_container") || CONTAINERS[0];
}

function saveSettings() {
  localStorage.setItem("wow_event_name", eventNameEl.value.trim());
  localStorage.setItem("wow_recorder", recorderEl.value.trim());
  localStorage.setItem("wow_last_stream", streamEl.value);
  localStorage.setItem("wow_last_container", containerEl.value);
}

function clearFormKeepDefaults() {
  weightEl.value = "";
  notesEl.value = "";
  recordedAtEl.value = toIsoLocalInputValue(new Date());
  weightEl.focus();
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderTable(records) {
  rowsEl.innerHTML = "";
  countLineEl.textContent = `${records.length} record${records.length === 1 ? "" : "s"}`;

  // newest first
  const sorted = [...records].sort((a, b) => (b.recorded_at || "").localeCompare(a.recorded_at || ""));
  for (const r of sorted) {
    const tr = document.createElement("tr");

    const dt = new Date(r.recorded_at);
    const timeCell = isNaN(dt.getTime()) ? (r.recorded_at || "") : dt.toLocaleString();

    tr.innerHTML = `
      <td>${escapeHtml(timeCell)}</td>
      <td>${escapeHtml(r.waste_stream)}</td>
      <td>${escapeHtml(r.weight_kg)}</td>
      <td>${escapeHtml(r.container_type)}</td>
      <td>${escapeHtml(r.notes || "")}</td>
      <td class="mono">${escapeHtml(r.record_id)}</td>
      <td><button data-del="${escapeHtml(r.record_id)}" style="padding:8px 10px; border-radius:10px;">Delete</button></td>
    `;
    rowsEl.appendChild(tr);
  }

  rowsEl.querySelectorAll("button[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-del");
      await dbDelete(id);
      toast("Deleted");
      await refresh();
    });
  });
}

async function refresh() {
  const records = await dbGetAll();
  renderTable(records);
}

function toCsvValue(v) {
  const s = String(v ?? "");
  // Escape quotes and wrap if contains comma/newline/quote
  const needsWrap = /[",\n\r]/.test(s);
  const escaped = s.replaceAll('"', '""');
  return needsWrap ? `"${escaped}"` : escaped;
}

async function exportCsv() {
  const records = await dbGetAll();
  const sorted = [...records].sort((a, b) => (a.recorded_at || "").localeCompare(b.recorded_at || ""));

  const headers = [
    "record_id",
    "event_name",
    "recorded_at",
    "waste_stream",
    "weight_kg",
    "container_type",
    "notes",
    "recorder"
  ];

  const lines = [headers.join(",")];
  for (const r of sorted) {
    const row = headers.map((h) => toCsvValue(r[h]));
    lines.push(row.join(","));
  }

  const csv = lines.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });

  const eventName = (localStorage.getItem("wow_event_name") || "event").trim().replaceAll(" ", "_");
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `${eventName}_${dateStr}_waste-records.csv`;

  downloadBlob(blob, filename);
  toast("CSV exported");
}

async function exportJson() {
  const records = await dbGetAll();
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: "application/json" });

  const eventName = (localStorage.getItem("wow_event_name") || "event").trim().replaceAll(" ", "_");
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `${eventName}_${dateStr}_waste-records-backup.json`;

  downloadBlob(blob, filename);
  toast("JSON backup exported");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- Actions ---------- */
$("setNowBtn").addEventListener("click", () => {
  recordedAtEl.value = toIsoLocalInputValue(new Date());
  toast("Time set to now");
});

$("clearBtn").addEventListener("click", () => {
  clearFormKeepDefaults();
  toast("Cleared");
});

$("saveBtn").addEventListener("click", async () => {
  const eventName = eventNameEl.value.trim();
  const recorder = recorderEl.value.trim();
  const stream = streamEl.value;
  const container = containerEl.value;
  const weight = parseNumber(weightEl.value);
  const recordedAtRaw = recordedAtEl.value;

  if (!eventName) {
    toast("Event name is required");
    eventNameEl.focus();
    return;
  }
  if (!stream) {
    toast("Waste stream is required");
    streamEl.focus();
    return;
  }
  if (!container) {
    toast("Container is required");
    containerEl.focus();
    return;
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    toast("Weight must be a number > 0");
    weightEl.focus();
    return;
  }
  if (!recordedAtRaw) {
    toast("Recorded time is required");
    recordedAtEl.focus();
    return;
  }

  saveSettings();

  const record = {
    record_id: uuidv4(),
    event_name: eventName,
    recorder: recorder,
    recorded_at: new Date(recordedAtRaw).toISOString(),
    waste_stream: stream,
    weight_kg: Number(weight.toFixed(3)),
    container_type: container,
    notes: notesEl.value.trim()
  };

  await dbPut(record);
  toast("Saved offline ✓");
  clearFormKeepDefaults();
  await refresh();
});

$("exportCsvBtn").addEventListener("click", exportCsv);
$("exportJsonBtn").addEventListener("click", exportJson);

$("wipeBtn").addEventListener("click", async () => {
  const confirm1 = prompt('Type WIPE to permanently delete all local records on this device.');
  if (confirm1 !== "WIPE") {
    toast("Cancelled");
    return;
  }
  await dbClear();
  toast("All records wiped");
  await refresh();
});

/* ---------- Init ---------- */
async function init() {
  fillSelect(streamEl, STREAMS);
  fillSelect(containerEl, CONTAINERS);

  recordedAtEl.value = toIsoLocalInputValue(new Date());
  setOnlineStatus();

  eventNameEl.addEventListener("change", saveSettings);
  recorderEl.addEventListener("change", saveSettings);
  streamEl.addEventListener("change", saveSettings);
  containerEl.addEventListener("change", saveSettings);

  db = await openDb();
  loadSettings();
  await refresh();

  // Register service worker
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (e) {
      // Don't block app if SW fails
      console.warn("Service worker registration failed", e);
    }
  }
}

init();
