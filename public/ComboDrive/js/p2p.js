/* ============================================================
   COMBODRIVE — WEBRTC P2P & INDEXEDDB ENGINE
   Streaming binário de alta performance, IndexedDB e File System Access
   ============================================================ */

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  }
};

let hostDirHandle = null;

/* ---------- HASH / INTEGRIDADE ---------- */
async function calcularSHA256(fileOrBlob) {
  try {
    const buffer = await fileOrBlob.slice(0, 1024 * 1024).arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return 'nohash_' + Date.now();
  }
}

/* ---------- PERSISTÊNCIA LOCAL (IndexedDB) ---------- */
function abrirIndexedDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(DB_CHUNKS_STORE)) {
        db.createObjectStore(DB_CHUNKS_STORE, { keyPath: 'idArquivo' });
      }
      if (!db.objectStoreNames.contains('macmini_handles')) {
        db.createObjectStore('macmini_handles', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function salvarHostDirHandle(handle) {
  try {
    const idb = await abrirIndexedDB();
    const tx = idb.transaction('macmini_handles', 'readwrite');
    tx.objectStore('macmini_handles').put({ key: 'host_root_dir', handle });
  } catch (e) {}
}

async function obterHostDirHandle() {
  try {
    const idb = await abrirIndexedDB();
    return new Promise((resolve) => {
      const tx = idb.transaction('macmini_handles', 'readonly');
      const req = tx.objectStore('macmini_handles').get('host_root_dir');
      req.onsuccess = () => resolve(req.result ? req.result.handle : null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

function deveIgnorarArquivo(nome) {
  const ignorados = ['.DS_Store', 'Thumbs.db', 'desktop.ini', '.Spotlight-V100', '.Trashes', 'node_modules', '.git'];
  return ignorados.includes(nome) || (nome && nome.startsWith('._'));
}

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

    // 2. Hierarquia recursiva de subpastas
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
  } catch (e) {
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
  } catch (e) {
    console.warn("[Host Storage] Erro ao criar pasta física no MacMini:", e);
  }
}

async function escanearEIndexarPastaHostMacMini(dirHandle) {
  if (!dirHandle || !p2pState.ehHostMacMini) return;
  try {
    toast("Indexando arquivos existentes no MacMini...", "default");
    let count = 0;

    async function varrerDir(handle, parentId = null, spaceId = null, tenant = 'combogo') {
      for await (const entry of handle.values()) {
        if (deveIgnorarArquivo(entry.name) || entry.name.startsWith('.') || entry.name === 'node_modules') continue;

        if (entry.kind === 'directory') {
          let currentSpaceId = spaceId;
          let currentTenant = tenant;

          if (parentId === null) {
            const spFound = (window.state?.spaces || []).find(s => s.name.toLowerCase() === entry.name.toLowerCase());
            if (spFound) {
              currentSpaceId = spFound.id;
              currentTenant = spFound.tenant || 'combogo';
            }
          }

          let existingFolder = (window.state?.files || []).find(f => f.name === entry.name && f.type === 'folder' && f.parent === parentId && (spaceId ? f.space === spaceId : !f.space));
          if (!existingFolder) {
            existingFolder = {
              id: `folder-${uid()}`,
              name: entry.name,
              type: "folder",
              parent: parentId,
              space: currentSpaceId,
              tenant: currentTenant,
              modified: "hoje",
              owner: state.auth.user.name || "MacMini Host",
              favorite: false,
              trashed: false,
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
          
          const idArquivo = existingFile ? existingFile.id : `file-${uid()}`;
          const sha256 = await calcularSHA256(fileObj);
          const fileRecord = {
            id: idArquivo,
            name: entry.name,
            type: "file",
            parent: parentId,
            space: spaceId,
            tenant: tenant,
            size: (fileObj.size / 1024 / 1024).toFixed(1) + "MB",
            rawBytes: fileObj.size,
            sha256: sha256,
            modified: "hoje",
            owner: state.auth.user.name || "MacMini Host",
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
          if (typeof window.salvarArquivoNoFirestore === 'function') {
            await window.salvarArquivoNoFirestore(idArquivo, fileRecord);
          }
          count++;
        }
      }
    }

    await varrerDir(dirHandle);
    if (window.render) window.render();
    toast(count > 0 ? `${count} arquivos indexados e sincronizados!` : "Pasta física sincronizada.", "success");
  } catch (e) {
    console.warn("[Host Storage] Erro ao escanear pasta física:", e);
  }
}

async function salvarBlobNoHostDB(id, blob, metadata) {
  p2pState.hostBlobs[id] = blob;

  const relPath = metadata.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(metadata) : metadata.name);
  const targetDirRel = relPath.includes('/') ? relPath.substring(0, relPath.lastIndexOf('/')) : '';
  const fileName = metadata.name || metadata.nome || (relPath.includes('/') ? relPath.split('/').pop() : 'arquivo');

  // 1. Grava no disco físico do MacMini via server.js
  if (serverState.online && typeof enviarArquivoViaServidor === 'function') {
    try {
      const fileObj = new File([blob], fileName, { type: blob.type || metadata.mimeType || 'application/octet-stream' });
      await enviarArquivoViaServidor(fileObj, targetDirRel);
      console.log(`[Host Storage] Arquivo "${fileName}" gravado no SSD do MacMini em "${relPath}".`);
    } catch (e) {
      console.warn("[Host Storage] Erro ao gravar via server.js:", e);
    }
  }

  // 2. Grava no File System Handle se ativo
  if (hostDirHandle) {
    try {
      const targetDir = await obterDiretorioFisicoItem(metadata);
      if (targetDir) {
        const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        console.log(`[Host Storage] Arquivo "${fileName}" salvo fisicamente no MacMini via FileHandle!`);
      }
    } catch (e) {
      console.warn("[Host Storage] Erro ao gravar via FileHandle:", e);
    }
  }

  // 3. Persiste no IndexedDB como backup garantido
  try {
    const idb = await abrirIndexedDB();
    const tx = idb.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put({ id, blob, metadata });
  } catch (e) {}
}

async function obterBlobDoHostDB(id, nomeArquivo, tenant) {
  if (p2pState.hostBlobs[id]) return p2pState.hostBlobs[id];

  const fileMeta = (window.state?.files || []).find(f => f.id === id) || { name: nomeArquivo, tenant };
  const relPath = fileMeta.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(fileMeta) : nomeArquivo);

  // 1. Se o Servidor MacMini estiver online, busca o arquivo direto do SSD
  if (serverState.online && relPath) {
    try {
      const resp = await fetch(`${serverState.url}/api/file/stream?path=${encodeURIComponent(relPath)}`);
      if (resp.ok) {
        const blob = await resp.blob();
        p2pState.hostBlobs[id] = blob;
        return blob;
      }
    } catch (e) {
      console.warn("[Host Storage] Falha ao ler do server.js:", e);
    }
  }

  // 2. Tenta ler da pasta física selecionada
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
    } catch (e) {}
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
  } catch (e) {
    return null;
  }
}

async function deletarArquivoFisicoMacMini(fileObj) {
  if (!fileObj) return;

  // 1. Se o Servidor Node.js estiver ativo, exclui fisicamente no SSD do MacMini via API REST
  if (serverState.online) {
    try {
      const relPath = fileObj.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(fileObj) : fileObj.name);
      if (relPath) {
        await deletarArquivoServidorMacMini(relPath);
      }
    } catch (e) {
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
    } catch (e) {
      console.warn("[Host Storage] Erro ao remover do disco físico do MacMini:", e);
    }
  }

  // 3. Remove do IndexedDB do Host
  try {
    const idb = await abrirIndexedDB();
    const tx = idb.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(fileObj.id);
    delete p2pState.hostBlobs[fileObj.id];
  } catch (e) {}
}

async function salvarProgressoChunkLocal(idArquivo, indexChunk, chunkData) {
  try {
    const idb = await abrirIndexedDB();
    const tx = idb.transaction(DB_CHUNKS_STORE, 'readwrite');
    const store = tx.objectStore(DB_CHUNKS_STORE);
    const existing = await new Promise((res) => {
      const r = store.get(idArquivo);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    });
    const record = existing || { idArquivo, chunks: {} };
    record.chunks[indexChunk] = chunkData;
    store.put(record);
  } catch (e) {}
}

async function obterTransferenciaParcialLocal(idArquivo) {
  try {
    const idb = await abrirIndexedDB();
    return new Promise((resolve) => {
      const tx = idb.transaction(DB_CHUNKS_STORE, 'readonly');
      const req = tx.objectStore(DB_CHUNKS_STORE).get(idArquivo);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function limparTransferenciaParcialLocal(idArquivo) {
  try {
    const idb = await abrirIndexedDB();
    const tx = idb.transaction(DB_CHUNKS_STORE, 'readwrite');
    tx.objectStore(DB_CHUNKS_STORE).delete(idArquivo);
  } catch (e) {}
}

/* ---------- WEBRTC PEERJS ENGINE ---------- */
function inicializarPeerP2P() {
  if (typeof Peer === 'undefined') {
    console.warn("PeerJS não disponível");
    return;
  }

  if (p2pState.ehHostMacMini) {
    configurarHostMacMini();
  } else {
    escutarHostMacMini();
  }
}

function configurarHostMacMini() {
  if (p2pState.meuPeer) return;
  const peerIdHost = "combodrive_macmini_host";

  try {
    p2pState.meuPeer = new Peer(peerIdHost, PEER_CONFIG);

    p2pState.meuPeer.on('open', async (id) => {
      console.log("[ComboDrive P2P] Host MacMini registrado com Peer ID:", id);
      p2pState.peerIdHostMacMini = id;
      if (typeof window.atualizarStatusHostFirebase === 'function') {
        await window.atualizarStatusHostFirebase(id, true);
      }
      toast("Host MacMini conectado ao P2P!", "success");

      // Tenta recuperar o handle da pasta física salva
      const handleSalvo = await obterHostDirHandle();
      if (handleSalvo) {
        try {
          if (await handleSalvo.queryPermission({ mode: 'readwrite' }) === 'granted') {
            hostDirHandle = handleSalvo;
            console.log("[Host Storage] Pasta física do MacMini restaurada com sucesso.");
          }
        } catch (e) {}
      }
    });

    p2pState.meuPeer.on('connection', (conn) => {
      configurarEventosConexao(conn);
    });

    p2pState.meuPeer.on('disconnected', () => {
      console.warn("[ComboDrive P2P 24/7] Peer desconectado do servidor de sinalização. Reconectando...");
      setTimeout(() => {
        if (p2pState.meuPeer && !p2pState.meuPeer.destroyed && p2pState.meuPeer.disconnected) {
          p2pState.meuPeer.reconnect();
        }
      }, 3000);
    });

    p2pState.meuPeer.on('error', (err) => {
      console.warn("[ComboDrive P2P] Erro no Host Peer:", err);
      if (err.type === 'unavailable-id') {
        const altId = `combodrive_macmini_host_${Date.now()}`;
        p2pState.meuPeer = new Peer(altId, PEER_CONFIG);
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        setTimeout(() => {
          if (p2pState.meuPeer && !p2pState.meuPeer.destroyed && p2pState.meuPeer.disconnected) {
            p2pState.meuPeer.reconnect();
          }
        }, 4000);
      }
    });
  } catch (e) {
    console.error("[ComboDrive P2P] Falha ao iniciar Host Peer:", e);
  }
}

function escutarHostMacMini() {
  if (typeof window.escutarHostFirebase === 'function') {
    window.escutarHostFirebase((peerId) => {
      if (peerId && peerId !== p2pState.peerIdHostMacMini) {
        p2pState.peerIdHostMacMini = peerId;
        conectarAoHost(peerId);
      }
    });
  }
}

function conectarAoHost(peerIdHost) {
  if (!p2pState.meuPeer) {
    const meuId = `cliente_${p2pState.usuario ? p2pState.usuario.uid : uid()}`;
    p2pState.meuPeer = new Peer(meuId, PEER_CONFIG);

    p2pState.meuPeer.on('open', () => {
      const conn = p2pState.meuPeer.connect(peerIdHost, { reliable: true });
      configurarEventosConexao(conn);
    });

    p2pState.meuPeer.on('disconnected', () => {
      console.warn("[ComboDrive P2P 24/7] Cliente desconectado. Reconectando sinalização...");
      setTimeout(() => {
        if (p2pState.meuPeer && !p2pState.meuPeer.destroyed && p2pState.meuPeer.disconnected) {
          p2pState.meuPeer.reconnect();
        }
      }, 3000);
    });

    p2pState.meuPeer.on('error', (err) => {
      console.warn("[ComboDrive P2P] Erro no Cliente Peer:", err);
      if (err.type === 'network' || err.type === 'server-error') {
        setTimeout(() => {
          if (p2pState.meuPeer && !p2pState.meuPeer.destroyed && p2pState.meuPeer.disconnected) {
            p2pState.meuPeer.reconnect();
          }
        }, 4000);
      }
    });
  } else {
    const conn = p2pState.meuPeer.connect(peerIdHost, { reliable: true });
    configurarEventosConexao(conn);
  }
}

// Auto-recuperação 24/7 ao reconectar internet
window.addEventListener('online', () => {
  console.log("[ComboDrive 24/7] Conexão com a internet restabelecida. Reconectando P2P...");
  if (p2pState.meuPeer && p2pState.meuPeer.disconnected) {
    p2pState.meuPeer.reconnect();
  }
  if (!p2pState.ehHostMacMini && p2pState.peerIdHostMacMini) {
    conectarAoHost(p2pState.peerIdHostMacMini);
  }
});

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

/* ---------- PROCESSAMENTO DE MENSAGENS P2P COM ZERO MEMORY LEAK ---------- */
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
    const { idArquivo, nome, tamanho, totalChunks, mimeType, autor, sha256, startChunkIndex, parentId, spaceId, tenant } = msg;
    
    let writableStream = null;
    if (p2pState.ehHostMacMini && hostDirHandle) {
      try {
        const targetDir = await obterDiretorioFisicoItem({ parent: parentId, space: spaceId, tenant: tenant || 'combogo' });
        if (targetDir) {
          const fileHandle = await targetDir.getFileHandle(nome, { create: true });
          writableStream = await fileHandle.createWritable();
        }
      } catch (err) {
        console.warn("[P2P Stream] Falha ao abrir writable stream direto, usando fallback IndexedDB:", err);
      }
    }

    const prevTrans = p2pState.transferencias[idArquivo];
    p2pState.transferencias[idArquivo] = {
      idArquivo, nome, tamanho, totalChunks, mimeType, autor, sha256,
      parentId: parentId || null,
      spaceId: spaceId || null,
      tenant: tenant || 'combogo',
      writableStream,
      chunks: writableStream ? null : (prevTrans?.chunks || []),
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

    if (trans.writableStream) {
      // 1. Gravação direta no SSD via Stream (Zero RAM ocupada)
      try {
        await trans.writableStream.write(buffer);
      } catch (e) {
        console.warn("[P2P Stream] Erro ao gravar chunk no SSD:", e);
      }
    } else {
      // 2. Fallback de chunks para clientes ou IndexedDB
      if (trans.chunks) trans.chunks[indexChunk] = buffer;
    }

    trans.recebidos++;
    
    if (state.uploadStatus && state.uploadStatus.idArquivo === idArquivo) {
      state.uploadStatus.progress = Math.round((trans.recebidos / trans.totalChunks) * 100);
      if (typeof atualizarBarraProgressoTransferencia === 'function') {
        atualizarBarraProgressoTransferencia(state.uploadStatus.progress);
      }
    }

    if (trans.recebidos >= trans.totalChunks) {
      if (p2pState.ehHostMacMini) {
        if (trans.writableStream) {
          try {
            await trans.writableStream.close();
            console.log(`[P2P Stream] "${trans.nome}" salvo fisicamente com sucesso no SSD do MacMini (Zero RAM).`);
          } catch (e) {}
        } else if (trans.chunks) {
          const blobCompleto = new Blob(trans.chunks, { type: trans.mimeType || 'application/octet-stream' });
          await salvarBlobNoHostDB(idArquivo, blobCompleto, {
            id: idArquivo,
            nome: trans.nome,
            size: trans.tamanho,
            parent: trans.parentId,
            space: trans.spaceId,
            tenant: trans.tenant,
            owner: trans.autor,
            sha256: trans.sha256,
            timestamp: Date.now()
          });
          trans.chunks = null; // Libera RAM imediatamente
        }
      } else {
        if (trans.chunks) {
          const blobCompleto = new Blob(trans.chunks, { type: trans.mimeType || 'application/octet-stream' });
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
          trans.chunks = null; // Libera RAM imediatamente
        }
      }
      delete p2pState.transferencias[idArquivo];
      if (state.uploadStatus && state.uploadStatus.idArquivo === idArquivo) {
        state.uploadStatus = null;
        if (typeof window.agendarRenderDebounced === 'function') {
          window.agendarRenderDebounced();
        }
      }
    }
  } else if (msg.tipo === 'SOLICITAR_DOWNLOAD') {
    const { idArquivo, nome, startChunkIndex } = msg;
    const tenant = (window.state?.files || []).find(f => f.id === idArquivo)?.tenant || 'combogo';
    const blob = await obterBlobDoHostDB(idArquivo, nome, tenant);
    if (blob) {
      await enviarBlobEmChunks(blob, idArquivo, nome, conn, startChunkIndex || 0);
    } else {
      conn.send({ tipo: 'ERRO_TRANSFERENCIA', idArquivo, mensagem: 'Arquivo não encontrado no MacMini' });
    }
  } else if (msg.tipo === 'SOLICITAR_PREVIEW') {
    const { idArquivo, nome } = msg;
    const tenant = (window.state?.files || []).find(f => f.id === idArquivo)?.tenant || 'combogo';
    const blob = await obterBlobDoHostDB(idArquivo, nome, tenant);
    if (blob) {
      p2pState.transferencias[idArquivo] = { isPreviewOnly: true };
      await enviarBlobEmChunks(blob, idArquivo, nome, conn, 0);
    }
  } else if (msg.tipo === 'DELETAR_ARQUIVO_FISICO') {
    if (p2pState.ehHostMacMini && msg.fileObj) {
      await deletarArquivoFisicoMacMini(msg.fileObj);
    }
  } else if (msg.tipo === 'PAUSAR_DOWNLOAD') {
    const { idArquivo } = msg;
    if (p2pState.transferencias[idArquivo]) {
      p2pState.transferencias[idArquivo].paused = true;
    }
  }
}

function atualizarBarraProgressoTransferencia(progresso) {
  const elProgresso = document.getElementById('transfer-progress-bar');
  const elTexto = document.getElementById('transfer-progress-text');
  if (elProgresso) elProgresso.style.width = `${progresso}%`;
  if (elTexto) elTexto.textContent = `${progresso}%`;
}

// Inicia upload de arquivo com controle de fluxo inteligente estilo CheezyPizza (High/Low Watermarks)
async function enviarBlobEmChunks(fileOrBlob, idArquivo, nomeArquivo, connDestino, startChunkIndex = 0, parentId = null, spaceId = null, tenant = 'combogo') {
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
      state.uploadStatus.progress = Math.round(((i + 1) / totalChunks) * 100);
      atualizarBarraProgressoTransferencia(state.uploadStatus.progress);
    }
  }
}

function solicitarPreviewP2P(idArquivo) {
  const f = state.files.find(x => x.id === idArquivo);
  if (!f || !p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open) return;
  p2pState.transferencias[idArquivo] = { isPreviewOnly: true };
  p2pState.conexaoAoHost.send({
    tipo: 'SOLICITAR_PREVIEW',
    idArquivo,
    nome: f.name
  });
}

function baixarBlob(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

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
  toast("Transferência cancelada.", "default");
  render();
};

/* ---------- BACKGROUND KEEP ALIVE / WAKELOCK ---------- */
let wakeLock = null;
async function solicitarWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch (err) {}
  }
}
solicitarWakeLock();

let audioContextKeepAlive = null;
function iniciarAudioKeepAlive() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !audioContextKeepAlive) {
      audioContextKeepAlive = new AudioCtx();
      const osc = audioContextKeepAlive.createOscillator();
      const gain = audioContextKeepAlive.createGain();
      gain.gain.value = 0.00001; // Inaudível
      osc.connect(gain);
      gain.connect(audioContextKeepAlive.destination);
      osc.start();
    }
  } catch (e) {}
}

document.addEventListener('click', () => {
  iniciarAudioKeepAlive();
  solicitarWakeLock();
}, { once: true });

window.solicitarBlobViaP2P = function(idArquivo, nome, tenant = 'combogo') {
  return new Promise(async (resolve) => {
    if (!p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open) {
      if (typeof window.aguardarConexaoAoHost === 'function') {
        const ok = await window.aguardarConexaoAoHost(8000);
        if (!ok) return resolve(null);
      } else {
        return resolve(null);
      }
    }

    if (!p2pState.conexaoAoHost || !p2pState.conexaoAoHost.open) {
      return resolve(null);
    }

    const timeout = setTimeout(() => {
      delete p2pState.transferencias[idArquivo];
      resolve(null);
    }, 30000);

    p2pState.transferencias[idArquivo] = {
      idArquivo,
      nome,
      chunks: [],
      recebidos: 0,
      totalChunks: 1,
      onComplete: (blob) => {
        clearTimeout(timeout);
        resolve(blob);
      }
    };

    p2pState.conexaoAoHost.send({
      tipo: 'SOLICITAR_DOWNLOAD',
      idArquivo,
      nome,
      tenant: tenant || 'combogo',
      startChunkIndex: 0
    });
  });
};
