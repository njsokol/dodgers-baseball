import {
  TUNE_FIELDS,
  changedKeys,
  exportTuneDocument,
  getTune,
  isAdminEnabled,
  parseTuneJson,
  patchTune,
  replaceTune,
  resetTune,
  setAdminEnabled,
  subscribeAdmin,
  subscribeTune,
  type VisualTune,
} from "../tune/visualTune";

export class AdminPanel {
  private readonly root: HTMLElement;
  private gameVisible = false;
  private copyTimer = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "admin-panel interactive";
    this.root.hidden = true;
    parent.appendChild(this.root);
    this.render();
    subscribeTune(() => this.syncFields());
    subscribeAdmin(() => this.syncVisibility());
    this.syncVisibility();
  }

  setGameVisible(on: boolean) {
    this.gameVisible = on;
    this.syncVisibility();
  }

  private syncVisibility() {
    this.root.hidden = !(isAdminEnabled() && this.gameVisible);
  }

  private render() {
    const groups = new Map<string, typeof TUNE_FIELDS>();
    for (const field of TUNE_FIELDS) {
      const list = groups.get(field.group) ?? [];
      list.push(field);
      groups.set(field.group, list);
    }

    const sections: string[] = [];
    for (const [name, fields] of groups) {
      sections.push(`<p class="admin-group">${name}</p>`);
      for (const field of fields) {
        sections.push(`
          <label class="admin-field" data-key="${field.key}">
            <span class="admin-field-label">${field.label}</span>
            <span class="admin-field-controls">
              <input
                type="range"
                data-key="${field.key}"
                min="${field.min}"
                max="${field.max}"
                step="${field.step}"
              />
              <input
                type="number"
                data-key="${field.key}"
                min="${field.min}"
                max="${field.max}"
                step="${field.step}"
              />
            </span>
          </label>
        `);
      }
    }

    this.root.innerHTML = `
      <div class="admin-head">
        <h2>Tune sizes & animation</h2>
        <button type="button" class="admin-close" id="admin-close" aria-label="Close">×</button>
      </div>
      <p class="admin-lead">Tweaks apply live on the field. Export JSON and send it so we can bake the numbers into the game.</p>
      ${sections.join("")}
      <textarea class="admin-json" id="admin-json" readonly rows="8" spellcheck="false"></textarea>
      <p class="admin-status" id="admin-status" hidden></p>
      <div class="admin-actions">
        <button type="button" id="admin-copy">Copy JSON</button>
        <button type="button" id="admin-download">Download JSON</button>
        <button type="button" id="admin-load">Load JSON</button>
        <button type="button" id="admin-reset">Reset</button>
      </div>
      <input id="admin-file" type="file" accept="application/json,.json" hidden />
    `;

    this.root.querySelectorAll<HTMLInputElement>("input[data-key]").forEach((input) => {
      const apply = () => {
        const key = input.dataset.key as keyof VisualTune;
        patchTune({ [key]: Number(input.value) });
      };
      input.addEventListener("input", apply);
      input.addEventListener("change", apply);
    });

    this.root.querySelector("#admin-close")!.addEventListener("click", () => setAdminEnabled(false));
    this.root.querySelector("#admin-copy")!.addEventListener("click", () => void this.copyJson());
    this.root.querySelector("#admin-download")!.addEventListener("click", () => this.downloadJson());
    this.root.querySelector("#admin-reset")!.addEventListener("click", () => resetTune());
    this.root.querySelector("#admin-load")!.addEventListener("click", () => {
      this.root.querySelector<HTMLInputElement>("#admin-file")?.click();
    });
    this.root.querySelector("#admin-file")!.addEventListener("change", (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      (e.target as HTMLInputElement).value = "";
      if (file) void this.loadFile(file);
    });
    this.syncFields();
  }

  private syncFields() {
    const values = getTune();
    const changed = new Set(changedKeys(values));
    this.root.querySelectorAll<HTMLLabelElement>(".admin-field").forEach((row) => {
      const key = row.dataset.key as keyof VisualTune;
      row.classList.toggle("changed", changed.has(key));
      row.querySelectorAll<HTMLInputElement>("input[data-key]").forEach((input) => {
        if (document.activeElement === input && input.type === "number") return;
        input.value = String(values[key]);
      });
    });
    const json = this.root.querySelector<HTMLTextAreaElement>("#admin-json");
    if (json) json.value = JSON.stringify(exportTuneDocument(), null, 2);
  }

  private jsonText() {
    return JSON.stringify(exportTuneDocument(), null, 2);
  }

  private setStatus(text: string | null) {
    const el = this.root.querySelector<HTMLElement>("#admin-status");
    if (!el) return;
    el.textContent = text ?? "";
    el.hidden = !text;
  }

  private async copyJson() {
    const text = this.jsonText();
    try {
      await navigator.clipboard.writeText(text);
      this.setStatus("Copied. Paste this JSON to bake the sizes in.");
    } catch {
      const json = this.root.querySelector<HTMLTextAreaElement>("#admin-json");
      json?.focus();
      json?.select();
      this.setStatus("Select the JSON and copy it.");
    }
    window.clearTimeout(this.copyTimer);
    this.copyTimer = window.setTimeout(() => this.setStatus(null), 2400);
  }

  private downloadJson() {
    const blob = new Blob([this.jsonText()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "diamond-tune.json";
    a.click();
    URL.revokeObjectURL(url);
    this.setStatus("Downloaded diamond-tune.json");
    window.clearTimeout(this.copyTimer);
    this.copyTimer = window.setTimeout(() => this.setStatus(null), 2400);
  }

  private async loadFile(file: File) {
    try {
      replaceTune(parseTuneJson(await file.text()));
      this.setStatus(`Loaded ${file.name}`);
    } catch (err) {
      this.setStatus(err instanceof Error ? err.message : "Could not read that JSON.");
    }
    window.clearTimeout(this.copyTimer);
    this.copyTimer = window.setTimeout(() => this.setStatus(null), 2800);
  }
}

let panel: AdminPanel | null = null;

export function mountAdminPanel(parent: HTMLElement): AdminPanel {
  panel ??= new AdminPanel(parent);
  return panel;
}

export function setAdminGameVisible(on: boolean) {
  panel?.setGameVisible(on);
}
