/* Inline OCR Surat Jalan / Faktur Supplier panel for Warehouse Inbound (with Lens Camera & Text Overlay) */
(function () {
  "use strict";

  function readSpkToken() {
    return (
      document.querySelector('meta[name="spk-token"]')?.getAttribute("content") ||
      ""
    );
  }

  function tokenize(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 2);
  }

  function suggestMaterialId(item, candidates) {
    const skuNorm = String(item.supplierSku || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const itemTokens = new Set(tokenize(item.rawName));
    let bestId = "";
    let bestScore = 0;

    for (const c of candidates) {
      const matSku = String(c.sku || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      if (
        skuNorm &&
        matSku &&
        (matSku.includes(skuNorm) || skuNorm.includes(matSku))
      ) {
        return c.id;
      }
      const matTokens = tokenize(c.name);
      if (!matTokens.length || !itemTokens.size) continue;
      let hits = 0;
      for (const t of matTokens) {
        if (itemTokens.has(t)) hits++;
      }
      const score = hits / Math.max(matTokens.length, itemTokens.size);
      if (score > bestScore && hits >= 2) {
        bestScore = score;
        bestId = c.id;
      }
    }
    return bestScore >= 0.25 ? bestId : "";
  }

  function suggestPoId(extracted, openPos) {
    if (!openPos.length) return "";
    const poRef = String(extracted?.poRef || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (poRef) {
      const byPo = openPos.find((po) =>
        String(po.number || "")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .includes(poRef),
      );
      if (byPo) return byPo.id;
    }
    const sup = String(extracted?.supplierName || "")
      .toLowerCase()
      .trim();
    if (sup.length >= 4) {
      const bySup = openPos.find((po) => {
        const ps = String(po.supplier || "").toLowerCase();
        return ps.includes(sup) || sup.includes(ps);
      });
      if (bySup) return bySup.id;
    }
    return "";
  }

  async function compressImageFile(file, maxDim = 2200, quality = 0.88) {
    const isPdf =
      String(file.type || "").toLowerCase() === "application/pdf" ||
      /\.pdf$/i.test(file.name || "");
    if (isPdf) {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Gagal membaca file PDF."));
        reader.readAsDataURL(file);
      });
      return { filename: file.name || "sj-scan.pdf", contentBase64: base64 };
    }

    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            const scale = maxDim / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          const ctx2d = canvas.getContext("2d");
          ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          const baseName = (file.name || "foto-sj.jpg").replace(/\.[^.]+$/, "");
          resolve({
            filename: `${baseName}.jpg`,
            contentBase64: dataUrl,
          });
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Gagal memuat gambar untuk dikompresi."));
      };
      img.src = url;
    });
  }

  window.SPKOcrInboundModal = function SPKOcrInboundPanel({
    ctx,
    onClose,
    initialScan = null,
  }) {
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;
    const { s, cmd, busy } = ctx;

    const openPos = (s.pos || []).filter((po) =>
      ["ordered", "partial"].includes(po.status),
    );

    const [health, setHealth] = useState(null);
    const [scanning, setScanning] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [queuing, setQueuing] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [infoMsg, setInfoMsg] = useState("");
    const [showRaw, setShowRaw] = useState(false);
    const [showLensOverlay, setShowLensOverlay] = useState(true);
    const [copiedText, setCopiedText] = useState("");

    // Live camera state
    const [cameraOpen, setCameraOpen] = useState(false);
    const [torchSupported, setTorchSupported] = useState(false);
    const [torchOn, setTorchOn] = useState(false);
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const nativeCameraInputRef = useRef(null);
    const fileInputRef = useRef(null);

    // Zoom & pan state
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef({
      active: false,
      startX: 0,
      startY: 0,
      origX: 0,
      origY: 0,
    });

    const [activeQueueId, setActiveQueueId] = useState(
      initialScan?.id || "",
    );
    const [scanResult, setScanResult] = useState(
      initialScan
        ? {
            fileId: initialScan.fileId,
            filename: initialScan.filename || "scan-hp.jpg",
            previewUrl: initialScan.previewUrl,
            engine: initialScan.engine,
            blocks: initialScan.blocks || [],
            rawLines: initialScan.rawLines || [],
            warnings: initialScan.warnings || [],
          }
        : null,
    );
    const [supplierName, setSupplierName] = useState(
      initialScan?.supplierName || "",
    );
    const [docNumber, setDocNumber] = useState(initialScan?.docNumber || "");
    const [docDate, setDocDate] = useState(initialScan?.docDate || "");
    const [poRef, setPoRef] = useState(initialScan?.poRef || "");

    const initialMatchedPo = initialScan
      ? suggestPoId(initialScan, openPos)
      : "";
    const [receiveMode, setReceiveMode] = useState(
      initialMatchedPo ? "po" : openPos.length ? "po" : "inbound",
    );
    const [selectedPoId, setSelectedPoId] = useState(initialMatchedPo);
    const [rows, setRows] = useState(() => {
      if (!initialScan?.items?.length) return [];
      const targetPo = openPos.find((po) => po.id === initialMatchedPo);
      const cands =
        targetPo
          ? targetPo.lines
              .filter((l) => l.received < l.qty - 1e-6)
              .map((l) => {
                const mat = s.materials.find((m) => m.id === l.materialId);
                return {
                  id: l.materialId,
                  sku: mat?.sku || "",
                  name: mat?.name || l.materialId,
                };
              })
          : (s.materials || []).map((m) => ({
              id: m.id,
              sku: m.sku || "",
              name: m.name || m.id,
            }));
      return initialScan.items.map((it, idx) => {
        const r = {
          key: `row_init_${idx}`,
          checked: true,
          supplierSku: it.supplierSku || "",
          rawName: it.rawName || "",
          qty: Number(it.qty) > 0 ? String(it.qty) : "1",
          unit: it.unit || "",
          lotOrSerial: it.lotOrSerial || "",
          materialId: it.materialId || "",
          needsReview: Boolean(it.needsReview),
        };
        if (!r.materialId) {
          r.materialId = suggestMaterialId(r, cands);
        }
        return r;
      });
    });

    function stopCameraStream() {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {}
        }
        streamRef.current = null;
      }
      setCameraOpen(false);
      setTorchSupported(false);
      setTorchOn(false);
    }

    useEffect(() => {
      let alive = true;
      fetch("/spk-local/api/ocr/health")
        .then((r) => r.json())
        .then((d) => {
          if (alive) setHealth(d);
        })
        .catch(() => {
          if (alive) {
            setHealth({
              ok: false,
              engine: "offline",
              reason: "Gagal memeriksa layanan OCR.",
            });
          }
        });
      return () => {
        alive = false;
        stopCameraStream();
      };
    }, []);

    useEffect(() => {
      if (cameraOpen && videoRef.current && streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }, [cameraOpen]);

    const activePo = openPos.find((po) => po.id === selectedPoId) || null;
    const poMaterialOptions = activePo
      ? activePo.lines
          .filter((l) => l.received < l.qty - 1e-6)
          .map((l) => {
            const mat = s.materials.find((m) => m.id === l.materialId);
            return {
              id: l.materialId,
              sku: mat?.sku || "",
              name: `${mat?.sku ? mat.sku + " · " : ""}${mat?.name || l.materialId} (Sisa PO: ${Math.max(0, Math.round((l.qty - l.received) * 10000) / 10000)} ${mat?.unit || ""})`,
            };
          })
      : [];

    const materialOptions =
      receiveMode === "po" && activePo
        ? poMaterialOptions
        : (s.materials || []).map((m) => ({
            id: m.id,
            sku: m.sku || "",
            name: `${m.sku ? m.sku + " · " : ""}${m.name || m.id} (${m.unit || ""})`,
          }));

    function applySuggestedMaterials(nextRows, candidates) {
      return nextRows.map((r) => ({
        ...r,
        materialId:
          r.materialId && candidates.some((c) => c.id === r.materialId)
            ? r.materialId
            : suggestMaterialId(r, candidates),
      }));
    }

    function resetZoomPan() {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }

    function stepZoom(delta) {
      setZoom((prev) => {
        const next = Math.max(
          1,
          Math.min(3.5, Math.round((prev + delta) * 100) / 100),
        );
        if (next <= 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }

    function handlePointerDown(e) {
      if (zoom <= 1) return;
      if (e.target && e.target.closest && e.target.closest("[data-lens-box]")) {
        return;
      }
      e.preventDefault();
      if (e.currentTarget.setPointerCapture) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
      }
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      setDragging(true);
    }

    function handlePointerMove(e) {
      if (!dragRef.current.active) return;
      setPan({
        x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
      });
    }

    function handlePointerUp(e) {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setDragging(false);
      if (e.currentTarget.releasePointerCapture) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
      }
    }

    async function processUploadPayload(filename, contentBase64) {
      setErrorMsg("");
      setInfoMsg("");
      setScanning(true);
      resetZoomPan();
      setActiveQueueId("");
      try {
        const res = await fetch("/spk-local/api/ocr/extract", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-spk-token": readSpkToken(),
          },
          body: JSON.stringify({
            filename,
            contentBase64,
            docType: "supplier_receipt",
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Proses OCR gagal.");
        }

        const ext = data.extracted || {};
        setScanResult(data);
        setSupplierName(ext.supplierName || "");
        setDocNumber(ext.docNumber || "");
        setDocDate(ext.docDate || "");
        setPoRef(ext.poRef || "");
        setShowLensOverlay(Array.isArray(data.blocks) && data.blocks.length > 0);

        const matchedPoId = suggestPoId(ext, openPos);
        const nextMode = matchedPoId ? "po" : openPos.length ? "po" : "inbound";
        setReceiveMode(nextMode);
        setSelectedPoId(matchedPoId);

        const targetPo = openPos.find((po) => po.id === matchedPoId);
        const candidates =
          nextMode === "po" && targetPo
            ? targetPo.lines
                .filter((l) => l.received < l.qty - 1e-6)
                .map((l) => {
                  const mat = s.materials.find((m) => m.id === l.materialId);
                  return {
                    id: l.materialId,
                    sku: mat?.sku || "",
                    name: mat?.name || l.materialId,
                  };
                })
            : (s.materials || []).map((m) => ({
                id: m.id,
                sku: m.sku || "",
                name: m.name || m.id,
              }));

        const initialRows = (ext.items || []).map((it, idx) => ({
          key: `row_${Date.now()}_${idx}`,
          checked: true,
          supplierSku: it.supplierSku || "",
          rawName: it.rawName || "",
          qty: Number(it.qty) > 0 ? String(it.qty) : "1",
          unit: it.unit || "",
          lotOrSerial: it.lotOrSerial || "",
          materialId: "",
          needsReview: Boolean(it.needsReview),
        }));
        setRows(applySuggestedMaterials(initialRows, candidates));
      } catch (err) {
        setErrorMsg(err.message || "Gagal memproses dokumen OCR.");
      } finally {
        setScanning(false);
      }
    }

    async function handleFileSelect(ev) {
      const file = ev.target.files?.[0];
      ev.target.value = "";
      if (!file) return;
      try {
        setScanning(true);
        const { filename, contentBase64 } = await compressImageFile(file);
        await processUploadPayload(filename, contentBase64);
      } catch (err) {
        setScanning(false);
        setErrorMsg(err.message || "Gagal memproses file.");
      }
    }

    async function handleOpenLiveCamera() {
      setErrorMsg("");
      setInfoMsg("");
      const canLive =
        window.isSecureContext &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function";

      if (!canLive) {
        setInfoMsg(
          "Live Viewfinder butuh HTTPS (Cloudflare Tunnel). Membuka kamera bawaan HP…",
        );
        nativeCameraInputRef.current?.click();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        const caps = videoTrack?.getCapabilities ? videoTrack.getCapabilities() : {};
        setTorchSupported(Boolean(caps.torch));
        setTorchOn(false);
        setCameraOpen(true);
      } catch (err) {
        setInfoMsg(
          `Kamera live tidak tersedia (${err.message}). Membuka kamera bawaan…`,
        );
        nativeCameraInputRef.current?.click();
      }
    }

    async function handleToggleTorch() {
      const track = streamRef.current?.getVideoTracks?.()[0];
      if (!track || !track.applyConstraints) return;
      const next = !torchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: next }] });
        setTorchOn(next);
      } catch {}
    }

    async function handleCaptureFromCamera() {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx2d = canvas.getContext("2d");
      ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      stopCameraStream();
      await processUploadPayload(`lens-${Date.now()}.jpg`, dataUrl);
    }

    function updateRow(key, patch) {
      setRows((prev) =>
        prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
      );
    }

    function addEmptyRow() {
      setRows((prev) => [
        ...prev,
        {
          key: `row_${Date.now()}_${prev.length}`,
          checked: true,
          supplierSku: "",
          rawName: "",
          qty: "1",
          unit: "",
          lotOrSerial: "",
          materialId: "",
          needsReview: false,
        },
      ]);
    }

    function handlePoChange(nextPoId) {
      setSelectedPoId(nextPoId);
      const po = openPos.find((p) => p.id === nextPoId);
      const cands = po
        ? po.lines
            .filter((l) => l.received < l.qty - 1e-6)
            .map((l) => {
              const mat = s.materials.find((m) => m.id === l.materialId);
              return {
                id: l.materialId,
                sku: mat?.sku || "",
                name: mat?.name || l.materialId,
              };
            })
        : [];
      setRows((prev) => applySuggestedMaterials(prev, cands));
    }

    async function handleSendToPcQueue() {
      if (!scanResult) return;
      setErrorMsg("");
      setQueuing(true);
      try {
        await cmd(
          "saveOcrQueue",
          {
            fileId: scanResult.fileId,
            filename: scanResult.filename,
            previewUrl: scanResult.previewUrl,
            engine: scanResult.engine,
            supplierName,
            docNumber,
            docDate,
            poRef,
            items: rows.map((r) => ({
              supplierSku: r.supplierSku,
              rawName: r.rawName,
              qty: Number(String(r.qty).replace(",", ".")) || 1,
              unit: r.unit,
              lotOrSerial: r.lotOrSerial,
              materialId: r.materialId,
              needsReview: r.needsReview,
            })),
            blocks: scanResult.blocks || [],
            rawLines: scanResult.rawLines || [],
            warnings: scanResult.warnings || [],
            scannedBy: "HP Gudang",
          },
          `Scan SJ ${docNumber || supplierName || ""} dikirim ke Antrean Admin PC.`,
        );
        onClose();
      } catch (err) {
        setErrorMsg(err.message || "Gagal mengirim ke antrean Admin PC.");
      } finally {
        setQueuing(false);
      }
    }

    const activeRows = rows.filter((r) => r.checked);
    const qtyTotalsByMat = new Map();
    for (const r of activeRows) {
      if (!r.materialId) continue;
      const q = Number(String(r.qty).replace(",", "."));
      if (Number.isFinite(q) && q > 0) {
        qtyTotalsByMat.set(
          r.materialId,
          (qtyTotalsByMat.get(r.materialId) || 0) + q,
        );
      }
    }

    const poOverflowErrors = [];
    if (receiveMode === "po" && activePo) {
      for (const [matId, totalQ] of qtyTotalsByMat.entries()) {
        const line = activePo.lines.find((l) => l.materialId === matId);
        if (!line) continue;
        const rem = Math.max(
          0,
          Math.round((line.qty - line.received) * 10000) / 10000,
        );
        if (totalQ > rem + 1e-6) {
          const mat = s.materials.find((m) => m.id === matId);
          poOverflowErrors.push(
            `${mat?.name || matId}: total ${totalQ} melebihi sisa PO (${rem})`,
          );
        }
      }
    }

    async function handleConfirm() {
      setErrorMsg("");
      if (!activeRows.length) {
        setErrorMsg("Centang minimal satu baris barang untuk diterima.");
        return;
      }
      if (receiveMode === "po" && !selectedPoId) {
        setErrorMsg("Pilih PO terlebih dahulu atau ubah ke mode Inbound Non-PO.");
        return;
      }
      for (let i = 0; i < activeRows.length; i++) {
        const r = activeRows[i];
        if (!r.materialId) {
          setErrorMsg(
            `Baris "${r.rawName || i + 1}" belum dipetakan ke bahan Warehouse.`,
          );
          return;
        }
        const q = Number(String(r.qty).replace(",", "."));
        if (!Number.isFinite(q) || q <= 0) {
          setErrorMsg(
            `Qty pada baris "${r.rawName || i + 1}" harus lebih dari 0.`,
          );
          return;
        }
      }
      if (poOverflowErrors.length) {
        setErrorMsg(poOverflowErrors[0]);
        return;
      }

      setSubmitting(true);
      try {
        await cmd(
          "receiveOcrBatch",
          {
            mode: receiveMode,
            poId: receiveMode === "po" ? selectedPoId : "",
            queueId: activeQueueId,
            docNumber,
            supplierName,
            docDate,
            poRef,
            ocrFileId: scanResult?.fileId || "",
            rows: activeRows.map((r) => ({
              materialId: r.materialId,
              qty: Number(String(r.qty).replace(",", ".")),
              lotOrSerial: r.lotOrSerial,
              rawName: r.rawName,
            })),
          },
          `Penerimaan barang dari SJ ${docNumber || supplierName || "OCR"} berhasil dicatat ke stok Warehouse.`,
        );
        onClose();
      } catch (err) {
        setErrorMsg(err.message || "Gagal menyimpan penerimaan barang.");
      } finally {
        setSubmitting(false);
      }
    }

    const renderSelect = (value, onChange, options, placeholder) => {
      if (typeof select === "function") {
        return select(value, onChange, options, placeholder);
      }
      return h(
        "select",
        { value, onChange: (e) => onChange(e.target.value) },
        placeholder && h("option", { value: "" }, placeholder),
        options.map((o) => h("option", { key: o.id, value: o.id }, o.name)),
      );
    };

    const renderField = (labelText, control) =>
      typeof field === "function"
        ? field(labelText, control)
        : h("label", null, labelText, control);

    const isPdf = String(scanResult?.filename || "")
      .toLowerCase()
      .endsWith(".pdf");

    const modeOptions = [
      ...(openPos.length
        ? [{ id: "po", name: `Cocokkan ke PO Terbuka (${openPos.length})` }]
        : []),
      { id: "inbound", name: "Inbound Langsung (Non-PO)" },
    ];

    const poOptions = openPos.map((po) => ({
      id: po.id,
      name: `${po.number} · ${po.supplier} (${po.lines.length} item)`,
    }));

    const headerActions = h(
      "div",
      { className: "row", style: { gap: 8, alignItems: "center" } },
      health &&
        h(
          "span",
          { className: `badge ${health.ok ? "done" : "cancelled"}` },
          health.ok
            ? `Engine: ${health.engine}`
            : `OCR Offline (${health.reason || "tidak aktif"})`,
        ),
      h(
        "button",
        {
          type: "button",
          disabled: submitting || queuing,
          onClick: () => {
            stopCameraStream();
            onClose();
          },
        },
        "Tutup",
      ),
    );

    const blocks = Array.isArray(scanResult?.blocks) ? scanResult.blocks : [];

    const bodyNode = h(
      "div",
      {
        className: "pad",
        style: { display: "flex", flexDirection: "column", gap: 14 },
      },
      // Hidden file inputs (Native HP camera + normal file/PDF)
      h("input", {
        ref: nativeCameraInputRef,
        type: "file",
        accept: "image/*",
        capture: "environment",
        style: { display: "none" },
        onChange: handleFileSelect,
      }),
      h("input", {
        ref: fileInputRef,
        type: "file",
        accept: ".jpg,.jpeg,.png,.webp,.pdf,image/*,application/pdf",
        style: { display: "none" },
        onChange: handleFileSelect,
      }),
      // Action bar: Kamera Live (Lens) + Foto Kamera HP + Pilih File/PDF
      h(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            padding: "10px 12px",
            background: "#F8FAFC",
            border: "1px dashed #CBD5E1",
            borderRadius: 8,
          },
        },
        h(
          "button",
          {
            type: "button",
            className: "primary",
            disabled: scanning || submitting || (health && !health.ok),
            onClick: handleOpenLiveCamera,
          },
          "Kamera Live (Lens)",
        ),
        h(
          "button",
          {
            type: "button",
            disabled: scanning || submitting || (health && !health.ok),
            onClick: () => nativeCameraInputRef.current?.click(),
          },
          "Foto Kamera HP",
        ),
        h(
          "button",
          {
            type: "button",
            disabled: scanning || submitting || (health && !health.ok),
            onClick: () => fileInputRef.current?.click(),
          },
          "Pilih File / PDF",
        ),
        scanning &&
          h("span", { className: "muted" }, "Mengompres & membaca dokumen dengan OCR…"),
        !scanning &&
          !scanResult &&
          !cameraOpen &&
          h(
            "span",
            { className: "muted", style: { fontSize: 12 } },
            "Foto SJ via HP: konfirmasi langsung atau kirim ke Antrean Admin.",
          ),
      ),
      // Inline Live Viewfinder (Google Lens style)
      cameraOpen &&
        h(
          "div",
          {
            style: {
              border: "1px solid #0F172A",
              borderRadius: 10,
              overflow: "hidden",
              background: "#020617",
              position: "relative",
              maxWidth: 760,
            },
          },
          h("video", {
            ref: videoRef,
            autoPlay: true,
            playsInline: true,
            muted: true,
            style: {
              width: "100%",
              maxHeight: 420,
              display: "block",
              objectFit: "cover",
            },
          }),
          // Document framing guide corners
          h("div", {
            style: {
              position: "absolute",
              inset: "12% 8%",
              border: "2px dashed rgba(255,255,255,0.65)",
              borderRadius: 10,
              pointerEvents: "none",
            },
          }),
          h(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                padding: "10px 12px",
                background: "#0F172A",
                color: "#fff",
                flexWrap: "wrap",
              },
            },
            h(
              "span",
              { style: { fontSize: 12, color: "#CBD5E1" } },
              "Posisikan dokumen di bingkai lalu jepret.",
            ),
            h(
              "div",
              { className: "row", style: { gap: 8 } },
              torchSupported &&
                h(
                  "button",
                  { type: "button", onClick: handleToggleTorch },
                  torchOn ? "Matikan Senter" : "Nyalakan Senter",
                ),
              h(
                "button",
                { type: "button", onClick: stopCameraStream },
                "Batal",
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "primary",
                  onClick: handleCaptureFromCamera,
                },
                "Jepret & Scan OCR",
              ),
            ),
          ),
        ),
      infoMsg &&
        h(
          "div",
          {
            style: {
              padding: "8px 12px",
              borderRadius: 8,
              background: "#EFF8FF",
              color: "#175CD3",
              border: "1px solid #B2DDFF",
              fontSize: 12,
            },
          },
          infoMsg,
        ),
      errorMsg &&
        h(
          "div",
          {
            style: {
              padding: "10px 12px",
              borderRadius: 8,
              background: "#FEF3F2",
              color: "#B42318",
              border: "1px solid #FECDCA",
              fontSize: 13,
            },
          },
          errorMsg,
        ),
      (scanResult?.warnings || []).length > 0 &&
        h(
          "div",
          {
            style: {
              padding: "8px 12px",
              borderRadius: 8,
              background: "#FFFAEB",
              color: "#B54708",
              border: "1px solid #FEDF89",
              fontSize: 12,
            },
          },
          scanResult.warnings.join(" • "),
        ),
      scanResult &&
        h(
          React.Fragment,
          null,
          h(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "minmax(340px, 1.05fr) minmax(360px, 1fr)",
                gap: 16,
                alignItems: "start",
              },
            },
            // Left: Preview with Zoom/Pan + Lens Text Overlay
            h(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 8 } },
              !isPdf &&
                h(
                  "div",
                  {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    },
                  },
                  h(
                    "div",
                    { className: "row", style: { gap: 6, alignItems: "center" } },
                    h(
                      "button",
                      {
                        type: "button",
                        disabled: zoom <= 1,
                        onClick: () => stepZoom(-0.5),
                      },
                      "−",
                    ),
                    h(
                      "span",
                      {
                        className: "mono",
                        style: { minWidth: 46, textAlign: "center" },
                      },
                      `${Math.round(zoom * 100)}%`,
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        disabled: zoom >= 3.5,
                        onClick: () => stepZoom(0.5),
                      },
                      "+",
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        disabled: zoom === 1 && pan.x === 0 && pan.y === 0,
                        onClick: resetZoomPan,
                      },
                      "Reset",
                    ),
                    blocks.length > 0 &&
                      h(
                        "button",
                        {
                          type: "button",
                          className: showLensOverlay ? "primary" : "",
                          onClick: () => setShowLensOverlay((v) => !v),
                        },
                        showLensOverlay ? "Sorot Teks: ON" : "Sorot Teks: OFF",
                      ),
                  ),
                  h(
                    "span",
                    { className: "muted", style: { fontSize: 12 } },
                    copiedText
                      ? `Disalin: "${copiedText}"`
                      : zoom > 1
                        ? "Tahan & geser foto"
                        : "Klik teks untuk salin · Klik 2x zoom",
                  ),
                ),
              h(
                "div",
                {
                  onPointerDown: isPdf ? undefined : handlePointerDown,
                  onPointerMove: isPdf ? undefined : handlePointerMove,
                  onPointerUp: isPdf ? undefined : handlePointerUp,
                  onPointerCancel: isPdf ? undefined : handlePointerUp,
                  onDoubleClick: isPdf
                    ? undefined
                    : () => {
                        if (zoom > 1) resetZoomPan();
                        else setZoom(2);
                      },
                  style: {
                    border: "1px solid #E2E8F0",
                    borderRadius: 8,
                    overflow: "hidden",
                    background: "#0F172A",
                    height: 360,
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    userSelect: "none",
                    touchAction: isPdf ? "auto" : "none",
                    cursor: isPdf
                      ? "default"
                      : zoom > 1
                        ? dragging
                          ? "grabbing"
                          : "grab"
                        : "zoom-in",
                  },
                },
                isPdf
                  ? h("iframe", {
                      src: scanResult.previewUrl,
                      style: { width: "100%", height: "100%", border: "none" },
                      title: "Preview PDF SJ",
                    })
                  : h(
                      "div",
                      {
                        style: {
                          position: "relative",
                          display: "inline-block",
                          maxWidth: "100%",
                          maxHeight: "100%",
                          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                          transformOrigin: "center center",
                          transition: dragging
                            ? "none"
                            : "transform 0.12s ease-out",
                        },
                      },
                      h("img", {
                        src: scanResult.previewUrl,
                        alt: "Preview SJ Supplier",
                        draggable: false,
                        style: {
                          maxWidth: "100%",
                          maxHeight: 356,
                          display: "block",
                          pointerEvents: "none",
                        },
                      }),
                      showLensOverlay &&
                        blocks.map((b, idx) =>
                          h("button", {
                            key: idx,
                            type: "button",
                            "data-lens-box": "1",
                            title: `${b.text} (klik untuk salin)`,
                            onClick: (ev) => {
                              ev.stopPropagation();
                              if (navigator.clipboard?.writeText) {
                                navigator.clipboard.writeText(b.text).catch(() => {});
                              }
                              setCopiedText(
                                String(b.text || "").slice(0, 32),
                              );
                            },
                            style: {
                              position: "absolute",
                              left: `${(b.x || 0) * 100}%`,
                              top: `${(b.y || 0) * 100}%`,
                              width: `${Math.max(0.01, b.w || 0) * 100}%`,
                              height: `${Math.max(0.012, b.h || 0) * 100}%`,
                              padding: 0,
                              margin: 0,
                              background: "rgba(59, 130, 246, 0.16)",
                              border: "1px solid rgba(96, 165, 250, 0.7)",
                              borderRadius: 2,
                              cursor: "pointer",
                            },
                          }),
                        ),
                    ),
              ),
              h(
                "div",
                null,
                h(
                  "button",
                  {
                    type: "button",
                    className: "link",
                    onClick: () => setShowRaw((v) => !v),
                  },
                  showRaw
                    ? "Sembunyikan Teks Mentah OCR"
                    : "Lihat Teks Mentah OCR",
                ),
                showRaw &&
                  h(
                    "pre",
                    {
                      style: {
                        marginTop: 6,
                        padding: 8,
                        background: "#F1F5F9",
                        borderRadius: 6,
                        fontSize: 11,
                        maxHeight: 180,
                        overflow: "auto",
                        whiteSpace: "pre-wrap",
                      },
                    },
                    (scanResult.rawLines || []).join("\n"),
                  ),
              ),
            ),
            // Right: Metadata + Tujuan Penerimaan
            h(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 12 } },
              h(
                "div",
                { className: "grid2" },
                renderField(
                  "Supplier",
                  h("input", {
                    value: supplierName,
                    onChange: (e) => setSupplierName(e.target.value),
                    placeholder: "Nama supplier",
                  }),
                ),
                renderField(
                  "Nomor Surat Jalan",
                  h("input", {
                    value: docNumber,
                    onChange: (e) => setDocNumber(e.target.value),
                    placeholder: "No. SJ / Delivery Slip",
                  }),
                ),
                renderField(
                  "Tanggal SJ",
                  h("input", {
                    type: "date",
                    value: docDate,
                    onChange: (e) => setDocDate(e.target.value),
                  }),
                ),
                renderField(
                  "Ref. PO di SJ",
                  h("input", {
                    value: poRef,
                    onChange: (e) => setPoRef(e.target.value),
                    placeholder: "Contoh: DFT.75310",
                  }),
                ),
              ),
              h(
                "div",
                {
                  className: "grid2",
                  style: {
                    padding: 12,
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: 8,
                  },
                },
                renderField(
                  "Tujuan Penerimaan",
                  renderSelect(
                    receiveMode,
                    (nextMode) => {
                      setReceiveMode(nextMode);
                      if (nextMode === "inbound") {
                        setRows((prev) =>
                          applySuggestedMaterials(
                            prev,
                            (s.materials || []).map((m) => ({
                              id: m.id,
                              sku: m.sku || "",
                              name: m.name || m.id,
                            })),
                          ),
                        );
                      }
                    },
                    modeOptions,
                    "Pilih tujuan…",
                  ),
                ),
                receiveMode === "po"
                  ? renderField(
                      "Pilih PO Terbuka",
                      renderSelect(
                        selectedPoId,
                        handlePoChange,
                        poOptions,
                        "— Pilih Nomor PO —",
                      ),
                    )
                  : h(
                      "div",
                      {
                        className: "muted",
                        style: { alignSelf: "center", fontSize: 12 },
                      },
                      "Stok langsung masuk ke Warehouse dengan tipe transaksi Inbound + referensi SJ.",
                    ),
              ),
            ),
          ),
          poOverflowErrors.length > 0 &&
            h(
              "div",
              {
                style: {
                  padding: "8px 10px",
                  borderRadius: 6,
                  background: "#FEF3F2",
                  color: "#B42318",
                  fontSize: 12,
                },
              },
              poOverflowErrors.join(" | "),
            ),
          // Full-width bottom table
          h(
            "div",
            {
              style: {
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                overflow: "visible",
              },
            },
            h(
              "table",
              { style: { margin: 0, width: "100%" } },
              h(
                "thead",
                null,
                h(
                  "tr",
                  null,
                  h("th", { style: { width: 36 } }, "✓"),
                  h(
                    "th",
                    { style: { minWidth: 280 } },
                    "Barang di SJ & Lot/EXP",
                  ),
                  h("th", { style: { width: 110 } }, "Qty"),
                  h(
                    "th",
                    { style: { minWidth: 300 } },
                    "Peta Bahan Warehouse / PO",
                  ),
                  h("th", { style: { width: 44 } }, ""),
                ),
              ),
              h(
                "tbody",
                null,
                rows.map((r) =>
                  h(
                    "tr",
                    {
                      key: r.key,
                      style: r.needsReview
                        ? { background: "#FFFAEB" }
                        : undefined,
                    },
                    h(
                      "td",
                      null,
                      h("input", {
                        type: "checkbox",
                        checked: r.checked,
                        onChange: (e) =>
                          updateRow(r.key, { checked: e.target.checked }),
                      }),
                    ),
                    h(
                      "td",
                      null,
                      h("input", {
                        value: r.rawName,
                        onChange: (e) =>
                          updateRow(r.key, { rawName: e.target.value }),
                        placeholder: "Nama barang SJ",
                        style: { width: "100%", marginBottom: 4 },
                      }),
                      h(
                        "div",
                        {
                          style: {
                            display: "flex",
                            gap: 8,
                            alignItems: "center",
                          },
                        },
                        r.supplierSku &&
                          h(
                            "span",
                            {
                              className: "mono muted",
                              style: { fontSize: 11, whiteSpace: "nowrap" },
                            },
                            r.supplierSku,
                          ),
                        h("input", {
                          value: r.lotOrSerial,
                          onChange: (e) =>
                            updateRow(r.key, { lotOrSerial: e.target.value }),
                          placeholder: "Lot / EXP / Serial (opsional)",
                          style: { width: "100%", fontSize: 12 },
                        }),
                      ),
                    ),
                    h(
                      "td",
                      null,
                      h("input", {
                        type: "number",
                        step: "any",
                        min: "0.0001",
                        value: r.qty,
                        onChange: (e) =>
                          updateRow(r.key, { qty: e.target.value }),
                        style: { width: 88 },
                      }),
                      r.unit &&
                        h(
                          "div",
                          {
                            className: "muted",
                            style: { fontSize: 11, marginTop: 2 },
                          },
                          r.unit,
                        ),
                    ),
                    h(
                      "td",
                      null,
                      renderSelect(
                        r.materialId,
                        (val) => updateRow(r.key, { materialId: val }),
                        materialOptions,
                        "— Pilih Bahan Warehouse —",
                      ),
                    ),
                    h(
                      "td",
                      null,
                      h(
                        "button",
                        {
                          type: "button",
                          className: "link",
                          onClick: () =>
                            setRows((prev) =>
                              prev.filter((item) => item.key !== r.key),
                            ),
                        },
                        "×",
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          h(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              },
            },
            h(
              "button",
              { type: "button", onClick: addEmptyRow },
              "+ Tambah Baris",
            ),
            h(
              "div",
              { className: "row", style: { gap: 8 } },
              !activeQueueId &&
                h(
                  "button",
                  {
                    type: "button",
                    disabled: busy || queuing || submitting,
                    onClick: handleSendToPcQueue,
                  },
                  queuing ? "Mengirim…" : "Kirim ke Antrean Admin",
                ),
              h(
                "button",
                {
                  type: "button",
                  className: "primary",
                  disabled: busy || submitting || queuing || !activeRows.length,
                  onClick: handleConfirm,
                },
                submitting
                  ? "Menyimpan…"
                  : `Konfirmasi Terima (${activeRows.length} baris)`,
              ),
            ),
          ),
        ),
    );

    if (typeof panel === "function") {
      return panel(
        activeQueueId
          ? "Verifikasi Scan SJ (OCR)"
          : "Scan SJ Supplier (OCR)",
        bodyNode,
        headerActions,
      );
    }

    return h(
      "section",
      { className: "panel" },
      h(
        "header",
        null,
        h(
          "h2",
          null,
          activeQueueId
            ? "Review Scan SJ dari HP (OCR)"
            : "Scan / Upload Surat Jalan Supplier (OCR)",
        ),
        headerActions,
      ),
      bodyNode,
    );
  };
})();
