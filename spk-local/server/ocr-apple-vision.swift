import Foundation
import Vision
import AppKit
import PDFKit
import CoreGraphics

struct OcrBlock: Encodable {
    let text: String
    let x: Double
    let y: Double
    let w: Double
    let h: Double
    let confidence: Float
}

struct OcrPage: Encodable {
    let page: Int
    let width: Int
    let height: Int
    let blocks: [OcrBlock]
}

struct OcrOutput: Encodable {
    let ok: Bool
    let engine: String
    let pages: [OcrPage]
    let error: String?
}

func emit(_ output: OcrOutput) {
    let encoder = JSONEncoder()
    if let data = try? encoder.encode(output),
       let json = String(data: data, encoding: .utf8) {
        print(json)
    } else {
        print("{\"ok\":false,\"engine\":\"apple-vision\",\"pages\":[],\"error\":\"JSON encode error\"}")
    }
}

func recognizeImage(_ cgImage: CGImage, pageNum: Int) throws -> OcrPage {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    request.recognitionLanguages = ["id-ID", "en-US"]
    if #available(macOS 13.0, *) {
        request.automaticallyDetectsLanguage = true
    }

    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    try handler.perform([request])

    var blocks: [OcrBlock] = []
    if let observations = request.results {
        for obs in observations {
            guard let candidate = obs.topCandidates(1).first else { continue }
            let box = obs.boundingBox
            // Vision boundingBox uses bottom-left origin; normalize y to top-down 0..1
            let topY = max(0.0, min(1.0, 1.0 - (box.origin.y + box.size.height)))
            blocks.append(OcrBlock(
                text: candidate.string,
                x: Double(box.origin.x),
                y: Double(topY),
                w: Double(box.size.width),
                h: Double(box.size.height),
                confidence: candidate.confidence
            ))
        }
    }

    blocks.sort { a, b in
        if abs(a.y - b.y) < 0.012 {
            return a.x < b.x
        }
        return a.y < b.y
    }

    return OcrPage(
        page: pageNum,
        width: cgImage.width,
        height: cgImage.height,
        blocks: blocks
    )
}

func renderPdfPage(_ pdfPage: PDFPage, dpi: CGFloat = 200.0) -> CGImage? {
    let bounds = pdfPage.bounds(for: .mediaBox)
    let scale = dpi / 72.0
    let width = max(1, Int(bounds.width * scale))
    let height = max(1, Int(bounds.height * scale))
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGImageAlphaInfo.premultipliedLast.rawValue
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: bitmapInfo
    ) else {
        return nil
    }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    ctx.scaleBy(x: scale, y: scale)
    pdfPage.draw(with: .mediaBox, to: ctx)
    return ctx.makeImage()
}

func loadCGImageRespectingOrientation(url: URL) -> CGImage? {
    guard let nsImage = NSImage(contentsOf: url) else { return nil }
    var rect = NSRect(origin: .zero, size: nsImage.size)
    return nsImage.cgImage(forProposedRect: &rect, context: nil, hints: nil)
}

let args = CommandLine.arguments
guard args.count >= 2 else {
    emit(OcrOutput(ok: false, engine: "apple-vision", pages: [], error: "Usage: ocr-apple-vision <file-path>"))
    exit(1)
}

let filePath = args[1]
let url = URL(fileURLWithPath: filePath)
guard FileManager.default.fileExists(atPath: filePath) else {
    emit(OcrOutput(ok: false, engine: "apple-vision", pages: [], error: "File not found: \(filePath)"))
    exit(1)
}

do {
    var pages: [OcrPage] = []
    if url.pathExtension.lowercased() == "pdf" {
        guard let doc = PDFDocument(url: url) else {
            emit(OcrOutput(ok: false, engine: "apple-vision", pages: [], error: "Failed to open PDF"))
            exit(1)
        }
        let maxPages = min(doc.pageCount, 20)
        for idx in 0..<maxPages {
            if let pdfPage = doc.page(at: idx), let cgImg = renderPdfPage(pdfPage) {
                pages.append(try recognizeImage(cgImg, pageNum: idx + 1))
            }
        }
    } else {
        guard let cgImg = loadCGImageRespectingOrientation(url: url) else {
            emit(OcrOutput(ok: false, engine: "apple-vision", pages: [], error: "Failed to decode image"))
            exit(1)
        }
        pages.append(try recognizeImage(cgImg, pageNum: 1))
    }

    emit(OcrOutput(ok: true, engine: "apple-vision", pages: pages, error: nil))
} catch {
    emit(OcrOutput(ok: false, engine: "apple-vision", pages: [], error: error.localizedDescription))
    exit(1)
}
