/* QC Inspection page — Wellen SPK local */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.qc = (ctx) => h(QCInspectionPage, { ctx });

function QCInspectionPage({ ctx }) {
  const { s, query, setQuery, open, cmd, product, setPrint, busy, toast } = ctx;
  const [openIds, setOpenIds] = useState(() => (open ? [open] : []));
  const [tab, setTab] = useState("all");
  const [filterDate, setFilterDate] = useState("");
  const [qrInput, setQrInput] = useState("");
  const [photoModal, setPhotoModal] = useState(null);
  const [qrModal, setQrModal] = useState(null);
  const [highlightJobIds, setHighlightJobIds] = useState([]);
  const [currentRole, setCurrentRole] = useState(() => {
    try {
      return (
        window.parent?.WtrackProduction?.getViewRole?.() ||
        localStorage.getItem("wtrack_local_view_role") ||
        "super_admin"
      );
    } catch {
      return "super_admin";
    }
  });
  const [inspectorName, setInspectorName] = useState(() => {
    try {
      return localStorage.getItem("wellen.spk.qc.inspector.v1") || "Rina Kusuma (QC)";
    } catch {
      return "Rina Kusuma (QC)";
    }
  });
  const handledHashRef = useRef("");
  const canManageQc = currentRole === "qc" || currentRole === "super_admin";

  const updateInspectorName = (val) => {
    setInspectorName(val);
    try {
      if (val) localStorage.setItem("wellen.spk.qc.inspector.v1", val);
    } catch {}
  };

  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== location.origin) return;
      if (e.data?.type === "production:roleChanged" && e.data.roleId) {
        setCurrentRole(e.data.roleId);
      }
    };
    const onStorage = (e) => {
      if (e.key === "wtrack_local_view_role") {
        setCurrentRole(e.newValue || "super_admin");
      }
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!photoModal && !qrModal) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setPhotoModal(null);
        setQrModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photoModal, qrModal]);

  const isOpen = (id) => openIds.includes(id);
  const toggleOpen = (id) =>
    setOpenIds((prev) => (prev.includes(id) ? [] : [id]));

  const ID_MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
  ];
  const MONTH_MAP = {
    jan: 0, januari: 0, january: 0,
    feb: 1, februari: 1, february: 1,
    mar: 2, maret: 2, march: 2,
    apr: 3, april: 3,
    mei: 4, may: 4,
    jun: 5, juni: 5, june: 5,
    jul: 6, juli: 6, july: 6,
    agu: 7, agt: 7, agustus: 7, aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    okt: 9, oktober: 9, oct: 9, october: 9,
    nov: 10, nop: 10, november: 10,
    des: 11, desember: 11, dec: 11, december: 11,
  };
  function fmtDateId(raw, { showTime = false } = {}) {
    const strVal = String(raw || "").trim();
    if (!strVal) return { text: "—", sub: "", raw: "" };
    const pad2 = (n) => String(n).padStart(2, "0");
    const iso = strVal.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}:\d{2}))?/);
    if (iso) {
      if (strVal.includes("T") && (strVal.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(strVal))) {
        const d = new Date(strVal);
        if (!Number.isNaN(d.getTime())) {
          const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Jakarta",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).formatToParts(d);
          const get = (t) => parts.find((p) => p.type === t)?.value || "";
          const mIdx = Number(get("month")) - 1;
          return {
            text: `${get("day")} ${ID_MONTHS[mIdx] || get("month")} ${get("year")}`,
            sub: showTime ? `${get("hour")}:${get("minute")}` : "",
            raw: strVal,
          };
        }
      }
      const mIdx = Number(iso[2]) - 1;
      return {
        text: `${iso[3]} ${ID_MONTHS[mIdx] || iso[2]} ${iso[1]}`,
        sub: showTime && iso[4] ? iso[4] : "",
        raw: strVal,
      };
    }
    const txt = strVal.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{2,4})(?:\s+(\d{1,2}:\d{2}))?/);
    if (txt) {
      const mIdx = MONTH_MAP[txt[2].toLowerCase()];
      if (mIdx !== undefined) {
        const yr = txt[3].length === 2 ? "20" + txt[3] : txt[3];
        return {
          text: `${pad2(txt[1])} ${ID_MONTHS[mIdx]} ${yr}`,
          sub: showTime && txt[4] ? txt[4] : "",
          raw: strVal,
        };
      }
    }
    return { text: strVal, sub: "", raw: strVal };
  }
  function renderDateCell(raw, opts) {
    const f = fmtDateId(raw, opts);
    return h(
      "td",
      { style: { whiteSpace: "nowrap" }, title: f.raw || undefined },
      h("div", null, f.text),
      f.sub ? h("div", { className: "muted", style: { fontSize: "11px" } }, f.sub) : null,
    );
  }
  function formatItemDesc(rawName) {
    const parts = String(rawName || "")
      .split(/\s*[_-]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (!parts.length) return [h("div", { key: 0, style: { fontWeight: 500, color: "#101828" } }, "—")];
    return parts.map((part, idx) =>
      h(
        "div",
        {
          key: idx,
          style:
            idx === 0
              ? { fontWeight: 600, color: "#101828", lineHeight: 1.35 }
              : { fontWeight: 400, color: "#344054", fontSize: "0.92em", lineHeight: 1.35 },
        },
        part,
      ),
    );
  }
  function compressPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Gagal membaca file foto."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("File bukan gambar valid."));
        img.onload = () => {
          const maxDim = 1280;
          let w = img.width;
          let hgt = img.height;
          if (w > maxDim || hgt > maxDim) {
            if (w >= hgt) {
              hgt = Math.round((hgt * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / hgt);
              hgt = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = hgt;
          const c2d = canvas.getContext("2d");
          c2d.drawImage(img, 0, 0, w, hgt);
          const webp = canvas.toDataURL("image/webp", 0.78);
          resolve(
            webp && webp.startsWith("data:image/webp")
              ? webp
              : canvas.toDataURL("image/jpeg", 0.78),
          );
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const jobsFor = (o) =>
    s.jobs.filter((j) => j.orderId === o.id && j.status !== "cancelled");

  const qcStateFor = (o) => {
    const jobs = jobsFor(o);
    if (!jobs.length) return "pending";
    if (jobs.every((j) => j.qc?.status === "passed" || (j.qc?.scannedAt && j.qc?.photoDataUrl))) {
      return "passed";
    }
    if (jobs.some((j) => j.qc?.status === "returned")) return "returned";
    if (jobs.some((j) => j.qc?.scannedAt)) return "scanned";
    return "pending";
  };

  const qcProgress = (o) => {
    const jobs = jobsFor(o);
    if (!jobs.length) return 0;
    let score = 0;
    for (const j of jobs) {
      if (j.qc?.scannedAt) score += 0.5;
      if (j.qc?.photoDataUrl || j.qc?.status === "passed") score += 0.5;
    }
    return Math.round((score / jobs.length) * 100);
  };

  const allQcOrders = s.orders.filter((o) => jobsFor(o).length > 0);
  const allQcJobs = allQcOrders.flatMap((o) => jobsFor(o));
  const waitingScanCount = allQcJobs.filter((j) => !j.qc?.scannedAt).length;
  const waitingPhotoCount = allQcJobs.filter((j) => j.qc?.scannedAt && !j.qc?.photoDataUrl).length;
  const passedCount = allQcOrders.filter((o) => qcStateFor(o) === "passed").length;

  const counts = {
    all: allQcOrders.length,
    pending: allQcOrders.filter((o) => qcStateFor(o) !== "passed").length,
    passed: passedCount,
  };

  const orders = allQcOrders.filter((o) => {
    const st = qcStateFor(o);
    if (tab === "pending" && st === "passed") return false;
    if (tab === "passed" && st !== "passed") return false;
    if (
      query &&
      ![o.number, o.invoice, o.fileName, o.customer, o.designer, o.createdBy, ...o.lines.map((l) => l.name)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase())
    ) {
      return false;
    }
    if (filterDate && o.date !== filterDate && o.at?.slice(0, 10) !== filterDate) {
      return false;
    }
    return true;
  });

  const lineDivision = (l, job) => {
    const m = job ? s.machines.find((x) => x.id === job.machineId) : null;
    const raw = [m?.category, m?.division, m?.name, l?.machineRaw]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (/\b(a3|digital|konica|fuji|xerox|ricoh|indigo|docu|offset|laser|print\s*a3)\b/.test(raw)) {
      return "A3";
    }
    if (/\b(outdoor|allwin|flora|taimes|flexi|baliho|spanduk|solvent|ecosolvent)\b/.test(raw)) {
      return "Outdoor";
    }
    if (/\b(indoor|sublime|sublim|swissq|uv|flatbed|latex|epson|roland|mimaki|mutoh|stiker|sticker|dtf)\b/.test(raw)) {
      return "Indoor";
    }
    return (l?.machineRaw || "").toUpperCase();
  };

  const applyQrPayload = async (rawInput) => {
    const raw = String(rawInput || "").trim();
    if (!raw) return false;
    let spkParam = "";
    let jobParam = "";
    let divParam = "";
    let lineNoParam = 0;

    // 1. Parse URL / hash format: #qc?spk=<id>&job=<jobId>&div=<divName>
    const qIdx = raw.indexOf("?");
    if (qIdx >= 0) {
      const params = new URLSearchParams(raw.slice(qIdx + 1));
      spkParam = params.get("spk") || "";
      jobParam = params.get("job") || "";
      divParam = params.get("div") || "";
      lineNoParam = Number(params.get("line") || 0);
    } else if (/#spk=([^&\s]+)/i.test(raw)) {
      spkParam = raw.match(/#spk=([^&\s]+)/i)[1];
    } else if (raw.includes("|")) {
      // Shortcut format: SPK-1126-03371|INDOOR or SPK-1126-03371|1
      const [p1, p2] = raw.split("|").map((x) => x.trim());
      spkParam = p1 || "";
      if (/^\d+$/.test(p2 || "")) lineNoParam = Number(p2);
      else divParam = p2 || "";
    } else {
      spkParam = raw;
    }

    let foundOrder = null;
    if (jobParam) {
      const targetJob = s.jobs.find((j) => j.id === jobParam);
      if (targetJob) {
        foundOrder = allQcOrders.find((o) => o.id === targetJob.orderId) || null;
      }
    }
    if (!foundOrder && spkParam) {
      foundOrder =
        allQcOrders.find(
          (o) =>
            o.id === spkParam ||
            o.number.toLowerCase() === spkParam.toLowerCase() ||
            o.number.toLowerCase().includes(spkParam.toLowerCase()),
        ) || null;
    }

    if (!foundOrder) {
      toast(`QR "${raw}" tidak ditemukan di daftar QC.`, true);
      return false;
    }

    setTab("all");
    setQuery("");
    setOpenIds([foundOrder.id]);

    const orderJobs = jobsFor(foundOrder);
    let targetJobs = [];
    if (jobParam) {
      targetJobs = orderJobs.filter((j) => j.id === jobParam);
    } else if (lineNoParam > 0 && foundOrder.lines[lineNoParam - 1]) {
      const targetLine = foundOrder.lines[lineNoParam - 1];
      targetJobs = orderJobs.filter((j) => j.lineId === targetLine.id);
    } else if (divParam) {
      const want = divParam.trim().toLowerCase();
      targetJobs = orderJobs.filter((j) => {
        const l = foundOrder.lines.find((x) => x.id === j.lineId);
        const d = lineDivision(l, j).toLowerCase();
        const mRaw = String(l?.machineRaw || "").toLowerCase();
        return d === want || mRaw === want || mRaw.includes(want);
      });
    }

    if (targetJobs.length) {
      setHighlightJobIds(targetJobs.map((j) => j.id));
      if (canManageQc) {
        for (const tj of targetJobs) {
          const tjPassed =
            tj.qc?.status === "passed" ||
            Boolean(tj.qc?.scannedAt && tj.qc?.photoDataUrl);
          if (!tj.qc?.scannedAt && !tjPassed) {
            const l = foundOrder.lines.find((x) => x.id === tj.lineId);
            await cmd(
              "qcUpdate",
              {
                jobId: tj.id,
                scan: true,
                scannedDiv: (
                  divParam ||
                  l?.machineRaw ||
                  lineDivision(l, tj) ||
                  "PRODUKSI"
                ).toUpperCase(),
                status: tj.qc?.photoDataUrl ? "passed" : "scanned",
                inspectorName,
                actorRole: currentRole,
              },
              `QR tercatat: ${foundOrder.number} · ${l?.name || "Item"} (${(divParam || l?.machineRaw || "").toUpperCase()}) masuk sistem QC.`,
            );
          }
        }
      }
      if (targetJobs.every((tj) => tj.qc?.scannedAt)) {
        toast(`QR terbaca: ${foundOrder.number} (${targetJobs.length} item disorot untuk foto QC).`);
      }
    } else {
      setHighlightJobIds([]);
      toast(`QR terbaca: ${foundOrder.number} dibuka untuk QC.`);
    }
    return true;
  };

  useEffect(() => {
    const hash = location.hash || "";
    if (!hash.startsWith("#qc?")) return;
    if (handledHashRef.current === hash) return;
    handledHashRef.current = hash;
    applyQrPayload(hash);
  }, [s.orders.length]);

  const handleQrSubmit = async (e) => {
    e.preventDefault();
    const ok = await applyQrPayload(qrInput);
    if (ok) setQrInput("");
  };

  const handlePhotoUpload = async (j, l, file) => {
    if (!file) return;
    if (!canManageQc) {
      toast("Hanya Petugas QC atau Super Admin yang dapat mengunggah atau mengganti foto QC.", true);
      return;
    }
    try {
      const dataUrl = await compressPhoto(file);
      let photoRef = dataUrl;
      const spkToken =
        document.querySelector('meta[name="spk-token"]')?.content || "";
      if (spkToken) {
        const up = await fetch("/spk-local/api/qc-photos", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-SPK-Token": spkToken,
          },
          body: JSON.stringify({ jobId: j.id, dataUrl }),
        });
        const upJson = await up.json().catch(() => ({}));
        if (up.ok && upJson.url) photoRef = upJson.url;
      }
      await cmd(
        "qcUpdate",
        {
          jobId: j.id,
          scan: true,
          scannedDiv: l.machineRaw || "Produksi",
          photoDataUrl: photoRef,
          status: "passed",
          inspectorName,
          actorRole: currentRole,
        },
        `Foto QC untuk "${l.name}" tersimpan oleh ${inspectorName}.`,
      );
    } catch (err) {
      toast(err.message || "Gagal mengunggah foto QC.", true);
    }
  };

  const kpiCard = (bg, fg, iconName, label, value) =>
    h(
      "div",
      { className: "wp-kpi-card" },
      h(
        "div",
        { className: "wp-kpi-top" },
        h(
          "span",
          {
            className: "wp-kpi-icon",
            style: { background: bg, color: fg },
          },
          svgIcon(iconName, 16, true),
        ),
        h("span", { className: "wp-kpi-label" }, label),
      ),
      h("div", { className: "wp-kpi-value" }, value),
    );

  function makeSampleQcThumb(o, l) {
    const titleText = (l?.name || o?.number || "Hasil Cetak").slice(0, 24);
    const subText = [l?.machineRaw || "Produksi", l?.size || ""].filter(Boolean).join(" · ").slice(0, 28);
    const esc = (v) =>
      String(v || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F8FAFC"/><rect x="8" y="8" width="224" height="164" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" stroke-dasharray="5 4"/><rect x="24" y="24" width="192" height="74" rx="8" fill="#EFF6FF"/><circle cx="72" cy="54" r="14" fill="#93C5FD"/><path d="M36 92 L84 54 L126 84 L158 62 L204 92 Z" fill="#60A5FA" opacity="0.65"/><text x="120" y="120" text-anchor="middle" fill="#101828" font-family="Inter,system-ui,sans-serif" font-size="12" font-weight="700">${esc(titleText)}</text><text x="120" y="138" text-anchor="middle" fill="#667085" font-family="Inter,system-ui,sans-serif" font-size="10">${esc(subText)}</text><text x="120" y="158" text-anchor="middle" fill="#CC6100" font-family="Inter,system-ui,sans-serif" font-size="9.5" font-weight="700">SAMPEL FOTO QC</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function detail(o) {
    return h(
      "tr",
      { key: o.id + "qc-detail", className: "plan-detail-row" },
      h(
        "td",
        { colSpan: 9 },
        h(
          "div",
          { className: "plan-detail" },
          h(
            "div",
            { className: "row between" },
            h("strong", null, "QC Item SPK · " + o.number),
            h(
              "span",
              { className: "muted", style: { fontSize: 12 } },
              "Scan QR divisi → Upload foto QC sesuai baris item",
            ),
          ),
          h(
            "div",
            { className: "qc-detail-table" },
            table(
            ["Item Desc", "Mesin", "Qty", "Foto QC", "Status & Aksi QC"],
            o.lines.flatMap((l) => {
              const p = product(l.productId);
              return s.jobs
                .filter((j) => j.lineId === l.id && j.status !== "cancelled")
                .map((j) => {
                  const qc = j.qc || {};
                  const isScanned = Boolean(qc.scannedAt);
                  const hasPhoto = Boolean(qc.photoDataUrl);
                  const isPassed =
                    qc.status === "passed" || Boolean(isScanned && hasPhoto);
                  const passedTs =
                    qc.passedAt || qc.photoAt || qc.updatedAt || qc.scannedAt || "";
                  const passedBy = qc.inspectorName || "Petugas QC";
                  const divLabel = (l.machineRaw || "Produksi");
                  const divGroup = lineDivision(l, j) || divLabel;
                  const itemQrUrl = `${location.origin}/spk-local/#qc?spk=${encodeURIComponent(o.id)}&job=${encodeURIComponent(j.id)}&div=${encodeURIComponent(divGroup)}`;
                  const isHighlighted = highlightJobIds.includes(j.id);
                  const thumbSrc = hasPhoto ? qc.photoDataUrl : makeSampleQcThumb(o, l);
                  const photoTs = qc.photoAt || qc.updatedAt || "";
                  return h(
                    "tr",
                    {
                      key: j.id,
                      style: isHighlighted
                        ? { background: "#ecfdf3", outline: "1.5px solid #16a34a" }
                        : undefined,
                    },
                    h(
                      "td",
                      { style: { minWidth: 240, textAlign: "left" } },
                      h("div", { style: { fontSize: 12.5, lineHeight: 1.35 } }, ...formatItemDesc(l.name)),
                      (l.size || l.finishing) &&
                        h(
                          "div",
                          { className: "qc-sub-ts", style: { marginTop: 2, whiteSpace: "normal" } },
                          [l.size, l.finishing].filter(Boolean).join(" · "),
                        ),
                    ),
                    h(
                      "td",
                      { style: { width: 100, whiteSpace: "nowrap" } },
                      h(
                        "span",
                        { style: { fontSize: 12.5, fontWeight: 600, color: "#344054" } },
                        l.machineRaw || "—",
                      ),
                    ),
                    h(
                      "td",
                      { style: { width: 85, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" } },
                      h(
                        "span",
                        { style: { fontSize: 12.5, fontWeight: 600, color: "#101828" } },
                        fmt(j.qty),
                        l.unit || p?.unit ? " " + (l.unit || p.unit) : "",
                      ),
                    ),
                    h(
                      "td",
                      { style: { width: 185 } },
                      h(
                        "div",
                        { className: "qc-photo-cell" },
                        h(
                          "button",
                          {
                            type: "button",
                            className: "qc-photo-thumb",
                            onClick: () =>
                              setPhotoModal({
                                title: l.name || o.number,
                                subtitle: `${o.number} · ${l.machineRaw || "Produksi"}${hasPhoto && photoTs ? " · " + time(photoTs) : hasPhoto ? "" : " · Sampel"}`,
                                src: thumbSrc,
                              }),
                            title: hasPhoto ? "Klik untuk memperbesar foto QC" : "Sampel preview foto QC",
                          },
                          h("img", {
                            src: thumbSrc,
                            alt: "Foto QC " + l.name,
                          }),
                        ),
                        h(
                          "div",
                          { className: "qc-photo-meta" },
                          canManageQc
                            ? isScanned || isPassed
                              ? h(
                                  "label",
                                  { className: "qc-upload-link" },
                                  hasPhoto ? "Ganti Foto" : "Upload Foto",
                                  h("input", {
                                    type: "file",
                                    accept: "image/*",
                                    capture: "environment",
                                    style: { display: "none" },
                                    disabled: busy,
                                    onChange: (e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = "";
                                      if (f) handlePhotoUpload(j, l, f);
                                    },
                                  }),
                                )
                              : h("span", { className: "qc-sub-ts" }, "Scan QR dulu")
                            : h(
                                "span",
                                { className: "qc-sub-ts" },
                                hasPhoto ? "Foto Terkunci" : "Belum ada foto",
                              ),
                          hasPhoto && photoTs
                            ? h("span", { className: "qc-sub-ts" }, time(photoTs))
                            : !hasPhoto &&
                              canManageQc &&
                              h("span", { className: "qc-sub-ts" }, "Belum ada foto"),
                        ),
                      ),
                    ),
                    h(
                      "td",
                      { style: { width: 215 } },
                      isPassed
                        ? h(
                            "div",
                            { className: "qc-status-cell" },
                            h(
                              "div",
                              { className: "qc-status-top" },
                              h(
                                "span",
                                {
                                  className: "qc-div-btn is-scanned",
                                  style: { cursor: "default" },
                                  title: "Sudah Lolos QC dan terkunci",
                                },
                                `✓ Lolos QC · ${divLabel}`,
                              ),
                              h(
                                "button",
                                {
                                  type: "button",
                                  className: "qc-qr-link",
                                  onClick: () =>
                                    setQrModal({
                                      title: `${o.number} · ${divLabel}`,
                                      subtitle: l.name,
                                      value: itemQrUrl,
                                    }),
                                },
                                "Lihat QR",
                              ),
                            ),
                            h(
                              "span",
                              {
                                style: {
                                  fontSize: 12,
                                  fontWeight: 600,
                                  color: "#101828",
                                  lineHeight: 1.3,
                                },
                              },
                              passedBy,
                            ),
                            passedTs &&
                              h("span", { className: "qc-sub-ts" }, time(passedTs)),
                          )
                        : h(
                            "div",
                            { className: "qc-status-cell" },
                            h(
                              "div",
                              { className: "qc-status-top" },
                              h(
                                "button",
                                {
                                  type: "button",
                                  className:
                                    "qc-div-btn" + (isScanned ? " is-scanned" : ""),
                                  disabled: busy || !canManageQc,
                                  onClick: () =>
                                    canManageQc &&
                                    cmd(
                                      "qcUpdate",
                                      {
                                        jobId: j.id,
                                        scan: true,
                                        scannedDiv: divLabel,
                                        status: hasPhoto ? "passed" : "scanned",
                                        inspectorName,
                                        actorRole: currentRole,
                                      },
                                      `Scan QR divisi ${divLabel} tercatat di sistem QC.`,
                                    ),
                                  title: !canManageQc
                                    ? "Hanya Petugas QC atau Super Admin"
                                    : isScanned
                                      ? "Sudah di-scan masuk sistem"
                                      : `Klik untuk catat scan QR divisi ${divLabel}`,
                                },
                                isScanned ? `✓ ${divLabel}` : divLabel,
                              ),
                              h(
                                "button",
                                {
                                  type: "button",
                                  className: "qc-qr-link",
                                  onClick: () =>
                                    setQrModal({
                                      title: `${o.number} · ${divLabel}`,
                                      subtitle: l.name,
                                      value: itemQrUrl,
                                    }),
                                },
                                "Lihat QR",
                              ),
                            ),
                            isScanned &&
                              h(
                                "span",
                                { className: "qc-sub-ts" },
                                `Scan · ${time(qc.scannedAt)}`,
                              ),
                            isScanned &&
                              canManageQc &&
                              h(
                                "div",
                                { className: "qc-actions-row" },
                                h(
                                  "button",
                                  {
                                    type: "button",
                                    disabled: busy,
                                    className: "qc-act-btn",
                                    onClick: () =>
                                      cmd(
                                        "qcUpdate",
                                        {
                                          jobId: j.id,
                                          status: "passed",
                                          inspectorName,
                                          actorRole: currentRole,
                                        },
                                        `Item ${l.name} ditandai Lolos QC oleh ${inspectorName}.`,
                                      ),
                                  },
                                  "Lolos QC",
                                ),
                                h(
                                  "button",
                                  {
                                    type: "button",
                                    disabled: busy,
                                    className:
                                      "qc-act-btn" +
                                      (qc.status === "returned" ? " is-return" : ""),
                                    onClick: () =>
                                      cmd(
                                        "qcUpdate",
                                        {
                                          jobId: j.id,
                                          status: "returned",
                                          inspectorName,
                                          actorRole: currentRole,
                                        },
                                        `Item ${l.name} ditandai Retur QC oleh ${inspectorName}.`,
                                      ),
                                  },
                                  "Retur",
                                ),
                              ),
                          ),
                    ),
                  );
                });
            }),
          ),
          ),
        ),
      ),
    );
  }

  return h(
    React.Fragment,
    null,
    h(
      "div",
      { className: "wp-kpi-grid" },
      kpiCard("#EFF8FF", "#175CD3", "box", "Total SPK QC", allQcOrders.length),
      kpiCard("#FFFAEB", "#B54708", "alertTriangle", "Menunggu Scan QR", waitingScanCount),
      kpiCard("#F4F3FF", "#5925DC", "activity", "Menunggu Foto QC", waitingPhotoCount),
      kpiCard("#ECFDF3", "#027A48", "checkCircle", "Lolos QC", passedCount),
    ),
    h(
      "section",
      { className: "plan-table panel" },
      h(
        "div",
        { className: "plan-tabs" },
        [
          ["all", "Semua"],
          ["pending", "Menunggu QC"],
          ["passed", "Lolos QC"],
        ].map(([key, label]) =>
          btn(
            h(
              React.Fragment,
              null,
              label,
              h("span", { className: "tab-count" }, counts[key]),
            ),
            () => setTab(key),
            tab === key ? "active" : "",
          ),
        ),
      ),
      h(
        "div",
        { className: "plan-toolbar row between" },
        h(
          "div",
          { className: "row" },
          h(
            "form",
            { onSubmit: handleQrSubmit, style: { display: "inline-flex", gap: 6, alignItems: "center" } },
            h("input", {
              type: "text",
              value: qrInput,
              placeholder: "Scan QR / ketik No. SPK lalu Enter…",
              style: { minWidth: 230, borderColor: "#cc6100" },
              onChange: (e) => setQrInput(e.target.value),
            }),
            btn("Buka QR", handleQrSubmit, "primary"),
          ),
          input(query, setQuery, "search", {
            placeholder: "Cari SPK / customer…",
          }),
          input(filterDate, setFilterDate, "date", {
            "aria-label": "Tanggal SPK",
          }),
        ),
        h(
          "div",
          { className: "row", style: { gap: 8, alignItems: "center" } },
          canManageQc
            ? h(
                "label",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    color: "#344054",
                    fontWeight: 600,
                  },
                },
                "Petugas:",
                h(
                  "select",
                  {
                    value: inspectorName,
                    onChange: (e) => updateInspectorName(e.target.value),
                    style: { minWidth: 165 },
                  },
                  [
                    "Rina Kusuma (QC)",
                    "Dimas Pratama (QC)",
                    "Siti Rahma (QC)",
                  ].map((nm) => h("option", { key: nm, value: nm }, nm)),
                ),
              )
            : badge("Mode Lihat Saja · Aksi & Ganti Foto khusus Petugas QC / Super Admin", "unknown"),
          btn("Expand All", () => setOpenIds(orders.map((o) => o.id)), "", {
            disabled: !orders.length || orders.every((o) => isOpen(o.id)),
          }),
          btn("Collapse All", () => setOpenIds([]), "", {
            disabled: !openIds.length,
          }),
        ),
      ),
      table(
        [
          "Nama PT",
          "No. SPK",
          "Deskprint",
          "Tgl Import",
          "Tanggal SPK",
          "Deadline",
          "Status QC",
          "Progres QC",
          "Aksi",
        ],
        orders.flatMap((o) => {
          const st = qcStateFor(o);
          const pctVal = qcProgress(o);
          return [
            h(
              "tr",
              { key: o.id },
              td(o.customer || "—"),
              td(
                btn(
                  (isOpen(o.id) ? "⌄  " : "›  ") + o.number,
                  () => toggleOpen(o.id),
                  "plan-number",
                ),
                h("div", { className: "muted" }, o.lines.length, " item"),
              ),
              td(o.designer || o.createdBy || "—"),
              renderDateCell(o.at),
              renderDateCell(o.date, { showTime: true }),
              renderDateCell(o.deadline),
              td(
                badge(
                  {
                    pending: "Menunggu Scan",
                    scanned: "Menunggu Foto",
                    returned: "Retur QC",
                    passed: "Lolos QC",
                  }[st],
                  st === "passed"
                    ? "done"
                    : st === "returned"
                      ? "short"
                      : st === "scanned"
                        ? "scheduled"
                        : "unknown",
                ),
              ),
              td(
                pctVal + "%",
                h(
                  "div",
                  { className: "progress" },
                  h("span", { style: { width: pctVal + "%" } }),
                ),
              ),
              td(
                h(
                  "div",
                  { className: "plan-actions" },
                  btn(
                    svgIcon("print"),
                    () => setPrint({ type: "spk", id: o.id }),
                    "icon-btn",
                    { title: "Print " + o.number, "aria-label": "Print " + o.number },
                  ),
                  btn(
                    svgIcon("chevron"),
                    () => toggleOpen(o.id),
                    "icon-btn",
                    { title: "Buka QC " + o.number, "aria-label": "Buka QC " + o.number },
                  ),
                ),
              ),
            ),
            ...(isOpen(o.id) ? [detail(o)] : []),
          ];
        }),
      ),
    ),
    photoModal &&
      h(
        "div",
        { className: "overlay", onClick: () => setPhotoModal(null) },
        h(
          "section",
          {
            className: "modal",
            style: { maxWidth: 720 },
            onClick: (e) => e.stopPropagation(),
          },
          h(
            "div",
            { className: "panel-head row between", style: { alignItems: "center", gap: 12 } },
            h(
              "div",
              { style: { minWidth: 0 } },
              h(
                "h2",
                {
                  style: {
                    fontSize: 14,
                    fontWeight: 600,
                    margin: 0,
                    color: "#101828",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  },
                },
                photoModal.title,
              ),
              photoModal.subtitle &&
                h(
                  "div",
                  { className: "muted", style: { fontSize: 11.5, marginTop: 2 } },
                  photoModal.subtitle,
                ),
            ),
            btn("Tutup", () => setPhotoModal(null)),
          ),
          h(
            "div",
            { className: "body", style: { textAlign: "center" } },
            h("img", {
              src: photoModal.src,
              alt: photoModal.title,
              style: { maxWidth: "100%", maxHeight: "72vh", borderRadius: 8 },
            }),
          ),
        ),
      ),
    qrModal &&
      h(
        "div",
        { className: "overlay", onClick: () => setQrModal(null) },
        h(
          "section",
          {
            className: "modal",
            style: { maxWidth: 380 },
            onClick: (e) => e.stopPropagation(),
          },
          h(
            "div",
            { className: "panel-head row between" },
            h("h2", null, "QR Item · " + qrModal.title),
            btn("Tutup", () => setQrModal(null)),
          ),
          h(
            "div",
            { className: "body", style: { textAlign: "center" } },
            h("div", { style: { fontWeight: 600, marginBottom: 10, fontSize: 13 } }, qrModal.subtitle),
            h("div", { style: { display: "inline-block", padding: 8, border: "1px solid #d0d5dd", borderRadius: 8, background: "#fff" } },
              h(QR, { key: qrModal.value, value: qrModal.value, size: 170 }),
            ),
            h("div", { className: "muted", style: { fontSize: 11, marginTop: 10, wordBreak: "break-all" } }, qrModal.value),
          ),
        ),
      ),
  );
}

window.SPKLocalPages.checker = (ctx) => h(CheckerPackingPage, { ctx });

function CheckerPackingPage({ ctx }) {
  const { s, query, setQuery, cmd, toast, machine, product, busy, setPrint } = ctx;
  const [tab, setTab] = useState("all");
  const [filterDate, setFilterDate] = useState("");
  const [openIds, setOpenIds] = useState([]);
  const [qrInput, setQrInput] = useState("");
  const [highlightJobIds, setHighlightJobIds] = useState([]);
  const [photoModal, setPhotoModal] = useState(null);
  const [qrModal, setQrModal] = useState(null);
  const handledHashRef = useRef("");
  const CHECKER_MASTER = [
    { id: "CHK-ADE", name: "Ade Kurniawan", shift: "Shift Malam", label: "Ade Kurniawan (Shift Malam)" },
    { id: "CHK-PANGGIH", name: "Panggih", shift: "Shift Malam", label: "Panggih (Shift Malam)" },
    { id: "CHK-EDI", name: "Edi", shift: "Shift Pagi", label: "Edi (Shift Pagi)" },
    { id: "CHK-GUNTAR", name: "Guntar", shift: "Shift Pagi", label: "Guntar (Shift Pagi)" },
  ];
  const [checkerName, setCheckerName] = useState(() => {
    try {
      const saved = localStorage.getItem("wellen.spk.checker.name.v1") || "";
      if (CHECKER_MASTER.some((c) => c.label === saved)) return saved;
      return CHECKER_MASTER[2].label;
    } catch {
      return CHECKER_MASTER[2].label;
    }
  });

  const updateCheckerName = (val) => {
    setCheckerName(val);
    try {
      if (val) localStorage.setItem("wellen.spk.checker.name.v1", val);
    } catch {}
  };

  useEffect(() => {
    if (!photoModal && !qrModal) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setPhotoModal(null);
        setQrModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photoModal, qrModal]);

  const ID_MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
  ];
  function fmtDateId(raw, { showTime = false } = {}) {
    if (!raw) return null;
    const strVal = String(raw).trim();
    const ymdOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(strVal);
    if (ymdOnly) {
      const mIdx = Number(ymdOnly[2]) - 1;
      return {
        date: `${ymdOnly[3]} ${ID_MONTHS[mIdx] || ymdOnly[2]} ${ymdOnly[1]}`,
        time: null,
      };
    }
    const d = new Date(strVal);
    if (Number.isNaN(d.getTime())) return { date: strVal, time: null };
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const get = (t) => parts.find((p) => p.type === t)?.value || "";
    const mIdx = Number(get("month")) - 1;
    const dateStr = `${get("day")} ${ID_MONTHS[mIdx] || get("month")} ${get("year")}`;
    const hasExplicitTime = /[T ]\d{2}:\d{2}/.test(strVal);
    const timeStr =
      showTime && hasExplicitTime ? `${get("hour")}:${get("minute")}` : null;
    const fullTimeStr = `${get("hour")}:${get("minute")}:${get("second")}`;
    return { date: dateStr, time: timeStr, fullTime: fullTimeStr };
  }

  function fmtOutboundTs(raw) {
    if (!raw) return "";
    const parsed = fmtDateId(raw, { showTime: true });
    if (!parsed) return "";
    return `${parsed.date} · ${parsed.fullTime || parsed.time || ""} WIB`.trim();
  }

  function renderDateCell(raw, opts) {
    const parsed = fmtDateId(raw, opts);
    if (!parsed) return td("—");
    return h(
      "td",
      { style: { whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" } },
      h("div", { style: { fontWeight: 500, color: "#101828" } }, parsed.date),
      parsed.time &&
        h("div", { className: "muted", style: { fontSize: 11 } }, parsed.time),
    );
  }

  function formatItemDesc(rawName) {
    const raw = String(rawName || "").trim();
    if (!raw) return [h("span", { style: { fontWeight: 600 } }, "—")];
    const parts = raw.split(/\s*-\s*/).filter(Boolean);
    if (parts.length <= 1) {
      return [h("span", { style: { fontWeight: 600, color: "#101828" } }, raw)];
    }
    const [head, ...rest] = parts;
    return [
      h("span", { style: { fontWeight: 600, color: "#101828" } }, head),
      h(
        "span",
        { style: { color: "#667085", fontWeight: 400 } },
        " · " + rest.join(" · "),
      ),
    ];
  }

  function lineDivision(l, j) {
    const raw = `${l?.machineRaw || ""} ${machine(j?.machineId)?.category || ""} ${machine(j?.machineId)?.name || ""}`.toLowerCase();
    if (/\b(a3|indigo|digital|konica|fuji|develop|xerox)\b/.test(raw)) return "A3";
    if (/\b(indoor|epson|mutoh|mimaki|roland|canon)\b/.test(raw)) return "Indoor";
    if (/\b(outdoor|allwin|taimes|jhf|flora|solvent)\b/.test(raw)) return "Outdoor";
    if (/\b(uv|flatbed|impala|swissq)\b/.test(raw)) return "UV";
    return l?.machineRaw || machine(j?.machineId)?.category || "Produksi";
  }

  function makeSampleQcThumb(o, l) {
    const titleText = (l?.name || o?.number || "Hasil Cetak").slice(0, 24);
    const subText = [l?.machineRaw || "Produksi", l?.size || ""].filter(Boolean).join(" · ").slice(0, 28);
    const esc = (v) =>
      String(v || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#F8FAFC"/><rect x="8" y="8" width="224" height="164" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" stroke-dasharray="5 4"/><rect x="24" y="24" width="192" height="74" rx="8" fill="#EFF6FF"/><circle cx="72" cy="54" r="14" fill="#93C5FD"/><path d="M36 92 L84 54 L126 84 L158 62 L204 92 Z" fill="#60A5FA" opacity="0.65"/><text x="120" y="120" text-anchor="middle" fill="#101828" font-family="Inter,system-ui,sans-serif" font-size="12" font-weight="700">${esc(titleText)}</text><text x="120" y="138" text-anchor="middle" fill="#667085" font-family="Inter,system-ui,sans-serif" font-size="10">${esc(subText)}</text><text x="120" y="158" text-anchor="middle" fill="#CC6100" font-family="Inter,system-ui,sans-serif" font-size="9.5" font-weight="700">SAMPEL FOTO QC</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  const jobsFor = (o) =>
    (s.jobs || []).filter((j) => j.orderId === o.id && j.status !== "cancelled");

  const isJobOutbound = (j) => Boolean(j?.checker?.outboundAt);

  const outboundStateFor = (o) => {
    const js = jobsFor(o);
    if (!js.length) return "pending";
    const done = js.filter(isJobOutbound).length;
    if (done === js.length) return "outbound";
    if (done > 0) return "partial";
    return "pending";
  };

  const outboundProgress = (o) => {
    const js = jobsFor(o);
    if (!js.length) return 0;
    const done = js.filter(isJobOutbound).length;
    return Math.round((done / js.length) * 100);
  };

  const isOpen = (id) => openIds.includes(id);
  const toggleOpen = (id) =>
    setOpenIds((prev) => (prev.includes(id) ? [] : [id]));

  const normalizeWpp = (raw) => {
    const str = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    return str.startsWith("WPP") && str.length >= 6 ? str : "";
  };

  // Index Surat Jalan from parent dashboard trips (active + pool + local sandbox) by normalized WPP key
  const sjByWpp = (() => {
    const map = {};
    try {
      const host = window.parent && window.parent !== window ? window.parent : window;
      const seenTripIds = new Set();
      const parentTrips = [];
      const pushTrips = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const t of arr) {
          if (!t) continue;
          const tid = t.id || t.sjNumber || t.noSJ;
          if (tid && seenTripIds.has(tid)) continue;
          if (tid) seenTripIds.add(tid);
          parentTrips.push(t);
        }
      };
      pushTrips(s.linkedSjs);
      pushTrips(host.allCurrentTrips);
      pushTrips(host.allPoolTrips);
      try {
        const rawLocal = host.localStorage?.getItem("wtrack_local_trips");
        if (rawLocal) pushTrips(JSON.parse(rawLocal));
      } catch {}
      for (const t of parentTrips) {
        if (!t) continue;
        const keys = new Set();
        [t.wppKey, t.invoice, t.spkNumber].forEach((v) => {
          const k = normalizeWpp(v);
          if (k) keys.add(k);
        });
        for (const d of t.destinations || []) {
          [d?.wppKey, d?.invoice, d?.spkNumber].forEach((v) => {
            const k = normalizeWpp(v);
            if (k) keys.add(k);
          });
        }
        const sjNo =
          t.sjNumber ||
          t.noSJ ||
          (t.destinations && t.destinations[0] && (t.destinations[0].sjNumber || t.destinations[0].noSJ)) ||
          t.id ||
          "";
        const status = t.status || "pool";
        for (const k of keys) {
          if (!map[k]) map[k] = [];
          if (!map[k].some((x) => x.id === t.id)) {
            map[k].push({ id: t.id, sjNumber: sjNo, status });
          }
        }
      }
    } catch {}
    return map;
  })();

  const allCheckerOrders = (s.orders || []).filter((o) => jobsFor(o).length > 0);
  const counts = {
    all: allCheckerOrders.length,
    pending: allCheckerOrders.filter((o) => outboundStateFor(o) !== "outbound").length,
    outbound: allCheckerOrders.filter((o) => outboundStateFor(o) === "outbound").length,
  };

  const allJobs = allCheckerOrders.flatMap((o) => jobsFor(o));
  const outboundJobCount = allJobs.filter(isJobOutbound).length;
  const waitingOutboundJobCount = allJobs.length - outboundJobCount;
  const qcPassedJobCount = allJobs.filter(
    (j) => j.qc?.status === "passed" || Boolean(j.qc?.scannedAt && j.qc?.photoDataUrl),
  ).length;

  const orders = allCheckerOrders.filter((o) => {
    const st = outboundStateFor(o);
    if (tab === "pending" && st === "outbound") return false;
    if (tab === "outbound" && st !== "outbound") return false;
    if (filterDate) {
      const dStr = String(o.date || o.at || "").slice(0, 10);
      if (dStr !== filterDate) return false;
    }
    if (query) {
      const q = query.toLowerCase();
      const hay = [
        o.number,
        o.customer,
        o.designer,
        ...(o.lines || []).map((l) => `${l.name || ""} ${l.machineRaw || ""}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const recordOutboundScan = async (j, o, l, via = "qr") => {
    const who = (checkerName || "Petugas Checker").trim();
    await cmd(
      "checkerUpdate",
      {
        jobId: j.id,
        outboundScan: true,
        outboundVia: via,
        status: "ready",
        checkerName: who,
        koli: j.checker?.koli || 1,
      },
      `Outbound QR tercatat: ${o?.number || ""} · ${l?.name || "Item"} (${who}).`,
    );
  };

  const applyOutboundQrPayload = async (rawInput) => {
    const raw = String(rawInput || "").trim();
    if (!raw) return false;
    let spkParam = "",
      jobParam = "",
      divParam = "",
      lineNoParam = 0;

    const qIdx = raw.indexOf("?");
    if (qIdx >= 0) {
      const params = new URLSearchParams(raw.slice(qIdx + 1));
      spkParam = params.get("spk") || "";
      jobParam = params.get("job") || "";
      divParam = params.get("div") || "";
      lineNoParam = Number(params.get("line") || 0);
    } else if (raw.includes("|")) {
      const parts = raw.split("|").map((x) => x.trim());
      spkParam = parts[0] || "";
      const second = parts[1] || "";
      if (/^\d+$/.test(second)) lineNoParam = Number(second);
      else if (second && second.toLowerCase() !== "outbound" && second.toLowerCase() !== "checker") {
        divParam = second;
      }
    } else {
      spkParam = raw;
    }

    let foundOrder = null;
    if (jobParam) {
      const j = (s.jobs || []).find((x) => x.id === jobParam);
      if (j) foundOrder = allCheckerOrders.find((o) => o.id === j.orderId) || null;
    }
    if (!foundOrder && spkParam) {
      const normParam = spkParam.toLowerCase().replace(/[^a-z0-9]/g, "");
      foundOrder =
        allCheckerOrders.find(
          (o) =>
            o.id === spkParam ||
            o.number.toLowerCase() === spkParam.toLowerCase() ||
            o.number.toLowerCase().includes(spkParam.toLowerCase()) ||
            (o.invoice && o.invoice.toLowerCase().replace(/[^a-z0-9]/g, "") === normParam),
        ) || null;
    }

    if (!foundOrder) {
      toast(`QR Outbound "${raw}" tidak ditemukan di daftar Checker.`, true);
      return false;
    }

    setTab("all");
    setQuery("");
    setOpenIds([foundOrder.id]);

    const orderJobs = jobsFor(foundOrder);
    let targetJobs = [];
    if (jobParam) {
      targetJobs = orderJobs.filter((j) => j.id === jobParam);
    } else if (lineNoParam > 0 && foundOrder.lines[lineNoParam - 1]) {
      const targetLine = foundOrder.lines[lineNoParam - 1];
      targetJobs = orderJobs.filter((j) => j.lineId === targetLine.id);
    } else if (divParam) {
      const want = divParam.trim().toLowerCase();
      targetJobs = orderJobs.filter((j) => {
        const l = foundOrder.lines.find((x) => x.id === j.lineId);
        const d = lineDivision(l, j).toLowerCase();
        const mRaw = String(l?.machineRaw || "").toLowerCase();
        return d === want || mRaw === want || mRaw.includes(want);
      });
    } else {
      targetJobs = orderJobs;
    }

    if (targetJobs.length) {
      setHighlightJobIds(targetJobs.map((j) => j.id));
      const pendingTargets = targetJobs.filter((tj) => !tj.checker?.outboundAt);
      if (pendingTargets.length) {
        const who = (checkerName || "Petugas Checker").trim();
        await cmd(
          "checkerUpdate",
          {
            jobIds: pendingTargets.map((tj) => tj.id),
            outboundScan: true,
            outboundVia: "qr",
            status: "ready",
            checkerName: who,
          },
          `Outbound QR tercatat: ${foundOrder.number} (${pendingTargets.length} item) oleh ${who}.`,
        );
      } else {
        toast(`QR Outbound terbaca: ${foundOrder.number} (${targetJobs.length} item sudah tercatat Outbound).`);
      }
    } else {
      setHighlightJobIds([]);
      toast(`QR Outbound terbaca: ${foundOrder.number} dibuka di Checker.`);
    }
    return true;
  };

  useEffect(() => {
    const runHash = () => {
      const hash = location.hash || "";
      if (!hash.startsWith("#checker?")) return;
      if (handledHashRef.current === hash) return;
      handledHashRef.current = hash;
      applyOutboundQrPayload(hash);
    };
    runHash();
    window.addEventListener("hashchange", runHash);
    return () => window.removeEventListener("hashchange", runHash);
  }, [s.orders.length]);

  const handleQrSubmit = async (e) => {
    e.preventDefault();
    const ok = await applyOutboundQrPayload(qrInput);
    if (ok) setQrInput("");
  };

  const kpiCard = (bg, fg, iconName, label, value) =>
    h(
      "div",
      { className: "wp-kpi-card" },
      h(
        "div",
        { className: "wp-kpi-top" },
        h(
          "span",
          {
            className: "wp-kpi-icon",
            style: { background: bg, color: fg },
          },
          svgIcon(iconName, 16, true),
        ),
        h("span", { className: "wp-kpi-label" }, label),
      ),
      h("div", { className: "wp-kpi-value" }, value),
    );

  function detail(o) {
    const spkOutboundQrUrl = `${location.origin}/spk-local/#checker?spk=${encodeURIComponent(o.id)}`;
    return h(
      "tr",
      { key: o.id + "checker-detail", className: "plan-detail-row" },
      h(
        "td",
        { colSpan: 9 },
        h(
          "div",
          { className: "plan-detail" },
          h(
            "div",
            { className: "row between", style: { alignItems: "center", gap: 8 } },
            h("strong", null, "Checker & Outbound SPK · " + o.number),
            h(
              "div",
              { className: "row", style: { gap: 8, alignItems: "center" } },
              h(
                "span",
                { className: "muted", style: { fontSize: 12 } },
                "Scan QR Outbound / Checker untuk mencatat timestamp outbound",
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "qc-qr-link",
                  onClick: () =>
                    setQrModal({
                      title: `QR Outbound SPK · ${o.number}`,
                      subtitle: o.customer || "Semua item pada SPK ini",
                      value: spkOutboundQrUrl,
                    }),
                },
                "Lihat QR Outbound SPK",
              ),
            ),
          ),
          h(
            "div",
            { className: "qc-detail-table" },
            table(
              ["Item Desc", "Mesin", "Qty", "Foto QC", "Status QC", "Outbound"],
              o.lines.flatMap((l, lineIdx) => {
                const p = product(l.productId);
                return s.jobs
                  .filter((j) => j.lineId === l.id && j.status !== "cancelled")
                  .map((j) => {
                    const qc = j.qc || {};
                    const chk = j.checker || {};
                    const isScanned = Boolean(qc.scannedAt);
                    const hasPhoto = Boolean(qc.photoDataUrl);
                    const isPassed =
                      qc.status === "passed" || Boolean(isScanned && hasPhoto);
                    const passedTs =
                      qc.passedAt || qc.photoAt || qc.updatedAt || qc.scannedAt || "";
                    const passedBy = qc.inspectorName || "Petugas QC";
                    const divLabel = l.machineRaw || "Produksi";
                    const divGroup = lineDivision(l, j) || divLabel;
                    const outboundQrUrl = `${location.origin}/spk-local/#checker?spk=${encodeURIComponent(o.id)}&job=${encodeURIComponent(j.id)}&line=${lineIdx + 1}&div=${encodeURIComponent(divGroup)}`;
                    const isHighlighted = highlightJobIds.includes(j.id);
                    const thumbSrc = hasPhoto
                      ? qc.photoDataUrl
                      : makeSampleQcThumb(o, l);
                    const photoTs = qc.photoAt || qc.updatedAt || "";
                    const hasOutbound = Boolean(chk.outboundAt);
                    const outboundTsStr = fmtOutboundTs(chk.outboundAt);
                    const outboundBy = chk.outboundBy || chk.checkerName || "";

                    return h(
                      "tr",
                      {
                        key: j.id,
                        style: isHighlighted
                          ? { background: "#ecfdf3", outline: "1.5px solid #16a34a" }
                          : undefined,
                      },
                      h(
                        "td",
                        { style: { minWidth: 220, textAlign: "left" } },
                        h(
                          "div",
                          { style: { fontSize: 12.5, lineHeight: 1.35 } },
                          ...formatItemDesc(l.name),
                        ),
                        (l.size || l.finishing) &&
                          h(
                            "div",
                            {
                              className: "qc-sub-ts",
                              style: { marginTop: 2, whiteSpace: "normal" },
                            },
                            [l.size, l.finishing].filter(Boolean).join(" · "),
                          ),
                      ),
                      h(
                        "td",
                        { style: { width: 95, whiteSpace: "nowrap" } },
                        h(
                          "span",
                          {
                            style: {
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: "#344054",
                            },
                          },
                          l.machineRaw || "—",
                        ),
                      ),
                      h(
                        "td",
                        {
                          style: {
                            width: 80,
                            whiteSpace: "nowrap",
                            fontVariantNumeric: "tabular-nums",
                          },
                        },
                        h(
                          "span",
                          {
                            style: {
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: "#101828",
                            },
                          },
                          fmt(j.qty),
                          l.unit || p?.unit ? " " + (l.unit || p.unit) : "",
                        ),
                      ),
                      h(
                        "td",
                        { style: { width: 150 } },
                        h(
                          "div",
                          { className: "qc-photo-cell" },
                          h(
                            "button",
                            {
                              type: "button",
                              className: "qc-photo-thumb",
                              onClick: () =>
                                setPhotoModal({
                                  title: l.name || o.number,
                                  subtitle: `${o.number} · ${l.machineRaw || "Produksi"}${hasPhoto && photoTs ? " · " + time(photoTs) : hasPhoto ? "" : " · Sampel"}`,
                                  src: thumbSrc,
                                }),
                              title: hasPhoto
                                ? "Klik untuk memperbesar foto QC"
                                : "Sampel preview foto QC",
                            },
                            h("img", {
                              src: thumbSrc,
                              alt: "Foto QC " + l.name,
                            }),
                          ),
                          h(
                            "div",
                            { className: "qc-photo-meta" },
                            hasPhoto && photoTs
                              ? h("span", { className: "qc-sub-ts" }, time(photoTs))
                              : h(
                                  "span",
                                  { className: "qc-sub-ts" },
                                  hasPhoto ? "Foto QC" : "Belum ada foto",
                                ),
                          ),
                        ),
                      ),
                      h(
                        "td",
                        { style: { width: 170 } },
                        isPassed
                          ? h(
                              "div",
                              { className: "qc-status-cell" },
                              h(
                                "span",
                                {
                                  className: "qc-div-btn is-scanned",
                                  style: { cursor: "default" },
                                },
                                `✓ Lolos QC · ${divLabel}`,
                              ),
                              h(
                                "span",
                                {
                                  style: {
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    color: "#101828",
                                    lineHeight: 1.3,
                                  },
                                },
                                passedBy,
                              ),
                              passedTs &&
                                h("span", { className: "qc-sub-ts" }, time(passedTs)),
                            )
                          : h(
                              "div",
                              { className: "qc-status-cell" },
                              badge(
                                isScanned ? "Menunggu Foto QC" : "Menunggu QC",
                                isScanned ? "scheduled" : "unknown",
                              ),
                              isScanned &&
                                qc.scannedAt &&
                                h(
                                  "span",
                                  { className: "qc-sub-ts" },
                                  `Scan QC · ${time(qc.scannedAt)}`,
                                ),
                            ),
                      ),
                      h(
                        "td",
                        { style: { width: 225 } },
                        hasOutbound
                          ? h(
                              "div",
                              { className: "qc-status-cell" },
                              h(
                                "div",
                                { className: "qc-status-top" },
                                h(
                                  "span",
                                  {
                                    className: "qc-div-btn is-scanned",
                                    style: { cursor: "default" },
                                    title: "Sudah scan QR Outbound / Checker",
                                  },
                                  "✓ Outbound · QR",
                                ),
                                h(
                                  "button",
                                  {
                                    type: "button",
                                    className: "qc-qr-link",
                                    onClick: () =>
                                      setQrModal({
                                        title: `QR Outbound · ${o.number} · ${divLabel}`,
                                        subtitle: l.name,
                                        value: outboundQrUrl,
                                      }),
                                  },
                                  "Lihat QR",
                                ),
                              ),
                              h(
                                "span",
                                {
                                  style: {
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: "#067647",
                                    fontVariantNumeric: "tabular-nums",
                                    lineHeight: 1.3,
                                  },
                                },
                                outboundTsStr,
                              ),
                              outboundBy &&
                                h("span", { className: "qc-sub-ts" }, outboundBy),
                            )
                          : h(
                              "div",
                              { className: "qc-status-cell" },
                              h(
                                "div",
                                { className: "qc-status-top" },
                                h(
                                  "button",
                                  {
                                    type: "button",
                                    className: "qc-div-btn",
                                    disabled: busy,
                                    onClick: () => recordOutboundScan(j, o, l, "qr"),
                                    title: `Catat timestamp Outbound QR untuk ${l.name}`,
                                  },
                                  "Scan Outbound",
                                ),
                                h(
                                  "button",
                                  {
                                    type: "button",
                                    className: "qc-qr-link",
                                    onClick: () =>
                                      setQrModal({
                                        title: `QR Outbound · ${o.number} · ${divLabel}`,
                                        subtitle: l.name,
                                        value: outboundQrUrl,
                                      }),
                                  },
                                  "Lihat QR",
                                ),
                              ),
                              h(
                                "span",
                                { className: "qc-sub-ts" },
                                "Belum scan QR Outbound",
                              ),
                            ),
                      ),
                    );
                  });
              }),
            ),
          ),
        ),
      ),
    );
  }

  return h(
    React.Fragment,
    null,
    h(
      "div",
      { className: "wp-kpi-grid" },
      kpiCard("#EFF8FF", "#175CD3", "box", "Total SPK Checker", allCheckerOrders.length),
      kpiCard("#FFFAEB", "#B54708", "alertTriangle", "Menunggu Outbound QR", waitingOutboundJobCount),
      kpiCard("#ECFDF3", "#027A48", "checkCircle", "Sudah Outbound (QR)", outboundJobCount),
      kpiCard("#F4F3FF", "#5925DC", "activity", "Item Lolos QC", qcPassedJobCount),
    ),
    h(
      "section",
      { className: "plan-table panel" },
      h(
        "div",
        { className: "plan-tabs" },
        [
          ["all", "Semua"],
          ["pending", "Production"],
          ["outbound", "Done"],
        ].map(([key, label]) =>
          btn(
            h(
              React.Fragment,
              null,
              label,
              h("span", { className: "tab-count" }, counts[key]),
            ),
            () => setTab(key),
            tab === key ? "active" : "",
            { key },
          ),
        ),
      ),
      h(
        "div",
        { className: "plan-toolbar row between" },
        h(
          "div",
          { className: "row" },
          input(query, setQuery, "search", {
            placeholder: "Cari SPK / customer…",
          }),
          input(filterDate, setFilterDate, "date", {
            "aria-label": "Tanggal SPK",
          }),
        ),
        h(
          "div",
          { className: "row", style: { gap: 8, alignItems: "center" } },
          btn("Expand All", () => setOpenIds(orders.map((o) => o.id)), "", {
            disabled: !orders.length || orders.every((o) => isOpen(o.id)),
          }),
          btn("Collapse All", () => setOpenIds([]), "", {
            disabled: !openIds.length,
          }),
        ),
      ),
      table(
        [
          "Nama PT",
          "No. SPK",
          "Deskprint",
          "Tgl Import",
          "Tanggal SPK",
          "Deadline",
          "Outbound",
          "Progres Outbound",
          "Aksi",
        ],
        orders.flatMap((o) => {
          const st = outboundStateFor(o);
          const pctVal = outboundProgress(o);
          const wppKey = o.wppKey || normalizeWpp(o.invoice);
          const linkedSjs = wppKey ? sjByWpp[wppKey] || [] : [];
          return [
            h(
              "tr",
              { key: o.id },
              td(o.customer || "—"),
              td(
                btn(
                  (isOpen(o.id) ? "⌄  " : "›  ") + o.number,
                  () => toggleOpen(o.id),
                  "plan-number",
                ),
                h(
                  "div",
                  { className: "muted", style: { fontSize: 11 } },
                  o.lines.length,
                  " item",
                  o.invoice ? ` · ${o.invoice}` : " · Tanpa WPP",
                ),
                wppKey &&
                  h(
                    "div",
                    { style: { marginTop: 3 } },
                    linkedSjs.length
                      ? badge(
                          `SJ: ${linkedSjs.map((x) => x.sjNumber).filter(Boolean).slice(0, 2).join(", ")}`,
                          "done",
                        )
                      : badge("Menunggu Import SJ", "unknown"),
                  ),
              ),
              td(o.designer || o.createdBy || "—"),
              renderDateCell(o.at),
              renderDateCell(o.date, { showTime: true }),
              renderDateCell(o.deadline),
              td(
                badge(
                  {
                    pending: "Production",
                    partial: "Sebagian Done",
                    outbound: "Done",
                  }[st],
                  st === "outbound"
                    ? "done"
                    : st === "partial"
                      ? "scheduled"
                      : "unknown",
                ),
              ),
              td(
                pctVal + "%",
                h(
                  "div",
                  { className: "progress" },
                  h("span", { style: { width: pctVal + "%" } }),
                ),
              ),
              td(
                h(
                  "div",
                  { className: "plan-actions" },
                  btn(
                    svgIcon("print"),
                    () => setPrint({ type: "spk", id: o.id }),
                    "icon-btn",
                    {
                      title: "Print " + o.number,
                      "aria-label": "Print " + o.number,
                    },
                  ),
                  btn(
                    svgIcon("chevron"),
                    () => toggleOpen(o.id),
                    "icon-btn",
                    {
                      title: "Buka Checker " + o.number,
                      "aria-label": "Buka Checker " + o.number,
                    },
                  ),
                ),
              ),
            ),
            ...(isOpen(o.id) ? [detail(o)] : []),
          ];
        }),
      ),
    ),
    photoModal &&
      h(
        "div",
        { className: "overlay", onClick: () => setPhotoModal(null) },
        h(
          "section",
          {
            className: "modal",
            style: { maxWidth: 720 },
            onClick: (e) => e.stopPropagation(),
          },
          h(
            "div",
            { className: "panel-head row between", style: { alignItems: "center", gap: 12 } },
            h(
              "div",
              { style: { minWidth: 0 } },
              h(
                "h2",
                { style: { fontSize: 14, fontWeight: 600, margin: 0, color: "#101828" } },
                photoModal.title,
              ),
              photoModal.subtitle &&
                h(
                  "div",
                  { className: "muted", style: { fontSize: 11.5, marginTop: 2 } },
                  photoModal.subtitle,
                ),
            ),
            btn("Tutup", () => setPhotoModal(null)),
          ),
          h(
            "div",
            { className: "body", style: { textAlign: "center" } },
            h("img", {
              src: photoModal.src,
              alt: photoModal.title,
              style: { maxWidth: "100%", maxHeight: "72vh", borderRadius: 8 },
            }),
          ),
        ),
      ),
    qrModal &&
      h(
        "div",
        { className: "overlay", onClick: () => setQrModal(null) },
        h(
          "section",
          {
            className: "modal",
            style: { maxWidth: 390 },
            onClick: (e) => e.stopPropagation(),
          },
          h(
            "div",
            { className: "panel-head row between" },
            h("h2", null, qrModal.title),
            btn("Tutup", () => setQrModal(null)),
          ),
          h(
            "div",
            { className: "body", style: { textAlign: "center" } },
            h(
              "div",
              { style: { fontWeight: 600, marginBottom: 10, fontSize: 13 } },
              qrModal.subtitle,
            ),
            h(
              "div",
              { style: { display: "inline-flex", padding: 12, background: "#fff", border: "1.5px solid #067647", borderRadius: 10 } },
              h(QR, { key: qrModal.value, value: qrModal.value, size: 170 }),
            ),
            h(
              "div",
              {
                className: "muted",
                style: { fontSize: 11, marginTop: 10, wordBreak: "break-all" },
              },
              qrModal.value,
            ),
          ),
        ),
      ),
  );
}
