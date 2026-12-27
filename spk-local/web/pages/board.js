/* Papan Informasi — airport departure-board style production monitor. */
window.SPKLocalPages = window.SPKLocalPages || {};
window.SPKLocalPages.board = (ctx) =>
  h(FlightBoard, { ctx, kiosk: ctx.kiosk === true });

const BOARD_PAGE_MS = 10000;
const BOARD_SOON_MIN = 30;
const wib = (d, opts) =>
  d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", ...opts });

/* Each character is its own tile; a changed character remounts and flips. */
function Flap({ text, size }) {
  const value = String(text ?? "").toUpperCase();
  const chars = (size ? value.slice(0, size).padEnd(size) : value).split("");
  return h(
    "span",
    { className: "flap", "aria-label": value },
    chars.map((c, i) =>
      h(
        "span",
        { key: i + ":" + c, className: "flap-ch", "aria-hidden": "true" },
        c === " " ? "\u00a0" : c,
      ),
    ),
  );
}

function boardStatus(j, o, now) {
  const start = j.start ? Date.parse(j.start) : NaN;
  const deadlineLate =
    /^\d{4}-\d{2}-\d{2}$/.test(o?.deadline || "") &&
    o.deadline < localDate() &&
    j.status !== "done";
  if (j.status === "done") return ["SELESAI", "done"];
  if (j.status === "running")
    return deadlineLate ? ["LEWAT DEADLINE", "late"] : ["DIKERJAKAN", "run"];
  if (deadlineLate) return ["LEWAT DEADLINE", "late"];
  if (j.status === "queue") return ["MENUNGGU JADWAL", "idle"];
  if (Number.isFinite(start) && start < now) return ["TERLAMBAT MULAI", "late"];
  if (j.readiness && !j.readiness.ok)
    return [String(j.readiness.label || "BAHAN BELUM SIAP"), "warn"];
  if (Number.isFinite(start) && start - now <= BOARD_SOON_MIN * 60000)
    return ["SEGERA MULAI", "soon"];
  return ["TERJADWAL", "ok"];
}

function FlightBoard({ ctx, kiosk }) {
  const { s, order, line, machine, operator } = ctx;
  const params = new URLSearchParams(location.search);
  const [now, setNow] = useState(Date.now());
  const [branch, setBranch] = useState(params.get("branch") || "");
  const [pageNo, setPageNo] = useState(0);
  const boardRef = useRef();
  const perPage = Math.max(4, Number(params.get("rows")) || (kiosk ? 12 : 9));

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const order_ = { run: 0, late: 1, soon: 2, warn: 3, ok: 4, idle: 5, done: 6 };
  const rows = s.jobs
    .filter((j) => j.status !== "cancelled")
    .filter((j) => !branch || machine(j.machineId)?.branch === branch)
    .map((j) => {
      const o = order(j.orderId);
      return { j, o, st: boardStatus(j, o, now) };
    })
    .sort(
      (a, b) =>
        order_[a.st[1]] - order_[b.st[1]] ||
        String(a.j.start || "9").localeCompare(String(b.j.start || "9")),
    );
  // Completed jobs stay visible briefly at the end, like "departed" flights.
  const doneRows = rows.filter((r) => r.st[1] === "done").slice(-5);
  const list = rows.filter((r) => r.st[1] !== "done").concat(doneRows);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(pageNo, pages - 1);

  useEffect(() => {
    if (pages <= 1) return setPageNo(0);
    const t = setInterval(() => setPageNo((p) => (p + 1) % pages), BOARD_PAGE_MS);
    return () => clearInterval(t);
  }, [pages]);

  const visible = list.slice(current * perPage, current * perPage + perPage);
  const count = (k) => rows.filter((r) => r.st[1] === k).length;
  const branches = [...new Set(s.machines.map((m) => m.branch).filter(Boolean))];
  const d = new Date(now);

  const ticker = [];
  const late = rows.filter((r) => r.st[1] === "late");
  if (late.length)
    ticker.push(
      `⚠ ${late.length} pekerjaan terlambat: ` +
        [...new Set(late.map((r) => r.o?.number))].slice(0, 6).join(", "),
    );
  const next = rows.find((r) => r.st[1] === "soon" || r.st[1] === "ok");
  if (next)
    ticker.push(
      `Berikutnya: ${next.o?.number} · ${line(next.j)?.name || ""} di ${machine(next.j.machineId)?.name || "-"} pukul ${wib(new Date(next.j.start), { timeStyle: "short" })} WIB`,
    );
  const short = s.inventory.filter((m) => m.shortage > 0);
  if (short.length)
    ticker.push(
      `Bahan kurang: ` +
        short
          .slice(0, 5)
          .map((m) => `${m.name} (${fmt(m.shortage)} ${m.unit})`)
          .join(", "),
    );
  const openPo = s.pos.filter((p) => ["ordered", "partial"].includes(p.status));
  if (openPo.length)
    ticker.push(`${openPo.length} PO bahan dalam pengiriman dari supplier`);
  ticker.push(
    `Dikerjakan ${count("run")} · Terjadwal ${count("ok") + count("soon")} · Selesai ${count("done")} · Total SPK ${s.orders.length}`,
  );

  function fullscreen() {
    const el = boardRef.current;
    if (document.fullscreenElement) document.exitFullscreen();
    else el?.requestFullscreen?.().catch(() => {});
  }

  const stat = (label, value, kind) =>
    h(
      "div",
      { className: "fb-stat " + kind, key: label },
      h("strong", null, value),
      h("span", null, label),
    );

  return h(
    React.Fragment,
    null,
    !kiosk &&
      h(
        "div",
        { className: "row between board-toolbar" },
        h(
          "div",
          { className: "row" },
          select(
            branch,
            (v) => {
              setBranch(v);
              setPageNo(0);
            },
            branches.map((b) => ({ id: b, name: b })),
            "Semua cabang",
          ),
          h(
            "span",
            { className: "muted" },
            `Ganti halaman tiap ${BOARD_PAGE_MS / 1000} detik · data diperbarui tiap 5 detik`,
          ),
        ),
        h(
          "div",
          { className: "row" },
          btn("Fullscreen", fullscreen, "primary"),
          h(
            "a",
            {
              className: "button-link",
              href:
                "/spk-local/?board=1" +
                (branch ? "&branch=" + encodeURIComponent(branch) : "") +
                "#board",
              target: "_blank",
              rel: "noopener",
            },
            "Buka mode TV ↗",
          ),
        ),
      ),
    h(
      "section",
      {
        className: "flight-board" + (kiosk ? " kiosk" : ""),
        ref: boardRef,
        "aria-label": "Papan informasi produksi",
      },
      h(
        "header",
        { className: "fb-head" },
        h(
          "div",
          { className: "fb-title" },
          h("span", { className: "fb-icon", "aria-hidden": "true" }, "▣"),
          h(
            "div",
            null,
            h("h2", null, "KEBERANGKATAN PRODUKSI"),
            h(
              "p",
              null,
              "Production Departures · Wellen Print",
              branch ? " · " + branch.toUpperCase() : "",
            ),
          ),
        ),
        h(
          "div",
          { className: "fb-stats" },
          stat("Dikerjakan", count("run"), "run"),
          stat("Segera", count("soon"), "soon"),
          stat("Terlambat", count("late"), "late"),
          stat("Selesai", count("done"), "done"),
        ),
        h(
          "div",
          { className: "fb-clock" },
          h(
            "strong",
            null,
            wib(d, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).replace(/\./g, ":"),
          ),
          h(
            "span",
            null,
            wib(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · WIB",
          ),
        ),
      ),
      h(
        "div",
        { className: "fb-table-wrap" },
        h(
          "table",
          { className: "fb-table" },
          h(
            "thead",
            null,
            h(
              "tr",
              null,
              ["Jam", "SPK", "Customer", "Pekerjaan", "Tahap", "Mesin", "Operator", "Progres", "Status"].map(
                (t) => h("th", { key: t }, t),
              ),
            ),
          ),
          h(
            "tbody",
            null,
            visible.length
              ? visible.map(({ j, o, st }) => {
                  const pct = j.qty ? Math.min(100, Math.round((j.completedQty / j.qty) * 100)) : 0;
                  return h(
                    "tr",
                    { key: j.id, className: "fb-row " + st[1] },
                    h("td", { className: "fb-time" }, h(Flap, { text: j.start ? wib(new Date(j.start), { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":") : "--:--", size: 5 })),
                    h("td", { className: "fb-spk" }, h(Flap, { text: o?.number || "-" })),
                    h("td", null, h(Flap, { text: o?.customer || "-", size: 18 })),
                    h("td", null, h(Flap, { text: line(j)?.name || "-", size: 20 })),
                    h("td", null, h(Flap, { text: j.stepName || "-", size: 12 })),
                    h("td", { className: "fb-gate" }, h(Flap, { text: machine(j.machineId)?.name || "—", size: 14 })),
                    h("td", null, h(Flap, { text: operator(j.operatorId)?.name || "—", size: 12 })),
                    h(
                      "td",
                      { className: "fb-progress" },
                      h("span", null, pct + "%"),
                      h("i", null, h("b", { style: { width: pct + "%" } })),
                    ),
                    h(
                      "td",
                      { className: "fb-status" },
                      h("span", { className: "fb-dot", "aria-hidden": "true" }),
                      h(Flap, { text: st[0], size: 16 }),
                    ),
                  );
                })
              : h(
                  "tr",
                  null,
                  h(
                    "td",
                    { colSpan: 9, className: "fb-empty" },
                    h(Flap, { text: "BELUM ADA PEKERJAAN" }),
                  ),
                ),
          ),
        ),
      ),
      h(
        "footer",
        { className: "fb-foot" },
        h("span", { className: "fb-page" }, `HAL ${current + 1}/${pages}`),
        h(
          "div",
          { className: "fb-ticker", "aria-live": "off" },
          h(
            "div",
            {
              className: "fb-ticker-track",
              style: { animationDuration: Math.max(25, ticker.join(" ").length / 6) + "s" },
            },
            [0, 1].map((n) =>
              h(
                "span",
                { key: n, "aria-hidden": n ? "true" : undefined },
                ticker.map((t, i) => h("em", { key: i }, t)),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
