import MultipeerConnectivity
import UIKit
import WebKit

/// Two-camera mode: a direct phone-to-phone link (Wi-Fi / Bluetooth, no internet, no server).
/// The page talks to it through `window.webkit.messageHandlers.peer` and gets events via `window.__peerEvent(...)`.
/// Only skeleton points travel over the link; video stays on each device.
final class PeerLink: NSObject, WKScriptMessageHandler, MCSessionDelegate,
    MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate {
    static let serviceType = "hscoach"
    weak var webView: WKWebView?

    private let me = MCPeerID(displayName: UIDevice.current.name)
    private var session: MCSession?
    private var advertiser: MCNearbyServiceAdvertiser?
    private var browser: MCNearbyServiceBrowser?
    private var found: [String: MCPeerID] = [:]

    // MARK: page → native
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "host":
            stop(); newSession()
            advertiser = MCNearbyServiceAdvertiser(peer: me, discoveryInfo: nil, serviceType: Self.serviceType)
            advertiser?.delegate = self
            advertiser?.startAdvertisingPeer()
        case "join":
            stop(); newSession()
            browser = MCNearbyServiceBrowser(peer: me, serviceType: Self.serviceType)
            browser?.delegate = self
            browser?.startBrowsingForPeers()
        case "connect":
            if let id = body["id"] as? String, let peer = found[id], let s = session {
                browser?.invitePeer(peer, to: s, withContext: nil, timeout: 20)
            }
        case "send":
            guard let s = session, !s.connectedPeers.isEmpty, let text = body["data"] as? String else { return }
            let mode: MCSessionSendDataMode = (body["reliable"] as? Bool ?? true) ? .reliable : .unreliable
            try? s.send(Data(text.utf8), toPeers: s.connectedPeers, with: mode)
        case "stop":
            stop()
        default: break
        }
    }

    private func newSession() {
        let s = MCSession(peer: me, securityIdentity: nil, encryptionPreference: .required)
        s.delegate = self
        session = s
    }

    func stop() {
        advertiser?.stopAdvertisingPeer(); advertiser = nil
        browser?.stopBrowsingForPeers(); browser = nil
        session?.disconnect(); session = nil
        found = [:]
    }

    // MARK: native → page
    private func emit(_ event: [String: Any]) {
        guard let json = try? JSONSerialization.data(withJSONObject: event),
              let text = String(data: json, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript("window.__peerEvent && window.__peerEvent(\(text))")
        }
    }

    // MARK: MCSessionDelegate
    func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
        let name = ["disconnected", "connecting", "connected"][min(state.rawValue, 2)]
        emit(["type": "state", "state": name, "name": peerID.displayName])
        if state == .connected { advertiser?.stopAdvertisingPeer(); browser?.stopBrowsingForPeers() }
    }

    func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {
        if let text = String(data: data, encoding: .utf8) { emit(["type": "msg", "data": text]) }
    }

    func session(_ session: MCSession, didReceive stream: InputStream, withName streamName: String, fromPeer peerID: MCPeerID) {}
    func session(_ session: MCSession, didStartReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, with progress: Progress) {}
    func session(_ session: MCSession, didFinishReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, at localURL: URL?, withError error: Error?) {}

    // MARK: host side: accept one partner
    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peerID: MCPeerID,
                    withContext context: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void) {
        let free = session?.connectedPeers.isEmpty ?? false
        invitationHandler(free, free ? session : nil)
    }

    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: Error) {
        emit(["type": "error", "message": error.localizedDescription])
    }

    // MARK: partner side: list hosts nearby
    func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?) {
        let id = "\(peerID.displayName)#\(peerID.hash)"
        found[id] = peerID
        emit(["type": "found", "id": id, "name": peerID.displayName])
    }

    func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
        let id = "\(peerID.displayName)#\(peerID.hash)"
        found[id] = nil
        emit(["type": "lost", "id": id])
    }

    func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: Error) {
        emit(["type": "error", "message": error.localizedDescription])
    }
}
