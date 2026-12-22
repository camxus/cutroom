import Foundation
import Network
import UniformTypeIdentifiers

/// Serves the bundled screens on this Mac only. Byte ranges let video and audio seek.
final class Server {
    static let port: UInt16 = 47831   // fixed: saved data belongs to this address
    private let root: URL
    private var listener: NWListener?
    init(root: URL) { self.root = root.standardizedFileURL }

    func start(ready: @escaping (Bool) -> Void) {
        let p = NWParameters.tcp
        p.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: Self.port)!)
        p.allowLocalEndpointReuse = true
        guard let l = try? NWListener(using: p) else { return ready(false) }
        l.stateUpdateHandler = { state in
            if case .ready = state { ready(true) }
            if case .failed = state { ready(false) }
        }
        l.newConnectionHandler = { [weak self] c in c.start(queue: .global()); self?.receive(c, Data()) }
        l.start(queue: .main)
        listener = l
    }

    private func receive(_ c: NWConnection, _ buffer: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, done, error in
            let all = buffer + (data ?? Data())
            if all.range(of: Data("\r\n\r\n".utf8)) != nil { self.respond(c, String(decoding: all, as: UTF8.self)) }
            else if done || error != nil || all.count > 65536 { c.cancel() }
            else { self.receive(c, all) }
        }
    }

    private func respond(_ c: NWConnection, _ request: String) {
        let lines = request.components(separatedBy: "\r\n")
        let target = lines[0].split(separator: " ").dropFirst().first.map(String.init) ?? "/"
        let path = String(target.prefix { $0 != "?" }).removingPercentEncoding ?? "/"
        var file = root.appendingPathComponent(path == "/" ? "index.html" : path).standardizedFileURL
        if file.pathExtension.isEmpty { file.appendPathExtension("html") }
        guard file.path.hasPrefix(root.path + "/"), let body = try? Data(contentsOf: file, options: .mappedIfSafe), !body.isEmpty else {
            return send(c, "404 Not Found", [], Data())
        }
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        var headers = ["Content-Type: \(type)", "Accept-Ranges: bytes"]
        if let range = lines.first(where: { $0.lowercased().hasPrefix("range: bytes=") }) {
            let parts = range.dropFirst(13).split(separator: "-", omittingEmptySubsequences: false).map { Int($0) }
            let first = parts.first ?? nil, last = parts.count > 1 ? parts[1] : nil
            let from = first ?? max(0, body.count - (last ?? 0))
            let to = first == nil ? body.count - 1 : min(last ?? body.count - 1, body.count - 1)
            if from <= to {
                headers.append("Content-Range: bytes \(from)-\(to)/\(body.count)")
                return send(c, "206 Partial Content", headers, body.subdata(in: from..<(to + 1)))
            }
        }
        send(c, "200 OK", headers, body)
    }

    private func send(_ c: NWConnection, _ status: String, _ headers: [String], _ body: Data) {
        let head = (["HTTP/1.1 \(status)", "Content-Length: \(body.count)", "Connection: close"] + headers).joined(separator: "\r\n")
        c.send(content: Data((head + "\r\n\r\n").utf8) + body, completion: .contentProcessed { _ in c.cancel() })
    }
}
