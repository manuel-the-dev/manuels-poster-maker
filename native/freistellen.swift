import CoreImage
import Foundation
import ImageIO
import Vision

// Freistellen mit den Bordmitteln von macOS: Bild auf die Standardeingabe, Maske als Graustufen-PNG auf die Standardausgabe.
// Auf dem Fehlerkanal steht das größte Gesicht: x y b h, relativ zum Bild, Ursprung oben links.
func stop(_ code: Int32, _ text: String) -> Never { FileHandle.standardError.write(Data(text.utf8)); exit(code) }

let data = FileHandle.standardInput.readDataToEndOfFile()
guard let source = CGImageSourceCreateWithData(data as CFData, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { stop(2, "Bild unlesbar") }
let handler = VNImageRequestHandler(cgImage: image, options: [:])
let subjects = VNGenerateForegroundInstanceMaskRequest(), faces = VNDetectFaceRectanglesRequest()
do { try handler.perform([subjects]) } catch { stop(3, "\(error)") }
guard let found = subjects.results?.first, !found.allInstances.isEmpty else { stop(4, "leer") }

// Kleine Nebenmotive wie Publikum weglassen
var area = [Int: Int]()
let labels = found.instanceMask
CVPixelBufferLockBaseAddress(labels, .readOnly)
let row = CVPixelBufferGetBytesPerRow(labels), base = CVPixelBufferGetBaseAddress(labels)!.assumingMemoryBound(to: UInt8.self)
for y in 0..<CVPixelBufferGetHeight(labels) { for x in 0..<CVPixelBufferGetWidth(labels) { area[Int(base[y * row + x]), default: 0] += 1 } }
CVPixelBufferUnlockBaseAddress(labels, .readOnly)
let most = found.allInstances.map { area[$0] ?? 0 }.max() ?? 0
let keep = IndexSet(found.allInstances.filter { Double(area[$0] ?? 0) >= Double(most) * 0.3 })

do {
  let mask = try found.generateScaledMaskForImage(forInstances: keep.isEmpty ? found.allInstances : keep, from: handler)
  try? handler.perform([faces])
  let face = (faces.results ?? []).max { $0.boundingBox.width * $0.boundingBox.height < $1.boundingBox.width * $1.boundingBox.height }?.boundingBox
  guard let png = CIContext(options: [.workingColorSpace: NSNull()]).pngRepresentation(of: CIImage(cvPixelBuffer: mask), format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!) else { stop(5, "PNG") }
  if let f = face { FileHandle.standardError.write(Data("\(f.minX) \(1 - f.maxY) \(f.width) \(f.height)".utf8)) }
  FileHandle.standardOutput.write(png)
} catch { stop(6, "\(error)") }
