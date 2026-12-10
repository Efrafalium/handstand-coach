import Foundation
import Network

/// Serves the bundled web app on http://127.0.0.1 so the page is a secure context
/// (camera via getUserMedia, ES modules, WebAssembly) and works fully offline.
final class LocalServer {
    static let shared = LocalServer()
    static let port: UInt16 = 47821 // fixed, so localStorage/IndexedDB keep the same origin
    static let url = URL(string: "http://127.0.0.1:\(port)/index.html")!

    private var listener: NWListener?
    private let queue = DispatchQueue(label: "handstand.local-server", attributes: .concurrent)
    private let lock = NSLock()
    private let root = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true).standardizedFileURL

    func start() {
        lock.lock(); defer { lock.unlock() }
        if let l = listener {
            switch l.state { case .failed, .cancelled: l.cancel(); listener = nil
            default: return }
        }
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: Self.port)!)
        guard let l = try? NWListener(using: params) else { return }
        l.newConnectionHandler = { [weak self] c in self?.handle(c) }
        l.stateUpdateHandler = { [weak self] state in
            if case .failed = state {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self?.start() }
            }
        }
        l.start(queue: queue)
        listener = l
    }

    private func handle(_ c: NWConnection) {
        c.start(queue: queue)
        receive(c, buffer: Data())
    }

    private func receive(_ c: NWConnection, buffer: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, error in
            guard let self else { return c.cancel() }
            var buf = buffer
            if let data { buf.append(data) }
            if let end = buf.range(of: Data("\r\n\r\n".utf8)) {
                self.respond(c, head: String(decoding: buf[..<end.lowerBound], as: UTF8.self))
            } else if error != nil || done || buf.count > 65536 {
                c.cancel()
            } else {
                self.receive(c, buffer: buf)
            }
        }
    }

    private func respond(_ c: NWConnection, head: String) {
        let line = head.components(separatedBy: "\r\n").first?.split(separator: " ") ?? []
        guard line.count >= 2, line[0] == "GET" || line[0] == "HEAD" else {
            return send(c, status: "405 Method Not Allowed", type: "text/plain", body: Data(), length: 0)
        }
        var path = String(line[1]).components(separatedBy: "?")[0].components(separatedBy: "#")[0]
        path = path.removingPercentEncoding ?? path
        if path.hasSuffix("/") { path += "index.html" }
        let file = root.appendingPathComponent(String(path.drop(while: { $0 == "/" }))).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            return send(c, status: "404 Not Found", type: "text/plain", body: Data("Not found".utf8), length: 9)
        }
        send(c, status: "200 OK", type: Self.mime(file.pathExtension), body: line[0] == "HEAD" ? Data() : data, length: data.count)
    }

    private func send(_ c: NWConnection, status: String, type: String, body: Data, length: Int) {
        var out = Data(("HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(length)\r\n" +
                        "Cache-Control: no-cache\r\nConnection: close\r\n\r\n").utf8)
        out.append(body)
        c.send(content: out, completion: .contentProcessed { _ in c.cancel() })
    }

    private static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "wasm": return "application/wasm"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        default: return "application/octet-stream"
        }
    }
}
