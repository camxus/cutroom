import AppKit
import WebKit

/// Blurs the page while minimising or zooming.
final class VeilWindow: NSWindow {
    var veil: ((Bool) -> Void)?
    var presize: ((NSSize) -> Void)?
    var fill: (() -> Void)?
    private var restoreFrame: NSRect?

    override func miniaturize(_ sender: Any?) {
        veil?(true)
        super.miniaturize(sender)
    }

    // The standard zoom blocks the app, so the page could only resize after it finished.
    // Here the page is laid out at its larger size first, and the window edge then reveals it.
    override func zoom(_ sender: Any?) {
        guard let area = screen?.visibleFrame else { return super.zoom(sender) }
        let zoomed = abs(frame.width - area.width) < 2 && abs(frame.height - area.height) < 2
        let width = min(1280, area.width), height = min(820, area.height)
        let fallback = NSRect(x: area.midX - width / 2, y: area.midY - height / 2, width: width, height: height)
        let target = zoomed ? (restoreFrame ?? fallback) : area
        if !zoomed { restoreFrame = frame }
        glide(to: target)
    }

    private var gliding = false

    func glide(to target: NSRect) {
        gliding = true
        veil?(true)
        presize?(NSSize(width: max(frame.width, target.width), height: max(frame.height, target.height)))
        NSAnimationContext.runAnimationGroup({ context in
            context.duration = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 0 : 0.25
            self.animator().setFrame(target, display: true)
        }, completionHandler: {
            self.gliding = false
            self.fill?()
            self.veil?(false)
        })
    }

    // Catches any other animated resize the system asks for.
    override func setFrame(_ frameRect: NSRect, display displayFlag: Bool, animate animateFlag: Bool) {
        if animateFlag && !gliding && frameRect.size != frame.size { glide(to: frameRect) }
        else { super.setFrame(frameRect, display: displayFlag, animate: animateFlag) }
    }

    /// Double-clicking an edge or corner stretches those sides to the screen. False if not on an edge.
    func stretch(from point: NSPoint) -> Bool {
        guard styleMask.contains(.resizable), !styleMask.contains(.fullScreen), let area = screen?.visibleFrame else { return false }
        let grip: CGFloat = 8
        var target = frame
        if point.x <= grip { target.size.width = frame.maxX - area.minX; target.origin.x = area.minX }
        if point.x >= frame.width - grip { target.size.width = area.maxX - frame.minX }
        if point.y <= grip { target.size.height = frame.maxY - area.minY; target.origin.y = area.minY }
        if point.y >= frame.height - grip { target.size.height = area.maxY - frame.minY }
        if target == frame { return false }
        glide(to: target)
        return true
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKUIDelegate {
    var window: NSWindow!
    var web: WKWebView!
    private var lastMouseDown: NSEvent?
    private var revealed = false
    private let glass = NSVisualEffectView()
    // Light-mode materials differ a lot between macOS versions, so the View menu lets you compare them.
    private let materials: [(String, NSVisualEffectView.Material)] = [("Clear Glass", .hudWindow), ("Soft Glass", .popover), ("System Sidebar", .sidebar)]

    @objc private func pickGlass(_ item: NSMenuItem) {
        glass.material = materials[item.tag].1
        UserDefaults.standard.set(item.tag, forKey: "glass")
        item.menu?.items.forEach { $0.state = $0 == item ? .on : .off }
    }
    let server = Server(root: Bundle.main.resourceURL!.appendingPathComponent("web"))

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        // The web view receives clicks first, so keep the event needed to drag the window.
        NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { [weak self] event in
            self?.lastMouseDown = event
            if event.clickCount == 2, let window = event.window as? VeilWindow, window.stretch(from: event.locationInWindow) {
                return nil   // handled here, so the system does not also resize
            }
            return event
        }
        let veilWindow = VeilWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        veilWindow.veil = { [weak self] on in self?.setResizing(on) }
        veilWindow.presize = { [weak self] size in self?.presize(size) }
        veilWindow.fill = { [weak self] in self?.fill() }
        window = veilWindow
        window.title = "Cutroom"
        window.delegate = self
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.appearance = NSAppearance(named: .aqua)
        window.minSize = NSSize(width: 900, height: 600)

        window.isOpaque = false
        window.backgroundColor = .clear
        glass.state = .active
        glass.material = materials[savedGlass].1
        glass.blendingMode = .behindWindow
        window.contentView = glass

        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "native")
        web = WKWebView(frame: glass.bounds, configuration: config)
        web.autoresizingMask = [.width, .height]
        web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")   // lets the glass show through
        web.underPageBackgroundColor = .clear
        glass.addSubview(web)

        window.center()
        window.setFrameAutosaveName("main")
        window.alphaValue = 0   // stays unseen until the screens are drawn, so bare glass never shows
        window.makeKeyAndOrderFront(nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.reveal() }   // in case the page never reports
        NSApp.activate(ignoringOtherApps: true)

        server.start { ok in
            if ok { self.web.load(URLRequest(url: URL(string: "http://localhost:\(Server.port)/")!)) }
            else {
                let alert = NSAlert()
                alert.messageText = "Cutroom could not start. Another copy may be open."
                alert.runModal()
                NSApp.terminate(nil)
            }
        }
    }

    private func reveal() {
        guard !revealed else { return }
        revealed = true
        NSAnimationContext.runAnimationGroup {
            $0.duration = 0.3
            window.animator().alphaValue = 1
        }
    }

    /// Gives the page a fixed size, pinned to the top left, while the window animates around it.
    private func presize(_ size: NSSize) {
        guard let parent = web.superview else { return }
        web.autoresizingMask = [.minYMargin]
        web.frame = NSRect(x: 0, y: parent.bounds.height - size.height, width: size.width, height: size.height)
    }
    private func fill() {
        guard let parent = web.superview else { return }
        web.frame = parent.bounds
        web.autoresizingMask = [.width, .height]
    }

    // Blur the page while the window is being resized.
    private func setResizing(_ on: Bool) {
        web?.evaluateJavaScript("document.documentElement.classList.toggle('resizing', \(on))")
    }
    // The veil stays on while minimised and eases away once the window is back.
    func windowDidDeminiaturize(_ notification: Notification) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.setResizing(false) }
    }
    func windowWillStartLiveResize(_ notification: Notification) { setResizing(true) }
    func windowDidEndLiveResize(_ notification: Notification) { setResizing(false) }
    func windowWillEnterFullScreen(_ notification: Notification) {
        setResizing(true)
        if let size = window.screen?.frame.size { presize(size) }
    }
    func windowDidEnterFullScreen(_ notification: Notification) { fill(); setResizing(false) }
    func windowWillExitFullScreen(_ notification: Notification) { setResizing(true) }
    func windowDidExitFullScreen(_ notification: Notification) { fill(); setResizing(false) }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { fill(); setResizing(false) }
    func windowDidFailToExitFullScreen(_ window: NSWindow) { setResizing(false) }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.securityOrigin.host == "localhost",
              let body = message.body as? [String: String] else { return }
        if body["type"] == "ready" { reveal() }
        if body["type"] == "open", let url = URL(string: body["url"] ?? ""), ["http", "https", "mailto"].contains(url.scheme ?? "") {
            NSWorkspace.shared.open(url)
        }
        if body["type"] == "drag", let event = lastMouseDown { window.performDrag(with: event) }
        if body["type"] == "zoom" { window.performZoom(nil) }
        if body["type"] == "save", let data = Data(base64Encoded: body["data"] ?? "") {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = body["name"] ?? "file"
            panel.beginSheetModal(for: window) { result in
                guard result == .OK, let url = panel.url else { return }
                do { try data.write(to: url) } catch { NSAlert(error: error).runModal() }
            }
        }
    }

    // File uploads need a native open panel.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["http", "https"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
        return nil
    }

    private var savedGlass: Int { min(max(UserDefaults.standard.integer(forKey: "glass"), 0), materials.count - 1) }

    private func addViewMenu(_ main: NSMenu) {
        let view = NSMenu(title: "View")
        for (index, entry) in materials.enumerated() {
            let item = view.addItem(withTitle: entry.0, action: #selector(pickGlass(_:)), keyEquivalent: "")
            item.target = self
            item.tag = index
            item.state = index == savedGlass ? .on : .off
        }
        if NSWorkspace.shared.accessibilityDisplayShouldReduceTransparency {
            view.addItem(.separator())
            view.addItem(withTitle: "Glass is off: Reduce Transparency is on", action: nil, keyEquivalent: "")
        }
        let item = NSMenuItem()
        item.submenu = view
        main.addItem(item)
    }

    // Without an Edit menu, copy and paste shortcuts do not work.
    private func buildMenu() {
        let main = NSMenu()
        func menu(_ title: String, _ items: [(String, Selector, String)]) {
            let sub = NSMenu(title: title)
            for (name, action, key) in items { sub.addItem(withTitle: name, action: action, keyEquivalent: key) }
            let item = NSMenuItem()
            item.submenu = sub
            main.addItem(item)
        }
        menu("Cutroom", [("Hide Cutroom", #selector(NSApplication.hide(_:)), "h"), ("Quit Cutroom", #selector(NSApplication.terminate(_:)), "q")])
        menu("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"), ("Cut", #selector(NSText.cut(_:)), "x"),
                      ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        addViewMenu(main)
        menu("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Close", #selector(NSWindow.performClose(_:)), "w")])
        NSApp.mainMenu = main
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
