/* ============================================================
   COMBODRIVE — FIREBASE & ORCHESTRATION ENGINE
   Autenticação, Firestore Real-time Listeners e Hooks de Transferência
   ============================================================ */


import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, getDocs, collection, addDoc, updateDoc, deleteDoc, writeBatch, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB9PBFyHyFygm8_GLrjIfuRJDcMG9eKMw8",
  authDomain: "comboboy-researcher.firebaseapp.com",
  projectId: "comboboy-researcher",
  storageBucket: "comboboy-researcher.firebasestorage.app",
  messagingSenderId: "284268551462",
  appId: "1:284268551462:web:86a1681ddb8255b9a975e7",
  measurementId: "G-2GNENJ2STE"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
window.db = db;
window.auth = auth;
window.doc = doc;
window.deleteDoc = deleteDoc;

window.excluirLoteArquivosNoFirestore = async function(ids, itemsToDelete = null) {
    if (!ids || !ids.length) return;
    try {
        // Coleta os objetos antes de qualquer remoção de estado
        const fileObjects = itemsToDelete && itemsToDelete.length 
            ? itemsToDelete 
            : (window.state?.files || []).filter(f => ids.includes(f.id));

        // Divide em blocos de até 450 operações por lote (limite seguro do Firestore é 500)
        const CHUNK_SIZE_BATCH = 450;
        for (let i = 0; i < ids.length; i += CHUNK_SIZE_BATCH) {
            const chunk = ids.slice(i, i + CHUNK_SIZE_BATCH);
            const batch = writeBatch(db);
            chunk.forEach(id => {
                batch.delete(doc(db, "combodrive_arquivos", id));
            });
            await batch.commit();
        }

        // Exclui fisicamente no servidor do MacMini de forma eficiente (Bulk Delete em 1 requisição)
        if (serverState.online && fileObjects.length > 0) {
            const paths = fileObjects.map(f => f.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(f) : f.name)).filter(Boolean);
            if (paths.length > 0) {
                try {
                    await fetch(`${serverState.url}/api/files/bulk-delete`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ paths })
                    });
                } catch(e) {
                    console.warn("[Servidor MacMini] Erro no bulk-delete:", e);
                }
            }
        }
    } catch(e) {
        console.error("Erro ao excluir lote de arquivos no Firestore:", e);
    }
};

window.salvarArquivoNoFirestore = async function(idArquivo, fileRecord) {
    try {
        await setDoc(doc(db, "combodrive_arquivos", idArquivo), fileRecord);
    } catch(e) {
        console.error("Erro ao salvar arquivo no Firestore:", e);
    }
};

window.atualizarStatusHostFirebase = async function(peerId, online) {
    try {
        const payload = {
            peerId: peerId,
            online: online,
            lastSeen: Date.now()
        };
        if (serverState && serverState.url) {
            payload.serverUrl = serverState.url;
            payload.serverOnline = serverState.online;
        }
        await setDoc(doc(db, "sistema", "combodrive_host"), payload);
    } catch(e) {
        console.warn("[ComboDrive Host] Falha ao atualizar status no Firestore:", e);
    }
};

window.escutarHostFirebase = function(callback) {
    onSnapshot(doc(db, "sistema", "combodrive_host"), (snap) => {
        if (snap.exists()) {
            const data = snap.data();
            if (data.serverUrl && (!serverState.url || serverState.url.includes("localhost"))) {
                serverState.url = data.serverUrl;
                if (typeof testarServidorLocal === "function") testarServidorLocal();
            }
            if (callback) callback(data.peerId);
        }
    });
};


const PEER_CONFIG = {
    config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            {
                urls: 'turn:global.metered.ca:80?transport=udp',
                username: '0834c9c1b3f6c8d76e28c74a',
                credential: 'meteredPassword123'
            },
            {
                urls: 'turn:global.metered.ca:443?transport=tcp',
                username: '0834c9c1b3f6c8d76e28c74a',
                credential: 'meteredPassword123'
            }
        ]
    }
};

const CHUNK_SIZE = 256 * 1024; // 256 KB por chunk (Streaming binário suave sem sobrecarga de memória)
const DB_NAME = 'ComboDriveMacMiniDB';
const DB_STORE = 'arquivos_storage';
const DB_CHUNKS_STORE = 'transferencias_parciais';

const p2pState = window.p2pState || {
    usuario: null,
    role: 'aluno',
    roles: ['aluno'],
    ehHostMacMini: false,
    meuPeer: null,
    peerIdHostMacMini: null,
    conexaoAoHost: null,
    conexoesClientes: {},
    hostBlobs: {},
    transferencias: {}
};
window.p2pState = p2pState;

// Fast Lightweight File Fingerprint (Evita carregar 10GB na RAM do navegador)
async function calcularSHA256(blobOrBuffer) {
    if (!blobOrBuffer) return "direct_transfer";
    // Para arquivos maiores que 50MB, gera assinatura rápida baseada em metadados sem carregar gigabytes na memória RAM
    if (blobOrBuffer.size && blobOrBuffer.size > 50 * 1024 * 1024) {
        return `fast_${blobOrBuffer.name || 'file'}_${blobOrBuffer.size}_${blobOrBuffer.lastModified || Date.now()}`;
    }
    try {
        let buffer;
        if (blobOrBuffer instanceof Blob) {
            // Apenas para arquivos pequenos (< 50MB)
            buffer = await blobOrBuffer.arrayBuffer();
        } else {
            buffer = blobOrBuffer;
        }
        const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    } catch(e) {
        return `fast_${blobOrBuffer.name || 'file'}_${blobOrBuffer.size || 0}`;
    }
}

let hostDirHandle = null;
const DB_CONFIG_STORE = 'config_host';

function abrirIndexedDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 3);
        req.onupgradeneeded = (e) => {
            const dbInstance = e.target.result;
            if (!dbInstance.objectStoreNames.contains(DB_STORE)) {
                dbInstance.createObjectStore(DB_STORE, { keyPath: 'id' });
            }
            if (!dbInstance.objectStoreNames.contains(DB_CHUNKS_STORE)) {
                dbInstance.createObjectStore(DB_CHUNKS_STORE, { keyPath: 'id' });
            }
            if (!dbInstance.objectStoreNames.contains(DB_CONFIG_STORE)) {
                dbInstance.createObjectStore(DB_CONFIG_STORE, { keyPath: 'key' });
            }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = (e) => reject(e);
    });
}

// Salvar / Obter Directory Handle no IndexedDB (Chrome / Edge / Opera)
async function salvarHostDirHandle(handle) {
    try {
        const idb = await abrirIndexedDB();
        const tx = idb.transaction(DB_CONFIG_STORE, 'readwrite');
        tx.objectStore(DB_CONFIG_STORE).put({ key: 'host_dir_handle', handle });
    } catch(e) {}
}

async function obterHostDirHandle() {
    try {
        const idb = await abrirIndexedDB();
        return new Promise((resolve) => {
            const tx = idb.transaction(DB_CONFIG_STORE, 'readonly');
            const req = tx.objectStore(DB_CONFIG_STORE).get('host_dir_handle');
            req.onsuccess = () => resolve(req.result?.handle || null);
            req.onerror = () => resolve(null);
        });
    } catch(e) {
        return null;
    }
}

// Modal e Configuração da Pasta Física do MacMini
window.abrirConfiguracaoPastaMacMini = async function() {
    const caminhoAtual = serverState.storageRoot || localStorage.getItem('combodrive_macmini_custom_path') || '';
    const novoCaminho = prompt(
        "CONFIGURAÇÃO DO MACMINI CLOUD HOST:\n\n" +
        "Digite o caminho absoluto da pasta no seu MacMini (Exemplo: /Users/rennan/Documents/MinhaPasta ou /Volumes/SSD_Externo/ComboDrive):\n\n" +
        "Caso prefira selecionar pelo navegador, deixe em branco e clique em OK.",
        caminhoAtual
    );

    if (novoCaminho === null) return; // Cancelou

    if (novoCaminho.trim() !== '') {
        const pathLimpo = novoCaminho.trim();
        localStorage.setItem('combodrive_macmini_custom_path', pathLimpo);
        localStorage.setItem('combodrive_saved_folder_name', pathLimpo.split('/').filter(Boolean).pop() || pathLimpo);

        // Se o servidor local estiver ativo, envia a atualização imediatamente
        if (serverState.online) {
            try {
                const resp = await fetch(`${serverState.url}/api/config/storage-root`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ newStorageRoot: pathLimpo })
                });
                if (resp.ok) {
                    toast(`Servidor MacMini apontado para: "${pathLimpo}"`, "success");
                    await sincronizarComServidorLocal();
                    return;
                }
            } catch(e) {}
        }

        toast(`Caminho salvo: "${pathLimpo}". Inicie o server.js para sincronizar.`, "success");
        render();
        return;
    }

    // Se deixou em branco, usa o seletor de pasta nativo
    await window.selecionarPastaHostMacMini();
};

// Modal de Configuração e Conexão do Servidor MacMini (Local / IP / Túnel HTTPS)
window.abrirConfiguracaoServidorModal = async function() {
    const currentUrl = localStorage.getItem('combodrive_server_url') || serverState.url || 'http://localhost:5050';
    const novaUrl = prompt(
        "CONEXÃO COM O SERVIDOR MACMINI:\n\n" +
        "• Status Atual: " + (serverState.online ? "🟢 ONLINE" : "🔴 OFFLINE") + "\n" +
        "• URL Ativa: " + (serverState.url || "Nenhuma") + "\n\n" +
        "Para conexões remotas / HTTPS, insira o endereço do Túnel HTTPS (ex: https://xxxx.loca.lt) ou IP local do MacMini (ex: http://192.168.1.4:5050):\n\n" +
        "(Deixe em branco para usar o localhost padrão)",
        currentUrl
    );

    if (novaUrl === null) return;

    if (novaUrl.trim() === '') {
        localStorage.removeItem('combodrive_server_url');
        toast("Usando detecção automática de servidor local.", "default");
    } else {
        const urlFormatada = novaUrl.trim().replace(/\/+$/, '');
        localStorage.setItem('combodrive_server_url', urlFormatada);
        serverState.url = urlFormatada;
    }

    toast("Testando conexão com o servidor...", "default");
    if (typeof testarServidorLocal === 'function') {
        const ok = await testarServidorLocal();
        if (ok) {
            toast(`Servidor MacMini conectado com sucesso (${serverState.url})!`, "success");
            if (typeof sincronizarComServidorLocal === 'function') {
                await sincronizarComServidorLocal();
            }
        } else {
            toast(`Não foi possível conectar a ${serverState.url}. Verifique se o server.js está rodando.`, "error");
        }
    }
    if (window.render) window.render();
};

// Selecionar Pasta Local no MacMini (ou OPFS no Safari)
window.selecionarPastaHostMacMini = async function() {
    if ('showDirectoryPicker' in window) {
        try {
            hostDirHandle = await window.showDirectoryPicker({
                id: 'combodrive_macmini_storage',
                mode: 'readwrite',
                startIn: 'documents'
            });
            await salvarHostDirHandle(hostDirHandle);
            localStorage.setItem('combodrive_saved_folder_name', hostDirHandle.name);
            toast(`Pasta local do MacMini selecionada: "${hostDirHandle.name}"`, "success");
            render();
            // Escaneia a pasta física selecionada e indexa arquivos/pastas existentes no ComboDrive/Firestore
            await escanearEIndexarPastaHostMacMini(hostDirHandle);
        } catch(e) {
            if (e.name !== 'AbortError') {
                console.error("Erro ao selecionar pasta:", e);
                toast("Não foi possível acessar a pasta selecionada.", "error");
            }
        }
    } else if (navigator.storage && navigator.storage.getDirectory) {
        try {
            hostDirHandle = await navigator.storage.getDirectory();
            localStorage.setItem('combodrive_saved_folder_name', 'Armazenamento MacMini');
            toast("Armazenamento nativo do MacMini ativado!", "success");
            render();
            await escanearEIndexarPastaHostMacMini(hostDirHandle);
        } catch(e) {
            toast("Usando banco persistente IndexedDB.", "default");
        }
    } else {
        toast("Usando armazenamento persistente IndexedDB no MacMini.", "default");
    }
};

async function obterDiretorioFisicoItem(itemObj) {
    if (!hostDirHandle) return null;
    try {
        let dirAtual = hostDirHandle;

        // 1. Organização pelo Espaço / Tenant
        if (itemObj.space) {
            const sp = (window.state?.spaces || []).find(s => s.id === itemObj.space);
            const spaceName = sp ? sp.name.replace(/[/\\?%*:|"<>]/g, '_') : 'Geral';
            dirAtual = await dirAtual.getDirectoryHandle(spaceName, { create: true });
        } else if (itemObj.tenant) {
            const tenantName = itemObj.tenant === 'amana' ? 'Amana Lab' : 'Combogó';
            dirAtual = await dirAtual.getDirectoryHandle(tenantName, { create: true });
        }

        // 2. Hierarquia recursiva de subpastas (ex: "documentos", "sprites", etc.)
        const folderChain = [];
        let currentParentId = itemObj.parent;
        while (currentParentId) {
            const parentFolder = (window.state?.files || []).find(f => f.id === currentParentId);
            if (!parentFolder) break;
            folderChain.unshift(parentFolder.name.replace(/[/\\?%*:|"<>]/g, '_'));
            currentParentId = parentFolder.parent;
        }

        for (const folderName of folderChain) {
            dirAtual = await dirAtual.getDirectoryHandle(folderName, { create: true });
        }

        return dirAtual;
    } catch(e) {
        console.warn("[Host Storage] Falha ao resolver árvore de diretórios física:", e);
        return hostDirHandle;
    }
}

async function criarPastaFisicaNoMacMini(pastaObj) {
    if (!hostDirHandle) return;
    try {
        const dirPai = await obterDiretorioFisicoItem(pastaObj);
        if (dirPai) {
            const folderName = pastaObj.name.replace(/[/\\?%*:|"<>]/g, '_');
            await dirPai.getDirectoryHandle(folderName, { create: true });
            console.log(`[Host Storage] Pasta física "${folderName}" verificada/criada no MacMini.`);
        }
    } catch(e) {
        console.warn("[Host Storage] Erro ao criar pasta física no MacMini:", e);
    }
}

// Escaneamento e auto-indexação de arquivos existentes na pasta do MacMini
async function escanearEIndexarPastaHostMacMini(dirHandle) {
    if (!dirHandle || !p2pState.ehHostMacMini) return;
    try {
        toast("Indexando arquivos existentes no MacMini...", "default");
        let count = 0;

        async function varrerDir(handle, parentId = null, spaceId = null, tenant = 'combogo') {
            for await (const entry of handle.values()) {
                if (deveIgnorarArquivo(entry.name) || entry.name.startsWith('.') || entry.name === 'node_modules') continue;

                if (entry.kind === 'directory') {
                    const dirName = entry.name.trim();
                    const dirNameLower = dirName.toLowerCase();

                    // Se for a pasta raiz "Espaco", desce sem mudar tenant
                    if (dirNameLower === 'espaco') {
                        await varrerDir(entry, null, null, tenant);
                        continue;
                    }

                    let currentSpaceId = spaceId;
                    let currentParentId = parentId;
                    let currentTenant = tenant;

                    // Detecta se é o Espaço Amana ou Combogó
                    if (dirNameLower.includes('amana')) currentTenant = 'amana';
                    else if (dirNameLower.includes('combog') || dirNameLower.includes('comboboy')) currentTenant = 'combogo';

                    // Se ainda não estivermos dentro de um espaço e nem em uma pasta pai, este diretório é um Espaço
                    if (!currentSpaceId && !currentParentId) {
                        let existingSpace = (window.state?.spaces || []).find(s => s.name.toLowerCase().trim() === dirNameLower);
                        if (!existingSpace) {
                            existingSpace = {
                                id: `space-${uid()}`,
                                name: dirName,
                                icon: 'folder',
                                color: 'brand',
                                tenant: currentTenant,
                                locked: false,
                                timestamp: Date.now()
                            };
                            window.state?.spaces.push(existingSpace);
                            if (window.salvarEspacoNoFirestore) await window.salvarEspacoNoFirestore(existingSpace);
                        }
                        currentSpaceId = existingSpace.id;
                        // Desce diretamente nos itens deste espaço
                        await varrerDir(entry, null, currentSpaceId, existingSpace.tenant || currentTenant);
                        continue;
                    }

                    // Se já estamos dentro de um Espaço ou em Meu Drive, este diretório é uma Pasta (folder)
                    let existingFolder = (window.state?.files || []).find(f => f.type === 'folder' && f.name.toLowerCase().trim() === dirNameLower && f.parent === currentParentId && (currentSpaceId ? f.space === currentSpaceId : !f.space));
                    
                    if (!existingFolder) {
                        let folderRelPath = dirName;
                        if (currentParentId) {
                            const pai = (window.state?.files || []).find(f => f.id === currentParentId);
                            if (pai && pai.relativePath) folderRelPath = `${pai.relativePath}/${dirName}`;
                        } else if (currentSpaceId) {
                            const sp = (window.state?.spaces || []).find(s => s.id === currentSpaceId);
                            if (sp) folderRelPath = `${sp.name}/${dirName}`;
                        }

                        existingFolder = {
                            id: `folder-${uid()}`,
                            name: dirName,
                            type: "folder",
                            parent: currentParentId,
                            space: currentSpaceId,
                            tenant: currentTenant,
                            relativePath: folderRelPath,
                            size: "",
                            modified: "agora",
                            owner: state.auth?.user?.name || "MacMini Host",
                            favorite: false,
                            trashed: false,
                            sharedFlag: false,
                            timestamp: Date.now()
                        };
                        window.state?.files.push(existingFolder);
                        if (window.salvarPastaNoFirestore) await window.salvarPastaNoFirestore(existingFolder);
                    }

                    await varrerDir(entry, existingFolder.id, currentSpaceId, currentTenant);

                } else if (entry.kind === 'file') {
                    if (deveIgnorarArquivo(entry.name)) continue;

                    const fileObj = await entry.getFile();
                    let existingFile = (window.state?.files || []).find(f => f.name === entry.name && f.parent === parentId && (spaceId ? f.space === spaceId : !f.space));
                    
                    let fileRelPath = entry.name;
                    if (parentId) {
                        const pai = (window.state?.files || []).find(f => f.id === parentId);
                        if (pai && pai.relativePath) fileRelPath = `${pai.relativePath}/${entry.name}`;
                    } else if (spaceId) {
                        const sp = (window.state?.spaces || []).find(s => s.id === spaceId);
                        if (sp) fileRelPath = `${sp.name}/${entry.name}`;
                    }

                    const idArquivo = existingFile ? existingFile.id : `file-${uid()}`;
                    const sha256 = await calcularSHA256(fileObj);
                    const fileRecord = {
                        id: idArquivo,
                        name: entry.name,
                        type: "file",
                        parent: parentId,
                        space: spaceId,
                        tenant: tenant,
                        relativePath: fileRelPath,
                        size: (fileObj.size / 1024 / 1024).toFixed(1) + "MB",
                        rawBytes: fileObj.size,
                        sha256: sha256,
                        modified: "hoje",
                        owner: state.auth?.user?.name || "MacMini Host",
                        favorite: existingFile ? existingFile.favorite : false,
                        trashed: false,
                        sharedFlag: existingFile ? existingFile.sharedFlag : false,
                        timestamp: Date.now()
                    };

                    if (!existingFile) {
                        window.state?.files.push(fileRecord);
                    } else {
                        const idx = window.state.files.findIndex(f => f.id === idArquivo);
                        if (idx >= 0) window.state.files[idx] = fileRecord;
                    }

                    p2pState.hostBlobs[idArquivo] = fileObj;
                    await salvarBlobNoHostDB(idArquivo, fileObj, fileRecord);
                    await setDoc(doc(db, "combodrive_arquivos", idArquivo), fileRecord);
                    count++;
                }
            }
        }

        await varrerDir(dirHandle);
        if (window.render) window.render();
        toast(count > 0 ? `${count} arquivos indexados e sincronizados!` : "Pasta física sincronizada.", "success");
    } catch(e) {
        console.warn("[Host Storage] Erro ao escanear pasta física:", e);
    }
}

function calcularCaminhoRelativoItem(item) {
    if (!item) return '';
    if (item.relativePath) return item.relativePath;

    const parts = [];
    if (item.space) {
        const sp = (window.state?.spaces || []).find(s => s.id === item.space);
        if (sp) parts.push(sp.name);
    }
    let currP = item.parent;
    const folders = [];
    while (currP) {
        const pf = (window.state?.files || []).find(f => f.id === currP);
        if (!pf) break;
        folders.unshift(pf.name);
        currP = pf.parent;
    }
    parts.push(...folders);
    parts.push(item.name || item.nome || '');
    return parts.filter(Boolean).join('/');
}
window.calcularCaminhoRelativoItem = calcularCaminhoRelativoItem;

async function salvarBlobNoHostDB(id, blob, metadata) {
    p2pState.hostBlobs[id] = blob;

    const relPath = metadata.relativePath || calcularCaminhoRelativoItem(metadata);
    const targetDirRel = relPath.includes('/') ? relPath.substring(0, relPath.lastIndexOf('/')) : '';
    const fileName = metadata.name || metadata.nome || (relPath.includes('/') ? relPath.split('/').pop() : 'arquivo');

    // 1. Grava no disco físico do MacMini via server.js
    if (serverState.online && typeof enviarArquivoViaServidor === 'function') {
        try {
            const fileObj = new File([blob], fileName, { type: blob.type || metadata.mimeType || 'application/octet-stream' });
            await enviarArquivoViaServidor(fileObj, targetDirRel);
            console.log(`[Host Storage] Arquivo "${fileName}" gravado no SSD do MacMini em "${relPath}".`);
        } catch(e) {
            console.warn("[Host Storage] Erro ao gravar via server.js:", e);
        }
    }

    // 2. Grava no File System Handle se ativo no navegador
    if (hostDirHandle) {
        try {
            const targetDir = await obterDiretorioFisicoItem(metadata);
            if (targetDir) {
                const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(blob);
                await writable.close();
                console.log(`[Host Storage] Arquivo "${fileName}" salvo fisicamente via FileHandle!`);
            }
        } catch(e) {
            console.warn("[Host Storage] Erro ao gravar via FileHandle:", e);
        }
    }

    // 3. Persiste no IndexedDB como backup garantido
    try {
        const idb = await abrirIndexedDB();
        const tx = idb.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put({ id, blob, metadata });
    } catch(e) {}
}

async function obterBlobDoHostDB(id, nomeArquivo, tenant) {
    if (p2pState.hostBlobs[id]) return p2pState.hostBlobs[id];

    const fileMeta = (window.state?.files || []).find(f => f.id === id) || { name: nomeArquivo, tenant };
    const relPath = fileMeta.relativePath || calcularCaminhoRelativoItem(fileMeta);

    // 1. Se o Servidor MacMini estiver online, busca o arquivo direto do SSD
    if (serverState.online && relPath) {
        try {
            const resp = await fetch(`${serverState.url}/api/file/stream?path=${encodeURIComponent(relPath)}`);
            if (resp.ok) {
                const blob = await resp.blob();
                p2pState.hostBlobs[id] = blob;
                return blob;
            }
        } catch(e) {
            console.warn("[Host Storage] Falha ao ler do server.js:", e);
        }
    }

    // 2. Tenta ler do File System Access API (hostDirHandle)
    if (hostDirHandle && nomeArquivo) {
        try {
            const targetDir = await obterDiretorioFisicoItem(fileMeta);
            if (targetDir) {
                const fileHandle = await targetDir.getFileHandle(nomeArquivo);
                const file = await fileHandle.getFile();
                if (file) {
                    p2pState.hostBlobs[id] = file;
                    return file;
                }
            }
        } catch(e) {}
    }

    // 3. Lê do IndexedDB
    try {
        const idb = await abrirIndexedDB();
        return new Promise((resolve) => {
            const tx = idb.transaction(DB_STORE, 'readonly');
            const req = tx.objectStore(DB_STORE).get(id);
            req.onsuccess = () => {
                if (req.result && req.result.blob) {
                    p2pState.hostBlobs[id] = req.result.blob;
                    resolve(req.result.blob);
                } else {
                    resolve(null);
                }
            };
            req.onerror = () => resolve(null);
        });
    } catch(e) {
        return null;
    }
}

async function deletarArquivoFisicoMacMini(fileObj) {
    if (!fileObj) return;

    // 1. Se o Servidor Node.js estiver ativo, exclui fisicamente no SSD do MacMini via API REST
    if (serverState.online) {
        try {
            const relPath = fileObj.relativePath || calcularCaminhoRelativoItem(fileObj);
            if (relPath) {
                const resp = await fetch(`${serverState.url}/api/file?path=${encodeURIComponent(relPath)}`, {
                    method: 'DELETE'
                });
                if (resp.ok) {
                    console.log(`[Servidor MacMini] Item "${relPath}" excluído fisicamente com sucesso!`);
                }
            }
        } catch(e) {
            console.warn("[Servidor MacMini] Falha ao excluir via API:", e);
        }
    }

    // 2. Remove da pasta física do MacMini (File System Access / OPFS no navegador)
    if (hostDirHandle && fileObj) {
        try {
            const targetDir = await obterDiretorioFisicoItem(fileObj);
            if (targetDir) {
                const fileName = fileObj.name || `${fileObj.id}.bin`;
                if (fileObj.type === 'folder') {
                    await targetDir.removeEntry(fileName, { recursive: true });
                } else {
                    await targetDir.removeEntry(fileName);
                }
                console.log(`[Host Storage] Item "${fileName}" removido fisicamente do MacMini!`);
            }
        } catch(e) {
            console.warn("[Host Storage] Erro ao remover do disco físico do MacMini:", e);
        }
    }

    // 3. Remove do IndexedDB do Host
    try {
        const idb = await abrirIndexedDB();
        const tx = idb.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(fileObj.id);
        delete p2pState.hostBlobs[fileObj.id];
    } catch(e) {}
}

window.excluirArquivoNoFirestore = async function(id) {
    const fileObj = (window.state?.files || []).find(f => f.id === id);
    try {
        await deleteDoc(doc(db, "combodrive_arquivos", id));
        // Exclui fisicamente no MacMini
        await deletarArquivoFisicoMacMini(fileObj);
        if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
            p2pState.conexaoAoHost.send({ tipo: 'DELETAR_ARQUIVO_FISICO', fileObj });
        }
    } catch(e) {
        console.warn("[Firestore] Exclusão direta bloqueada por regras, enviando comando ao Host via P2P:", e.message);
        if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
            p2pState.conexaoAoHost.send({ tipo: 'HOST_EXCLUIR_ARQUIVO', id, fileObj });
        }
    }
};

// Persistência de Chunks Parciais no Cliente (Resume & Pause)
async function salvarProgressoChunkLocal(idArquivo, nome, totalChunks, mimeType, sha256, chunkIndex, base64Data) {
    try {
        const idb = await abrirIndexedDB();
        return new Promise((resolve) => {
            const tx = idb.transaction(DB_CHUNKS_STORE, 'readwrite');
            const store = tx.objectStore(DB_CHUNKS_STORE);
            const req = store.get(idArquivo);
            req.onsuccess = () => {
                const registro = req.result || {
                    id: idArquivo,
                    nome,
                    totalChunks,
                    mimeType,
                    sha256,
                    chunks: {},
                    recebidos: 0,
                    atualizadoEm: Date.now()
                };
                if (!registro.chunks[chunkIndex]) {
                    registro.chunks[chunkIndex] = base64Data;
                    registro.recebidos = Object.keys(registro.chunks).length;
                    registro.atualizadoEm = Date.now();
                    store.put(registro);
                }
                resolve(registro);
            };
            req.onerror = () => resolve(null);
        });
    } catch(e) {
        return null;
    }
}

async function obterTransferenciaParcialLocal(idArquivo) {
    try {
        const idb = await abrirIndexedDB();
        return new Promise((resolve) => {
            const tx = idb.transaction(DB_CHUNKS_STORE, 'readonly');
            const req = tx.objectStore(DB_CHUNKS_STORE).get(idArquivo);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
    } catch(e) {
        return null;
    }
}

async function limparTransferenciaParcialLocal(idArquivo) {
    try {
        const idb = await abrirIndexedDB();
        const tx = idb.transaction(DB_CHUNKS_STORE, 'readwrite');
        tx.objectStore(DB_CHUNKS_STORE).delete(idArquivo);
    } catch(e) {}
}

// Função Global: Carregar Metadados de Arquivo/Pasta/Espaço Compartilhado Publicamente
window.carregarItemCompartilhadoPublico = async function(token) {
    if (!token) return null;
    try {
        let snap = await getDoc(doc(db, "combodrive_arquivos", token));
        if (snap.exists()) {
            const fileData = snap.data();
            const idx = (window.state?.files || []).findIndex(f => f.id === token);
            if (idx >= 0) window.state.files[idx] = fileData;
            else (window.state?.files || []).push(fileData);
            if (window.render) window.render();
            return fileData;
        }

        let snapSp = await getDoc(doc(db, "combodrive_espacos", token));
        if (snapSp.exists()) {
            const spData = snapSp.data();
            const spObj = {
                id: token,
                name: spData.name,
                type: 'folder',
                size: 'Espaço',
                owner: 'MacMini Host'
            };
            const idx = (window.state?.files || []).findIndex(f => f.id === token);
            if (idx >= 0) window.state.files[idx] = spObj;
            else (window.state?.files || []).push(spObj);
            if (window.render) window.render();
            return spObj;
        }
    } catch(e) {
        console.warn("Erro ao buscar item público no Firestore:", e);
    }
    return null;
};

// 1. Auth & Roles Multi-Tenant
onAuthStateChanged(auth, async (user) => {
    const isPublicShareRoute = location.hash.startsWith('#/share/') || location.search.includes('share=') || location.search.includes('token=');

    if (!user) {
        if (isPublicShareRoute) {
            console.log("[ComboDrive] Modo Convidado Público ativo para link compartilhado.");
            const token = location.hash.replace('#/share/', '').split('?')[0] || new URLSearchParams(location.search).get('share') || new URLSearchParams(location.search).get('token');
            if (token) {
                window.carregarItemCompartilhadoPublico(token);
            }
            inicializarPeerP2P();

            // Tenta login anônimo em segundo plano se habilitado no Firebase
            try {
                await signInAnonymously(auth);
            } catch(anonErr) {
                console.log("[ComboDrive] Acesso público sem login anônimo.");
            }
            return;
        }

        toast("Acesso restrito. Faça login no ComboBoy.", "error");
        setTimeout(() => { window.location.href = "../index.html"; }, 1500);
        return;
    }

    p2pState.usuario = user;
    try {
        let roles = ['aluno'];
        let nomeUsuario = user.displayName || (user.email ? user.email.split('@')[0] : 'Usuário');
        let emailUsuario = user.email || '';

        // 1. Busca por UID no Firestore
        let snap = await getDoc(doc(db, "usuarios", user.uid));
        let data = snap.exists() ? snap.data() : null;

        // 2. Se não encontrou por UID, busca por email (caso o documento tenha sido criado com outro ID)
        if (!data && user.email) {
            try {
                const qEmail = query(collection(db, "usuarios"), where("email", "==", user.email));
                const snapEmail = await getDocs(qEmail);
                if (!snapEmail.empty) {
                    data = snapEmail.docs[0].data();
                }
            } catch(err){}
        }

        if (data) {
            if (data.nome) nomeUsuario = data.nome;
            else if (data.displayName) nomeUsuario = data.displayName;
            if (data.email) emailUsuario = data.email;

            if (data.roles && Array.isArray(data.roles) && data.roles.length > 0) {
                roles = data.roles;
            } else if (data.role) {
                roles = [data.role];
            }
        }

        p2pState.roles = roles;
        p2pState.role = roles[0] || 'aluno';
        p2pState.ehHostMacMini = roles.some(r => (r || '').toLowerCase() === 'host');

        // Permite acesso apenas para roles autorizadas (excluindo aluno e amanlab)
        const temAcessoDrive = roles.some(r => ['host', 'adm', 'admamana', 'combogo', 'amana'].includes((r || '').toLowerCase()));

        if (!temAcessoDrive && !isPublicShareRoute) {
            toast("Acesso restrito: seu perfil não possui permissão para acessar o ComboDrive.", "error");
            setTimeout(() => { window.location.href = "../index.html"; }, 1800);
            return;
        }

        const isAdmin = roles.some(r => ['host', 'adm', 'admamana'].includes((r || '').toLowerCase()));

        const partesNome = nomeUsuario.trim().split(' ').filter(Boolean);
        const initials = partesNome.length > 1
            ? (partesNome[0][0] + partesNome[partesNome.length - 1][0]).toUpperCase()
            : (nomeUsuario.slice(0, 2)).toUpperCase();

        const roleExibicao = roles.find(r => ['host', 'adm', 'admamana', 'combogo', 'amana'].includes((r || '').toLowerCase())) || roles[0] || 'membro';

        const usuarioObj = {
            name: nomeUsuario,
            email: emailUsuario,
            initials: initials,
            role: roleExibicao,
            roles: roles,
            isAdmin: isAdmin
        };

        if (window.ComboDrive && window.ComboDrive.setUser) {
            window.ComboDrive.setUser(usuarioObj);
        } else if (window.state) {
            Object.assign(window.state.auth.user, usuarioObj);
            if (window.render) window.render();
        }

        if (isPublicShareRoute) {
            console.log("[ComboDrive] Convidado público ativo.");
            const token = location.hash.replace('#/share/', '').split('?')[0] || new URLSearchParams(location.search).get('share') || new URLSearchParams(location.search).get('token');
            if (token) {
                window.carregarItemCompartilhadoPublico(token);
            }
            inicializarPeerP2P();
            return;
        }

        inicializarPeerP2P();

        // Tenta sincronizar primeiro com o Servidor Local do MacMini (Opção A)
        sincronizarComServidorLocal();

        // Inicia os listeners em tempo real agora que o usuário autenticado e suas roles são conhecidos
        escutarCatalogoEspacos();
        escutarCatalogoArquivos();
        escutarUsuariosFirebase();
        escutarLogsFirebase();
        atualizarEstimativaArmazenamentoMacMini();

    } catch(e) {
        console.error("Erro na autenticação:", e);
    }
});

// 2. PeerJS & P2P DataChannels
function inicializarPeerP2P() {
    p2pState.meuPeer = new Peer(PEER_CONFIG);

    p2pState.meuPeer.on('open', (id) => {
        console.log(`[ComboDrive P2P] Peer ID: ${id} (Host MacMini: ${p2pState.ehHostMacMini})`);
        if (p2pState.ehHostMacMini) {
            configurarHostMacMini(id);
        } else {
            escutarHostMacMini();
        }
    });

    p2pState.meuPeer.on('connection', (conn) => {
        configurarEventosConexao(conn);
    });
}

let wakeLock = null;
let keepAliveAudio = null;

async function ativarWakeLockEBackgroundKeepAlive() {
    // 1. Screen Wake Lock API (Impede o MacMini de suspender a tela/navegador)
    if ('wakeLock' in navigator) {
        try {
            wakeLock = await navigator.wakeLock.request('screen');
            console.log("[Host KeepAlive] WakeLock ativo no MacMini.");
            document.addEventListener('visibilitychange', async () => {
                if (wakeLock !== null && document.visibilityState === 'visible') {
                    wakeLock = await navigator.wakeLock.request('screen');
                }
            });
        } catch(err) {
            console.warn("[Host KeepAlive] WakeLock não concedido:", err);
        }
    }

    // 2. Audio Context Keep-Alive (Impede o Safari e Chrome de congelar WebRTC ao minimizar ou trocar de aba)
    try {
        if (!keepAliveAudio) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                const ctx = new AudioContext();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                gain.gain.value = 0.0001; // Quase inaudível
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                keepAliveAudio = ctx;
                console.log("[Host KeepAlive] Loop de persistência em segundo plano ativo.");
            }
        }
    } catch(e) {}
}

async function configurarHostMacMini(hostPeerId) {
    toast("Modo Servidor Central Host Ativo (MacMini 24/7)", "success");
    ativarWakeLockEBackgroundKeepAlive();

    // Se o Servidor Local não estiver ativo, tenta restaurar a pasta do navegador
    if (!serverState.online) {
        const salvoHandle = await obterHostDirHandle();
        if (salvoHandle) {
            try {
                let perm = await salvoHandle.queryPermission({ mode: 'readwrite' });
                if (perm === 'prompt') {
                    perm = await salvoHandle.requestPermission({ mode: 'readwrite' });
                }
                if (perm === 'granted') {
                    hostDirHandle = salvoHandle;
                    window.hostDirHandle = hostDirHandle;
                    render();
                    await escanearEIndexarPastaHostMacMini(hostDirHandle);
                }
            } catch(e){}
        } else if (navigator.storage && navigator.storage.getDirectory) {
            try {
                hostDirHandle = await navigator.storage.getDirectory();
                window.hostDirHandle = hostDirHandle;
                render();
                await escanearEIndexarPastaHostMacMini(hostDirHandle);
            } catch(e){}
        }
    }

    const hostRef = doc(db, "sistema", "combodrive_host");
    const serverUrlToPublish = (serverState && serverState.networkUrl) ? serverState.networkUrl : (serverState && serverState.url ? serverState.url : null);
    setDoc(hostRef, {
        peerId: hostPeerId,
        adminEmail: p2pState.usuario ? p2pState.usuario.email : "macmini@combogo.cc",
        serverUrl: serverUrlToPublish,
        serverOnline: serverState.online,
        online: true,
        lastHeartbeat: Date.now()
    }, { merge: true });

    setInterval(() => {
        const urlPub = (serverState && serverState.networkUrl) ? serverState.networkUrl : (serverState && serverState.url ? serverState.url : null);
        setDoc(hostRef, { 
            online: true, 
            serverOnline: serverState.online,
            serverUrl: urlPub,
            lastHeartbeat: Date.now() 
        }, { merge: true });
    }, 20000);

    if (p2pState.usuario) {
        escutarCatalogoEspacos();
        escutarCatalogoArquivos();
    }
}

function escutarHostMacMini() {
    const hostRef = doc(db, "sistema", "combodrive_host");
    onSnapshot(hostRef, (snap) => {
        if (!snap.exists()) {
            p2pState.peerIdHostMacMini = null;
            return;
        }
        const data = snap.data();
        const estaOnline = data.online === true && (Date.now() - (data.lastHeartbeat || 0) < 90000);
        if (estaOnline) {
            serverState.online = true;
            if (data.serverUrl) {
                serverState.url = data.serverUrl;
                // Apenas o host ou quem explicitamente tem o server local tenta testar via HTTP direto
                if (p2pState.ehHostMacMini && typeof testarServidorLocal === 'function') {
                    testarServidorLocal();
                }
            }
            if (data.peerId) {
                p2pState.peerIdHostMacMini = data.peerId;
                if (!p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open) {
                    conectarAoHost(data.peerId);
                }
            }
        } else {
            p2pState.peerIdHostMacMini = null;
            if (!p2pState.ehHostMacMini) {
                serverState.online = false;
            }
        }
        if (typeof agendarRenderDebounced === 'function') agendarRenderDebounced();
    });

    if (p2pState.usuario) {
        escutarCatalogoEspacos();
        escutarCatalogoArquivos();
    }
}

function conectarAoHost(hostPeerId) {
    if (!p2pState.meuPeer || p2pState.meuPeer.destroyed) return;
    const conn = p2pState.meuPeer.connect(hostPeerId, { reliable: true });
    configurarEventosConexao(conn);
}

function configurarEventosConexao(conn) {
    conn.on('open', () => {
        console.log(`[ComboDrive P2P] Canal conectado com ${conn.peer}`);
        if (p2pState.ehHostMacMini) {
            p2pState.conexoesClientes[conn.peer] = conn;
        } else {
            p2pState.conexaoAoHost = conn;
            toast("Conectado ao MacMini via WebRTC P2P", "success");

            // Protocolo CheezyPizza: Se o convidado estiver no link de compartilhamento, solicita metadados imediatamente
            const shareToken = location.hash.replace('#/share/', '').split('?')[0] || new URLSearchParams(location.search).get('share') || new URLSearchParams(location.search).get('token');
            if (shareToken) {
                console.log("[ComboDrive P2P] Solicitando metadados do item compartilhado ao Host:", shareToken);
                conn.send({ tipo: 'REQUEST_INFO', token: shareToken });
            }
        }
    });

    conn.on('data', async (dados) => {
        await processarMensagemP2P(dados, conn);
    });

    conn.on('close', () => {
        if (p2pState.ehHostMacMini) {
            delete p2pState.conexoesClientes[conn.peer];
        } else if (p2pState.conexaoAoHost === conn) {
            p2pState.conexaoAoHost = null;
        }
    });
}

// 3. Processamento de Chunks, Integridade SHA-256 e Retomada
async function processarMensagemP2P(msg, conn) {
    if (!msg || !msg.tipo) return;

    if (msg.tipo === 'REQUEST_INFO') {
        if (!p2pState.ehHostMacMini) return;
        const token = msg.token;
        const targetState = window.state || (typeof state !== 'undefined' ? state : null);
        let item = (targetState?.files || []).find(f => f.id === token || f.relativePath === token || f.name === token);
        let isSpace = false;
        if (!item && targetState?.spaces) {
            item = targetState.spaces.find(s => s.id === token || s.name === token);
            if (item) isSpace = true;
        }

        if (item) {
            if (item.type === 'folder' || isSpace) {
                const childrenIds = typeof coletarIdsFilhosRecursivo === 'function' ? coletarIdsFilhosRecursivo(item.id) : [];
                const children = (targetState?.files || []).filter(f => childrenIds.includes(f.id) || (isSpace && f.space === item.id));
                conn.send({
                    tipo: 'FOLDER_INFO',
                    id: item.id,
                    nome: item.name,
                    type: 'folder',
                    files: children
                });
            } else {
                conn.send({
                    tipo: 'INFO',
                    id: item.id,
                    nome: item.name,
                    size: item.size,
                    rawBytes: item.rawBytes || 0,
                    type: item.type || 'file',
                    sha256: item.sha256 || '',
                    tenant: item.tenant || 'combogo',
                    owner: item.owner || 'MacMini Host'
                });
            }
        } else {
            conn.send({ tipo: 'ERRO_TRANSFERENCIA', idArquivo: token, mensagem: 'Item não encontrado no MacMini' });
        }
    } else if (msg.tipo === 'INFO') {
        const fileData = {
            id: msg.id,
            name: msg.nome,
            size: msg.size,
            rawBytes: msg.rawBytes,
            type: msg.type || 'file',
            sha256: msg.sha256,
            tenant: msg.tenant,
            owner: msg.owner || 'MacMini Host',
            modified: 'hoje',
            sharedFlag: true
        };
        if (window.state) {
            const idx = window.state.files.findIndex(f => f.id === msg.id);
            if (idx >= 0) window.state.files[idx] = fileData;
            else window.state.files.push(fileData);
            if (window.render) window.render();
        }
    } else if (msg.tipo === 'FOLDER_INFO') {
        const folderData = {
            id: msg.id,
            name: msg.nome,
            type: 'folder',
            size: 'Pasta Compartilhada',
            owner: 'MacMini Host',
            modified: 'hoje',
            sharedFlag: true
        };
        if (window.state) {
            const idx = window.state.files.findIndex(f => f.id === msg.id);
            if (idx >= 0) window.state.files[idx] = folderData;
            else window.state.files.push(folderData);

            if (msg.files && Array.isArray(msg.files)) {
                for (const child of msg.files) {
                    const cIdx = window.state.files.findIndex(f => f.id === child.id);
                    if (cIdx >= 0) window.state.files[cIdx] = child;
                    else window.state.files.push(child);
                }
            }
            if (window.render) window.render();
        }
    } else if (msg.tipo === 'INICIO_TRANSFERENCIA') {
        const { idArquivo, nome, tamanho, totalChunks, mimeType, autor, sha256, startChunkIndex, parentId, spaceId, tenant, relativePath } = msg;
        const prevTrans = p2pState.transferencias[idArquivo];
        p2pState.transferencias[idArquivo] = {
            idArquivo, nome, tamanho, totalChunks, mimeType, autor, sha256,
            parentId: parentId || null,
            spaceId: spaceId || null,
            tenant: tenant || 'combogo',
            relativePath: relativePath || null,
            chunks: prevTrans?.chunks || [], 
            recebidos: startChunkIndex || 0, 
            paused: false,
            onComplete: prevTrans?.onComplete || null,
            isPreviewOnly: prevTrans?.isPreviewOnly || false
        };
        state.uploadStatus = { idArquivo, name: nome, progress: Math.round(((startChunkIndex || 0) / totalChunks) * 100), tipo: p2pState.ehHostMacMini ? 'upload' : 'download', paused: false };
        if (typeof atualizarBarraProgressoTransferencia === 'function') {
            atualizarBarraProgressoTransferencia(state.uploadStatus.progress);
        }
    } else if (msg.tipo === 'CHUNK') {
        const { idArquivo, indexChunk, buffer, sha256 } = msg;
        const trans = p2pState.transferencias[idArquivo];
        if (!trans || trans.paused) return;

        trans.chunks[indexChunk] = buffer;
        trans.recebidos++;
        
        if (state.uploadStatus && state.uploadStatus.idArquivo === idArquivo) {
            state.uploadStatus.progress = Math.round((trans.recebidos / trans.totalChunks) * 100);
            if (typeof atualizarBarraProgressoTransferencia === 'function') {
                atualizarBarraProgressoTransferencia(state.uploadStatus.progress);
            }
        }

        if (trans.recebidos >= trans.totalChunks) {
            // Reconstrução direta a partir dos buffers binários (Zero cópia desnecessária de Base64)
            const blobCompleto = new Blob(trans.chunks, { type: trans.mimeType || 'application/octet-stream' });
            
            if (p2pState.ehHostMacMini) {
                await salvarBlobNoHostDB(idArquivo, blobCompleto, {
                    id: idArquivo,
                    nome: trans.nome,
                    size: trans.tamanho,
                    parent: trans.parentId,
                    space: trans.spaceId,
                    tenant: trans.tenant,
                    relativePath: trans.relativePath,
                    owner: trans.autor,
                    sha256: trans.sha256,
                    timestamp: Date.now()
                });
                if (conn && conn.open) {
                    conn.send({ tipo: 'TRANSFERENCIA_CONCLUIDA', idArquivo });
                }
            } else {
                const targetFile = (window.state?.files || []).find(f => f.id === idArquivo);
                if (targetFile) {
                    targetFile.blobUrl = URL.createObjectURL(blobCompleto);
                    targetFile.sourceFile = blobCompleto;
                }
                
                if (typeof trans.onComplete === 'function') {
                    trans.onComplete(blobCompleto);
                } else if (trans.isPreviewOnly) {
                    toast(`"${trans.nome}" carregado para pré-visualização!`, "success");
                    if (state.previewFileId === idArquivo && window.render) window.render();
                } else {
                    baixarBlob(blobCompleto, trans.nome);
                    toast(`"${trans.nome}" baixado com sucesso!`, "success");
                }
            }
            delete p2pState.transferencias[idArquivo];
            if (state.uploadStatus && state.uploadStatus.idArquivo === idArquivo) { 
                state.uploadStatus = null; 
                agendarRenderDebounced();
            }
        }
    } else if (msg.tipo === 'SOLICITAR_DOWNLOAD') {
        if (!p2pState.ehHostMacMini) return;
        const blob = await obterBlobDoHostDB(msg.idArquivo, msg.nome, msg.tenant);
        if (blob) {
            const startChunk = msg.startChunkIndex || 0;
            enviarBlobEmChunks(blob, msg.idArquivo, msg.nome, conn, startChunk);
        }
    } else if (msg.tipo === 'DELETAR_ARQUIVO_FISICO') {
        if (p2pState.ehHostMacMini && msg.fileObj) {
            await deletarArquivoFisicoMacMini(msg.fileObj);
        }
    } else if (msg.tipo === 'HOST_ATUALIZAR_ARQUIVO') {
        if (p2pState.ehHostMacMini && msg.id && msg.updateData) {
            try {
                await setDoc(doc(db, "combodrive_arquivos", msg.id), { ...msg.updateData, timestamp: Date.now() }, { merge: true });
            } catch(err) {
                console.error("[Host Proxy] Falha ao atualizar arquivo no Firestore:", err);
            }
        }
    } else if (msg.tipo === 'HOST_EXCLUIR_ARQUIVO') {
        if (p2pState.ehHostMacMini && msg.id) {
            try {
                await deleteDoc(doc(db, "combodrive_arquivos", msg.id));
                if (msg.fileObj) await deletarArquivoFisicoMacMini(msg.fileObj);
            } catch(err) {
                console.error("[Host Proxy] Falha ao excluir arquivo no Firestore:", err);
            }
        }
    } else if (msg.tipo === 'HOST_EXCLUIR_LOTE_ARQUIVOS') {
        if (p2pState.ehHostMacMini && msg.ids && Array.isArray(msg.ids)) {
            try {
                const batch = writeBatch(db);
                msg.ids.forEach(id => batch.delete(doc(db, "combodrive_arquivos", id)));
                await batch.commit();
                if (msg.paths && Array.isArray(msg.paths) && window.excluirPermanenteLixeiraNoServidor) {
                    await window.excluirPermanenteLixeiraNoServidor(msg.paths);
                }
            } catch(err) {
                console.error("[Host Proxy] Falha ao excluir lote de arquivos:", err);
            }
        }
    } else if (msg.tipo === 'HOST_MOVER_LIXEIRA') {
        if (p2pState.ehHostMacMini && msg.relPath && window.moverItemParaLixeiraNoServidor) {
            await window.moverItemParaLixeiraNoServidor(msg.relPath);
        }
    } else if (msg.tipo === 'HOST_RESTAURAR_LIXEIRA') {
        if (p2pState.ehHostMacMini && msg.relPath && window.restaurarItemDaLixeiraNoServidor) {
            await window.restaurarItemDaLixeiraNoServidor(msg.relPath);
        }
    } else if (msg.tipo === 'PAUSAR_DOWNLOAD') {
        if (p2pState.transferencias[msg.idArquivo]) {
            p2pState.transferencias[msg.idArquivo].paused = true;
        }
    }
}

window.solicitarPreviewP2P = function(idArquivo) {
    const f = state.files.find(x => x.id === idArquivo);
    if (!f || !p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open) return;
    
    p2pState.transferencias[idArquivo] = {
        idArquivo,
        nome: f.name,
        tamanho: f.rawBytes || 0,
        totalChunks: 0,
        chunks: [],
        recebidos: 0,
        paused: false,
        isPreviewOnly: true
    };
    p2pState.conexaoAoHost.send({
        tipo: 'SOLICITAR_DOWNLOAD',
        idArquivo,
        nome: f.name,
        tenant: f.tenant,
        startChunkIndex: 0
    });
};

function baixarBlob(blob, nomeArquivo) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    a.target = '_blank';
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    
    const evt = new MouseEvent('click', {
        view: window,
        bubbles: true,
        cancelable: true
    });
    a.dispatchEvent(evt);

    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 20000);
}

function atualizarBarraProgressoTransferencia(progresso) {
    const elProgresso = document.getElementById('transfer-progress-bar');
    const elTexto = document.getElementById('transfer-progress-text');
    if (elProgresso) elProgresso.style.width = `${progresso}%`;
    if (elTexto) elTexto.textContent = `${progresso}%`;
}

// Inicia upload de arquivo com controle de fluxo inteligente estilo CheezyPizza (High/Low Watermarks)
async function enviarBlobEmChunks(fileOrBlob, idArquivo, nomeArquivo, connDestino, startChunkIndex = 0, parentId = null, spaceId = null, tenant = 'combogo', relativePath = null) {
    const totalBytes = fileOrBlob.size;
    const totalChunks = Math.ceil(totalBytes / CHUNK_SIZE);
    const mimeType = fileOrBlob.type || 'application/octet-stream';
    const sha256 = await calcularSHA256(fileOrBlob);

    connDestino.send({
        tipo: 'INICIO_TRANSFERENCIA',
        idArquivo,
        nome: nomeArquivo,
        tamanho: totalBytes,
        totalChunks,
        mimeType,
        sha256,
        startChunkIndex,
        parentId,
        spaceId,
        tenant,
        relativePath,
        autor: p2pState.usuario ? (p2pState.usuario.displayName || p2pState.usuario.email) : 'MacMini Host'
    });

    const dc = connDestino.dataChannel || connDestino._dc;
    const HIGH_WATERMARK = 4 * 1024 * 1024; // 4 MB (CheezyPizza)
    const LOW_WATERMARK = 512 * 1024; // 512 KB (CheezyPizza)

    for (let i = startChunkIndex; i < totalChunks; i++) {
        if (p2pState.transferencias[idArquivo] && p2pState.transferencias[idArquivo].paused) {
            break;
        }

        // Flow control: se o buffer da conexão WebRTC estiver saturado, aguarda esvaziar
        if (dc && dc.bufferedAmount >= HIGH_WATERMARK) {
            dc.bufferedAmountLowThreshold = LOW_WATERMARK;
            await new Promise(resolve => {
                const onLow = () => {
                    dc.removeEventListener('bufferedamountlow', onLow);
                    resolve();
                };
                dc.addEventListener('bufferedamountlow', onLow, { once: true });
                setTimeout(onLow, 150);
            });
            if (p2pState.transferencias[idArquivo]?.paused || !connDestino.open) break;
        }

        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, totalBytes);
        const chunkBlob = fileOrBlob.slice(start, end);
        const buffer = await chunkBlob.arrayBuffer();

        connDestino.send({
            tipo: 'CHUNK',
            idArquivo,
            indexChunk: i,
            buffer: buffer,
            sha256
        });

        // Cede processamento a cada 4 chunks
        if (i % 4 === 0) {
            await new Promise(r => setTimeout(r, 4));
        }

        const chunkBytes = end - start;
        if (typeof atualizarProgressoGeralTransferencia === 'function') {
            atualizarProgressoGeralTransferencia(nomeArquivo, chunkBytes);
        }

        if (state.uploadStatus && state.uploadStatus.idArquivo === idArquivo) {
            state.uploadStatus.progress = Math.min(99, Math.round(((i + 1) / totalChunks) * 100));
            atualizarBarraProgressoTransferencia(state.uploadStatus.progress);
        }
    }

    // Aguarda confirmação de gravação do Host MacMini para sincronização perfeita de 100%
    if (connDestino && connDestino.open && !p2pState.transferencias[idArquivo]?.paused) {
        await new Promise(resolve => {
            const onAck = (e) => {
                const data = e.data || e;
                if (data && data.tipo === 'TRANSFERENCIA_CONCLUIDA' && data.idArquivo === idArquivo) {
                    if (connDestino.dataChannel) connDestino.dataChannel.removeEventListener('message', onAck);
                    resolve();
                }
            };
            if (connDestino.dataChannel) {
                connDestino.dataChannel.addEventListener('message', onAck);
            }
            // Timeout de segurança de 10s caso a conexão seja interrompida
            setTimeout(resolve, 10000);
        });
        if (state.uploadStatus && state.uploadStatus.idArquivo === idArquivo) {
            state.uploadStatus.progress = 100;
            atualizarBarraProgressoTransferencia(100);
        }
    }
}

// 4. Controles de Pausar / Retomar / Cancelar
window.togglePauseDownload = async function(idArquivo) {
    if (!state.uploadStatus) return;
    const trans = p2pState.transferencias[idArquivo];
    
    if (state.uploadStatus.paused) {
        state.uploadStatus.paused = false;
        if (trans) trans.paused = false;
        render();

        const parcial = await obterTransferenciaParcialLocal(idArquivo);
        const startChunk = parcial ? Object.keys(parcial.chunks).length : 0;
        
        if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
            toast("Retomando download a partir do último chunk...", "default");
            p2pState.conexaoAoHost.send({
                tipo: 'SOLICITAR_DOWNLOAD',
                idArquivo,
                nome: state.uploadStatus.name,
                startChunkIndex: startChunk
            });
        }
    } else {
        state.uploadStatus.paused = true;
        if (trans) trans.paused = true;
        if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
            p2pState.conexaoAoHost.send({ tipo: 'PAUSAR_DOWNLOAD', idArquivo });
        }
        toast("Download pausado.", "warning");
        render();
    }
};

window.cancelarTransferencia = async function(idArquivo) {
    if (p2pState.transferencias[idArquivo]) {
        delete p2pState.transferencias[idArquivo];
    }
    await limparTransferenciaParcialLocal(idArquivo);
    state.uploadStatus = null;
    toast("Transferência cancelada.", "error");
    render();
};

// 5. Integração com as Ações do Front-End (Override de finishUpload e downloadEntity)
window.finishUpload = async function(file, customParentId = null, customSpaceId = null, explicitRelFolderPath = null) {
    const idArquivo = `combofile_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`;
    const parentId = customParentId !== null ? customParentId : (state.breadcrumb[state.breadcrumb.length - 1] || null);
    const spaceId = customSpaceId !== null ? customSpaceId : currentSpaceFilter();

    let tenant = 'combogo';
    let realSpaceId = spaceId;

    if (parentId) {
        const pai = state.files.find(x => x.id === parentId);
        if (pai) {
            if (pai.tenant) tenant = pai.tenant;
            if (pai.space) realSpaceId = pai.space;
        }
    }
    if (realSpaceId) {
        const sp = state.spaces.find(s => s.id === realSpaceId);
        if (sp && sp.tenant) tenant = sp.tenant;
    } else if (userCanAccessAmana() && !userCanAccessCombogo()) {
        tenant = 'amana';
    }

    try {
        const sha256 = await calcularSHA256(file);

        // Determina o caminho de destino relativo dentro da pasta do MacMini
        let targetRelPath = "";
        if (explicitRelFolderPath !== null && explicitRelFolderPath !== undefined) {
            targetRelPath = explicitRelFolderPath;
        } else if (parentId) {
            const pai = state.files.find(x => x.id === parentId);
            if (pai && pai.relativePath) {
                targetRelPath = pai.relativePath;
            } else {
                const folderChain = [];
                let currP = parentId;
                while (currP) {
                    const pf = state.files.find(f => f.id === currP);
                    if (!pf) break;
                    folderChain.unshift(pf.name);
                    currP = pf.parent;
                }
                if (realSpaceId) {
                    const sp = state.spaces.find(s => s.id === realSpaceId);
                    if (sp) folderChain.unshift(sp.name);
                }
                targetRelPath = folderChain.join('/');
            }
        } else if (realSpaceId) {
            const sp = state.spaces.find(s => s.id === realSpaceId);
            if (sp) targetRelPath = sp.name;
        }

        const calculatedRelativePath = targetRelPath ? `${targetRelPath}/${file.name}` : file.name;

        // 1. Se for o Host MacMini ou estiver na mesma rede local configurada, envia via HTTP
        let uploadViaServidorComSucesso = false;
        if (p2pState.ehHostMacMini && serverState.online && typeof enviarArquivoViaServidor === 'function') {
            try {
                let lastLoaded = 0;
                await enviarArquivoViaServidor(file, targetRelPath, (percent, loaded, total) => {
                    const delta = loaded - lastLoaded;
                    lastLoaded = loaded;
                    if (typeof atualizarProgressoGeralTransferencia === 'function') {
                        atualizarProgressoGeralTransferencia(file.name, delta);
                    }
                });
                uploadViaServidorComSucesso = true;
                console.log(`[Upload Servidor] "${file.name}" gravado com sucesso no disco do MacMini em "${calculatedRelativePath}".`);
            } catch(e) {
                console.warn("[Upload Servidor] Falha no upload HTTP direto, tentando fallback P2P:", e);
            }
        }

        // 2. Fallback P2P / File System Handle / Storage DB
        if (!uploadViaServidorComSucesso) {
            if (p2pState.ehHostMacMini || hostDirHandle) {
                await salvarBlobNoHostDB(idArquivo, file, {
                    id: idArquivo,
                    name: file.name,
                    nome: file.name,
                    size: file.size,
                    parent: parentId,
                    space: realSpaceId,
                    owner: state.auth.user.name || "MacMini Host",
                    tenant: tenant,
                    sha256,
                    relativePath: calculatedRelativePath,
                    timestamp: Date.now()
                });
            } else if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
                await enviarBlobEmChunks(file, idArquivo, file.name, p2pState.conexaoAoHost, 0, parentId, realSpaceId, tenant, calculatedRelativePath);
            }
        }

        const fileRecord = {
            id: idArquivo,
            name: file.name,
            type: "file",
            parent: parentId,
            space: realSpaceId,
            tenant: tenant,
            size: (file.size / 1024 / 1024).toFixed(1) + "MB",
            rawBytes: file.size,
            sha256: sha256,
            relativePath: calculatedRelativePath,
            modified: "agora",
            owner: state.auth.user.name || "Usuário",
            favorite: false,
            trashed: false,
            sharedFlag: false,
            timestamp: Date.now()
        };

        // Adiciona imediatamente ao estado local para renderização instantânea
        const idx = state.files.findIndex(f => f.id === idArquivo);
        if (idx >= 0) state.files[idx] = fileRecord;
        else state.files.push(fileRecord);

        // Persiste no Firestore em segundo plano sem bloquear a fila de alta velocidade do MacMini
        setDoc(doc(db, "combodrive_arquivos", idArquivo), fileRecord).catch(e => {
            console.warn("Aviso ao salvar metadados do arquivo no Firestore:", e);
        });

        // Registra log individual apenas se não estiver em uma transferência de lote (que registra um resumo final)
        if (window.registrarLog && (!window.state?.transferLog || !window.state?.transferLog?.active)) {
            window.registrarLog(`enviou o arquivo "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)}MB)`).catch(()=>{});
        }

        // Renderiza com debounce suave sem causar flickering
        agendarRenderDebounced();

    } catch(e) {
        console.error("Erro no upload do arquivo:", e);
        throw e;
    }
};

async function aguardarConexaoAoHost(timeoutMs = 8000) {
    if (serverState.online) return true;
    if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) return true;

    // Se ainda não buscou o peer ID do Host no Firestore, busca agora
    if (!p2pState.peerIdHostMacMini) {
        try {
            const hostSnap = await getDoc(doc(db, "sistema", "combodrive_host"));
            if (hostSnap.exists()) {
                const data = hostSnap.data();
                if (data.peerId) {
                    p2pState.peerIdHostMacMini = data.peerId;
                    if (data.serverUrl) {
                        serverState.url = data.serverUrl;
                        if (typeof testarServidorLocal === 'function') await testarServidorLocal();
                        if (serverState.online) return true;
                    }
                }
            }
        } catch(e) {}
    }

    if (p2pState.peerIdHostMacMini && (!p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open)) {
        if (!p2pState.meuPeer || p2pState.meuPeer.destroyed) {
            inicializarPeerP2P();
        } else {
            conectarAoHost(p2pState.peerIdHostMacMini);
        }
    }

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (serverState.online) return true;
        if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) return true;
        await new Promise(r => setTimeout(r, 250));
    }

    return (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) || serverState.online;
}
window.aguardarConexaoAoHost = aguardarConexaoAoHost;

window.downloadEntity = async function(id) {
    let f = (window.state?.files || []).find(x => x.id === id);
    
    // Se o arquivo não estiver carregado em memória (ex: visitante público pelo link de compartilhamento), busca no Firestore
    if (!f) {
        if (typeof window.carregarItemCompartilhadoPublico === 'function') {
            f = await window.carregarItemCompartilhadoPublico(id);
        }
    }

    if (!f) {
        toast("Arquivo não encontrado ou link expirado.", "error");
        return;
    }

    function converterTextoTamanhoParaBytes(sizeStr) {
        if (!sizeStr || typeof sizeStr !== 'string') return 0;
        const s = sizeStr.trim().toUpperCase();
        const num = parseFloat(s.replace(/[^0-9.]/g, ''));
        if (isNaN(num)) return 0;
        if (s.includes('GB')) return Math.round(num * 1024 * 1024 * 1024);
        if (s.includes('MB')) return Math.round(num * 1024 * 1024);
        if (s.includes('KB')) return Math.round(num * 1024);
        if (s.includes('B')) return Math.round(num);
        return Math.round(num);
    }

    const relPath = f.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(f) : f.name);

    // 1. Se o item for uma pasta, executa o download da pasta completa (Híbrido: Gravação nativa em disco ou lote)
    if (f.type === 'folder') {
        if (typeof window.baixarPastaComoZip === 'function') {
            return window.baixarPastaComoZip(f);
        }
    }

    // 2. Se for o Host MacMini ou configurado com URL direta do servidor local, baixa via HTTP
    if (p2pState.ehHostMacMini && serverState.online && relPath) {
        toast(`Iniciando download de "${f.name}"...`, "default");
        const downloadUrl = `${serverState.url}/api/file/stream?path=${encodeURIComponent(relPath)}&download=true`;

        // A. Se suportar File System Access API (Desktop Chrome, Edge, Opera, Brave), grava direto no disco com zero RAM
        if (typeof window.showSaveFilePicker === 'function') {
            try {
                const fileHandle = await window.showSaveFilePicker({ suggestedName: f.name });
                if (fileHandle) {
                    const response = await fetch(downloadUrl, {
                        headers: { 'Bypass-Tunnel-Reminder': 'true' }
                    });
                    if (response.ok && response.body) {
                        state.uploadStatus = { idArquivo: id, name: f.name, progress: 0, tipo: 'download', paused: false };
                        if (typeof atualizarBarraProgressoTransferencia === 'function') atualizarBarraProgressoTransferencia(0);
                        if (window.render && window.currentPath && window.currentPath().startsWith('/share')) window.render();

                        const contentLength = parseInt(response.headers.get('content-length') || '0', 10);
                        let loaded = 0;

                        const progressTrackingStream = new TransformStream({
                            transform(chunk, controller) {
                                loaded += chunk.length;
                                if (contentLength > 0) {
                                    const percent = Math.min(99, Math.round((loaded / contentLength) * 100));
                                    state.uploadStatus.progress = percent;
                                    if (typeof atualizarBarraProgressoTransferencia === 'function') {
                                        atualizarBarraProgressoTransferencia(percent);
                                    }
                                    const barEl = document.getElementById('share-progress-bar');
                                    const percentEl = document.getElementById('share-progress-percent');
                                    if (barEl) barEl.style.width = `${percent}%`;
                                    if (percentEl) {
                                        percentEl.textContent = `${percent}% (${typeof formatStorage === 'function' ? formatStorage(loaded) : loaded + ' B'} de ${typeof formatStorage === 'function' ? formatStorage(contentLength) : contentLength + ' B'})`;
                                    }
                                }
                                controller.enqueue(chunk);
                            }
                        });

                        const writable = await fileHandle.createWritable();
                        await response.body.pipeThrough(progressTrackingStream).pipeTo(writable);

                        state.uploadStatus = null;
                        toast(`"${f.name}" baixado com sucesso!`, "success");
                        if (window.render) window.render();
                        return;
                    }
                }
            } catch(e) {
                if (e.name === 'AbortError') return; // Usuário cancelou a caixa de diálogo
                console.log("[SavePicker] Fallback para download nativo do navegador:", e);
            }
        }

        // B. Download Direto Nativo do Navegador (Sem limites de 2GB de RAM, gerido pelo motor nativo C++ do navegador)
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = f.name;
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { document.body.removeChild(a); } catch(e) {} }, 2000);
        toast(`Download de "${f.name}" iniciado no navegador!`, "success");
        return;
    }

    // 3. Se for o próprio MacMini Host, busca via obterBlobDoHostDB (lê de server.js / disk / IndexedDB)
    if (p2pState.ehHostMacMini) {
        const blob = await obterBlobDoHostDB(id, f.name, f.tenant);
        if (blob) {
            baixarBlob(blob, f.name);
            toast(`"${f.name}" baixado!`, "success");
        } else {
            toast("Arquivo não encontrado no armazenamento local do MacMini.", "error");
        }
        return;
    }

    // 3. Cliente remoto / Visitante público: Conecta ao MacMini via WebRTC P2P
    if (!p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open) {
        toast("Conectando ao MacMini Host...", "default");
        const conectado = await aguardarConexaoAoHost(8000);
        if (!conectado) {
            // Tenta uma última vez se o server HTTP ficou disponível
            if (serverState.online && relPath) {
                const downloadUrl = `${serverState.url}/api/file/stream?path=${encodeURIComponent(relPath)}&download=true`;
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = f.name;
                a.target = '_blank';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                toast(`Iniciando download de "${f.name}"...`, "success");
                return;
            }
            toast("MacMini Host está offline ou inacessível no momento.", "error");
            return;
        }
    }

    const parcial = await obterTransferenciaParcialLocal(id);
    let startChunk = 0;
    if (parcial && parcial.chunks) {
        startChunk = Object.keys(parcial.chunks).length;
        if (startChunk > 0 && startChunk < parcial.totalChunks) {
            toast(`Retomando "${f.name}" de onde parou (${Math.round((startChunk/parcial.totalChunks)*100)}%)...`, "default");
        }
    } else {
        toast(`Solicitando "${f.name}" ao MacMini...`, "default");
    }

    p2pState.transferencias[id] = {
        idArquivo: id,
        nome: f.name,
        tamanho: f.rawBytes || 0,
        totalChunks: Math.ceil((f.rawBytes || 1) / CHUNK_SIZE),
        chunks: parcial?.chunks || {},
        recebidos: startChunk,
        sha256: f.sha256 || null,
        paused: false
    };

    state.uploadStatus = {
        idArquivo: id,
        name: f.name,
        progress: parcial ? Math.round((startChunk / parcial.totalChunks) * 100) : 0,
        tipo: 'download',
        paused: false
    };
    render();

    p2pState.conexaoAoHost.send({
        tipo: 'SOLICITAR_DOWNLOAD',
        idArquivo: id,
        nome: f.name,
        tenant: f.tenant,
        startChunkIndex: startChunk
    });
};

window.salvarEspacoNoFirestore = async function(espacoObj) {
    try {
        await setDoc(doc(db, "combodrive_espacos", espacoObj.id), {
            ...espacoObj,
            timestamp: Date.now()
        });
        if (typeof criarPastaServidorMacMini === 'function') {
            await criarPastaServidorMacMini(espacoObj.name);
        }
    } catch(e) {
        console.error("Erro ao salvar espaço no Firestore:", e);
    }
};

window.atualizarEspacoNoFirestore = async function(id, updateData) {
    try {
        await updateDoc(doc(db, "combodrive_espacos", id), updateData);
    } catch(e) {
        console.error("Erro ao atualizar espaço no Firestore:", e);
    }
};

window.excluirEspacoNoFirestore = async function(id) {
    try {
        const sp = (window.state?.spaces || []).find(s => s.id === id);
        const spaceName = sp ? sp.name : null;
        await deleteDoc(doc(db, "combodrive_espacos", id));
        if (spaceName && typeof deletarArquivoServidorMacMini === 'function') {
            await deletarArquivoServidorMacMini(spaceName);
        }
    } catch(e) {
        console.error("Erro ao excluir espaço no Firestore:", e);
    }
};

let renderDebounceTimer = null;
function agendarRenderDebounced(forcar = false) {
    // 1. Se houver uma transferência em lote ativa no Drawer, NÃO destrói o DOM da página para evitar qualquer flickering
    if (window.state && window.state.transferLog && window.state.transferLog.active && !forcar) {
        return;
    }

    // 2. Agrupa múltiplos snapshots e eventos do Firestore em um único frame suave de 300ms
    if (renderDebounceTimer) {
        clearTimeout(renderDebounceTimer);
    }
    renderDebounceTimer = setTimeout(() => {
        renderDebounceTimer = null;
        if (window.render) window.render();
    }, 300);
}
window.agendarRenderDebounced = agendarRenderDebounced;

function escutarCatalogoEspacos() {
    onSnapshot(collection(db, "combodrive_espacos"), (snap) => {
        const lista = [];
        snap.forEach((d) => {
            lista.push(d.data());
        });
        if (window.state) {
            window.state.spaces = lista;
            agendarRenderDebounced();
        }
    }, (err) => {
        console.warn("[Firestore] Permissão de espaços:", err.message);
    });
}

function escutarCatalogoArquivos() {
    onSnapshot(collection(db, "combodrive_arquivos"), async (snap) => {
        const rawList = [];
        snap.forEach((d) => {
            rawList.push(d.data());
        });

        // Deduplicação inteligente para garantir que nenhum arquivo duplicado apareça na interface
        const deduplicated = [];
        const seenKeys = new Set();

        for (const item of rawList) {
            const relNorm = (item.relativePath || item.name || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
            const uniqueKey = relNorm ? `${relNorm}_${item.space || 'root'}_${item.parent || 'root'}` : item.id;

            if (!seenKeys.has(uniqueKey)) {
                seenKeys.add(uniqueKey);
                deduplicated.push(item);
            }
        }

        if (window.state) {
            window.state.files = deduplicated;
            agendarRenderDebounced();
        }
    }, (err) => {
        console.warn("[Firestore] Permissão de arquivos:", err.message);
    });
}

window.salvarPastaNoFirestore = async function(pastaObj) {
    try {
        await setDoc(doc(db, "combodrive_arquivos", pastaObj.id), {
            ...pastaObj,
            timestamp: Date.now()
        });

        // Cria a pasta física no servidor Node.js do MacMini
        if (typeof criarPastaServidorMacMini === 'function') {
            let relPath = pastaObj.relativePath;
            if (!relPath) {
                relPath = pastaObj.name;
                if (pastaObj.parent) {
                    const pai = (window.state?.files || []).find(f => f.id === pastaObj.parent);
                    if (pai && pai.relativePath) {
                        relPath = `${pai.relativePath}/${pastaObj.name}`;
                    }
                } else if (pastaObj.space) {
                    const sp = (window.state?.spaces || []).find(s => s.id === pastaObj.space);
                    if (sp) relPath = `${sp.name}/${pastaObj.name}`;
                }
            }
            await criarPastaServidorMacMini(relPath);
        }

        if (p2pState.ehHostMacMini) {
            criarPastaFisicaNoMacMini(pastaObj);
        }
    } catch(e) {
        console.error("Erro ao salvar pasta no Firestore:", e);
    }
};

function escutarUsuariosFirebase() {
    onSnapshot(collection(db, "usuarios"), (snap) => {
        const lista = [];
        let meObj = null;

        snap.forEach((d) => {
            const data = d.data();
            const roles = data.roles && Array.isArray(data.roles) && data.roles.length > 0
                ? data.roles
                : (data.role ? [data.role] : ['aluno']);
            const nome = data.nome || data.displayName || (data.email ? data.email.split('@')[0] : 'Usuário');
            const email = data.email || '—';

            const userEntry = {
                id: d.id,
                name: nome,
                email: email,
                role: data.role || roles[0] || 'aluno',
                roles: roles,
                active: data.ativo !== false
            };
            lista.push(userEntry);

            if (p2pState.usuario && (d.id === p2pState.usuario.uid || (p2pState.usuario.email && email.toLowerCase() === p2pState.usuario.email.toLowerCase()))) {
                meObj = userEntry;
            }
        });

        if (window.state) {
            window.state.users = lista;
            if (meObj) {
                const isAdmin = meObj.roles.some(r => ['host', 'adm', 'admamana'].includes((r || '').toLowerCase()));
                const partesNome = meObj.name.trim().split(' ').filter(Boolean);
                const initials = partesNome.length > 1
                    ? (partesNome[0][0] + partesNome[partesNome.length - 1][0]).toUpperCase()
                    : (meObj.name.slice(0, 2)).toUpperCase();
                const roleExibicao = meObj.roles.find(r => ['host', 'adm', 'admamana', 'combogo', 'amana'].includes((r || '').toLowerCase())) || meObj.roles[0] || 'membro';

                Object.assign(window.state.auth.user, {
                    name: meObj.name,
                    email: meObj.email,
                    initials: initials,
                    role: roleExibicao,
                    roles: meObj.roles,
                    isAdmin: isAdmin
                });
                p2pState.roles = meObj.roles;
                p2pState.role = roleExibicao;
                p2pState.ehHostMacMini = meObj.roles.some(r => (r || '').toLowerCase() === 'host');
            }
            if (window.render) window.render();
        }
    }, (err) => {
        console.warn("[Firestore] Permissão de usuários:", err.message);
    });
}

function escutarLogsFirebase() {
    onSnapshot(collection(db, "combodrive_logs"), (snap) => {
        const lista = [];
        snap.forEach((d) => {
            lista.push(d.data());
        });
        lista.sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));
        if (window.state) {
            window.state.logs = lista;
            agendarRenderDebounced();
        }
    }, (err) => {
        console.warn("[Firestore] Permissão de logs:", err.message);
    });
}

window.registrarLog = async function(actionText) {
    try {
        const currentUser = (window.state && window.state.auth && window.state.auth.user) ? window.state.auth.user : {};
        const logObj = {
            who: currentUser.name || currentUser.email || 'Usuário',
            action: actionText,
            when: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
            timestamp: Date.now()
        };
        await addDoc(collection(db, "combodrive_logs"), logObj);
    } catch(e) {
        console.warn("Não foi possível salvar log no Firestore:", e);
    }
};

window.atualizarArquivoNoFirestore = async function(id, updateData) {
    try {
        const item = (window.state?.files || []).find(f => f.id === id);
        const dataToSave = item ? { ...item, ...updateData, timestamp: Date.now() } : { ...updateData, timestamp: Date.now() };
        await setDoc(doc(db, "combodrive_arquivos", id), dataToSave, { merge: true });
    } catch(e) {
        console.warn("[Firestore] Atualização direta bloqueada por regras, enviando ao Host via P2P:", e.message);
        if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
            p2pState.conexaoAoHost.send({ tipo: 'HOST_ATUALIZAR_ARQUIVO', id, updateData });
        }
    }
};

window.limparLogsFirestore = async function() {
    if(!confirm("Deseja realmente limpar todo o histórico de auditoria e logs?")) return;
    try {
        // Limpa imediatamente no estado da SPA e re-renderiza uma única vez
        if (window.state) {
            window.state.logs = [];
            if (window.render) window.render();
        }

        const snap = await getDocs(collection(db, "combodrive_logs"));
        if (!snap.empty) {
            // Divide em lotes de até 450 operações (limite seguro do Firestore)
            const docs = snap.docs;
            const CHUNK_SIZE_LOGS = 450;
            for (let i = 0; i < docs.length; i += CHUNK_SIZE_LOGS) {
                const chunk = docs.slice(i, i + CHUNK_SIZE_LOGS);
                const batch = writeBatch(db);
                chunk.forEach(d => batch.delete(d.ref));
                await batch.commit();
            }
        }
        toast("Histórico de auditoria limpo com sucesso!", "success");
    } catch(e) {
        console.error("Erro ao limpar logs no Firestore:", e);
        toast("Erro ao limpar logs no Firestore.", "error");
    }
};

async function atualizarEstimativaArmazenamentoMacMini() {
    if (navigator.storage && navigator.storage.estimate) {
        try {
            const est = await navigator.storage.estimate();
            window.macminiStorageEstimate = {
                usage: est.usage || 0,
                quota: est.quota || TOTAL_STORAGE
            };
            if (window.render) window.render();
        } catch(e){}
    }
}

// Iniciar listeners globais
escutarCatalogoEspacos();
escutarCatalogoArquivos();
escutarUsuariosFirebase();
escutarLogsFirebase();
atualizarEstimativaArmazenamentoMacMini();
setInterval(atualizarEstimativaArmazenamentoMacMini, 60000);
