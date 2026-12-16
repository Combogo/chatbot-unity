import Cocoa
import WebKit
import Foundation

class ServerManager: NSObject, WKScriptMessageHandler {
    static let shared = ServerManager()
    
    var webView: WKWebView?
    var serverProcess: Process?
    var tunnelProcess: Process?
    var caffeinateProcess: Process?
    
    var defaultServerPath: String {
        let currentDir = Bundle.main.bundleURL.deletingLastPathComponent().path
        let possibleServer = (currentDir as NSString).appendingPathComponent("server.js")
        if FileManager.default.fileExists(atPath: possibleServer) {
            return currentDir
        }
        return "/Users/rennan/Documents/Websites_Work/chatbot-unity/macmini-server"
    }
    
    var defaultStoragePath: String {
        let confPath = (defaultServerPath as NSString).appendingPathComponent("config.json")
        if let data = try? Data(contentsOf: URL(fileURLWithPath: confPath)),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let storageRoot = json["storageRoot"] as? String, !storageRoot.isEmpty {
            return storageRoot
        }
        if FileManager.default.fileExists(atPath: "/Volumes/SSD FN501 PRO/ServidorMacMini") {
            return "/Volumes/SSD FN501 PRO/ServidorMacMini"
        }
        return (defaultServerPath as NSString).appendingPathComponent("arquivos_combodrive")
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }
        
        switch action {
        case "selectServerFolder":
            selectFolder(title: "Selecione a Pasta onde está o server.js") { [weak self] path in
                guard let path = path else { return }
                UserDefaults.standard.set(path, forKey: "saved_server_path")
                self?.runJS("document.getElementById('inputServerPath').value = '\(self?.escapeForJS(path) ?? "")'")
                self?.appendLog("Pasta do server.js selecionada: \(path)", type: "info")
            }
            
        case "selectStorageFolder":
            selectFolder(title: "Selecione a Pasta de Armazenamento (SSD / Disco)") { [weak self] path in
                guard let path = path else { return }
                UserDefaults.standard.set(path, forKey: "saved_storage_path")
                self?.runJS("document.getElementById('inputStoragePath').value = '\(self?.escapeForJS(path) ?? "")'")
                self?.appendLog("Pasta de armazenamento selecionada: \(path)", type: "info")
                
                // Atualiza config.json se a pasta do server existir
                let serverPath = UserDefaults.standard.string(forKey: "saved_server_path") ?? self?.defaultServerPath ?? ""
                let confPath = (serverPath as NSString).appendingPathComponent("config.json")
                let jsonDict = ["storageRoot": path]
                if let jsonData = try? JSONSerialization.data(withJSONObject: jsonDict, options: .prettyPrinted) {
                    try? jsonData.write(to: URL(fileURLWithPath: confPath))
                }
            }
            
        case "installDependencies":
            installDependencies()
            
        case "startServer":
            let serverPath = body["serverPath"] as? String ?? defaultServerPath
            let storagePath = body["storagePath"] as? String ?? defaultStoragePath
            let enableTunnel = body["enableTunnel"] as? Bool ?? false
            let enableCaffeinate = body["enableCaffeinate"] as? Bool ?? true
            startServer(serverPath: serverPath, storagePath: storagePath, enableTunnel: enableTunnel, enableCaffeinate: enableCaffeinate)
            
        case "stopServer":
            stopServer()
            
        case "openExternalUrl":
            if let urlStr = body["url"] as? String, let url = URL(string: urlStr) {
                NSWorkspace.shared.open(url)
            }
            
        case "saveOptions":
            if let tunnel = body["enableTunnel"] as? Bool {
                UserDefaults.standard.set(tunnel, forKey: "saved_enable_tunnel")
            }
            if let caffeinate = body["enableCaffeinate"] as? Bool {
                UserDefaults.standard.set(caffeinate, forKey: "saved_enable_caffeinate")
            }
            
        default:
            break
        }
    }
    
    // Seleção de Pastas com NSOpenPanel
    func selectFolder(title: String, completion: @escaping (String?) -> Void) {
        let panel = NSOpenPanel()
        panel.title = title
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false
        panel.canCreateDirectories = true
        
        if panel.runModal() == .OK, let url = panel.url {
            completion(url.path)
        } else {
            completion(nil)
        }
    }
    
    func findNodeExecutable() -> String? {
        let candidates = [
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            "/usr/bin/node",
            NSHomeDirectory() + "/.nvm/versions/node/"
        ]
        
        for cand in candidates {
            if FileManager.default.isExecutableFile(atPath: cand) {
                return cand
            }
        }
        
        // Busca em subpastas de NVM se existir
        let nvmDir = NSHomeDirectory() + "/.nvm/versions/node"
        if let subdirs = try? FileManager.default.contentsOfDirectory(atPath: nvmDir) {
            for sub in subdirs.sorted().reversed() {
                let nvmNode = "\(nvmDir)/\(sub)/bin/node"
                if FileManager.default.isExecutableFile(atPath: nvmNode) {
                    return nvmNode
                }
            }
        }
        
        // Fallback via /usr/bin/which
        let proc = Process()
        let pipe = Pipe()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/which")
        proc.arguments = ["node"]
        proc.standardOutput = pipe
        try? proc.run()
        proc.waitUntilExit()
        
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        if let res = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines), !res.isEmpty {
            return res
        }
        
        return nil
    }

    func installDependencies() {
        appendLog("🚀 Iniciando verificação e instalação de dependências...", type: "info")
        
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            
            let serverPath = UserDefaults.standard.string(forKey: "saved_server_path") ?? self.defaultServerPath
            
            // 1. Verifica Homebrew
            let brewPath = FileManager.default.fileExists(atPath: "/opt/homebrew/bin/brew") ? "/opt/homebrew/bin/brew" : (FileManager.default.fileExists(atPath: "/usr/local/bin/brew") ? "/usr/local/bin/brew" : nil)
            
            if brewPath == nil {
                self.appendLog("⚠️ Homebrew não encontrado. Instalando Homebrew oficial...", type: "warning")
                self.runCommandInProcess("/bin/bash", args: ["-c", "/bin/bash -c \"$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\""])
            } else {
                self.appendLog("✅ Homebrew detectado em: \(brewPath!)", type: "success")
            }
            
            // 2. Verifica Node.js
            let nodePath = self.findNodeExecutable()
            if nodePath == nil {
                self.appendLog("⚙️ Node.js não detectado. Instalando via Homebrew (brew install node)...", type: "info")
                let brewBin = brewPath ?? "/opt/homebrew/bin/brew"
                self.runCommandInProcess(brewBin, args: ["install", "node"])
            } else {
                self.appendLog("✅ Node.js detectado em: \(nodePath!)", type: "success")
            }
            
            // 3. Executa npm install na pasta do server.js
            self.appendLog("📦 Instalando dependências do projeto (npm install em \(serverPath))...", type: "info")
            let npmPath = (nodePath != nil) ? (nodePath! as NSString).deletingLastPathComponent + "/npm" : "/opt/homebrew/bin/npm"
            
            let npmProc = Process()
            npmProc.currentDirectoryURL = URL(fileURLWithPath: serverPath)
            npmProc.executableURL = URL(fileURLWithPath: FileManager.default.fileExists(atPath: npmPath) ? npmPath : "/usr/bin/env")
            npmProc.arguments = FileManager.default.fileExists(atPath: npmPath) ? ["install"] : ["npm", "install"]
            
            var env = ProcessInfo.processInfo.environment
            env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:" + (env["PATH"] ?? "")
            npmProc.environment = env
            
            let pipe = Pipe()
            npmProc.standardOutput = pipe
            npmProc.standardError = pipe
            
            pipe.fileHandleForReading.readabilityHandler = { handle in
                let data = handle.availableData
                if let str = String(data: data, encoding: .utf8), !str.isEmpty {
                    self.appendLog(str.trimmingCharacters(in: .newlines), type: "dim")
                }
            }
            
            do {
                try npmProc.run()
                npmProc.waitUntilExit()
                if npmProc.terminationStatus == 0 {
                    self.appendLog("🎉 Todas as dependências foram instaladas com sucesso!", type: "success")
                } else {
                    self.appendLog("⚠️ npm install concluiu com código \(npmProc.terminationStatus)", type: "warning")
                }
            } catch {
                self.appendLog("❌ Erro ao executar npm install: \(error.localizedDescription)", type: "error")
            }
        }
    }
    
    func runCommandInProcess(_ executable: String, args: [String]) {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: executable)
        proc.arguments = args
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:" + (env["PATH"] ?? "")
        proc.environment = env
        
        let pipe = Pipe()
        proc.standardOutput = pipe
        proc.standardError = pipe
        
        pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if let str = String(data: data, encoding: .utf8), !str.isEmpty {
                self?.appendLog(str.trimmingCharacters(in: .newlines), type: "dim")
            }
        }
        
        try? proc.run()
        proc.waitUntilExit()
    }

    func startServer(serverPath: String, storagePath: String, enableTunnel: Bool, enableCaffeinate: Bool) {
        guard serverProcess == nil else {
            appendLog("⚠️ O servidor já está em execução.", type: "warning")
            return
        }
        
        let serverFile = (serverPath as NSString).appendingPathComponent("server.js")
        guard FileManager.default.fileExists(atPath: serverFile) else {
            appendLog("❌ Erro: Arquivo server.js não encontrado em: \(serverPath)", type: "error")
            runJS("setServerState('offline')")
            return
        }
        
        guard let nodePath = findNodeExecutable() else {
            appendLog("❌ Erro: Node.js não foi encontrado. Clique em 'Instalar Dependências' para instalar.", type: "error")
            runJS("setServerState('offline')")
            return
        }
        
        appendLog("🚀 Iniciando ComboDrive Cloud Server no MacMini...", type: "info")
        appendLog("📂 Pasta Raiz do Servidor: \(serverPath)", type: "dim")
        appendLog("💾 Pasta de Armazenamento: \(storagePath)", type: "dim")
        
        // 1. Caffeinate anti-sleep
        if enableCaffeinate {
            let caff = Process()
            caff.executableURL = URL(fileURLWithPath: "/usr/bin/caffeinate")
            caff.arguments = ["-dism"]
            try? caff.run()
            caffeinateProcess = caff
            appendLog("🛡️ Proteção Ativa: Modo 24/7 sem suspensão de energia ativado (caffeinate).", type: "success")
        }
        
        // 2. Node.js Process
        let proc = Process()
        proc.currentDirectoryURL = URL(fileURLWithPath: serverPath)
        proc.executableURL = URL(fileURLWithPath: nodePath)
        proc.arguments = ["server.js"]
        
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:" + (env["PATH"] ?? "")
        env["STORAGE_ROOT"] = storagePath
        env["PORT"] = "5050"
        proc.environment = env
        
        let outPipe = Pipe()
        let errPipe = Pipe()
        proc.standardOutput = outPipe
        proc.standardError = errPipe
        
        outPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if let str = String(data: data, encoding: .utf8), !str.isEmpty {
                let lines = str.components(separatedBy: .newlines)
                for line in lines where !line.isEmpty {
                    self?.appendLog(line, type: "dim")
                }
            }
        }
        
        errPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if let str = String(data: data, encoding: .utf8), !str.isEmpty {
                let lines = str.components(separatedBy: .newlines)
                for line in lines where !line.isEmpty {
                    self?.appendLog(line, type: "error")
                }
            }
        }
        
        proc.terminationHandler = { [weak self] p in
            DispatchQueue.main.async {
                self?.serverProcess = nil
                self?.runJS("setServerState('offline')")
                self?.appendLog("🛑 Servidor Node.js finalizado (código \(p.terminationStatus)).", type: "warning")
            }
        }
        
        do {
            try proc.run()
            serverProcess = proc
            
            // Pega o IP local da LAN
            let lanIp = getWiFiAddress() ?? "localhost"
            
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                self?.runJS("setServerState('online', { port: 5050, lanIp: '\(lanIp)' })")
                self?.appendLog("✅ Servidor ComboDrive ativo em http://localhost:5050 e http://\(lanIp):5050", type: "success")
            }
            
            // 3. Localtunnel se ativado
            if enableTunnel {
                startTunnel()
            }
            
        } catch {
            appendLog("❌ Falha ao iniciar processo do servidor: \(error.localizedDescription)", type: "error")
            runJS("setServerState('offline')")
        }
    }
    
    func startTunnel() {
        appendLog("🌐 Conectando Túnel HTTPS seguro com Localtunnel...", type: "info")
        let tunProc = Process()
        tunProc.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        tunProc.arguments = ["npx", "-y", "localtunnel", "--port", "5050"]
        
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:" + (env["PATH"] ?? "")
        tunProc.environment = env
        
        let pipe = Pipe()
        tunProc.standardOutput = pipe
        tunProc.standardError = pipe
        
        pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if let str = String(data: data, encoding: .utf8), !str.isEmpty {
                self?.appendLog("[Túnel] \(str.trimmingCharacters(in: .newlines))", type: "info")
                if let urlRange = str.range(of: "https://[a-zA-Z0-9.-]+\\.loca\\.lt", options: .regularExpression) {
                    let tunnelUrl = String(str[urlRange])
                    DispatchQueue.main.async {
                        self?.runJS("document.getElementById('boxTunnel').style.display='flex'; document.getElementById('valTunnel').textContent='\(tunnelUrl)';")
                        self?.appendLog("🎉 Túnel HTTPS ativo: \(tunnelUrl)", type: "success")
                    }
                }
            }
        }
        
        try? tunProc.run()
        tunnelProcess = tunProc
    }

    func stopServer() {
        appendLog("🛑 Desligando servidor...", type: "info")
        
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
            serverProcess = nil
        }
        if let tun = tunnelProcess, tun.isRunning {
            tun.terminate()
            tunnelProcess = nil
        }
        if let caff = caffeinateProcess, caff.isRunning {
            caff.terminate()
            caffeinateProcess = nil
        }
        
        runJS("setServerState('offline')")
        appendLog("✅ Servidor e serviços finalizados com sucesso.", type: "success")
    }

    func appendLog(_ text: String, type: String = "dim") {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let safeText = self.escapeForJS(text)
            self.runJS("appendLog('\(safeText)', '\(type)')")
        }
    }

    func runJS(_ script: String) {
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }

    func escapeForJS(_ str: String) -> String {
        return str
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "'", with: "\\'")
            .replacingOccurrences(of: "\n", with: "\\n")
            .replacingOccurrences(of: "\r", with: "")
    }
}

func getWiFiAddress() -> String? {
    var address: String?
    var ifaddr: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddr) == 0 else { return nil }
    guard let firstAddr = ifaddr else { return nil }
    
    for ptr in sequence(first: firstAddr, next: { $0.pointee.ifa_next }) {
        let flags = Int32(ptr.pointee.ifa_flags)
        let addr = ptr.pointee.ifa_addr.pointee
        
        if (flags & (IFF_UP|IFF_RUNNING|IFF_LOOPBACK)) == (IFF_UP|IFF_RUNNING) {
            if addr.sa_family == UInt8(AF_INET) {
                var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(ptr.pointee.ifa_addr, socklen_t(addr.sa_len), &hostname, socklen_t(hostname.count), nil, socklen_t(0), NI_NUMERICHOST) == 0 {
                    address = String(cString: hostname)
                    if address?.hasPrefix("192.168.") == true || address?.hasPrefix("10.") == true {
                        break
                    }
                }
            }
        }
    }
    freeifaddrs(ifaddr)
    return address
}

class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    var window: NSWindow!
    var webView: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let rect = NSRect(x: 100, y: 100, width: 860, height: 720)
        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "ComboDrive Server Manager"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.center()

        let config = WKWebViewConfiguration()
        let userContent = WKUserContentController()
        userContent.add(ServerManager.shared, name: "nativeApp")
        config.userContentController = userContent

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        window.contentView?.addSubview(webView)
        ServerManager.shared.webView = webView

        // Carrega o arquivo HTML da interface
        let htmlPath = Bundle.main.path(forResource: "ui", ofType: "html") ??
                       (Bundle.main.bundlePath as NSString).appendingPathComponent("Contents/Resources/ui.html")
        
        if FileManager.default.fileExists(atPath: htmlPath), let htmlContent = try? String(contentsOfFile: htmlPath, encoding: .utf8) {
            webView.loadHTMLString(htmlContent, baseURL: URL(fileURLWithPath: htmlPath))
        } else {
            // Fallback de desenvolvimento
            let devPath = "/Users/rennan/Documents/Websites_Work/chatbot-unity/macmini-server/app_src/ui.html"
            if let htmlContent = try? String(contentsOfFile: devPath, encoding: .utf8) {
                webView.loadHTMLString(htmlContent, baseURL: URL(fileURLWithPath: devPath))
            }
        }

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        // Envia dados iniciais para o front-end
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            let sPath = UserDefaults.standard.string(forKey: "saved_server_path") ?? ServerManager.shared.defaultServerPath
            let stPath = UserDefaults.standard.string(forKey: "saved_storage_path") ?? ServerManager.shared.defaultStoragePath
            let tunnel = UserDefaults.standard.bool(forKey: "saved_enable_tunnel")
            let caffeinate = UserDefaults.standard.object(forKey: "saved_enable_caffeinate") != nil ? UserDefaults.standard.bool(forKey: "saved_enable_caffeinate") : true
            
            let initScript = """
            window.initData({
                serverPath: '\(ServerManager.shared.escapeForJS(sPath))',
                storagePath: '\(ServerManager.shared.escapeForJS(stPath))',
                enableTunnel: \(tunnel ? "true" : "false"),
                enableCaffeinate: \(caffeinate ? "true" : "false")
            });
            """
            ServerManager.shared.runJS(initScript)
        }
    }

    func windowWillClose(_ notification: Notification) {
        ServerManager.shared.stopServer()
        NSApp.terminate(nil)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
