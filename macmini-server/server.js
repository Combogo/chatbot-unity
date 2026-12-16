const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const mime = require('mime-types');
const crypto = require('crypto');
const os = require('os');
const archiver = require('archiver');

const app = express();
const PORT = process.env.PORT || 5050;

// Proteção 24/7 contra falhas e quedas de conexão inesperadas
process.on('uncaughtException', (err) => {
    console.error('[MacMini 24/7 Guard] Exceção não capturada evitada:', err.message || err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.warn('[MacMini 24/7 Guard] Rejeição de Promise assíncrona tratada:', reason);
});

// Configuração da Pasta Raiz de Armazenamento no MacMini
// Permite definir via variável de ambiente STORAGE_ROOT ou arquivo de configuração local
const CONFIG_FILE = path.join(__dirname, 'config.json');
let STORAGE_ROOT = process.env.STORAGE_ROOT;

if (!STORAGE_ROOT && fs.existsSync(CONFIG_FILE)) {
    try {
        const conf = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
        if (conf.storageRoot) STORAGE_ROOT = conf.storageRoot;
    } catch (e) {}
}

if (!STORAGE_ROOT) {
    STORAGE_ROOT = path.join(__dirname, 'arquivos_combodrive');
}

try {
    if (!fs.existsSync(STORAGE_ROOT)) {
        fs.mkdirSync(STORAGE_ROOT, { recursive: true });
    }
} catch (err) {
    console.error(`[Aviso Storage] Não foi possível acessar o caminho configurado "${STORAGE_ROOT}": ${err.message}.`);
    console.log(`[Storage Fallback] Usando pasta local de armazenamento: ${path.join(__dirname, 'arquivos_combodrive')}`);
    STORAGE_ROOT = path.join(__dirname, 'arquivos_combodrive');
    try {
        if (!fs.existsSync(STORAGE_ROOT)) fs.mkdirSync(STORAGE_ROOT, { recursive: true });
    } catch (e) {}
}

function getTrashRoot() {
    const trashDir = path.join(STORAGE_ROOT, 'Lixeira');
    try {
        if (!fs.existsSync(trashDir)) {
            fs.mkdirSync(trashDir, { recursive: true });
        }
    } catch (e) {
        console.warn(`[Aviso Lixeira] Não foi possível criar pasta de lixeira em "${trashDir}":`, e.message);
    }
    return trashDir;
}
getTrashRoot();

console.log(`[ComboDrive MacMini Host] Pasta de Armazenamento Ativa: ${STORAGE_ROOT}`);

app.use((req, res, next) => {
    const origin = req.headers.origin || '*';
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD, PATCH");
    res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, Range, Access-Control-Request-Private-Network, Access-Control-Request-Headers, Access-Control-Request-Method, Bypass-Tunnel-Reminder, bypass-tunnel-reminder");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range, Content-Disposition, Accept-Ranges, X-Total-Uncompressed-Bytes");
    res.setHeader("Bypass-Tunnel-Reminder", "true");

    if (req.method === 'OPTIONS') {
        return res.status(204).end();
    }
    next();
});
app.use(cors());
app.use(express.json({ limit: '100mb' }));

// Utilitário para ignorar arquivos ocultos e do sistema (.DS_Store, Thumbs.db, etc)
function deveIgnorar(nome) {
    if (!nome) return true;
    const n = nome.toLowerCase().trim();
    return (
        n === '.ds_store' ||
        n === 'thumbs.db' ||
        n === 'desktop.ini' ||
        n === 'node_modules' ||
        n === 'lixeira' ||
        n === '.lixeira' ||
        n.startsWith('._') ||
        n.startsWith('.trashes') ||
        n.startsWith('.spotlight')
    );
}

// Utilitário de normalização UTF-8 sem corrupção de acentuação (ç, ã, õ, é, ó, etc)
function normalizarTextoUtf8(str) {
    if (!str || typeof str !== 'string') return '';
    let s = str.trim();
    try {
        if (s.includes('%')) {
            s = decodeURIComponent(s);
        }
    } catch(e) {}

    // Desfaz mojibake de multipart / Latin1 se houver caracteres mal interpretados
    const segments = s.split(/[\/\\]/).map(seg => {
        let part = seg;
        try {
            if (/[\x80-\xFF]/.test(part)) {
                const tentada = Buffer.from(part, 'latin1').toString('utf8');
                if (!tentada.includes('\uFFFD') && tentada !== part) {
                    part = tentada;
                }
            }
        } catch(e) {}
        return part.normalize('NFC');
    });

    return segments.join('/').normalize('NFC');
}

// Resolução inteligente e flexível do caminho físico no MacMini
function resolverCaminhoFisico(relPath, preferType = 'any') {
    if (!relPath) return null;
    relPath = normalizarTextoUtf8(relPath);

    const safePath = path.normalize(relPath).replace(/^(\.\.[\/\\])+/, '');
    const directPath = path.join(STORAGE_ROOT, safePath);

    // 1. Verificação direta rápida
    if (fs.existsSync(directPath)) {
        if (preferType === 'directory') {
            if (fs.statSync(directPath).isDirectory()) return directPath;
        } else if (preferType === 'file') {
            if (fs.statSync(directPath).isFile()) return directPath;
        } else {
            return directPath;
        }
    }

    // 2. Resolução segmento por segmento com normalização NFC (corrige NFD de macOS vs NFC de navegadores)
    const segments = safePath.split(/[\/\\]/).filter(Boolean);
    let curr = STORAGE_ROOT;
    let foundAll = true;

    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const isLast = (i === segments.length - 1);
        try {
            const entries = fs.readdirSync(curr, { withFileTypes: true });
            const targetSeg = seg.normalize('NFC').toLowerCase().trim();
            const match = entries.find(e => {
                if (deveIgnorar(e.name)) return false;
                const entryNorm = e.name.normalize('NFC').toLowerCase().trim();
                return entryNorm === targetSeg;
            });

            if (match) {
                if (isLast) {
                    if (preferType === 'directory' && !match.isDirectory()) { foundAll = false; break; }
                    if (preferType === 'file' && !match.isFile()) { foundAll = false; break; }
                }
                curr = path.join(curr, match.name);
            } else {
                foundAll = false;
                break;
            }
        } catch(e) {
            foundAll = false;
            break;
        }
    }

    if (foundAll && fs.existsSync(curr)) {
        return curr;
    }

    // 3. Fallback: Busca recursiva no disco pelo nome base com correspondência NFC
    const targetName = path.basename(safePath).normalize('NFC').toLowerCase().trim();

    function buscarRecursivo(dirAtual) {
        try {
            const entries = fs.readdirSync(dirAtual, { withFileTypes: true });
            
            // Prioridade 1: Match direto com o tipo desejado
            for (const entry of entries) {
                if (deveIgnorar(entry.name)) continue;
                const entryName = entry.name.normalize('NFC').toLowerCase().trim();
                const entryPath = path.join(dirAtual, entry.name);

                if (entryName === targetName) {
                    if (preferType === 'directory' && entry.isDirectory()) return entryPath;
                    if (preferType === 'file' && entry.isFile()) return entryPath;
                    if (preferType === 'any') return entryPath;
                }
            }

            // Prioridade 2: Desce recursivamente nos subdiretórios
            for (const entry of entries) {
                if (deveIgnorar(entry.name)) continue;
                if (entry.isDirectory()) {
                    const entryPath = path.join(dirAtual, entry.name);
                    const sub = buscarRecursivo(entryPath);
                    if (sub) return sub;
                }
            }
        } catch(e) {}
        return null;
    }

    const encontrado = buscarRecursivo(STORAGE_ROOT);
    if (encontrado) return encontrado;

    return fs.existsSync(directPath) ? directPath : null;
}

// Calcula hash SHA-256 de um arquivo em disco
function calcularSHA256Arquivo(caminhoAbsoluto) {
    return new Promise((resolve) => {
        try {
            const hash = crypto.createHash('sha256');
            const stream = fs.createReadStream(caminhoAbsoluto);
            stream.on('data', (data) => hash.update(data));
            stream.on('end', () => resolve(hash.digest('hex')));
            stream.on('error', () => resolve(null));
        } catch (e) {
            resolve(null);
        }
    });
}

// Varredura recursiva de diretórios físicos
async function varrerPasta(dirPath, parentRelative = '') {
    const items = [];
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
        if (deveIgnorar(entry.name)) continue;

        const relPath = parentRelative ? path.join(parentRelative, entry.name) : entry.name;
        const absPath = path.join(dirPath, entry.name);

        if (entry.isDirectory()) {
            items.push({
                type: 'folder',
                name: entry.name,
                relativePath: relPath
            });
            const subItems = await varrerPasta(absPath, relPath);
            items.push(...subItems);
        } else if (entry.isFile()) {
            const stats = fs.statSync(absPath);
            items.push({
                type: 'file',
                name: entry.name,
                relativePath: relPath,
                sizeBytes: stats.size,
                sizeFormatted: (stats.size / 1024 / 1024).toFixed(1) + 'MB',
                mtime: stats.mtime
            });
        }
    }
    return items;
}

// 1. Endpoint: Status e Configuração do Host
app.get('/api/status', (req, res) => {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(interfaces)) {
        for (const net of interfaces[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                ips.push(net.address);
            }
        }
    }
    res.json({
        online: true,
        hostName: 'MacMini Central Storage',
        storageRoot: STORAGE_ROOT,
        ips: ips,
        port: PORT,
        uptime: process.uptime(),
        timestamp: Date.now()
    });
});

// 2. Endpoint: Definir ou Alterar a Pasta Raiz de Armazenamento Dinamicamente
app.post('/api/config/storage-root', (req, res) => {
    const { newStorageRoot } = req.body;
    if (!newStorageRoot) return res.status(400).json({ error: 'Caminho não fornecido' });

    if (!fs.existsSync(newStorageRoot)) {
        try {
            fs.mkdirSync(newStorageRoot, { recursive: true });
        } catch (e) {
            return res.status(500).json({ error: `Não foi possível criar/acessar a pasta: ${e.message}` });
        }
    }

    STORAGE_ROOT = newStorageRoot;
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ storageRoot: STORAGE_ROOT }, null, 2));
    console.log(`[ComboDrive MacMini Host] Pasta atualizada com sucesso via site: ${STORAGE_ROOT}`);
    res.json({ success: true, storageRoot: STORAGE_ROOT });
});

// 3. Endpoint: Árvore Completa de Arquivos e Pastas do MacMini
app.get('/api/tree', async (req, res) => {
    try {
        if (!fs.existsSync(STORAGE_ROOT)) {
            return res.json({ spaces: [], files: [] });
        }

        const allItems = await varrerPasta(STORAGE_ROOT);
        res.json({ files: allItems });
    } catch (e) {
        console.error('Erro ao ler árvore do MacMini:', e);
        res.status(500).json({ error: e.message });
    }
});

// Configuração do Multer para uploads diretos em disco com suporte a arquivos de qualquer tamanho (Streams)
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        let targetRel = normalizarTextoUtf8(req.body.targetPath || '');
        const dest = path.join(STORAGE_ROOT, targetRel);
        if (!fs.existsSync(dest)) {
            fs.mkdirSync(dest, { recursive: true });
        }
        cb(null, dest);
    },
    filename: function (req, file, cb) {
        // Preserva e normaliza a codificação UTF-8 de nomes com acentos e símbolos especiais (ex: ç, ã, é, ó, etc)
        let nomeCorrigido = normalizarTextoUtf8(file.originalname);
        cb(null, nomeCorrigido);
    }
});
const upload = multer({ 
    storage,
    limits: { fileSize: Infinity }
});

// 4. Endpoint: Upload de Arquivos
app.post('/api/upload', upload.array('files'), (req, res) => {
    try {
        const uploaded = (req.files || []).map(f => {
            let nomeUtf8 = normalizarTextoUtf8(f.originalname);
            return {
                name: nomeUtf8,
                size: f.size,
                path: f.path
            };
        });
        console.log(`[Upload] ${uploaded.length} arquivo(s) recebido(s) no MacMini.`);
        res.json({ success: true, files: uploaded });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// 5. Endpoint: Criar Pasta Física
app.post('/api/folder', (req, res) => {
    try {
        let { folderPath } = req.body;
        if (!folderPath) return res.status(400).json({ error: 'Caminho não fornecido' });
        folderPath = normalizarTextoUtf8(folderPath);

        const safePath = path.normalize(folderPath).replace(/^(\.\.[\/\\])+/, '');
        const fullPath = path.join(STORAGE_ROOT, safePath);
        if (!fs.existsSync(fullPath)) {
            fs.mkdirSync(fullPath, { recursive: true });
            console.log(`[Pasta Criada com Sucesso] ${fullPath}`);
        }
        res.json({ success: true, folderPath: safePath });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// 6. Endpoint: Download e Streaming de Arquivos (Suporta HTTP 206 Range)
app.get('/api/file/stream', (req, res) => {
    try {
        let { path: relPath, download } = req.query;
        if (!relPath) return res.status(400).json({ error: 'Parâmetro path obrigatório' });

        const fullPath = resolverCaminhoFisico(relPath);

        if (!fullPath || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
            return res.status(404).json({ error: 'Arquivo não encontrado no MacMini', path: relPath });
        }

        const stat = fs.statSync(fullPath);
        const fileSize = stat.size;
        const mimeType = mime.lookup(fullPath) || 'application/octet-stream';
        const fileName = path.basename(fullPath);
        const encodedName = encodeURIComponent(fileName);

        if (download === 'true') {
            res.setHeader('Content-Disposition', `attachment; filename="${encodedName}"; filename*=UTF-8''${encodedName}`);
        } else {
            res.setHeader('Content-Disposition', `inline; filename="${encodedName}"; filename*=UTF-8''${encodedName}`);
        }

        const range = req.headers.range;
        if (range) {
            const parts = range.replace(/bytes=/, '').split('-');
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            const chunksize = (end - start) + 1;
            const file = fs.createReadStream(fullPath, { start, end });
            const head = {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunksize,
                'Content-Type': mimeType,
            };
            res.writeHead(206, head);
            file.pipe(res);
        } else {
            const head = {
                'Content-Length': fileSize,
                'Content-Type': mimeType,
                'Accept-Ranges': 'bytes'
            };
            res.writeHead(200, head);
            fs.createReadStream(fullPath).pipe(res);
        }
    } catch (e) {
        console.error('Erro no streaming:', e);
        res.status(500).json({ error: e.message });
    }
});

// 7. Endpoint: Exclusão Física de Arquivo ou Pasta
app.delete('/api/file', (req, res) => {
    try {
        let { path: relPath } = req.query;
        if (!relPath) return res.status(400).json({ error: 'Parâmetro path obrigatório' });
        relPath = normalizarTextoUtf8(relPath);

        const fullPath = resolverCaminhoFisico(relPath);

        if (!fullPath || !fs.existsSync(fullPath)) {
            return res.status(404).json({ error: 'Item não encontrado no MacMini', path: relPath });
        }

        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
            fs.rmSync(fullPath, { recursive: true, force: true });
            console.log(`[Pasta Excluída Fisicamente] ${fullPath}`);
        } else {
            fs.unlinkSync(fullPath);
            console.log(`[Arquivo Excluído Fisicamente] ${fullPath}`);
        }

        res.json({ success: true, deletedPath: relPath });
    } catch (e) {
        console.error('[Erro na Exclusão]', e);
        res.status(500).json({ error: e.message });
    }
});

// 8. Endpoint: Exclusão Física em Lote de Arquivos e Pastas
app.post('/api/files/bulk-delete', (req, res) => {
    try {
        const { paths } = req.body;
        if (!paths || !Array.isArray(paths)) {
            return res.status(400).json({ error: 'Parâmetro paths (array) obrigatório' });
        }

        let deletedCount = 0;
        for (let relPath of paths) {
            try {
                if (!relPath) continue;
                relPath = normalizarTextoUtf8(relPath);
                const fullPath = resolverCaminhoFisico(relPath);

                if (fullPath && fs.existsSync(fullPath)) {
                    const stat = fs.statSync(fullPath);
                    if (stat.isDirectory()) {
                        fs.rmSync(fullPath, { recursive: true, force: true });
                    } else {
                        fs.unlinkSync(fullPath);
                    }
                    deletedCount++;
                }
            } catch(err) {}
        }

        console.log(`[Exclusão em Lote] ${deletedCount} itens removidos fisicamente do MacMini.`);
        res.json({ success: true, deletedCount });
    } catch(e) {
        console.error('[Erro na Exclusão em Lote]', e);
        res.status(500).json({ error: e.message });
    }
});

// 9. Endpoint: Download de Pasta Inteira Compactada em .ZIP em Alta Velocidade
app.get('/api/folder/zip', (req, res) => {
    try {
        let { path: relPath } = req.query;
        if (!relPath) return res.status(400).json({ error: 'Parâmetro path obrigatório' });
        relPath = normalizarTextoUtf8(relPath);

        const fullPath = resolverCaminhoFisico(relPath, 'directory');

        if (!fullPath || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isDirectory()) {
            console.warn(`[ZIP da Pasta] Pasta não encontrada no MacMini para caminho: "${relPath}"`);
            return res.status(404).json({ error: 'Pasta não encontrada no MacMini', path: relPath });
        }

        // Calcula tamanho total dos arquivos para fornecer progresso preciso
        let totalBytes = 0;
        function somarTamanho(dir) {
            try {
                const entries = fs.readdirSync(dir, { withFileTypes: true });
                for (const entry of entries) {
                    if (deveIgnorar(entry.name)) continue;
                    const p = path.join(dir, entry.name);
                    if (entry.isDirectory()) {
                        somarTamanho(p);
                    } else if (entry.isFile()) {
                        totalBytes += fs.statSync(p).size;
                    }
                }
            } catch(e) {}
        }
        somarTamanho(fullPath);

        const folderName = path.basename(fullPath) || 'Pasta';
        const zipFileName = `${folderName}.zip`;

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(zipFileName)}"`);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Total-Uncompressed-Bytes');
        res.setHeader('X-Total-Uncompressed-Bytes', totalBytes.toString());

        const archive = archiver('zip', { zlib: { level: 5 } });
        archive.on('error', (err) => {
            console.error('[Erro no ZIP da Pasta]', err);
            if (!res.headersSent) res.status(500).json({ error: err.message });
        });

        archive.pipe(res);
        archive.directory(fullPath, false);
        archive.finalize();

        console.log(`[ZIP da Pasta] Transmitindo "${folderName}.zip" (${(totalBytes / 1024 / 1024).toFixed(1)} MB)...`);
    } catch(e) {
        console.error('[Erro ao gerar ZIP da Pasta]', e);
        if (!res.headersSent) res.status(500).json({ error: e.message });
    }
});

// 10. Endpoint: Mover Item (Arquivo ou Pasta) para a Lixeira Física no MacMini
app.post('/api/trash/move', (req, res) => {
    try {
        let { path: relPath } = req.body;
        if (!relPath) return res.status(400).json({ error: 'Parâmetro path obrigatório' });
        relPath = normalizarTextoUtf8(relPath);

        const safePath = path.normalize(relPath).replace(/^(\.\.[\/\\])+/, '');
        const sourcePath = resolverCaminhoFisico(safePath);
        const trashRoot = getTrashRoot();
        const destPath = path.join(trashRoot, safePath);

        if (!sourcePath || !fs.existsSync(sourcePath)) {
            return res.status(404).json({ error: 'Item não encontrado no MacMini para mover para lixeira' });
        }

        const destDir = path.dirname(destPath);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

        // Se já existe uma versão antiga na lixeira, limpa para não conflitar
        if (fs.existsSync(destPath)) {
            const stat = fs.statSync(destPath);
            if (stat.isDirectory()) fs.rmSync(destPath, { recursive: true, force: true });
            else fs.unlinkSync(destPath);
        }

        try {
            fs.renameSync(sourcePath, destPath);
        } catch(renameErr) {
            fs.cpSync(sourcePath, destPath, { recursive: true });
            fs.rmSync(sourcePath, { recursive: true, force: true });
        }

        console.log(`[Lixeira Física] Movido para Lixeira: ${safePath}`);
        res.json({ success: true, path: safePath });
    } catch(e) {
        console.error('[Erro ao mover para Lixeira]', e);
        res.status(500).json({ error: e.message });
    }
});

// 11. Endpoint: Restaurar Item da Lixeira Física para o Local Original
app.post('/api/trash/restore', (req, res) => {
    try {
        let { path: relPath } = req.body;
        if (!relPath) return res.status(400).json({ error: 'Parâmetro path obrigatório' });
        relPath = normalizarTextoUtf8(relPath);

        const safePath = path.normalize(relPath).replace(/^(\.\.[\/\\])+/, '');
        const trashRoot = getTrashRoot();
        const sourcePath = path.join(trashRoot, safePath);
        const destPath = path.join(STORAGE_ROOT, safePath);

        if (!fs.existsSync(sourcePath)) {
            return res.status(404).json({ error: 'Item não encontrado na lixeira para restaurar' });
        }

        const destDir = path.dirname(destPath);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

        if (fs.existsSync(destPath)) {
            const stat = fs.statSync(destPath);
            if (stat.isDirectory()) fs.rmSync(destPath, { recursive: true, force: true });
            else fs.unlinkSync(destPath);
        }

        try {
            fs.renameSync(sourcePath, destPath);
        } catch(renameErr) {
            fs.cpSync(sourcePath, destPath, { recursive: true });
            fs.rmSync(sourcePath, { recursive: true, force: true });
        }

        console.log(`[Lixeira Física] Restaurado da Lixeira: ${safePath}`);
        res.json({ success: true, path: safePath });
    } catch(e) {
        console.error('[Erro ao restaurar da Lixeira]', e);
        res.status(500).json({ error: e.message });
    }
});

// 12. Endpoint: Esvaziar / Excluir Permanentemente da Lixeira Física
app.post('/api/trash/delete', (req, res) => {
    try {
        let { path: relPath, paths } = req.body;
        const trashRoot = getTrashRoot();
        const items = paths && Array.isArray(paths) ? paths : (relPath ? [relPath] : []);

        let count = 0;
        for (let itemPath of items) {
            try {
                if (!itemPath) continue;
                itemPath = normalizarTextoUtf8(itemPath);

                const safePath = path.normalize(itemPath).replace(/^(\.\.[\/\\])+/, '');
                const trashPath = path.join(trashRoot, safePath);
                const storagePath = path.join(STORAGE_ROOT, safePath);

                // Apaga da pasta Lixeira
                if (fs.existsSync(trashPath)) {
                    const stat = fs.statSync(trashPath);
                    if (stat.isDirectory()) fs.rmSync(trashPath, { recursive: true, force: true });
                    else fs.unlinkSync(trashPath);
                    count++;
                }

                // Apaga também de STORAGE_ROOT se ainda existir
                if (fs.existsSync(storagePath)) {
                    const stat = fs.statSync(storagePath);
                    if (stat.isDirectory()) fs.rmSync(storagePath, { recursive: true, force: true });
                    else fs.unlinkSync(storagePath);
                }

                // Apaga também qualquer correspondência física resolvida em STORAGE_ROOT
                const resolved = resolverCaminhoFisico(safePath);
                if (resolved && fs.existsSync(resolved) && !resolved.includes(trashRoot)) {
                    const stat = fs.statSync(resolved);
                    if (stat.isDirectory()) fs.rmSync(resolved, { recursive: true, force: true });
                    else fs.unlinkSync(resolved);
                }
            } catch(err) {}
        }
        console.log(`[Lixeira Física] ${count} item(ns) excluído(s) permanentemente.`);
        res.json({ success: true, deletedCount: count });
    } catch(e) {
        console.error('[Erro ao esvaziar/excluir da Lixeira]', e);
        res.status(500).json({ error: e.message });
    }
});

// 13. Endpoint: Mover / Renomear Arquivo ou Pasta no Disco Físico
app.post('/api/move', (req, res) => {
    try {
        let { sourcePath, destPath } = req.body;
        if (!sourcePath || !destPath) {
            return res.status(400).json({ error: 'sourcePath e destPath são obrigatórios' });
        }

        sourcePath = normalizarTextoUtf8(sourcePath);
        destPath = normalizarTextoUtf8(destPath);

        const safeSrc = path.normalize(sourcePath).replace(/^(\.\.[\/\\])+/, '');
        const safeDest = path.normalize(destPath).replace(/^(\.\.[\/\\])+/, '');

        const fullSrc = resolverCaminhoFisico(safeSrc);
        const fullDest = path.join(STORAGE_ROOT, safeDest);

        if (!fullSrc || !fs.existsSync(fullSrc)) {
            return res.status(404).json({ error: 'Item de origem não encontrado no MacMini' });
        }

        const destDir = path.dirname(fullDest);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

        fs.renameSync(fullSrc, fullDest);
        console.log(`[Mover Físico] ${safeSrc} -> ${safeDest}`);
        res.json({ success: true, source: safeSrc, dest: safeDest });
    } catch(e) {
        console.error('[Erro ao mover item no MacMini]', e);
        res.status(500).json({ error: e.message });
    }
});

// Monitor de alterações em tempo real no disco físico
try {
    if (fs.existsSync(STORAGE_ROOT)) {
        let fsDebounce = null;
        fs.watch(STORAGE_ROOT, { recursive: true }, (eventType, filename) => {
            if (filename && deveIgnorar(filename)) return;
            if (fsDebounce) clearTimeout(fsDebounce);
            fsDebounce = setTimeout(() => {
                console.log(`[MacMini Watcher] Alteração detectada no disco (${eventType}: ${filename || 'geral'}).`);
            }, 1000);
        });
        console.log(`[MacMini Watcher] Monitoramento ativo na pasta: ${STORAGE_ROOT}`);
    }
} catch(e) {
    console.warn('[MacMini Watcher] Aviso no watcher recursivo:', e.message);
}

app.listen(PORT, '0.0.0.0', () => {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(interfaces)) {
        for (const net of interfaces[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                ips.push(net.address);
            }
        }
    }

    console.log(`=======================================================`);
    console.log(` ComboDrive MacMini Cloud Server ativo na porta ${PORT}`);
    console.log(` Endereço Local: http://localhost:${PORT}`);
    ips.forEach(ip => console.log(` Endereço na Rede: http://${ip}:${PORT}`));
    console.log(` Suporte Ilimitado de Upload (Streams sem estouro de RAM)`);
    console.log(`=======================================================`);
});
