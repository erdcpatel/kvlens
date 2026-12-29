import { state, escapeHtml } from "./state.js";
import { setupIcons } from "./icons.js";
import { showToast } from "./toast.js";
import { openKeyDetail } from "./inspector.js";

let onKeyCreatedCallback = null;

export function registerOnKeyCreated(fn) {
  onKeyCreatedCallback = fn;
}

const KEY_TYPES = ["string", "hash", "list", "set", "zset"];

let currentCreateType = "string";
let currentTtlSeconds = -1;

function getDrawerEl() {
  return document.getElementById("keyCreateModal");
}

function renderDynamicFields(type, prefill = null) {
  const container = document.getElementById("keyCreateFieldsContainer");
  if (!container) return;

  if (type === "string") {
    const val = prefill && typeof prefill.value === "string" ? prefill.value : "";
    container.innerHTML = `
      <div class="kc-field-group">
        <div class="kc-field-header">
          <label for="kcStringValue">Value</label>
          <button type="button" class="btn btn-secondary kc-mini-btn" id="btnKcFormatJson" title="Validate and prettify JSON">
            <i data-lucide="braces" style="width: 11px; height: 11px;"></i>
            <span>Format JSON</span>
          </button>
        </div>
        <textarea id="kcStringValue" class="kc-textarea" rows="8" placeholder='Enter string value or JSON (e.g. {"ok": true})'>${escapeHtml(val)}</textarea>
        <div id="kcJsonStatus" class="kc-json-status" style="display: none;"></div>
      </div>
    `;
    const fmtBtn = document.getElementById("btnKcFormatJson");
    if (fmtBtn) {
      fmtBtn.addEventListener("click", () => {
        const ta = document.getElementById("kcStringValue");
        const status = document.getElementById("kcJsonStatus");
        if (!ta) return;
        try {
          const parsed = JSON.parse(ta.value);
          ta.value = JSON.stringify(parsed, null, 2);
          if (status) {
            status.style.display = "block";
            status.className = "kc-json-status valid";
            status.textContent = "Valid JSON formatted.";
          }
        } catch (err) {
          if (status) {
            status.style.display = "block";
            status.className = "kc-json-status invalid";
            status.textContent = `Invalid JSON: ${err.message}`;
          }
        }
      });
    }
  } else if (type === "hash") {
    const rows = (prefill && Array.isArray(prefill.fields) && prefill.fields.length)
      ? prefill.fields
      : [{ field: "", value: "" }];
    container.innerHTML = `
      <div class="kc-field-group">
        <div class="kc-field-header">
          <label>Hash Fields</label>
          <button type="button" class="btn btn-secondary kc-mini-btn" id="btnKcAddRow">
            <i data-lucide="plus" style="width: 11px; height: 11px;"></i>
            <span>Add Field</span>
          </button>
        </div>
        <div id="kcDynamicRows" class="kc-dynamic-rows">
          ${rows.map(r => `
            <div class="kc-pair-row">
              <input type="text" class="kc-input kc-row-key" placeholder="Field name" value="${escapeHtml(r.field || "")}">
              <input type="text" class="kc-input kc-row-val" placeholder="Value" value="${escapeHtml(r.value || "")}">
              <button type="button" class="btn-icon kc-remove-row" title="Remove row">
                <i data-lucide="x" style="width: 13px; height: 13px;"></i>
              </button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    bindDynamicRowControls("hash");
  } else if (type === "list" || type === "set") {
    const items = (prefill && Array.isArray(prefill.items) && prefill.items.length)
      ? prefill.items
      : [""];
    const label = type === "list" ? "List Items (in order)" : "Set Members";
    container.innerHTML = `
      <div class="kc-field-group">
        <div class="kc-field-header">
          <label>${label}</label>
          <button type="button" class="btn btn-secondary kc-mini-btn" id="btnKcAddRow">
            <i data-lucide="plus" style="width: 11px; height: 11px;"></i>
            <span>Add Item</span>
          </button>
        </div>
        <div id="kcDynamicRows" class="kc-dynamic-rows">
          ${items.map(item => `
            <div class="kc-single-row">
              <input type="text" class="kc-input kc-row-item" placeholder="Value" value="${escapeHtml(typeof item === "string" ? item : String(item ?? ""))}">
              <button type="button" class="btn-icon kc-remove-row" title="Remove row">
                <i data-lucide="x" style="width: 13px; height: 13px;"></i>
              </button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    bindDynamicRowControls(type);
  } else if (type === "zset") {
    const members = (prefill && Array.isArray(prefill.members) && prefill.members.length)
      ? prefill.members
      : [{ member: "", score: 0 }];
    container.innerHTML = `
      <div class="kc-field-group">
        <div class="kc-field-header">
          <label>Sorted Set Members</label>
          <button type="button" class="btn btn-secondary kc-mini-btn" id="btnKcAddRow">
            <i data-lucide="plus" style="width: 11px; height: 11px;"></i>
            <span>Add Member</span>
          </button>
        </div>
        <div id="kcDynamicRows" class="kc-dynamic-rows">
          ${members.map(m => `
            <div class="kc-pair-row">
              <input type="text" class="kc-input kc-row-member" placeholder="Member" value="${escapeHtml(m.member || "")}">
              <input type="number" step="any" class="kc-input kc-row-score" placeholder="Score" value="${escapeHtml(String(m.score ?? 0))}" style="max-width: 120px;">
              <button type="button" class="btn-icon kc-remove-row" title="Remove row">
                <i data-lucide="x" style="width: 13px; height: 13px;"></i>
              </button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    bindDynamicRowControls("zset");
  }

  setupIcons();
}

function bindDynamicRowControls(type) {
  const rowsEl = document.getElementById("kcDynamicRows");
  const addBtn = document.getElementById("btnKcAddRow");
  if (!rowsEl) return;

  rowsEl.addEventListener("click", (e) => {
    const rmBtn = e.target.closest(".kc-remove-row");
    if (!rmBtn) return;
    if (rowsEl.children.length > 1) {
      rmBtn.closest(".kc-pair-row, .kc-single-row")?.remove();
    }
  });

  if (addBtn) {
    addBtn.addEventListener("click", () => {
      const div = document.createElement("div");
      if (type === "hash") {
        div.className = "kc-pair-row";
        div.innerHTML = `
          <input type="text" class="kc-input kc-row-key" placeholder="Field name">
          <input type="text" class="kc-input kc-row-val" placeholder="Value">
          <button type="button" class="btn-icon kc-remove-row" title="Remove row">
            <i data-lucide="x" style="width: 13px; height: 13px;"></i>
          </button>
        `;
      } else if (type === "zset") {
        div.className = "kc-pair-row";
        div.innerHTML = `
          <input type="text" class="kc-input kc-row-member" placeholder="Member">
          <input type="number" step="any" class="kc-input kc-row-score" placeholder="Score" value="0" style="max-width: 120px;">
          <button type="button" class="btn-icon kc-remove-row" title="Remove row">
            <i data-lucide="x" style="width: 13px; height: 13px;"></i>
          </button>
        `;
      } else {
        div.className = "kc-single-row";
        div.innerHTML = `
          <input type="text" class="kc-input kc-row-item" placeholder="Value">
          <button type="button" class="btn-icon kc-remove-row" title="Remove row">
            <i data-lucide="x" style="width: 13px; height: 13px;"></i>
          </button>
        `;
      }
      rowsEl.appendChild(div);
      setupIcons();
      div.querySelector("input")?.focus();
    });
  }
}

function setActiveType(type, prefill = null) {
  currentCreateType = KEY_TYPES.includes(type) ? type : "string";
  document.querySelectorAll(".kc-type-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.kctype === currentCreateType);
  });
  renderDynamicFields(currentCreateType, prefill);
}

function setTtlValue(seconds) {
  currentTtlSeconds = seconds;
  const input = document.getElementById("kcTtlInput");
  if (input) input.value = seconds > 0 ? String(seconds) : "";
  document.querySelectorAll(".kc-ttl-pill").forEach(btn => {
    btn.classList.toggle("active", Number(btn.dataset.ttl) === seconds);
  });
}

export function openCreateKeyDrawer(options = {}) {
  if (state.lastStatus?.read_only) {
    showToast("Key creation is disabled in Read-Only mode.", "warning");
    return;
  }
  const modal = getDrawerEl();
  if (!modal) return;

  const titleEl = document.getElementById("keyCreateTitle");
  const keyInput = document.getElementById("kcKeyName");
  const overwriteCb = document.getElementById("kcOverwrite");
  const errEl = document.getElementById("kcErrorBanner");

  if (titleEl) titleEl.textContent = options.isDuplicate ? "Duplicate Key" : "New Key";
  if (keyInput) keyInput.value = options.key || "";
  if (overwriteCb) overwriteCb.checked = false;
  if (errEl) {
    errEl.style.display = "none";
    errEl.textContent = "";
  }

  const initialType = (options.type || "string").toLowerCase();
  setActiveType(KEY_TYPES.includes(initialType) ? initialType : "string", options.prefill || null);
  setTtlValue(options.ttl && options.ttl > 0 ? options.ttl : -1);

  modal.classList.add("active");
  setTimeout(() => keyInput?.focus(), 60);
  setupIcons();
}

export function openDuplicateKeyDrawer(detailData) {
  if (!detailData || !detailData.name) return;
  const lowerType = (detailData.type || "string").toLowerCase();
  const prefill = {};

  if (lowerType === "string") {
    prefill.value = typeof detailData.value === "string"
      ? detailData.value
      : JSON.stringify(detailData.value ?? "", null, 2);
  } else if (lowerType === "hash") {
    prefill.fields = (detailData.fields || []).map(f => ({
      field: f.field ?? f.key ?? "",
      value: String(f.value ?? "")
    }));
  } else if (lowerType === "list") {
    prefill.items = (detailData.items || detailData.value || []).map(v => String(v ?? ""));
  } else if (lowerType === "set") {
    prefill.items = (detailData.members || detailData.items || detailData.value || []).map(v => String(v ?? ""));
  } else if (lowerType === "zset") {
    prefill.members = (detailData.members || detailData.items || []).map(m => ({
      member: m.member ?? m.value ?? "",
      score: Number(m.score ?? 0)
    }));
  } else {
    showToast(`Duplicating type "${lowerType}" is not supported yet.`, "warning");
    return;
  }

  openCreateKeyDrawer({
    isDuplicate: true,
    key: `${detailData.name}:copy`,
    type: lowerType,
    ttl: detailData.ttl > 0 ? detailData.ttl : -1,
    prefill
  });
}

export function closeCreateKeyDrawer() {
  getDrawerEl()?.classList.remove("active");
}

function buildPayload() {
  const key = (document.getElementById("kcKeyName")?.value || "").trim();
  if (!key) throw new Error("Key name is required.");

  const rawTtl = (document.getElementById("kcTtlInput")?.value || "").trim();
  let ttl = -1;
  if (rawTtl !== "") {
    ttl = parseInt(rawTtl, 10);
    if (isNaN(ttl) || ttl === 0 || ttl < -1) {
      throw new Error("TTL must be empty (-1 for persistent) or a positive number of seconds.");
    }
  }

  const overwrite = Boolean(document.getElementById("kcOverwrite")?.checked);
  const payload = { key, type: currentCreateType, ttl, overwrite };

  if (currentCreateType === "string") {
    payload.value = document.getElementById("kcStringValue")?.value ?? "";
  } else if (currentCreateType === "hash") {
    const fields = [];
    document.querySelectorAll("#kcDynamicRows .kc-pair-row").forEach(row => {
      const f = row.querySelector(".kc-row-key")?.value?.trim();
      const v = row.querySelector(".kc-row-val")?.value ?? "";
      if (f) fields.push({ field: f, value: v });
    });
    if (!fields.length) throw new Error("Add at least one hash field.");
    payload.fields = fields;
  } else if (currentCreateType === "list" || currentCreateType === "set") {
    const items = [];
    document.querySelectorAll("#kcDynamicRows .kc-row-item").forEach(input => {
      if (input.value !== "") items.push(input.value);
    });
    if (!items.length) throw new Error(`Add at least one ${currentCreateType} item.`);
    payload.items = items;
  } else if (currentCreateType === "zset") {
    const members = [];
    document.querySelectorAll("#kcDynamicRows .kc-pair-row").forEach(row => {
      const m = row.querySelector(".kc-row-member")?.value?.trim();
      const s = parseFloat(row.querySelector(".kc-row-score")?.value ?? "0");
      if (m) members.push({ member: m, score: isNaN(s) ? 0 : s });
    });
    if (!members.length) throw new Error("Add at least one sorted set member.");
    payload.members = members;
  }

  return payload;
}

export function initKeyCreateDrawer() {
  const modal = getDrawerEl();
  if (!modal) return;

  document.getElementById("btnCloseCreateKeyModal")?.addEventListener("click", closeCreateKeyDrawer);
  document.getElementById("btnCancelCreateKey")?.addEventListener("click", closeCreateKeyDrawer);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeCreateKeyDrawer();
  });

  document.querySelectorAll(".kc-type-tab").forEach(btn => {
    btn.addEventListener("click", () => setActiveType(btn.dataset.kctype));
  });

  document.querySelectorAll(".kc-ttl-pill").forEach(btn => {
    btn.addEventListener("click", () => setTtlValue(Number(btn.dataset.ttl)));
  });

  const ttlInput = document.getElementById("kcTtlInput");
  if (ttlInput) {
    ttlInput.addEventListener("input", () => {
      const val = parseInt(ttlInput.value.trim(), 10);
      currentTtlSeconds = isNaN(val) ? -1 : val;
      document.querySelectorAll(".kc-ttl-pill").forEach(btn => {
        btn.classList.toggle("active", Number(btn.dataset.ttl) === currentTtlSeconds);
      });
    });
  }

  const submitBtn = document.getElementById("btnSubmitCreateKey");
  if (submitBtn) {
    submitBtn.addEventListener("click", async () => {
      const errEl = document.getElementById("kcErrorBanner");
      if (errEl) {
        errEl.style.display = "none";
        errEl.textContent = "";
      }

      let payload;
      try {
        payload = buildPayload();
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message;
          errEl.style.display = "block";
        }
        return;
      }

      submitBtn.disabled = true;
      const origText = submitBtn.innerHTML;
      submitBtn.textContent = "Saving...";

      try {
        const res = await fetch("/api/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.detail || `Failed to create key (HTTP ${res.status})`);
        }

        showToast(`Created key "${data.key}" (${data.type.toUpperCase()})`, "success");
        closeCreateKeyDrawer();

        // Surgically insert or update in loaded rows
        if (onKeyCreatedCallback) {
          onKeyCreatedCallback({
            name: data.key,
            type: data.type,
            ttl: data.ttl
          });
        }
        openKeyDetail(data.key);
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message;
          errEl.style.display = "block";
        } else {
          showToast(err.message, "error");
        }
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origText;
      }
    });
  }
}
