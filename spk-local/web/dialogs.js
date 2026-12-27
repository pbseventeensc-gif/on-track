/* dialogs — Wellen SPK local */
window.SPKLocalDialogs = function (ctx) {
  const {
    s,
    page,
    modal,
    notice,
    busy,
    query,
    open,
    preview,
    print,
    date,
    branch,
    setS,
    setPage,
    setModal,
    setNotice,
    setBusy,
    setQuery,
    setOpen,
    setPreview,
    setPrint,
    setDate,
    setBranch,
    toast,
    nav,
    cmd,
    saveModal,
    product,
    material,
    order,
    line,
    machine,
    operator,
    search,
    progress,
    readFiles,
    changeDoc,
    exportTemplate,
    schedule,
    jobCard,
    syncMasters,
    lineTable,
    poSummary,
    poBody,
    setM,
  } = ctx;
  function renderModal() {
    if (!modal) return null;
    const m = modal;
    if (m.type === "assign") return window.SPKPlanAssign(ctx);
    const entityGroup = {
      bom: "products",
      product: "products",
      stock: "materials",
      schedule: "jobs",
      job: "jobs",
      progress: "jobs",
      split: "jobs",
      step: "jobs",
      cancelJob: "jobs",
      po: "pos",
      email: "pos",
      receive: "pos",
    }[m.type];
    const entityId = m.type === "stock" ? m.materialId : m.id;
    if (entityGroup && !s[entityGroup].some((v) => v.id === entityId)) {
      return h(
        "div",
        { className: "overlay" },
        h(
          "section",
          {
            className: "modal",
            role: "dialog",
            "aria-modal": true,
            "aria-label": "Data tidak tersedia",
          },
          h(
            "div",
            { className: "body" },
            h("h2", null, "Data tidak tersedia"),
            h(
              "p",
              null,
              "Data ini sudah dihapus atau pekerjaannya telah dibagi. Buka kembali dokumen melalui SPK Pool.",
            ),
            btn("Tutup", () => setModal(null)),
          ),
        ),
      );
    }
    let title = "",
      body = null,
      save = null,
      saveText = "Simpan";
    if (m.type === "material") {
      title = m.id ? "Edit SKU bahan" : "Tambah SKU bahan";
      body = h(
        "div",
        { className: "grid2" },
        field(
          "SKU *",
          input(m.sku, (v) => setM("sku", v)),
        ),
        field(
          "Nama bahan *",
          input(m.name, (v) => setM("name", v)),
        ),
        field(
          "Satuan stok *",
          input(m.unit, (v) => setM("unit", v)),
        ),
        field(
          "Supplier",
          h(
            React.Fragment,
            null,
            input(m.supplier, (v) => setM("supplier", v), "text", {
              list: "spk-supplier-datalist",
              placeholder: "Ketik atau pilih nama supplier…",
            }),
            h(
              "datalist",
              { id: "spk-supplier-datalist" },
              [...new Set((s.materials || []).map((x) => String(x.supplier || "").trim()).filter(Boolean))]
                .sort()
                .map((supName) => h("option", { key: supName, value: supName })),
            ),
          ),
        ),
        field(
          "Email supplier",
          input(m.email, (v) => setM("email", v), "email"),
        ),
        field(
          "Stok minimum (" + (m.unit || "satuan") + ")",
          input(m.minStock ?? "", (v) => setM("minStock", v), "number", {
            min: 0,
            step: "any",
            placeholder: "0 (tidak ada alert)",
          }),
        ),
        field(
          "Lebar Bahan (m)",
          input(m.rollWidth ?? "", (v) => setM("rollWidth", v), "number", {
            min: 0,
            step: "any",
            placeholder: "Contoh: 1.22 atau 3.2",
          }),
        ),
        field(
          "Panjang Roll / Lembar (m)",
          input(m.rollLength ?? "", (v) => setM("rollLength", v), "number", {
            min: 0,
            step: "any",
            placeholder: "Contoh: 2.44 atau 50",
          }),
        ),
        h(
          "div",
          {
            className: "full muted",
            style: { fontSize: 12, marginTop: -4 },
          },
          "Jika stok tersedia di bawah stok minimum, Warehouse menampilkan alert dan otomatis masuk ke Purchasing untuk dibuatkan PO ke supplier.",
        ),
      );
      save = () => saveModal("material", m);
    }
    if (m.type === "renameSupplier") {
      const count = Array.isArray(m.materialIds) ? m.materialIds.length : 0;
      title = "Edit Nama Supplier Bahan";
      body = h(
        "div",
        { className: "grid2" },
        field(
          "Nama Supplier *",
          input(m.newName ?? "", (v) => setM("newName", v), "text", {
            placeholder: "Masukkan nama supplier baru…",
          }),
          true,
        ),
        field(
          "Email Supplier",
          input(m.email ?? "", (v) => setM("email", v), "email", {
            placeholder: "email@supplier.com (opsional)",
          }),
          true,
        ),
        h(
          "div",
          { className: "full muted", style: { fontSize: 12, marginTop: -4 } },
          `Perubahan nama & email supplier ini akan diterapkan ke ${count} SKU bahan dan seluruh PO terkait.`,
        ),
      );
      save = async () => {
        const nextName = String(m.newName || "").trim();
        const nextEmail = m.email !== undefined ? String(m.email || "").trim() : undefined;
        if (!nextName) return toast("Nama supplier wajib diisi.", true);
        const token =
          document.querySelector('meta[name="spk-token"]')?.getAttribute("content") || "";
        const sendCmd = async (action, payload, version) => {
          const r = await fetch("/spk-local/api/command", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-SPK-Token": token,
            },
            body: JSON.stringify({ action, payload, version }),
          });
          const data = await r.json().catch(() => ({}));
          return { ok: r.ok, status: r.status, data };
        };

        // Read freshest server state so version is always current
        let curState = s;
        try {
          const stRes = await fetch("/spk-local/api/state", { cache: "no-store" });
          if (stRes.ok) curState = await stRes.json();
        } catch {}
        let curVersion = curState.version;
        let handledByServer = false;

        try {
          const res = await sendCmd(
            "renameSupplier",
            {
              oldName: m.oldName || "",
              newName: nextName,
              email: nextEmail,
              materialIds: m.materialIds || [],
            },
            curVersion,
          );
          if (res.ok) {
            handledByServer = true;
            curVersion = res.data?.version ?? curVersion + 1;
          }
        } catch {}

        let updatedCount = 0;
        if (!handledByServer) {
          const targetIds = new Set(m.materialIds || []);
          const oldLow = String(m.oldName || "").trim().toLowerCase();
          const mats = (curState.materials || []).filter(
            (mat) =>
              targetIds.has(mat.id) ||
              (oldLow && String(mat.supplier || "").trim().toLowerCase() === oldLow),
          );
          if (!mats.length) {
            toast("Tidak ada bahan yang terhubung dengan supplier ini.", true);
            setModal(null);
            return;
          }
          for (const mat of mats) {
            let res = await sendCmd(
              "material",
              {
                id: mat.id,
                sku: mat.sku,
                name: mat.name,
                unit: mat.unit,
                supplier: nextName,
                email: nextEmail !== undefined ? nextEmail : mat.email || "",
                minStock: mat.minStock,
              },
              curVersion,
            );
            if (!res.ok && res.status === 409) {
              const fresh = await fetch("/spk-local/api/state", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
              if (fresh) {
                curVersion = fresh.version;
                res = await sendCmd(
                  "material",
                  {
                    id: mat.id,
                    sku: mat.sku,
                    name: mat.name,
                    unit: mat.unit,
                    supplier: nextName,
                    email: nextEmail !== undefined ? nextEmail : mat.email || "",
                    minStock: mat.minStock,
                  },
                  curVersion,
                );
              }
            }
            if (res.ok) {
              updatedCount += 1;
              curVersion = res.data?.version ?? curVersion + 1;
            }
          }
        }

        // Force immediate refresh in this window and all other open tabs
        try {
          localStorage.setItem("wtrack_spk_live_sync_ts", String(Date.now()));
          if (typeof BroadcastChannel !== "undefined") {
            const ch = new BroadcastChannel("wtrack_spk_live_sync");
            ch.postMessage({ type: "machine-master-updated", oldName: m.oldName, newName: nextName });
            ch.close();
          }
          window.postMessage({ type: "spk:machineMasterUpdated" }, location.origin);
        } catch {}
        toast(
          handledByServer
            ? `Supplier diperbarui menjadi ${nextName}.`
            : `Supplier diperbarui menjadi ${nextName} (${updatedCount} SKU bahan).`,
        );
        setModal(null);
      };
    }
    if (m.type === "stock") {
      title = "Transaksi stok · " + material(m.materialId)?.name;
      body = h(
        "div",
        { className: "grid2" },
        field(
          "Jenis",
          select(
            m.transaction,
            (v) => setM("transaction", v),
            material(m.materialId).stockKnown
              ? [
                  { id: "adjust", name: "Set saldo fisik hasil hitung" },
                  { id: "return", name: "Tambah retur sisa produksi" },
                ]
              : [{ id: "opening", name: "Saldo awal" }],
          ),
        ),
        field(
          "Qty · " + material(m.materialId).unit,
          input(m.qty, (v) => setM("qty", v), "number", {
            min: 0,
            step: "any",
          }),
        ),
        h(
          "div",
          { className: "full" },
          field(
            "Referensi / alasan *",
            input(m.reference, (v) => setM("reference", v)),
          ),
        ),
        h(
          "p",
          { className: "muted full" },
          "Penerimaan pembelian dilakukan dari PO. Set saldo mencatat selisih sebagai penyesuaian.",
        ),
      );
      save = () => saveModal("stock", { ...m, type: m.transaction });
    }
    if (m.type === "product") {
      title = "SKU barang jadi";
      body = h(
        "div",
        { className: "grid2" },
        field(
          "SKU unik *",
          input(m.sku, (v) => setM("sku", v)),
        ),
        field(
          "Satuan output *",
          input(m.unit, (v) => setM("unit", v)),
        ),
        h(
          "p",
          { className: "muted full" },
          m.name,
          " · ",
          m.size,
          " · Nilai asli Excel tetap tersimpan pada baris SPK.",
        ),
      );
      save = () => saveModal("product", m);
    }
    if (m.type === "newProduct") {
      title = "Tambah Master SKU Barang Jadi";
      body = h(
        React.Fragment,
        null,
        h(
          "div",
          { className: "grid2" },
          field(
            "SKU Barang Jadi *",
            input(m.sku, (v) => setM("sku", v), "text", {
              placeholder: "Contoh: FG-WPB5-STK-DOFF",
            }),
          ),
          field(
            "Satuan output *",
            input(m.unit, (v) => setM("unit", v), "text", {
              placeholder: "Pcs / Set / Lembar",
            }),
          ),
        ),
        h("div", { className: "spacer" }),
        field(
          "Nama Barang Jadi *",
          input(m.name, (v) => setM("name", v), "text", {
            placeholder: "Contoh: WPB 5mm + Sticker Vinyl + Laminasi Doff",
          }),
        ),
        h("div", { className: "spacer" }),
        field(
          "Kata Kunci Auto-Match Item Desc (pisahkan koma, gunakan + untuk kombinasi wajib)",
          input(m.keywords, (v) => setM("keywords", v), "text", {
            placeholder: "Contoh: wpb 5+sticker+doff, wpb 5mm+stiker+doff",
          }),
        ),
        h(
          "p",
          { className: "muted" },
          "Setelah disimpan, klik Atur BOM untuk menentukan kombinasi bahan baku yang otomatis terpakai.",
        ),
      );
      save = () => saveModal("createProduct", m);
    }
    if (m.type === "bom") {
      const p = product(m.id);
      const spkQty = Number(m.spkQty) || 0;
      const unitLabel = m.spkUnit || p.unit || "Pcs";
      const parseAreaM2 = (sizeStr) => {
        const s = String(sizeStr || "").trim().toLowerCase();
        const match = s.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/);
        if (!match) return null;
        const w = parseFloat(match[1].replace(",", "."));
        const l = parseFloat(match[2].replace(",", "."));
        if (!Number.isFinite(w) || !Number.isFinite(l) || w <= 0 || l <= 0) return null;
        const isCm = /\bcm\b/.test(s);
        const isMm = /\bmm\b/.test(s);
        const factor = isMm ? 1e-6 : isCm ? 1e-4 : 1;
        const area = Math.round(w * l * factor * 10000) / 10000;
        return { w, l, area, unit: isMm ? "mm" : isCm ? "cm" : "m" };
      };
      const dim = parseAreaM2(p.size);
      title = "BOM · " + p.sku;
      body = h(
        React.Fragment,
        null,
        h(
          "div",
          { className: "row between", style: { marginBottom: 10, flexWrap: "wrap", gap: 8 } },
          h("p", { style: { margin: 0, fontWeight: 500, color: "#101828" } }, p.name, p.size ? " · " + p.size : ""),
          spkQty > 0 &&
            h(
              "span",
              { className: "badge ready" },
              (m.spkNumber ? m.spkNumber + " · " : "") +
                "Qty SPK: " +
                fmt(spkQty) +
                " " +
                unitLabel,
            ),
        ),
        h(
          "div",
          { className: "notice" },
          dim
            ? `Ukuran SPK terbaca ${fmt(dim.w)} × ${fmt(dim.l)} ${dim.unit} (${fmt(dim.area)} m² / 1 ${unitLabel}). Untuk bahan satuan m², qty otomatis dihitung P × L × Qty SPK dan tetap bisa ditambah waste / allowance.`
            : `Masukkan qty bahan dalam satuan Warehouse untuk setiap 1 ${unitLabel}. Sertakan waste / allowance jika diperlukan.`,
        ),
        m.bom.map((b, i) => {
          const mat = s.materials.find((x) => x.id === b.materialId);
          const isAreaMat = mat && /^m[²2]$/i.test(String(mat.unit || "").trim());
          const perNum = Number(b.perUnit);
          const effectivePerUnit =
            perNum > 0 ? perNum : isAreaMat && dim ? dim.area : 0;
          const totalNeed =
            spkQty > 0 && effectivePerUnit > 0 ? spkQty * effectivePerUnit : 0;
          return h(
            "div",
            { className: "bom-row", key: i },
            field(
              "SKU bahan",
              select(
                b.materialId,
                (v) => {
                  const chosen = s.materials.find((x) => x.id === v);
                  const chosenIsArea =
                    chosen && /^m[²2]$/i.test(String(chosen.unit || "").trim());
                  setM(
                    "bom",
                    m.bom.map((row, k) => {
                      if (k !== i) return row;
                      const autoQty =
                        chosenIsArea && dim
                          ? dim.area
                          : row.perUnit || (chosen ? 1 : "");
                      return { ...row, materialId: v, perUnit: autoQty };
                    }),
                  );
                },
                s.materials.map((row) => ({
                  id: row.id,
                  name: row.sku + " · " + row.name + " (" + row.unit + ")",
                })),
              ),
            ),
            h(
              "div",
              null,
              field(
                isAreaMat
                  ? `Kebutuhan (${mat.unit}) per 1 ${unitLabel}`
                  : `Qty (${mat?.unit || "satuan"}) per 1 ${unitLabel}`,
                input(
                  b.perUnit,
                  (v) =>
                    setM(
                      "bom",
                      m.bom.map((row, k) =>
                        k === i ? { ...row, perUnit: v } : row,
                      ),
                    ),
                  "number",
                  { min: 0.000001, step: "any" },
                ),
              ),
              totalNeed > 0 &&
                h(
                  "div",
                  { className: "muted", style: { fontSize: 11.5, marginTop: 4 } },
                  isAreaMat && dim
                    ? `Total SPK (${fmt(dim.w)} × ${fmt(dim.l)} ${dim.unit} × ${fmt(spkQty)} ${unitLabel}): `
                    : `Total SPK (${fmt(spkQty)} ${unitLabel}): `,
                  h("strong", null, `${fmt(totalNeed)} ${mat?.unit || ""}`),
                ),
            ),
            btn(
              svgIcon("trash", 15),
              () =>
                setM(
                  "bom",
                  m.bom.filter((row, k) => k !== i),
                ),
              "icon-btn danger",
              { title: "Hapus bahan", "aria-label": "Hapus bahan" },
            ),
          );
        }),
        btn(
          svgIcon("plus", 15),
          () => setM("bom", [...m.bom, { materialId: "", perUnit: "" }]),
          "icon-btn primary",
          { title: "Tambah bahan", "aria-label": "Tambah bahan" },
        ),
      );
      save = () => saveModal("bom", { id: m.id, bom: m.bom });
    }
    if (m.type === "schedule") {
      const j = s.jobs.find((j) => j.id === m.id);
      const ln = j ? line(j) : null;
      const isA3Job = /\b(a3|digital\s*offset|hp\s*indigo|indigo|konica|fuji|xerox|ricoh|docu|print\s*a3)\b/i.test(
        [ln?.machineRaw, ln?.name].filter(Boolean).join(" "),
      );
      const allActiveMachines = s.machines.filter((x) => x.status === "active");
      const cikokolMachines = allActiveMachines.filter(
        (x) => String(x.branch || "").trim().toLowerCase() === "cikokol",
      );
      const machineOptions =
        isA3Job && cikokolMachines.length ? cikokolMachines : allActiveMachines;
      const effectiveMachineId = machineOptions.some((x) => x.id === m.machineId)
        ? m.machineId
        : isA3Job && cikokolMachines.length
          ? cikokolMachines[0].id
          : m.machineId;
      const selected = machine(effectiveMachineId),
        ops = s.operators.filter(
          (o) =>
            o.status === "active" &&
            o.branch === selected?.branch &&
            o.machines?.includes(selected?.name),
        );
      title = "Jadwalkan · " + order(j.orderId).number;
      body = h(
        "div",
        { className: "grid2" },
        h(
          "p",
          { className: "full" },
          line(j).name,
          " · ",
          j.stepName,
          " · ",
          fmt(j.qty),
          " ",
          line(j).unit,
        ),
        isA3Job &&
          h(
            "div",
            {
              className: "full",
              style: {
                padding: "7px 10px",
                borderRadius: 8,
                background: "#eff8ff",
                border: "1px solid #b2ddff",
                color: "#175cd3",
                fontSize: 12,
                fontWeight: 500,
              },
            },
            "Pekerjaan SPK A3 diarahkan ke Branch Cikokol.",
          ),
        field(
          "Mesin produksi *",
          select(
            effectiveMachineId,
            (v) => {
              setM("machineId", v);
              setM("operatorId", "");
            },
            machineOptions.map((x) => ({
              id: x.id,
              name: x.branch + " · " + x.name,
            })),
          ),
        ),
        field(
          "Operator master *",
          select(m.operatorId, (v) => setM("operatorId", v), ops),
        ),
        field(
          "Mulai · WIB *",
          input(m.start, (v) => setM("start", v), "datetime-local"),
        ),
        field(
          "Durasi · menit",
          input(m.minutes, (v) => setM("minutes", v), "number", { min: 1 }),
        ),
        field(
          "Catatan",
          input(m.notes, (v) => setM("notes", v)),
        ),
        h(
          "p",
          { className: "muted" },
          "Mesin Excel: ",
          line(j).machineRaw || "—",
        ),
        !j.readiness.ok &&
          h(
            "div",
            { className: "notice full" },
            j.readiness.label,
            " — rencana dapat disimpan, produksi menunggu bahan siap.",
          ),
        !ops.length &&
          h(
            "div",
            { className: "notice full" },
            "Belum ada operator aktif untuk mesin ini. Lengkapi Master Operator Wtrack lalu salin master lokal.",
          ),
      );
      const effectiveOperatorId = ops.some((o) => o.id === m.operatorId)
        ? m.operatorId
        : isA3Job && ops.length
          ? ops[0].id
          : m.operatorId;
      save = () =>
        saveModal("schedule", {
          ...m,
          machineId: effectiveMachineId,
          operatorId: effectiveOperatorId,
          start: m.start + "+07:00",
        });
    }
    if (m.type === "job") {
      const j = s.jobs.find((x) => x.id === m.id);
      if (!j) return null;
      const ord = order(j.orderId) || {};
      const ln = line(j) || {};
      const mc = machine(j.machineId);
      const op = operator(j.operatorId);
      const prod = product(ln.productId);

      // Resolve Kepala Leader from job/order or BranchMaster (localStorage)
      const resolveLeader = () => {
        if (j.leader) return j.leader;
        if (ord.leader) return ord.leader;
        const br = String(mc?.branch || op?.branch || "").trim().toLowerCase();
        try {
          const branches =
            (window.BranchMaster && typeof window.BranchMaster.read === "function"
              ? window.BranchMaster.read()
              : null) ||
            JSON.parse(localStorage.getItem("wtrack_branches_v1") || "null") ||
            [];
          if (br && Array.isArray(branches)) {
            const match = branches.find(
              (b) => String(b.code || b.name || "").trim().toLowerCase() === br,
            );
            if (match?.manager) return match.manager;
          }
        } catch (_) {}
        const leaderOp = s.operators.find(
          (x) =>
            x.status === "active" &&
            (!br || String(x.branch || "").trim().toLowerCase() === br) &&
            /leader|kepala|spv|supervisor/i.test(String(x.role || "")),
        );
        return leaderOp?.name || "—";
      };

      // Calculate estimasi jam selesai (WIB)
      const startMs = j.start ? Date.parse(j.start) : NaN;
      const durMin = Number(j.minutes || 0);
      const endMs = Number.isFinite(startMs) && durMin > 0 ? startMs + durMin * 60000 : NaN;
      const fmtClock = (ms) => {
        if (!Number.isFinite(ms)) return "—";
        try {
          return new Date(ms).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Asia/Jakarta",
          });
        } catch (_) {
          return time(new Date(ms).toISOString());
        }
      };
      const fmtDayShort = (ms) => {
        if (!Number.isFinite(ms)) return "";
        try {
          return new Date(ms).toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "short",
            timeZone: "Asia/Jakarta",
          });
        } catch (_) {
          return "";
        }
      };
      const estFinishText = Number.isFinite(endMs)
        ? `${fmtClock(endMs)} WIB`
        : "Belum dijadwalkan";
      const estRangeSub = Number.isFinite(startMs)
        ? `${fmtDayShort(startMs)} · Mulai ${fmtClock(startMs)} (${durMin ? fmt(durMin) + " mnt" : "—"})`
        : "Jadwalkan mesin untuk hitung estimasi";

      const bahanText =
        ln.materialRaw ||
        (prod?.bom || [])
          .map((b) => material(b.materialId)?.name)
          .filter(Boolean)
          .join(", ") ||
        ln.name ||
        "—";
      const ukuranText = ln.size || "—";
      const finishingSteps = s.jobs
        .filter((x) => x.orderId === j.orderId && x.lineId === j.lineId && x.step > 0)
        .map((x) => x.stepName)
        .filter(Boolean);
      const finishingText =
        ln.finishing ||
        (j.step > 0 ? j.stepName : "") ||
        finishingSteps.join(", ") ||
        "Tanpa finishing";
      const pct =
        j.qty > 0 ? Math.min(100, Math.round((Number(j.completedQty || 0) / j.qty) * 100)) : 0;

      title = ord.number || "Detail SPK";
      body = h(
        React.Fragment,
        null,
        // Hero card: No SPK, Status, Item, Klien, Dateline
        h(
          "div",
          { className: "jd-hero" },
          h(
            "div",
            { className: "jd-hero-top" },
            h("span", { className: "jd-spk-code" }, ord.number || "—"),
            badge(statusName[j.status] || j.status, j.status),
          ),
          h("div", { className: "jd-item-title" }, ln.name || bahanText),
          h(
            "div",
            { className: "jd-client-row" },
            h(
              "span",
              null,
              "Klien: ",
              h("span", { className: "jd-client-name" }, ord.customer || "—"),
            ),
            h(
              "span",
              { className: "jd-deadline-pill" },
              `Dateline: ${ord.deadline || "—"}`,
            ),
          ),
        ),

        // Core specification & production grid
        h(
          "div",
          { className: "jd-grid" },
          h(
            "div",
            { className: "jd-card full" },
            h("span", { className: "jd-k" }, "Bahan"),
            h("span", { className: "jd-v" }, bahanText),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Ukuran"),
            h("span", { className: "jd-v" }, ukuranText),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Qty & Progres (Realtime Operator)"),
            h(
              "span",
              { className: "jd-v" },
              `${fmt(j.qty)}${ln.unit ? " " + ln.unit : ""}`,
            ),
            h(
              "div",
              { className: "jd-progress-wrap" },
              h(
                "div",
                { className: "jd-progress-bar" },
                h("div", { className: "jd-progress-fill", style: { width: `${pct}%` } }),
              ),
              h(
                "span",
                { className: "jd-v-sub" },
                `Hasil cetak: ${fmt(j.completedQty)} / ${fmt(j.qty)} (${pct}%)`,
              ),
              j.actualPrintedQty > 0 &&
                j.actualPrintedQty !== j.completedQty &&
                h(
                  "span",
                  { className: "jd-v-sub" },
                  `Total cetak operator: ${fmt(j.actualPrintedQty)} ${ln.unit || ""}`,
                ),
            ),
          ),
          h(
            "div",
            { className: "jd-card highlight full" },
            h("span", { className: "jd-k" }, "Estimasi Jam Selesai"),
            h("span", { className: "jd-v", style: { fontSize: 15, color: "#b54708" } }, estFinishText),
            h("span", { className: "jd-v-sub" }, estRangeSub),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Nama Mesin"),
            h("span", { className: "jd-v" }, mc?.name || "Belum dipilih"),
            mc?.branch && h("span", { className: "jd-v-sub" }, `Branch ${mc.branch}`),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Operator"),
            h("span", { className: "jd-v" }, op?.name || "Belum dipilih"),
            (j.shift || op?.shift) &&
              h("span", { className: "jd-v-sub" }, j.shift || op?.shift),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Kepala Leader"),
            h("span", { className: "jd-v" }, resolveLeader()),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Finishing"),
            h("span", { className: "jd-v" }, finishingText),
          ),
        ),
        j.excessQty > 0 &&
          h(
            "div",
            { className: "op-inline-note", role: "alert" },
            h(
              "strong",
              null,
              j.excessType === "reject"
                ? `Reject +${fmt(j.excessQty)} ${ln.unit || ""}: `
                : `Kelebihan +${fmt(j.excessQty)} ${ln.unit || ""}: `,
            ),
            j.excessNote || "—",
            ` (Total cetak: ${fmt(j.actualPrintedQty)} ${ln.unit || ""})`,
          ),
        (() => {
          const pendingTransfer = (s.machineTransferRequests || []).find(
            (r) => r.jobId === j.id && r.status === "pending",
          );
          if (!pendingTransfer) return null;
          const fromM = machine(pendingTransfer.fromMachineId);
          const toM = machine(pendingTransfer.toMachineId);
          const reqOp = operator(pendingTransfer.requestedByOperatorId);
          return h(
            "div",
            {
              style: {
                marginTop: 12,
                padding: "12px 14px",
                borderRadius: 10,
                background: "#fffbeb",
                border: "1px solid #f59e0b",
                display: "grid",
                gap: 8,
              },
            },
            h(
              "div",
              { className: "row between", style: { alignItems: "center" } },
              h(
                "strong",
                { style: { fontSize: 12.5, color: "#92400e" } },
                "Pengajuan Pindah Mesin (Menunggu Approval Kepala Leader)",
              ),
              badge("Pending", "unknown"),
            ),
            h(
              "div",
              { style: { fontSize: 12.5, color: "#101828" } },
              `${fromM?.name || "Belum ada"} → `,
              h("strong", null, toM?.name || "—"),
              reqOp ? ` · Oleh ${reqOp.name}` : "",
            ),
            h(
              "div",
              { style: { fontSize: 12, color: "#475467" } },
              `Alasan: ${pendingTransfer.reason || "—"}`,
            ),
            h(
              "div",
              { className: "row", style: { gap: 8, marginTop: 2 } },
              btn(
                "Setujui Pindah Mesin",
                () =>
                  cmd(
                    "decideMachineTransfer",
                    {
                      requestId: pendingTransfer.id,
                      decision: "approved",
                      decidedBy: resolveLeader(),
                    },
                    `Pindah mesin ke ${toM?.name || "mesin baru"} disetujui.`,
                  ),
                "primary",
                { disabled: busy, style: { fontSize: 12, padding: "5px 12px" } },
              ),
              btn(
                "Tolak",
                () =>
                  cmd(
                    "decideMachineTransfer",
                    {
                      requestId: pendingTransfer.id,
                      decision: "rejected",
                      decidedBy: resolveLeader(),
                    },
                    "Pengajuan pindah mesin ditolak.",
                  ),
                "danger",
                { disabled: busy, style: { fontSize: 12, padding: "5px 12px" } },
              ),
            ),
          );
        })(),

        h(
          "div",
          {
            style: {
              marginTop: 10,
              padding: "8px 11px",
              borderRadius: 8,
              background: "#f8fafc",
              border: "1px solid #e4e7ec",
              fontSize: 11.5,
              color: "#475467",
            },
          },
          "Hasil cetak dan progres diperbarui secara realtime dari input Operator.",
        ),

        // Clean contextual actions
        h(
          "div",
          { className: "jd-actions" },
          ["queue", "scheduled"].includes(j.status) &&
            h(
              "div",
              { className: "jd-actions-primary" },
              btn(
                j.status === "queue" ? "Jadwalkan" : "Ubah Jadwal",
                () => schedule(j),
                j.status === "queue" ? "primary" : "",
              ),
            ),
          h(
            "div",
            { className: "jd-actions-secondary" },
            !j.reserved &&
              !j.issued &&
              !["cancelled", "done"].includes(j.status) &&
              btn("Split Qty", () =>
                setModal({
                  type: "split",
                  id: j.id,
                  values: [j.qty / 2, j.qty / 2],
                }),
              ),
            j.status !== "cancelled" &&
              btn("Print SPK", () => {
                setPrint({ type: "job", id: j.id });
                setModal(null);
              }),
            j.status === "scheduled" &&
              !j.issued &&
              btn(
                "Hapus Jadwal",
                async () => {
                  if (
                    await cmd(
                      "unschedule",
                      { id: j.id },
                      "Jadwal mesin dihapus. Pekerjaan dikembalikan ke antrean.",
                    )
                  ) {
                    setModal(null);
                  }
                },
                "danger",
              ),
            j.status !== "cancelled" &&
              j.status !== "done" &&
              btn(
                "Batalkan",
                () => setModal({ type: "cancelJob", id: j.id, reason: "" }),
                "danger",
              ),
          ),
        ),
      );
    }
    if (m.type === "progress") {
      const j = s.jobs.find((j) => j.id === m.id);
      title = "Update progres produksi";
      body = field(
        "Qty selesai kumulatif · target " + fmt(j.qty),
        input(m.qty, (v) => setM("qty", v), "number", {
          min: 0,
          max: j.qty,
          step: "any",
        }),
      );
      save = () => saveModal("progress", m);
    }
    if (m.type === "split") {
      const j = s.jobs.find((j) => j.id === m.id);
      title = "Split qty · total " + fmt(j.qty);
      body = h(
        React.Fragment,
        null,
        m.values.map((v, i) =>
          field(
            "Bagian " + (i + 1),
            input(
              v,
              (v) =>
                setM(
                  "values",
                  m.values.map((x, k) => (k === i ? v : x)),
                ),
              "number",
              { min: 0.000001, step: "any" },
            ),
          ),
        ),
        h(
          "p",
          null,
          "Total pembagian: ",
          fmt(m.values.reduce((a, v) => a + Number(v), 0)),
        ),
        btn("+ Bagian", () => setM("values", [...m.values, 0])),
      );
      save = () => saveModal("split", { id: m.id, quantities: m.values });
    }
    if (m.type === "step") {
      title = "Tahap lanjutan";
      body = h(
        React.Fragment,
        null,
        field(
          "Nama tahap",
          input(m.name, (v) => setM("name", v)),
        ),
        h(
          "p",
          { className: "muted" },
          "Qty mengikuti pekerjaan asal. Bahan utama tidak dihitung ulang. Tahap ini hanya dapat dimulai setelah tahap sebelumnya selesai.",
        ),
      );
      save = () => saveModal("addStep", m);
    }
    if (m.type === "cancelJob") {
      title = "Batalkan pekerjaan";
      body = field(
        "Alasan wajib",
        input(m.reason, (v) => setM("reason", v)),
      );
      save = () => saveModal("cancelJob", m);
    }
    if (m.type === "createPO") {
      title = "Buat draft PO dari kekurangan";
      body = h(
        "div",
        { className: "grid2" },
        field(
          "Tanggal dibutuhkan",
          input(m.deliveryDate, (v) => setM("deliveryDate", v), "date"),
        ),
        field(
          "Alamat kirim",
          input(m.address, (v) => setM("address", v)),
        ),
        field(
          "Ketentuan pembayaran",
          input(m.terms, (v) => setM("terms", v)),
        ),
        field(
          "Catatan",
          input(m.notes, (v) => setM("notes", v)),
        ),
        h(
          "p",
          { className: "muted full" },
          "Satu draft per supplier. Harga diisi pada detail PO sebelum konfirmasi. Draft juga diperhitungkan sebagai pesanan terbuka.",
        ),
      );
      save = () => saveModal("po", m);
    }
    if (m.type === "po") {
      const po = s.pos.find((p) => p.id === m.id),
        isDraft = po.status === "draft",
        editable = ["draft", "ordered", "partial"].includes(po.status);
      title = po.number + (po.revision ? ` (Rev. ${po.revision})` : "") + " · " + po.supplier;
      body = h(
        React.Fragment,
        null,
        h(
          "div",
          { className: "row", style: { gap: 6 } },
          badge(statusName[po.status], po.status),
          po.revision > 0 && badge(`Rev. ${po.revision}`, "scheduled"),
          po.holdAtSupplier && badge("Titip Supplier", "unknown"),
        ),
        h(
          "div",
          { className: "grid2", style: { margin: "15px 0" } },
          field(
            "Email supplier",
            input(m.email, (v) => setM("email", v), "email", {
              disabled: !editable,
            }),
          ),
          field(
            "Tanggal kebutuhan",
            input(m.deliveryDate, (v) => setM("deliveryDate", v), "date", {
              disabled: !editable,
            }),
          ),
          field(
            "Alamat kirim",
            input(m.address, (v) => setM("address", v), "text", {
              disabled: !editable,
            }),
          ),
          field(
            "Pembayaran",
            input(m.terms, (v) => setM("terms", v), "text", {
              disabled: !editable,
            }),
          ),
          field(
            "Pajak (%)",
            input(m.tax, (v) => setM("tax", v), "number", {
              min: 0,
              disabled: !editable,
            }),
          ),
          field(
            "Diskon (Rp)",
            input(m.discount, (v) => setM("discount", v), "number", {
              min: 0,
              disabled: !editable,
            }),
          ),
          field(
            "Catatan",
            input(m.notes, (v) => setM("notes", v), "text", {
              disabled: !editable,
            }),
          ),
          h(
            "label",
            {
              className: "full",
              style: {
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 8,
                background: m.holdAtSupplier ? "#FFF7ED" : "#F9FAFB",
                border: m.holdAtSupplier
                  ? "1px solid #F5B97F"
                  : "1px solid #EAECF0",
                cursor: editable ? "pointer" : "default",
                fontSize: 12.5,
                fontWeight: 500,
              },
            },
            h("input", {
              type: "checkbox",
              checked: !!m.holdAtSupplier,
              disabled: !editable,
              onChange: (e) => setM("holdAtSupplier", e.target.checked),
              style: { accentColor: "#E8832A" },
            }),
            "Titip di Gudang Supplier (Call-Off) — stok dicatat di kolom Titip Supplier dan ditarik bertahap lewat Warehouse → Inbound",
          ),
        ),
        table(
          [
            "Bahan",
            "Qty pesan",
            "Harga/unit",
            "Sudah diterima",
            "SPK",
            "Penerimaan",
          ],
          po.lines.map((l, i) =>
            h(
              "tr",
              { key: l.materialId },
              td(material(l.materialId)?.name),
              td(
                (() => {
                  const mat = material(l.materialId);
                  const curQty = Array.isArray(m.qtys) ? m.qtys[i] : l.qty;
                  if (!editable) return `${fmt(l.qty)} ${mat?.unit || ""}`;
                  const rollArea = Number(mat?.rollAreaM2) || 0;
                  const rollEst =
                    rollArea > 0 && Number(curQty) > 0
                      ? Math.round((Number(curQty) / rollArea) * 100) / 100
                      : null;
                  return h(
                    "div",
                    { style: { display: "flex", flexDirection: "column", gap: 2 } },
                    h(
                      "div",
                      { className: "row", style: { gap: 6, flexWrap: "nowrap" } },
                      input(
                        curQty,
                        (v) =>
                          setM(
                            "qtys",
                            (Array.isArray(m.qtys)
                              ? m.qtys
                              : po.lines.map((x) => x.qty)
                            ).map((x, k) => (i === k ? v : x)),
                          ),
                        "number",
                        { min: 0.000001, step: "any", style: { maxWidth: 110 } },
                      ),
                      h("span", { className: "muted", style: { fontSize: 12 } }, mat?.unit || ""),
                    ),
                    rollEst !== null &&
                      h(
                        "span",
                        { className: "muted", style: { fontSize: 11 } },
                        `≈ ${fmt(rollEst)} roll`,
                      ),
                  );
                })(),
              ),
              td(
                input(
                  m.prices[i],
                  (v) =>
                    setM(
                      "prices",
                      m.prices.map((x, k) => (i === k ? v : x)),
                    ),
                  "number",
                  { min: 0, disabled: !editable },
                ),
              ),
              td(fmt(l.received)),
              td(
                l.orderIds
                  .map((id) => order(id)?.number || "SPK dihapus")
                  .join(", "),
              ),
              td(
                ["ordered", "partial"].includes(po.status) &&
                  l.received < l.qty &&
                  btn("Terima", () =>
                    setModal({
                      type: "receive",
                      id: po.id,
                      materialId: l.materialId,
                      qty: l.qty - l.received,
                    }),
                  ),
              ),
            ),
          ),
        ),
        h(
          "div",
          { className: "row", style: { marginTop: 15 } },
          isDraft &&
            h(window.SPKSaveButton, {
              label: "Simpan & konfirmasi PO",
              doneLabel: "PO Dikonfirmasi!",
              disabled: busy,
              onSave: async () => {
                if (await cmd("editPO", m)) {
                  const current = await cmd("confirmPO", { id: po.id });
                  if (current) {
                    setTimeout(() => setModal(null), 650);
                    return true;
                  }
                }
                return false;
              },
            }),
          !po.lines.some((l) => l.received > 0) &&
            po.status !== "cancelled" &&
            btn(
              "Batalkan PO",
              async () => {
                if (confirm("Batalkan " + po.number + "?"))
                  await saveModal("cancelPO", { id: po.id });
              },
              "danger",
            ),
        ),
      );
      if (editable) {
        save = () => saveModal("editPO", m);
        saveText = isDraft ? "Simpan" : "Simpan Revisi";
      }
    }
    if (m.type === "receive") {
      title = "Penerimaan PO";
      body = h(
        React.Fragment,
        null,
        field(
          "Qty diterima · " + material(m.materialId)?.unit,
          input(m.qty, (v) => setM("qty", v), "number", {
            min: 0.000001,
            step: "any",
          }),
        ),
        h(
          "div",
          {
            className: "row",
            style: { justifyContent: "flex-end", marginTop: 18, gap: 8 },
          },
          btn("Batal", () => setModal(null)),
          window.SPKSuccessButton
            ? h(window.SPKSuccessButton, {
                label: "Terima",
                disabled: busy,
                onConfirm: async () => {
                  const ok = await cmd(
                    "receive",
                    m,
                    "Penerimaan PO dicatat. Stok gudang bertambah.",
                  );
                  if (ok) setModal(null);
                  return ok;
                },
              })
            : btn("Terima", () => saveModal("receive", m), "primary"),
        ),
      );
      save = null;
    }
    if (m.type === "email") {
      const po = s.pos.find((p) => p.id === m.id),
        text = poBody(po);
      title = "Draft email · " + po.number;
      body = h(
        React.Fragment,
        null,
        h("p", null, "Kepada: ", po.email || "(email supplier belum diisi)"),
        h("p", null, "Subjek: Purchase Order " + po.number + " — Wellen Print"),
        h("textarea", {
          readOnly: true,
          value: text,
          style: { width: "100%", height: 300 },
        }),
        h(
          "div",
          { className: "row" },
          btn("Salin isi email", () =>
            navigator.clipboard
              .writeText(text)
              .then(() => toast("Isi email disalin"))
              .catch(() =>
                toast("Pilih dan salin teks email secara manual.", true),
              ),
          ),
          h(
            "a",
            {
              className: "button primary",
              href: `mailto:${encodeURIComponent(po.email)}?subject=${encodeURIComponent("Purchase Order " + po.number + " — Wellen Print")}&body=${encodeURIComponent(text)}`,
            },
            "Buka aplikasi email",
          ),
        ),
        h(
          "p",
          { className: "muted" },
          "Gunakan Print / PDF pada PO untuk lampiran. Draft ini tidak mengirim email otomatis.",
        ),
      );
    }
    if (m.type === "handover") {
      const activeJobs = s.jobs.filter((j) =>
        ["scheduled", "running", "paused"].includes(j.status),
      );
      const pickedJob = activeJobs.find((j) => j.id === m.jobId) || null;
      const activeOps = s.operators.filter((op) => op.status === "active");
      const currentShift = m.nextShift || "Shift Malam (21:00 - 09:00)";
      const doneNum = Math.max(0, Number(m.completedQty || 0));
      const targetQty = pickedJob ? Number(pickedJob.qty || 0) : 0;
      const remainingQty = pickedJob
        ? Math.max(0, Math.round((targetQty - doneNum) * 10000) / 10000)
        : 0;
      const pct = targetQty > 0 ? Math.min(100, Math.round((doneNum / targetQty) * 100)) : 0;
      const isInvalidQty = Boolean(pickedJob && doneNum >= targetQty);
      const curOp = pickedJob ? operator(pickedJob.operatorId) : null;
      const baseDate = String(m.start || "").slice(0, 10) || date || new Date().toISOString().slice(0, 10);

      const pickShift = (shiftId) => {
        const defaultHour = shiftId.includes("Pagi") ? "09:00" : "21:00";
        setModal({
          ...m,
          nextShift: shiftId,
          start: `${baseDate}T${defaultHour}`,
        });
      };

      const presets = pickedJob
        ? [
            { label: "Oper Penuh (0)", val: 0 },
            { label: "25%", val: Math.floor(targetQty * 0.25) },
            { label: "50%", val: Math.floor(targetQty * 0.5) },
            { label: "75%", val: Math.floor(targetQty * 0.75) },
          ].filter((p, idx, arr) => p.val < targetQty && arr.findIndex((x) => x.val === p.val) === idx)
        : [];

      const handleSave = () =>
        saveModal("handoverShift", {
          jobId: m.jobId,
          completedQty: Number(m.completedQty || 0),
          nextOperatorId: m.nextOperatorId,
          nextShift: currentShift,
          start: m.start || `${baseDate}T${currentShift.includes("Pagi") ? "09:00" : "21:00"}`,
          note: m.note,
        });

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
            className: "drawer",
            role: "dialog",
            "aria-modal": true,
            "aria-label": "Handover Shift",
          },
          h(
            "header",
            { className: "drawer-head" },
            h(
              "div",
              { className: "drawer-head-main" },
              h("span", { className: "drawer-icon-badge" }, svgIcon("refresh", 17)),
              h(
                "div",
                null,
                h("h2", { className: "drawer-title" }, "Handover Shift"),
                h(
                  "p",
                  { className: "drawer-sub" },
                  "Oper sisa cetak ke shift berikutnya tanpa potong stok ulang.",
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
              { className: "ho-section" },
              h("div", { className: "ho-section-label" }, "1. Pekerjaan SPK"),
              field(
                "Pilih SPK yang sedang berjalan / terjadwal",
                select(
                  m.jobId || "",
                  (v) => {
                    const j = activeJobs.find((x) => x.id === v);
                    setModal({
                      ...m,
                      jobId: v,
                      completedQty: j?.completedQty || 0,
                    });
                  },
                  activeJobs.map((j) => ({
                    id: j.id,
                    name: `${order(j.orderId)?.number || "SPK"} · ${line(j)?.name || ""} (${machine(j.machineId)?.name || "—"} · ${fmt(j.completedQty)}/${fmt(j.qty)})`,
                  })),
                  activeJobs.length ? "Pilih pekerjaan SPK…" : "Tidak ada SPK aktif saat ini",
                ),
              ),
              pickedJob &&
                h(
                  "div",
                  { className: "ho-job-card" },
                  h(
                    "div",
                    { className: "ho-job-top" },
                    h(
                      "span",
                      { className: "ho-job-spk" },
                      `${order(pickedJob.orderId)?.number || "SPK"} · ${machine(pickedJob.machineId)?.name || "—"}`,
                    ),
                    badge(statusName[pickedJob.status] || pickedJob.status, pickedJob.status),
                  ),
                  h(
                    "div",
                    { className: "ho-job-meta" },
                    h("div", null, line(pickedJob)?.name || "—"),
                    h(
                      "div",
                      { style: { color: "#667085", marginTop: 2 } },
                      `Operator saat ini: ${curOp ? `${curOp.name}${curOp.shift ? " · " + curOp.shift : ""}` : "Belum ditentukan"}`,
                    ),
                  ),
                  h(
                    "div",
                    { className: "ho-progress-track" },
                    h("div", {
                      className: "ho-progress-fill",
                      style: { width: `${pct}%` },
                    }),
                  ),
                  h(
                    "div",
                    { className: "ho-stat-row" },
                    h(
                      "div",
                      { className: "ho-stat" },
                      h("div", { className: "ho-stat-k" }, "Target"),
                      h("div", { className: "ho-stat-v" }, fmt(targetQty)),
                    ),
                    h(
                      "div",
                      { className: "ho-stat" },
                      h("div", { className: "ho-stat-k" }, "Selesai Shift Ini"),
                      h("div", { className: "ho-stat-v" }, fmt(doneNum)),
                    ),
                    h(
                      "div",
                      { className: `ho-stat ${isInvalidQty ? "warn" : "accent"}` },
                      h("div", { className: "ho-stat-k" }, "Sisa Dioper"),
                      h("div", { className: "ho-stat-v" }, fmt(remainingQty)),
                    ),
                  ),
                ),
            ),
            pickedJob &&
              h(
                "div",
                { className: "ho-section" },
                h("div", { className: "ho-section-label" }, "2. Hasil Shift Ini"),
                field(
                  `Qty selesai di shift ini (maks. < ${fmt(targetQty)})`,
                  input(m.completedQty ?? 0, (v) => setM("completedQty", v), "number", {
                    min: 0,
                    max: Math.max(0, targetQty - 1),
                    step: "any",
                  }),
                ),
                presets.length > 0 &&
                  h(
                    "div",
                    { className: "ho-quick-pills" },
                    presets.map((p) =>
                      h(
                        "button",
                        {
                          key: p.label,
                          type: "button",
                          className: `ho-pill${doneNum === p.val ? " active" : ""}`,
                          onClick: () => setM("completedQty", p.val),
                        },
                        p.label,
                      ),
                    ),
                  ),
                h(
                  "div",
                  { className: "ho-hint" },
                  isInvalidQty
                    ? "Qty selesai mencapai/melebihi target. Gunakan tombol Selesai pada kartu pekerjaan, bukan Handover."
                    : doneNum > 0
                      ? `Shift ini akan ditandai selesai (${fmt(doneNum)}), dan sisa ${fmt(remainingQty)} otomatis dibuatkan jadwal lanjutan untuk shift penerima.`
                      : `Seluruh pekerjaan (${fmt(targetQty)}) akan dialihkan langsung ke shift & operator penerima.`,
                ),
              ),
            h(
              "div",
              { className: "ho-section" },
              h("div", { className: "ho-section-label" }, "3. Shift & Operator Penerima"),
              h(
                "div",
                { className: "ho-shift-grid" },
                [
                  {
                    id: "Shift Pagi (09:00 - 21:00)",
                    name: "Shift Pagi",
                    time: "09:00 – 21:00 WIB",
                  },
                  {
                    id: "Shift Malam (21:00 - 09:00)",
                    name: "Shift Malam",
                    time: "21:00 – 09:00 WIB",
                  },
                ].map((sh) =>
                  h(
                    "button",
                    {
                      key: sh.id,
                      type: "button",
                      className: `ho-shift-card${currentShift === sh.id ? " active" : ""}`,
                      onClick: () => pickShift(sh.id),
                    },
                    h("span", { className: "ho-shift-name" }, sh.name),
                    h("span", { className: "ho-shift-time" }, sh.time),
                  ),
                ),
              ),
              field(
                "Operator penerima shift",
                select(
                  m.nextOperatorId || "",
                  (v) => setM("nextOperatorId", v),
                  activeOps.map((op) => ({
                    id: op.id,
                    name: `${op.id} · ${op.name}${op.branch ? " (" + op.branch + ")" : ""}${op.shift ? " · " + op.shift.split(" (")[0] : ""}`,
                  })),
                  "Pilih operator penerus…",
                ),
              ),
            ),
            h(
              "div",
              { className: "ho-section" },
              h("div", { className: "ho-section-label" }, "4. Catatan Serah Terima"),
              field(
                "Catatan untuk shift berikutnya (opsional)",
                h("textarea", {
                  value: m.note || "",
                  rows: 2,
                  placeholder: "Misal: warna sudah kalibrasi, sisa bahan 1 roll di mesin…",
                  onChange: (e) => setM("note", e.target.value),
                }),
              ),
            ),
          ),
          h(
            "footer",
            { className: "drawer-foot" },
            btn("Batal", () => setModal(null)),
            h(window.SPKSaveButton, {
              label: "Simpan Handover",
              doneLabel: "Tersimpan!",
              disabled: busy || !m.jobId || !m.nextOperatorId || isInvalidQty,
              onSave: handleSave,
            }),
          ),
        ),
      );
    }
    if (m.type === "breakdown") {
      const activeMachines = s.machines.filter((x) => x.status === "active");
      const broken = activeMachines.find((x) => x.id === m.machineId) || null;
      const affected = broken
        ? s.jobs.filter(
            (j) =>
              j.machineId === broken.id &&
              ["scheduled", "running", "paused"].includes(j.status),
          )
        : [];
      const runningAffected = affected.filter((j) => j.status === "running");
      const candidates = broken
        ? activeMachines
            .filter((x) => x.id !== broken.id)
            .sort((a, b) => {
              const sameCatA = a.category === broken.category ? 0 : 1;
              const sameCatB = b.category === broken.category ? 0 : 1;
              if (sameCatA !== sameCatB) return sameCatA - sameCatB;
              const loadA = s.jobs.filter((j) => j.machineId === a.id && ["scheduled", "running"].includes(j.status)).length;
              const loadB = s.jobs.filter((j) => j.machineId === b.id && ["scheduled", "running"].includes(j.status)).length;
              return loadA - loadB;
            })
        : [];
      const activeOps = s.operators.filter((op) => op.status === "active");
      title = "Mesin Mati & Pindah Antrean";
      body = h(
        React.Fragment,
        null,
        h(
          "p",
          { className: "muted", style: { marginTop: 0 } },
          "Set mesin ke status Maintenance dan pindahkan SPK yang berjalan/mengantre ke mesin pengganti sejenis.",
        ),
        field(
          "Mesin yang mati / gangguan",
          select(
            m.machineId || "",
            (v) => {
              const b = activeMachines.find((x) => x.id === v);
              const bestAlt = b
                ? activeMachines.find((x) => x.id !== b.id && x.category === b.category)
                : null;
              setModal({
                ...m,
                machineId: v,
                targetMachineId: bestAlt?.id || "",
                completedMap: {},
                rejectMap: {},
              });
            },
            activeMachines.map((x) => ({
              id: x.id,
              name: `${x.name} · ${x.branch} (${x.category || "Mesin"})`,
            })),
            "Pilih mesin yang bermasalah…",
          ),
        ),
        field(
          "Alasan gangguan",
          input(m.reason || "", (v) => setM("reason", v), "text", {
            placeholder: "Misal: head buntu, motor mati, sensor error…",
          }),
        ),
        broken &&
          h(
            "div",
            {
              style: {
                margin: "10px 0",
                padding: "8px 10px",
                borderRadius: 8,
                background: "#f8fafc",
                border: "1px solid #eaecf0",
                fontSize: 12,
              },
            },
            `Terdampak: ${affected.length} pekerjaan (${runningAffected.length} berjalan, ${affected.length - runningAffected.length} antre).`,
          ),
        broken &&
          affected.length > 0 &&
          field(
            "Mesin pengganti (rekomendasi paling atas)",
            select(
              m.targetMachineId || "",
              (v) => setM("targetMachineId", v),
              candidates.map((x) => {
                const load = s.jobs.filter((j) => j.machineId === x.id && ["scheduled", "running"].includes(j.status)).length;
                return {
                  id: x.id,
                  name: `${x.name} · ${x.branch} (${x.category || "Mesin"} · ${load} antre)`,
                };
              }),
              "Pilih mesin pengganti…",
            ),
          ),
        broken &&
          affected.length > 0 &&
          field(
            "Operator mesin pengganti (opsional)",
            select(
              m.targetOperatorId || "",
              (v) => setM("targetOperatorId", v),
              activeOps.map((op) => ({
                id: op.id,
                name: `${op.id} · ${op.name}${op.branch ? " (" + op.branch + ")" : ""}`,
              })),
              "Pertahankan operator sebelumnya…",
            ),
          ),
        runningAffected.length > 0 &&
          h(
            "div",
            { style: { marginTop: 10, display: "grid", gap: 8 } },
            h("strong", { style: { fontSize: 12 } }, "Pekerjaan sedang berjalan (catat hasil bagus & reject):"),
            runningAffected.map((rj) =>
              h(
                "div",
                { key: rj.id, className: "grid2" },
                field(
                  `Bagus · ${order(rj.orderId)?.number || ""} (target ${fmt(rj.qty)})`,
                  input(
                    m.completedMap?.[rj.id] ?? rj.completedQty ?? 0,
                    (v) =>
                      setM("completedMap", {
                        ...(m.completedMap || {}),
                        [rj.id]: Number(v || 0),
                      }),
                    "number",
                    { min: 0, max: rj.qty },
                  ),
                ),
                field(
                  "Reject akibat mesin mati",
                  input(
                    m.rejectMap?.[rj.id] ?? 0,
                    (v) =>
                      setM("rejectMap", {
                        ...(m.rejectMap || {}),
                        [rj.id]: Number(v || 0),
                      }),
                    "number",
                    { min: 0 },
                  ),
                ),
              ),
            ),
          ),
      );
      saveText = "Set Maintenance & Pindahkan";
      save = () =>
        saveModal("machineBreakdown", {
          machineId: m.machineId,
          targetMachineId: m.targetMachineId,
          targetOperatorId: m.targetOperatorId,
          reason: m.reason,
          completedMap: m.completedMap || {},
          rejectMap: m.rejectMap || {},
        });
    }
    if (m.type === "urgent") {
      const eligibleJobs = s.jobs.filter((j) =>
        ["queue", "scheduled", "paused"].includes(j.status),
      );
      const activeMachines = s.machines.filter((x) => x.status === "active");
      const activeOps = s.operators.filter((op) => op.status === "active");
      const runningOnTarget = m.machineId
        ? s.jobs.find((j) => j.machineId === m.machineId && j.status === "running" && j.id !== m.urgentJobId)
        : null;
      const queuedOnTarget = m.machineId
        ? s.jobs.filter((j) => j.machineId === m.machineId && j.status === "scheduled" && j.id !== m.urgentJobId)
        : [];
      title = "Sisipkan SPK Urgent";
      body = h(
        React.Fragment,
        null,
        field(
          "Pilih SPK Urgent",
          select(
            m.urgentJobId || "",
            (v) => setM("urgentJobId", v),
            eligibleJobs.map((j) => ({
              id: j.id,
              name: `${order(j.orderId)?.number || "SPK"} · ${line(j)?.name || ""} (Qty ${fmt(j.qty)})`,
            })),
            "Pilih pekerjaan yang urgent…",
          ),
        ),
        field(
          "Mesin target",
          select(
            m.machineId || "",
            (v) => setM("machineId", v),
            activeMachines.map((x) => ({
              id: x.id,
              name: `${x.name} · ${x.branch} (${x.category || "Mesin"})`,
            })),
            "Pilih mesin target…",
          ),
        ),
        field(
          "Operator (opsional)",
          select(
            m.operatorId || "",
            (v) => setM("operatorId", v),
            activeOps.map((op) => ({
              id: op.id,
              name: `${op.id} · ${op.name}${op.branch ? " (" + op.branch + ")" : ""}`,
            })),
            "Pilih operator…",
          ),
        ),
        field(
          "Mode penyisipan",
          select(
            m.mode || "queue_jump",
            (v) => setM("mode", v),
            [
              { id: "queue_jump", name: "Potong Antrean (urutan #1 setelah job berjalan)" },
              { id: "pause", name: "Jeda Job Berjalan → Jalankan Urgent Sekarang" },
            ],
            "Pilih mode…",
          ),
        ),
        m.mode === "pause" &&
          runningOnTarget &&
          field(
            `Qty sementara sudah selesai pada ${order(runningOnTarget.orderId)?.number || "job berjalan"} (target ${fmt(runningOnTarget.qty)})`,
            input(
              m.pausedCompletedQty ?? runningOnTarget.completedQty ?? 0,
              (v) => setM("pausedCompletedQty", v),
              "number",
              { min: 0, max: Math.max(0, runningOnTarget.qty - 1) },
            ),
          ),
        m.machineId &&
          h(
            "div",
            {
              style: {
                margin: "10px 0",
                padding: "8px 10px",
                borderRadius: 8,
                background: "#fff7ed",
                border: "1px solid #fed7aa",
                fontSize: 12,
                color: "#9a3412",
              },
            },
            m.mode === "pause"
              ? runningOnTarget
                ? `Dampak: ${order(runningOnTarget.orderId)?.number || "1 pekerjaan"} akan dijeda sementara dan bisa dilanjutkan setelah Urgent selesai.`
                : "Mesin sedang kosong; SPK Urgent akan langsung dijalankan sekarang."
              : `Dampak: menggeser ${queuedOnTarget.length} pekerjaan antrean di mesin ini.`,
          ),
        field(
          "Alasan Urgent",
          input(m.reason || "", (v) => setM("reason", v), "text", {
            placeholder: "Misal: Customer ditunggu sore ini jam 4…",
          }),
        ),
      );
      saveText = m.mode === "pause" ? "Jeda & Jalankan Urgent" : "Sisipkan Urgent #1";
      save = () =>
        saveModal("insertUrgent", {
          urgentJobId: m.urgentJobId,
          machineId: m.machineId,
          operatorId: m.operatorId,
          mode: m.mode || "queue_jump",
          pauseJobId: runningOnTarget?.id || "",
          pausedCompletedQty: Number(m.pausedCompletedQty || 0),
          reason: m.reason,
        });
    }
    if (m.type === "operatorSpk") {
      const ord = order(m.orderId) || {};
      const resolveStrictDiv = (raw) => {
        const low = String(raw || "").trim().toLowerCase();
        if (!low) return "";
        if (/\b(a3|digital|konica|fuji|xerox|ricoh|indigo|docu|offset|print\s*a3)\b/.test(low)) return "A3";
        if (/\b(outdoor|allwin|flora|taimes|flexi|baliho|spanduk|solvent|ecosolvent)\b/.test(low)) return "Outdoor";
        if (/\b(uv|flatbed|swissq|impala|nyala|docan|dilli|jhf)\b/.test(low)) return "UV & Flatbed";
        if (/\b(cutting|laser|plotter|graphtec|summa|zund|kongberg|laminating|finishing|proofing|seaming)\b/.test(low)) return "Cutting";
        if (/\b(indoor|sublime|sublim|latex|epson|roland|mimaki|mutoh|stiker|sticker|dtf|albatros|luster|vinyl)\b/.test(low)) return "Indoor";
        return "";
      };
      const baseJobs = s.jobs.filter(
        (x) =>
          x.orderId === m.orderId &&
          x.status !== "cancelled" &&
          (!Array.isArray(m.jobIds) || !m.jobIds.length || m.jobIds.includes(x.id)) &&
          (!m.machineId || x.machineId === m.machineId),
      );
      const strictJobs = baseJobs.filter((x) => {
        const xln = line(x);
        const xmc = machine(x.machineId);
        if (!xln || !xmc) return true;
        const rawDiv = resolveStrictDiv(xln.machineRaw);
        const mcDiv = resolveStrictDiv(`${xmc.category || ""} ${xmc.name || ""}`);
        return !(rawDiv && mcDiv && rawDiv !== mcDiv);
      });
      const allOrderJobs = strictJobs.length ? strictJobs : baseJobs;
      const j = allOrderJobs.find((x) => x.id === m.jobId) || allOrderJobs[0];
      if (!j) return null;
      const ln = line(j) || {};
      const mc = machine(j.machineId);
      const op = operator(j.operatorId);
      const prod = product(ln.productId);

      const resolveLeaderOp = () => {
        if (j.leader) return j.leader;
        if (ord.leader) return ord.leader;
        const br = String(mc?.branch || op?.branch || "").trim().toLowerCase();
        try {
          const branches =
            (window.BranchMaster && typeof window.BranchMaster.read === "function"
              ? window.BranchMaster.read()
              : null) ||
            JSON.parse(localStorage.getItem("wtrack_branches_v1") || "null") ||
            [];
          if (br && Array.isArray(branches)) {
            const match = branches.find(
              (b) => String(b.code || b.name || "").trim().toLowerCase() === br,
            );
            if (match?.manager) return match.manager;
          }
        } catch (_) {}
        const leaderOp = s.operators.find(
          (x) =>
            x.status === "active" &&
            (!br || String(x.branch || "").trim().toLowerCase() === br) &&
            /leader|kepala|spv|supervisor/i.test(String(x.role || "")),
        );
        return leaderOp?.name || "Kepala Leader";
      };
      const leaderName = resolveLeaderOp();
      const unitLabel = ln.unit || prod?.unit || "pcs";
      const bahanText =
        ln.materialRaw ||
        (prod?.bom || [])
          .map((b) => material(b.materialId)?.name)
          .filter(Boolean)
          .join(", ") ||
        ln.name ||
        "—";
      const rawPrinted =
        m.printedQty !== undefined && m.printedQty !== null
          ? m.printedQty
          : j.actualPrintedQty > 0
            ? j.actualPrintedQty
            : j.completedQty > 0
              ? j.completedQty
              : j.qty;
      const printedNum = Number(rawPrinted);
      const targetQty = Number(j.qty || 0);
      const isExcess = Number.isFinite(printedNum) && printedNum > targetQty;
      const excessDiff = isExcess
        ? Math.round((printedNum - targetQty) * 10000) / 10000
        : 0;
      const excessType = m.excessType || j.excessType || "overprint";
      const excessNote =
        m.excessNote !== undefined ? m.excessNote : j.excessNote || "";

      const allReqs = (s.machineTransferRequests || []).filter(
        (r) => r.jobId === j.id,
      );
      const pendingReq = allReqs.find((r) => r.status === "pending") || null;
      const lastDecidedReq = [...allReqs]
        .reverse()
        .find((r) => r.status === "approved" || r.status === "rejected");

      const transferMachineOptions = s.machines
        .filter(
          (x) =>
            x.status !== "maintenance" &&
            x.status !== "inactive" &&
            x.id !== j.machineId,
        )
        .map((x) => ({
          id: x.id,
          name: `${x.name}${x.branch ? " · " + x.branch : ""}${x.category ? " (" + x.category + ")" : ""}`,
        }));

      let isOperatorRole = false;
      try {
        isOperatorRole =
          window.parent?.WtrackProduction?.getViewRole?.() === "operator";
      } catch (_) {}

      const pct =
        targetQty > 0
          ? Math.min(100, Math.round((Number(j.completedQty || 0) / targetQty) * 100))
          : 0;

      title = ord.number || "Hasil Cetak Operator";
      body = h(
        React.Fragment,
        null,
        // Hero card matching Production Scheduling
        h(
          "div",
          { className: "jd-hero" },
          h(
            "div",
            { className: "jd-hero-top" },
            h("span", { className: "jd-spk-code" }, ord.number || "—"),
            badge(statusName[j.status] || j.status, j.status),
          ),
          h("div", { className: "jd-item-title" }, ln.name || bahanText),
          h(
            "div",
            { className: "jd-client-row" },
            h(
              "span",
              null,
              "Klien: ",
              h("span", { className: "jd-client-name" }, ord.customer || "—"),
            ),
            h(
              "span",
              { className: "jd-deadline-pill" },
              `Dateline: ${ord.deadline || "—"}`,
            ),
          ),
        ),

        // Item switcher when SPK has multiple jobs
        allOrderJobs.length > 1 &&
          h(
            "div",
            { className: "ho-section", style: { marginTop: 12 } },
            h(
              "div",
              { className: "ho-section-label" },
              `Pilih Item SPK (${allOrderJobs.length} item)`,
            ),
            h(
              "div",
              { className: "ho-quick-pills" },
              allOrderJobs.map((oj, idx) => {
                const oln = line(oj) || {};
                const active = oj.id === j.id;
                return h(
                  "button",
                  {
                    key: oj.id,
                    type: "button",
                    className: "ho-pill" + (active ? " active" : ""),
                    onClick: () =>
                      setModal({
                        ...m,
                        jobId: oj.id,
                        printedQty:
                          oj.actualPrintedQty > 0
                            ? oj.actualPrintedQty
                            : oj.completedQty > 0
                              ? oj.completedQty
                              : oj.qty,
                        excessType: oj.excessType || "overprint",
                        excessNote: oj.excessNote || "",
                        transferMachineId: "",
                        transferReason: "",
                      }),
                  },
                  `${idx + 1}. ${(oln.name || "Item").slice(0, 26)} (${fmt(oj.qty)})`,
                );
              }),
            ),
          ),

        // Core info grid
        h(
          "div",
          { className: "jd-grid", style: { marginTop: 12 } },
          h(
            "div",
            { className: "jd-card full" },
            h("span", { className: "jd-k" }, "Bahan & Finishing"),
            h(
              "span",
              { className: "jd-v" },
              bahanText,
              ln.finishing ? ` · ${ln.finishing}` : "",
            ),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Target SPK"),
            h("span", { className: "jd-v" }, `${fmt(targetQty)} ${unitLabel}`),
            h(
              "span",
              { className: "jd-v-sub" },
              `Progres: ${fmt(j.completedQty)} / ${fmt(targetQty)} (${pct}%)`,
            ),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Mesin Saat Ini"),
            h("span", { className: "jd-v" }, mc?.name || ln.machineRaw || "Belum dipilih"),
            mc?.branch && h("span", { className: "jd-v-sub" }, `Branch ${mc.branch}`),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Operator"),
            h("span", { className: "jd-v" }, op?.name || "Belum dipilih"),
            (j.shift || op?.shift) &&
              h("span", { className: "jd-v-sub" }, j.shift || op?.shift),
          ),
          h(
            "div",
            { className: "jd-card" },
            h("span", { className: "jd-k" }, "Kepala Leader"),
            h("span", { className: "jd-v" }, leaderName),
          ),
        ),

        // SECTION 1: HASIL CETAK
        h(
          "div",
          { className: "op-section" },
          h(
            "div",
            { className: "row between", style: { alignItems: "center" } },
            h(
              "div",
              { className: "ho-section-label", style: { marginBottom: 0 } },
              "Hasil Cetak",
            ),
            ["queue", "scheduled"].includes(j.status) &&
              btn(
                "Mulai Cetak",
                () =>
                  cmd(
                    "setJobMachine",
                    { jobId: j.id, machineId: j.machineId, start: true },
                    "Proses cetak dimulai.",
                  ),
                "primary",
                { disabled: busy, style: { fontSize: 11.5, padding: "4px 10px" } },
              ),
          ),
          j.status === "done"
            ? h(
                React.Fragment,
                null,
                h(
                  "div",
                  {
                    style: {
                      padding: "8px 10px",
                      borderRadius: 6,
                      borderLeft: "3px solid #16a34a",
                      background: "#ecfdf3",
                      fontSize: 12.5,
                      color: "#067647",
                      lineHeight: 1.45,
                    },
                  },
                  h("strong", null, "Selesai Cetak (Terkunci)"),
                  ` · Hasil cetak: ${fmt(j.actualPrintedQty || j.completedQty)} / ${fmt(targetQty)} ${unitLabel}. Status tidak dapat diubah kembali.`,
                ),
                j.excessQty > 0 &&
                  h(
                    "div",
                    { className: "op-inline-note", role: "alert" },
                    h(
                      "strong",
                      null,
                      j.excessType === "reject"
                        ? `Reject +${fmt(j.excessQty)} ${unitLabel}: `
                        : `Kelebihan +${fmt(j.excessQty)} ${unitLabel}: `,
                    ),
                    j.excessNote || "—",
                  ),
              )
            : h(
                React.Fragment,
                null,
                field(
                  `Qty Hasil Cetak (${unitLabel}) · Target SPK ${fmt(targetQty)}`,
                  h(
                    "div",
                    { className: "row", style: { gap: 8, alignItems: "center" } },
                    input(rawPrinted, (v) => setM("printedQty", v), "number", {
                      min: 0,
                      step: "any",
                      placeholder: String(targetQty),
                      style: { flex: 1, fontWeight: 700, fontSize: 15 },
                    }),
                    btn(
                      `Sesuai SPK`,
                      () => setM("printedQty", targetQty),
                      "",
                      { style: { fontSize: 12, whiteSpace: "nowrap" } },
                    ),
                  ),
                ),
                Number.isFinite(printedNum) &&
                  printedNum > 0 &&
                  !isExcess &&
                  h(
                    "div",
                    {
                      className:
                        "op-qty-hint" + (printedNum === targetQty ? " is-ok" : ""),
                    },
                    printedNum === targetQty
                      ? `Sesuai target SPK (${fmt(targetQty)} ${unitLabel}) · otomatis Selesai Cetak saat disimpan.`
                      : `Parsial ${fmt(printedNum)} / ${fmt(targetQty)} ${unitLabel} (sisa ${fmt(Math.round((targetQty - printedNum) * 10000) / 10000)} ${unitLabel}).`,
                  ),

                // Compact red inline alert when printed qty > target SPK
                isExcess &&
                  h(
                    "div",
                    { className: "op-excess-alert", role: "alert" },
                    h(
                      "div",
                      { className: "op-excess-head" },
                      h(
                        "span",
                        { className: "op-excess-msg" },
                        svgIcon("alertCircle", 13),
                        `Melebihi SPK +${fmt(excessDiff)} ${unitLabel}`,
                      ),
                      h(
                        "div",
                        {
                          className: "op-excess-seg",
                          role: "radiogroup",
                          "aria-label": "Jenis selisih cetak",
                        },
                        [
                          { id: "overprint", label: "Kelebihan" },
                          { id: "reject", label: "Reject" },
                        ].map((opt) =>
                          h(
                            "button",
                            {
                              key: opt.id,
                              type: "button",
                              role: "radio",
                              "aria-checked": excessType === opt.id,
                              className: excessType === opt.id ? "active" : "",
                              onClick: () => setM("excessType", opt.id),
                            },
                            opt.label,
                          ),
                        ),
                      ),
                    ),
                    input(excessNote, (v) => setM("excessNote", v), "text", {
                      "aria-label":
                        excessType === "reject"
                          ? "Keterangan reject wajib diisi"
                          : "Keterangan kelebihan cetak wajib diisi",
                      placeholder:
                        excessType === "reject"
                          ? `Alasan reject +${fmt(excessDiff)} ${unitLabel} (wajib)…`
                          : `Alasan kelebihan cetak +${fmt(excessDiff)} ${unitLabel} (wajib)…`,
                    }),
                  ),
              ),
        ),

        // SECTION 2: PINDAH MESIN (APPROVAL KEPALA LEADER)
        h(
          "div",
          { className: "op-section" },
          h(
            "div",
            { className: "ho-section-label", style: { marginBottom: 0 } },
            "Pindah Mesin (Approval Kepala Leader)",
          ),
          pendingReq
            ? (() => {
                const fromM = machine(pendingReq.fromMachineId);
                const toM = machine(pendingReq.toMachineId);
                return h(
                  "div",
                  {
                    style: {
                      padding: "11px 12px",
                      borderRadius: 10,
                      background: "#fffbeb",
                      border: "1px solid #f59e0b",
                      display: "grid",
                      gap: 6,
                    },
                  },
                  h(
                    "div",
                    { className: "row between", style: { alignItems: "center" } },
                    h(
                      "strong",
                      { style: { fontSize: 12.5, color: "#92400e" } },
                      `Menunggu Approval: ${pendingReq.leaderName}`,
                    ),
                    badge("Pending Approval", "unknown"),
                  ),
                  h(
                    "div",
                    { style: { fontSize: 12.5, color: "#101828" } },
                    `${fromM?.name || "Mesin awal"} → `,
                    h("strong", null, toM?.name || "—"),
                  ),
                  h(
                    "div",
                    { style: { fontSize: 12, color: "#475467" } },
                    `Alasan: ${pendingReq.reason}`,
                  ),
                  h(
                    "div",
                    { className: "row", style: { gap: 8, marginTop: 4, flexWrap: "wrap" } },
                    btn(
                      "Batalkan Pengajuan",
                      () =>
                        cmd(
                          "cancelMachineTransfer",
                          { requestId: pendingReq.id },
                          "Pengajuan pindah mesin dibatalkan.",
                        ),
                      "",
                      { disabled: busy, style: { fontSize: 12, padding: "5px 10px" } },
                    ),
                    !isOperatorRole &&
                      btn(
                        "Setujui (Leader)",
                        () =>
                          cmd(
                            "decideMachineTransfer",
                            {
                              requestId: pendingReq.id,
                              decision: "approved",
                              decidedBy: leaderName,
                            },
                            `Pindah mesin ke ${toM?.name || "mesin tujuan"} disetujui.`,
                          ),
                        "primary",
                        { disabled: busy, style: { fontSize: 12, padding: "5px 10px" } },
                      ),
                    !isOperatorRole &&
                      btn(
                        "Tolak",
                        () =>
                          cmd(
                            "decideMachineTransfer",
                            {
                              requestId: pendingReq.id,
                              decision: "rejected",
                              decidedBy: leaderName,
                            },
                            "Pengajuan pindah mesin ditolak.",
                          ),
                        "danger",
                        { disabled: busy, style: { fontSize: 12, padding: "5px 10px" } },
                      ),
                  ),
                );
              })()
            : j.status === "done"
              ? h(
                  "p",
                  { className: "muted", style: { fontSize: 12, margin: 0 } },
                  "Item ini sudah selesai dicetak.",
                )
              : h(
                  "div",
                  { style: { display: "grid", gap: 10 } },
                  field(
                    "Mesin Tujuan",
                    select(
                      m.transferMachineId || "",
                      (v) => setM("transferMachineId", v),
                      transferMachineOptions,
                      "Pilih mesin tujuan…",
                    ),
                  ),
                  field(
                    "Alasan Pindah Mesin *",
                    input(
                      m.transferReason || "",
                      (v) => setM("transferReason", v),
                      "text",
                      { placeholder: "Contoh: Mesin antre panjang / head butuh cleaning" },
                    ),
                  ),
                  h(
                    "div",
                    { className: "ho-hint", style: { marginTop: 0 } },
                    `Perpindahan mesin tidak langsung aktif sebelum disetujui oleh Kepala Leader (${leaderName}).`,
                  ),
                  h(
                    "div",
                    { className: "row" },
                    btn(
                      "Ajukan Pindah Mesin",
                      async () => {
                        const ok = await cmd(
                          "requestMachineTransfer",
                          {
                            jobId: j.id,
                            toMachineId: m.transferMachineId,
                            reason: m.transferReason,
                            operatorId: j.operatorId,
                            leaderName,
                          },
                          `Pengajuan pindah mesin dikirim ke Kepala Leader (${leaderName}).`,
                        );
                        if (ok) {
                          setModal({
                            ...m,
                            transferMachineId: "",
                            transferReason: "",
                          });
                        }
                      },
                      "",
                      {
                        disabled:
                          busy ||
                          !m.transferMachineId ||
                          !String(m.transferReason || "").trim(),
                      },
                    ),
                  ),
                ),
          lastDecidedReq &&
            !pendingReq &&
            h(
              "div",
              {
                style: {
                  marginTop: 10,
                  padding: "8px 10px",
                  borderRadius: 8,
                  fontSize: 11.5,
                  background:
                    lastDecidedReq.status === "approved" ? "#ecfdf3" : "#fef3f2",
                  color:
                    lastDecidedReq.status === "approved" ? "#067647" : "#b42318",
                  border:
                    lastDecidedReq.status === "approved"
                      ? "1px solid #abefc6"
                      : "1px solid #fecdca",
                },
              },
              lastDecidedReq.status === "approved"
                ? `✓ Terakhir disetujui oleh ${lastDecidedReq.decidedBy}: pindah ke ${machine(lastDecidedReq.toMachineId)?.name || "mesin baru"}.`
                : `✕ Pengajuan pindah ke ${machine(lastDecidedReq.toMachineId)?.name || "mesin"} ditolak oleh ${lastDecidedReq.decidedBy}${lastDecidedReq.decisionNote ? " (" + lastDecidedReq.decisionNote + ")" : ""}.`,
            ),
        ),
      );
      if (j.status !== "done" && j.status !== "cancelled") {
        saveText = "Simpan Hasil Cetak";
        save = async () => {
          const ok = await cmd(
            "recordPrintResult",
            {
              jobId: j.id,
              printedQty: Number(rawPrinted),
              excessType: isExcess ? excessType : "",
              excessNote: isExcess ? excessNote : "",
              operatorId: j.operatorId,
            },
            isExcess
              ? `Hasil cetak ${fmt(printedNum)} ${unitLabel} tersimpan (${excessType === "reject" ? "Reject" : "Kelebihan"} +${fmt(excessDiff)}).`
              : `Hasil cetak ${fmt(printedNum)} ${unitLabel} tersimpan.`,
          );
          if (ok && allOrderJobs.length <= 1) setModal(null);
          return ok;
        };
      }
    }
    if (m.type === "transferApprovals") {
      const reqs = s.machineTransferRequests || [];
      const pending = reqs.filter((r) => r.status === "pending");
      const history = reqs
        .filter((r) => r.status !== "pending")
        .slice(-10)
        .reverse();
      title = "Approval Pindah Mesin";
      body = h(
        React.Fragment,
        null,
        !pending.length
          ? h(
              "div",
              {
                style: {
                  padding: "20px 14px",
                  textAlign: "center",
                  color: "#667085",
                  background: "#f9fafb",
                  borderRadius: 10,
                  border: "1px dashed #d0d5dd",
                  fontSize: 13,
                },
              },
              "Tidak ada pengajuan pindah mesin yang menunggu persetujuan Kepala Leader.",
            )
          : h(
              "div",
              { style: { display: "grid", gap: 10 } },
              pending.map((req) => {
                const jobObj = s.jobs.find((x) => x.id === req.jobId);
                const ordObj = order(req.orderId) || {};
                const lnObj = jobObj ? line(jobObj) || {} : {};
                const fromM = machine(req.fromMachineId);
                const toM = machine(req.toMachineId);
                const reqOp = operator(req.requestedByOperatorId);
                const noteKey = "note_" + req.id;
                return h(
                  "div",
                  {
                    key: req.id,
                    style: {
                      padding: "12px 14px",
                      borderRadius: 10,
                      background: "#fffbeb",
                      border: "1px solid #f59e0b",
                      display: "grid",
                      gap: 8,
                    },
                  },
                  h(
                    "div",
                    { className: "row between", style: { alignItems: "center" } },
                    h("strong", { style: { fontSize: 13 } }, ordObj.number || "SPK"),
                    badge("Menunggu Approval", "unknown"),
                  ),
                  h(
                    "div",
                    { style: { fontSize: 12.5, color: "#101828", fontWeight: 500 } },
                    lnObj.name || "—",
                  ),
                  h(
                    "div",
                    { style: { fontSize: 12, color: "#344054" } },
                    `Mesin: ${fromM?.name || "Belum ada"} → `,
                    h("strong", null, toM?.name || "—"),
                  ),
                  h(
                    "div",
                    { style: { fontSize: 12, color: "#475467" } },
                    `Operator: ${reqOp?.name || "—"} · Leader: ${req.leaderName || "Kepala Leader"}`,
                  ),
                  h(
                    "div",
                    { style: { fontSize: 12, color: "#92400e" } },
                    `Alasan: ${req.reason}`,
                  ),
                  input(
                    m[noteKey] || "",
                    (v) => setM(noteKey, v),
                    "text",
                    { placeholder: "Catatan Kepala Leader (opsional)…" },
                  ),
                  h(
                    "div",
                    { className: "row", style: { gap: 8 } },
                    btn(
                      "Setujui Pindah Mesin",
                      () =>
                        cmd(
                          "decideMachineTransfer",
                          {
                            requestId: req.id,
                            decision: "approved",
                            decidedBy: req.leaderName || "Kepala Leader",
                            decisionNote: m[noteKey] || "",
                          },
                          `${ordObj.number || "SPK"} dipindahkan ke ${toM?.name || "mesin baru"}.`,
                        ),
                      "primary",
                      { disabled: busy, style: { fontSize: 12, padding: "6px 12px" } },
                    ),
                    btn(
                      "Tolak",
                      () =>
                        cmd(
                          "decideMachineTransfer",
                          {
                            requestId: req.id,
                            decision: "rejected",
                            decidedBy: req.leaderName || "Kepala Leader",
                            decisionNote: m[noteKey] || "",
                          },
                          "Pengajuan pindah mesin ditolak.",
                        ),
                      "danger",
                      { disabled: busy, style: { fontSize: 12, padding: "6px 12px" } },
                    ),
                  ),
                );
              }),
            ),
        history.length > 0 &&
          h(
            "div",
            { style: { marginTop: 16 } },
            h(
              "div",
              { className: "ho-section-label" },
              "Riwayat Approval Terakhir",
            ),
            h(
              "div",
              { style: { display: "grid", gap: 6 } },
              history.map((req) => {
                const ordObj = order(req.orderId) || {};
                const fromM = machine(req.fromMachineId);
                const toM = machine(req.toMachineId);
                return h(
                  "div",
                  {
                    key: req.id,
                    style: {
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "#f9fafb",
                      border: "1px solid #eaecf0",
                      fontSize: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    },
                  },
                  h(
                    "div",
                    null,
                    h("strong", null, ordObj.number || "SPK"),
                    ` · ${fromM?.name || "—"} → ${toM?.name || "—"}`,
                  ),
                  badge(
                    req.status === "approved"
                      ? "Disetujui"
                      : req.status === "rejected"
                        ? "Ditolak"
                        : "Dibatalkan",
                    req.status === "approved"
                      ? "done"
                      : req.status === "rejected"
                        ? "short"
                        : "unknown",
                  ),
                );
              }),
            ),
          ),
      );
    }
    const scheduleDrawerMeta = {
      operatorSpk: {
        icon: "checkCircle",
        tone: "is-info",
        sub: "Input hasil cetak, catatan kelebihan/reject, dan pengajuan pindah mesin.",
      },
      transferApprovals: {
        icon: "refresh",
        tone: "",
        sub: "Persetujuan Kepala Leader untuk perpindahan mesin dari operator.",
      },
      breakdown: {
        icon: "alertTriangle",
        tone: "is-danger",
        sub: "Tandai mesin gangguan & pindahkan antrean ke mesin pengganti.",
      },
      urgent: {
        icon: "alertCircle",
        tone: "",
        sub: "Sisipkan SPK prioritas di antrean teratas atau jeda cetak berjalan.",
      },
      job: {
        icon: "package",
        tone: "is-info",
        sub: "Ringkasan jadwal, status bahan, dan aksi cepat pekerjaan SPK.",
      },
      schedule: {
        icon: "edit",
        tone: "is-info",
        sub: "Atur mesin, operator, dan jam mulai pekerjaan di timeline.",
      },
      progress: {
        icon: "checkCircle",
        tone: "",
        sub: "Catat hasil cetak selesai, reject, atau revisi progres.",
      },
      split: {
        icon: "refresh",
        tone: "is-info",
        sub: "Bagi kuantitas pekerjaan ke beberapa bagian cetak.",
      },
      step: {
        icon: "plus",
        tone: "is-info",
        sub: "Tambah atau atur tahap lanjutan produksi.",
      },
      cancelJob: {
        icon: "alertTriangle",
        tone: "is-danger",
        sub: "Batalkan jadwal pekerjaan dan lepaskan alokasi mesin.",
      },
    };
    const isScheduleDrawer =
      page === "schedule" || Boolean(scheduleDrawerMeta[m.type]);

    if (isScheduleDrawer) {
      const meta = scheduleDrawerMeta[m.type] || {
        icon: "edit",
        tone: "is-info",
        sub: "Production Schedule Timeline",
      };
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
            className: "drawer drawer-md",
            role: "dialog",
            "aria-modal": true,
            "aria-label": title,
          },
          h(
            "header",
            { className: "drawer-head" },
            h(
              "div",
              { className: "drawer-head-main" },
              h(
                "span",
                { className: `drawer-icon-badge${meta.tone ? " " + meta.tone : ""}` },
                svgIcon(meta.icon, 17),
              ),
              h(
                "div",
                null,
                h("h2", { className: "drawer-title" }, title),
                meta.sub && h("p", { className: "drawer-sub" }, meta.sub),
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
          h("div", { className: "drawer-body" }, body),
          h(
            "footer",
            { className: "drawer-foot" },
            btn("Tutup", () => setModal(null)),
            save &&
              h(window.SPKSaveButton, {
                label: saveText,
                doneLabel: "Tersimpan!",
                disabled: busy,
                onSave: save,
              }),
          ),
        ),
      );
    }

    return h(
      "div",
      {
        className: "overlay",
        onMouseDown: (e) => {
          if (e.target === e.currentTarget) setModal(null);
        },
      },
      h(
        "section",
        {
          className: "modal",
          role: "dialog",
          "aria-modal": true,
          "aria-label": title,
        },
        h(
          "div",
          { className: "panel-head row between" },
          h("h2", null, title),
          btn("Tutup", () => setModal(null)),
        ),
        h("div", { className: "body" }, body),
        h(
          "footer",
          null,
          btn("Tutup", () => setModal(null)),
          save &&
            h(window.SPKSaveButton, {
              label: saveText,
              doneLabel: "Tersimpan!",
              disabled: busy,
              onSave: save,
            }),
        ),
      ),
    );
  }
  return renderModal();
};
