/* PPIC Branch Assignment from Production Plan: routes SPK items to Branch (DM 1, DM 2, DM 3, Cikokol). */
window.SPKPlanAssign = (ctx) => h(ProductionAssign, { ctx });

const DEFAULT_BRANCHES = ["DM 1", "DM 2", "DM 3", "Cikokol"];
const A3_RAW_RE = /\b(a3|digital\s*offset|hp\s*indigo|indigo|konica|fuji|xerox|ricoh|docu|print\s*a3)\b/i;
const DM1_RAW_RE = /\b(swissq|impala|summa|yh\s*13|laser|docan|flatbed|uv\s*flatbed|uv\s*hybrid|cnc|cutting\s*plotter)\b/i;
const DM3_RAW_RE = /\b(matan|5m|5\s*meter|seaming|roland|proof|proofing|superwide)\b/i;
const DM2_RAW_RE = /\b(epson|latex|pulmen|jwei|1024|512|indoor|outdoor|seiko)\b/i;

function suggestBranchForRaw(rawText, activeMachines, currentBranch) {
  if (currentBranch) return currentBranch;
  const raw = String(rawText || "").trim().toLowerCase();
  if (!raw) return "";
  if (A3_RAW_RE.test(raw)) return "Cikokol";
  if (DM1_RAW_RE.test(raw)) return "DM 1";
  if (DM3_RAW_RE.test(raw)) return "DM 3";
  if (DM2_RAW_RE.test(raw)) return "DM 2";
  const matched = (activeMachines || []).find((m) => {
    const name = String(m.name || "").trim().toLowerCase();
    const cat = String(m.category || "").trim().toLowerCase();
    return (
      name === raw ||
      name.includes(raw) ||
      (name.length >= 3 && raw.includes(name)) ||
      (cat && (cat === raw || cat.includes(raw) || (cat.length >= 3 && raw.includes(cat))))
    );
  });
  return matched?.branch || "";
}

function ProductionAssign({ ctx }) {
  const { s, modal, setModal, cmd, busy, order, line, product } = ctx;
  const jobs = modal.jobIds
    .map((id) => s.jobs.find((j) => j.id === id))
    .filter((j) => j && j.status === "queue");
  const activeMachines = s.machines.filter((m) => m.status === "active");
  const branches = [
    ...DEFAULT_BRANCHES,
    ...[...new Set(s.machines.map((m) => String(m.branch || "").trim()).filter(Boolean))].filter(
      (b) => !DEFAULT_BRANCHES.includes(b),
    ),
  ];
  const branchOptions = branches.map((b) => ({ id: b, name: b }));

  const initialChoices = () => {
    const init = {};
    jobs.forEach((j) => {
      const raw = line(j)?.machineRaw || "";
      const suggested = suggestBranchForRaw(raw, activeMachines, j.branch);
      if (suggested) init[j.id] = suggested;
    });
    return init;
  };

  const firstSuggested =
    jobs
      .map((j) => suggestBranchForRaw(line(j)?.machineRaw || "", activeMachines, j.branch))
      .find(Boolean) || "DM 1";

  const [bulkBranch, setBulkBranch] = useState(firstSuggested);
  const [choices, setChoices] = useState(initialChoices);
  const [picked, setPicked] = useState([]);

  const choice = (j) => choices[j.id] || "";
  const setChoice = (id, br) =>
    setChoices((prev) => ({
      ...prev,
      [id]: br,
    }));

  const togglePick = (id, checked) =>
    setPicked((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );

  const applyToRows = (targetIds) => {
    if (!bulkBranch) {
      ctx.toast("Pilih Branch tujuan terlebih dahulu.", true);
      return;
    }
    const ids = targetIds.length ? targetIds : jobs.map((j) => j.id);
    if (!ids.length) return;
    setChoices((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = bulkBranch;
      });
      return next;
    });
    if (targetIds.length) setPicked([]);
  };

  const rawGroups = [];
  const rawMap = new Map();
  jobs.forEach((j) => {
    const label = (line(j)?.machineRaw || "").trim() || "Tanpa mesin Excel";
    if (!rawMap.has(label)) {
      const list = [];
      rawMap.set(label, list);
      rawGroups.push([label, list]);
    }
    rawMap.get(label).push(j.id);
  });

  const unassignedIds = jobs.filter((j) => !choice(j)).map((j) => j.id);
  const readyCount = jobs.length - unassignedIds.length;
  const allPicked = jobs.length > 0 && jobs.every((j) => picked.includes(j.id));

  async function save() {
    if (!jobs.length) return false;
    const assignments = jobs.map((j) => ({
      id: j.id,
      branch: choice(j),
    }));
    const ok = await cmd(
      "assign",
      { assignments },
      `${jobs.length} baris berhasil dilempar ke Branch tujuan.`,
    );
    if (ok) {
      setTimeout(() => {
        setModal(null);
      }, 450);
    }
    return ok;
  }

  return h(
    "div",
    {
      className: "drawer-overlay",
      onMouseDown: (e) => {
        if (e.target === e.currentTarget) setModal(null);
      },
    },
    h(
      "aside",
      {
        className: "drawer drawer-wide assign-modal",
        role: "dialog",
        "aria-modal": true,
        "aria-label": "Assign ke Branch (PPIC)",
      },
      h(
        "header",
        { className: "drawer-head" },
        h(
          "div",
          { className: "drawer-head-main" },
          h("span", { className: "drawer-icon-badge" }, svgIcon("plus", 17)),
          h(
            "div",
            null,
            h("h2", { className: "drawer-title" }, "Assign ke Branch (PPIC)"),
            h(
              "p",
              { className: "drawer-sub" },
              `${new Set(jobs.map((j) => j.orderId)).size} SPK · ${jobs.length} baris. Tentukan Branch tujuan (DM 1, DM 2, DM 3, atau Cikokol) untuk diteruskan ke tim produksi.`,
            ),
          ),
        ),
        h(
          "button",
          {
            type: "button",
            className: "drawer-close",
            title: "Tutup panel",
            "aria-label": "Tutup panel",
            onClick: () => setModal(null),
          },
          "×",
        ),
      ),
      h(
        "div",
        { className: "drawer-body" },
        h(
          "div",
          { className: "assign-bulk-bar" },
          h(
            "div",
            { className: "assign-bulk-fields", style: { gridTemplateColumns: "1fr auto" } },
            field(
              picked.length
                ? `Branch tujuan (${picked.length} baris terpilih)`
                : "Branch tujuan (terapkan ke terpilih / semua)",
              select(bulkBranch, setBulkBranch, branchOptions, "Pilih Branch…"),
            ),
            h(
              "div",
              { className: "assign-bulk-apply" },
              btn(
                picked.length
                  ? `Terapkan (${picked.length})`
                  : "Terapkan semua",
                () => applyToRows(picked),
                "primary assign-mini-btn",
                { disabled: !bulkBranch },
              ),
            ),
          ),
          h(
            "div",
            { className: "assign-quick-chips" },
            h("span", { className: "muted" }, "Pilih cepat:"),
            btn(
              allPicked
                ? `Batal semua (${jobs.length})`
                : `Pilih semua (${jobs.length})`,
              () => setPicked(allPicked ? [] : jobs.map((j) => j.id)),
              "assign-chip" + (allPicked ? " active" : ""),
            ),
            rawGroups.map(([label, ids]) => {
              const isAll = ids.every((id) => picked.includes(id));
              return btn(
                `${label} (${ids.length})`,
                () =>
                  setPicked((prev) =>
                    isAll
                      ? prev.filter((x) => !ids.includes(x))
                      : [...new Set([...prev, ...ids])],
                  ),
                "assign-chip" + (isAll ? " active" : ""),
                { key: label },
              );
            }),
            unassignedIds.length > 0 &&
              unassignedIds.length < jobs.length &&
              btn(
                `Belum diisi (${unassignedIds.length})`,
                () => setPicked(unassignedIds),
                "assign-chip",
              ),
            picked.length > 0 &&
              btn("Reset", () => setPicked([]), "assign-chip ghost"),
          ),
        ),
        table(
          [
            h("input", {
              type: "checkbox",
              "aria-label": "Pilih semua baris",
              checked: allPicked,
              onChange: (e) =>
                setPicked(e.target.checked ? jobs.map((j) => j.id) : []),
            }),
            "SPK / item",
            "Qty",
            "Mesin sumber Excel",
            "Branch tujuan",
          ],
          jobs.map((j) => {
            const l = line(j);
            const br = choice(j);
            const isPicked = picked.includes(j.id);
            return h(
              "tr",
              { key: j.id, className: isPicked ? "assign-row-picked" : "" },
              td(
                h("input", {
                  type: "checkbox",
                  "aria-label": "Pilih " + (l?.name || j.id),
                  checked: isPicked,
                  onChange: (e) => togglePick(j.id, e.target.checked),
                }),
              ),
              td(
                h("strong", null, order(j.orderId)?.number),
                h("div", null, l?.name),
                h("div", { className: "mono" }, product(l?.productId)?.sku),
              ),
              td(fmt(j.qty), " ", l?.unit),
              td(l?.machineRaw || "—"),
              td(
                select(
                  br,
                  (v) => setChoice(j.id, v),
                  branchOptions,
                  "Pilih Branch…",
                ),
              ),
            );
          }),
        ),
        h(
          "p",
          { className: "muted" },
          `${readyCount} / ${jobs.length} baris sudah memilih Branch tujuan. Penjadwalan mesin & operator dilakukan oleh tim produksi di masing-masing Branch.`,
        ),
      ),
      h(
        "footer",
        { className: "drawer-foot" },
        btn("Batal", () => setModal(null)),
        h(window.SPKSaveButton, {
          label: "Assign ke Branch",
          doneLabel: "Terkirim ke Branch!",
          disabled: busy || !jobs.length || unassignedIds.length > 0,
          onSave: save,
        }),
      ),
    ),
  );
}
