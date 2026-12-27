# Local dependencies

Vendored to keep the SPK workspace usable without CDN scripts at runtime.

- React / ReactDOM 18.3.1 UMD production, MIT; downloaded from unpkg.com.
- SheetJS CE 0.20.3 browser build, Apache-2.0; cdn.sheetjs.com.
- QRCode.js 1.0.0, MIT; cdnjs.cloudflare.com (davidshimjs/qrcodejs).
- Inter and JetBrains Mono variable Latin WOFF2, SIL Open Font License; Fontsource/jsDelivr.
- ERP tokens/components copied from the local ERP project; see ../reference/erp-source.md.

Original license headers in distributed JS are preserved. The font paths in
ERP tokens are adapted to local WOFF2 files; no remote API or Firebase is used.
