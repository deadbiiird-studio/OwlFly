import Foundation
import Vision
import CoreGraphics

guard CommandLine.arguments.count == 2 else {
    fputs("Usage: recognize-menu SCREENSHOT\n", stderr)
    exit(2)
}
let screenshot = URL(fileURLWithPath: CommandLine.arguments[1])
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["en-US"]
// Vision coordinates start at the bottom left. Restrict recognition to the
// centered Fly control area, below the stylized wordmark and above the roofs.
// A wordmark alone, a splash or the simulator home screen must not pass.
request.regionOfInterest = CGRect(x: 0.15, y: 0.17, width: 0.70, height: 0.31)
try VNImageRequestHandler(url: screenshot).perform([request])
let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
let menuVisible = text.contains { line in
    line.range(of: #"^\s*Fly(?:\s*[▶►▸>])?\s*$"#, options: [.regularExpression, .caseInsensitive]) != nil
}
print("Fly control region OCR: \(text)")
exit(menuVisible ? 0 : 1)
