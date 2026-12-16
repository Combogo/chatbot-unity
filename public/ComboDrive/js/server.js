/* ============================================================
   COMBODRIVE — MAC MINI LOCAL SERVER CLIENT
   Comunicação HTTP/REST com o server.js nativo no Mac Mini
   ============================================================ */

async function testarServidorLocal() {
  const savedUrl = localStorage.getItem('combodrive_server_url');
  const urlsToTest = [
    savedUrl,
    serverState.url,
    serverState.networkUrl,
    'http://localhost:5050',
    'http://127.0.0.1:5050'
  ].filter(Boolean);
  const uniqueUrls = [...new Set(urlsToTest)];

  for (const u of uniqueUrls) {
    try {
      const resp = await fetch(`${u}/api/status`, { 
        mode: 'cors', 
        cache: 'no-cache',
        headers: { 'Bypass-Tunnel-Reminder': 'true' }
      });
      if (resp.ok) {
        const data = await resp.json();
        serverState.online = data.online === true;
        serverState.storageRoot = data.storageRoot || '';
        serverState.lastCheck = Date.now();
        serverState.url = u;
        if (data.ips && data.ips.length > 0) {
          serverState.networkIps = data.ips;
          serverState.networkUrl = `http://${data.ips[0]}:${data.port || 5050}`;
        }
        return true;
      }
    } catch (e) {}
  }
  serverState.online = false;
  return false;
}

function definirUrlServidorMacMini(novaUrl) {
  if (novaUrl) {
    const urlFormatada = novaUrl.trim().replace(/\/+$/, '');
    localStorage.setItem('combodrive_server_url', urlFormatada);
    serverState.url = urlFormatada;
    testarServidorLocal().then(ok => {
      if (ok) {
        toast(`Servidor MacMini conectado em ${urlFormatada}!`, 'success');
        sincronizarComServidorLocal();
      } else {
        toast(`Não foi possível conectar em ${urlFormatada}. Verifique se o servidor está ativo.`, 'error');
      }
    });
  } else {
    localStorage.removeItem('combodrive_server_url');
    toast("Configuração de URL personalizada removida. Usando padrão local.", "default");
    testarServidorLocal();
  }
}

window.definirUrlServidorMacMini = definirUrlServidorMacMini;

async function sincronizarComServidorLocal(silent = false) {
  if (!serverState.online) {
    const isOnline = await testarServidorLocal();
    if (!isOnline) return false;
  }

  try {
    const resp = await fetch(`${serverState.url}/api/tree`, { 
      mode: 'cors',
      headers: { 'Bypass-Tunnel-Reminder': 'true' }
    });
    if (resp.ok) {
      const data = await resp.json();
      const targetState = window.state || (typeof state !== 'undefined' ? state : null);
      if (targetState) {
        let novosItensEncontrados = 0;

        // 1. Mapear Espaços reais por nome
        const spaceNameToRealObj = new Map();
        if (targetState.spaces && Array.isArray(targetState.spaces)) {
          targetState.spaces.forEach(s => {
            if (s.name) spaceNameToRealObj.set(s.name.toLowerCase().trim(), s);
          });
        }

        // 2. Mapa dos metadados prévios do Firestore (por caminho relativo e por ID)
        const firestoreMap = new Map();
        (targetState.files || []).forEach(f => {
          const relKey = (f.relativePath || f.name || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase().trim();
          if (relKey) firestoreMap.set(relKey, f);
          firestoreMap.set(f.id, f);
        });

        // 3. O MAC MINI É A AUTORIDADE FÍSICA: Constrói a árvore hierárquica completa em 2 etapas
        if (data.files && Array.isArray(data.files)) {
          const pathToFolderIdMap = new Map();
          const mapaArquivos = new Map();

          // ETAPA 1: Mapeia todas as PASTAS físicas e resolve os IDs e parentId ordenados por profundidade
          const rawFolders = data.files.filter(item => item.type === 'folder');
          rawFolders.sort((a, b) => {
            const depthA = (a.relativePath || a.name).replace(/\\/g, '/').split('/').length;
            const depthB = (b.relativePath || b.name).replace(/\\/g, '/').split('/').length;
            return depthA - depthB;
          });

          for (const f of rawFolders) {
            const relNorm = (f.relativePath || f.name).replace(/\\/g, '/').replace(/^\/+/, '');
            const relKey = relNorm.toLowerCase().trim();
            const relParts = relNorm.split('/');

            // Se for exatamente o diretório raiz de um Espaço (ex: "Amana Labs" ou "Combogo" na raiz), não cria como pasta comum
            if (relParts.length === 1 && (spaceNameToRealObj.has(relParts[0].toLowerCase().trim()) || relParts[0].toLowerCase().includes('amana') || relParts[0].toLowerCase().includes('combog'))) {
              continue;
            }

            let realSpaceId = null;
            let tenant = 'combogo';
            const folderName = relParts[relParts.length - 1];

            const firstSegment = relParts[0].toLowerCase().trim();
            let isInsideSpace = spaceNameToRealObj.has(firstSegment);
            let matchedSpace = isInsideSpace ? spaceNameToRealObj.get(firstSegment) : null;

            if (!matchedSpace) {
              for (const [sName, sObj] of spaceNameToRealObj.entries()) {
                if (firstSegment.includes(sName) || sName.includes(firstSegment)) {
                  matchedSpace = sObj;
                  isInsideSpace = true;
                  break;
                }
              }
            }

            if (isInsideSpace && matchedSpace) {
              realSpaceId = matchedSpace.id;
              if (matchedSpace.tenant) tenant = matchedSpace.tenant;
            } else if (firstSegment.includes('amana')) {
              tenant = 'amana';
            }

            // Determina o parentId correto da pasta
            let parentId = null;
            if (isInsideSpace) {
              if (relParts.length > 2) {
                const parentRelPath = relParts.slice(0, -1).join('/');
                parentId = pathToFolderIdMap.get(parentRelPath) || null;
              }
            } else {
              if (relParts.length > 1) {
                const parentRelPath = relParts.slice(0, -1).join('/');
                parentId = pathToFolderIdMap.get(parentRelPath) || null;
              }
            }

            const existente = firestoreMap.get(relKey);
            const folderId = existente ? existente.id : `folder_${relNorm.replace(/[^a-zA-Z0-9]/g, '_')}`;
            pathToFolderIdMap.set(relNorm, folderId);

            const folderItem = {
              id: folderId,
              name: folderName,
              type: 'folder',
              parent: parentId,
              space: realSpaceId,
              tenant: tenant,
              size: '',
              rawBytes: 0,
              modified: existente?.modified || 'hoje',
              owner: existente?.owner || 'MacMini Host',
              favorite: existente ? !!existente.favorite : false,
              trashed: existente ? !!existente.trashed : false,
              sharedFlag: existente ? !!existente.sharedFlag : false,
              locked: existente ? !!existente.locked : false,
              relativePath: relNorm,
              timestamp: existente?.timestamp || Date.now()
            };

            mapaArquivos.set(folderId, folderItem);
            if (!existente) novosItensEncontrados++;
          }

          // ETAPA 2: Mapeia todos os ARQUIVOS físicos associando ao parentId exato da pasta
          const rawFiles = data.files.filter(item => item.type === 'file');

          for (const f of rawFiles) {
            const relNorm = (f.relativePath || f.name).replace(/\\/g, '/').replace(/^\/+/, '');
            const relKey = relNorm.toLowerCase().trim();
            const relParts = relNorm.split('/');
            const fileName = relParts[relParts.length - 1];

            let realSpaceId = null;
            let tenant = 'combogo';
            const firstSegment = relParts[0].toLowerCase().trim();
            let isInsideSpace = spaceNameToRealObj.has(firstSegment);
            let matchedSpace = isInsideSpace ? spaceNameToRealObj.get(firstSegment) : null;

            if (!matchedSpace) {
              for (const [sName, sObj] of spaceNameToRealObj.entries()) {
                if (firstSegment.includes(sName) || sName.includes(firstSegment)) {
                  matchedSpace = sObj;
                  isInsideSpace = true;
                  break;
                }
              }
            }

            if (isInsideSpace && matchedSpace) {
              realSpaceId = matchedSpace.id;
              if (matchedSpace.tenant) tenant = matchedSpace.tenant;
            } else if (firstSegment.includes('amana')) {
              tenant = 'amana';
            }

            // Determina o parentId correto do arquivo
            let parentId = null;
            if (isInsideSpace) {
              if (relParts.length > 2) {
                const parentRelPath = relParts.slice(0, -1).join('/');
                parentId = pathToFolderIdMap.get(parentRelPath) || null;
              }
            } else {
              if (relParts.length > 1) {
                const parentRelPath = relParts.slice(0, -1).join('/');
                parentId = pathToFolderIdMap.get(parentRelPath) || null;
              }
            }

            const existente = firestoreMap.get(relKey);
            const fileId = existente ? existente.id : `file_${relNorm.replace(/[^a-zA-Z0-9]/g, '_')}`;

            const fileItem = {
              id: fileId,
              name: fileName,
              type: 'file',
              parent: parentId,
              space: realSpaceId,
              tenant: tenant,
              size: f.size || f.sizeFormatted || (existente ? existente.size : ''),
              rawBytes: f.rawBytes || f.sizeBytes || (existente ? existente.rawBytes : 0),
              modified: existente?.modified || f.modified || 'hoje',
              owner: existente?.owner || 'MacMini Host',
              favorite: existente ? !!existente.favorite : false,
              trashed: existente ? !!existente.trashed : false,
              sharedFlag: existente ? !!existente.sharedFlag : true,
              locked: existente ? !!existente.locked : false,
              relativePath: relNorm,
              timestamp: existente?.timestamp || Date.now()
            };

            mapaArquivos.set(fileId, fileItem);
            if (!existente) novosItensEncontrados++;
          }

          // ETAPA 3: Mantém itens da lixeira ativa do Firestore para permitir restauração
          (targetState.files || []).forEach(f => {
            if (f.trashed && !mapaArquivos.has(f.id)) {
              mapaArquivos.set(f.id, f);
            }
          });

          targetState.files = Array.from(mapaArquivos.values());

          // ETAPA 4: RECONCILIAÇÃO ANTI-FANTASMA:
          // Se o servidor MacMini estiver online e for o Host/Admin, remove do Firestore arquivos que não existem no disco físico
          if (window.db && typeof window.doc === 'function' && typeof window.deleteDoc === 'function') {
            const physicalIds = new Set(Array.from(mapaArquivos.keys()));
            for (const [id, fDoc] of firestoreMap.entries()) {
              if (fDoc && fDoc.id && !fDoc.trashed && !physicalIds.has(fDoc.id)) {
                // Documento fantasma no Firestore que não existe fisicamente no MacMini
                const fRel = (fDoc.relativePath || fDoc.name || '').toLowerCase().trim();
                const matchedFisico = Array.from(mapaArquivos.values()).some(m => (m.relativePath || m.name || '').toLowerCase().trim() === fRel);
                if (!matchedFisico) {
                  window.deleteDoc(window.doc(window.db, "combodrive_arquivos", fDoc.id)).catch(()=>{});
                }
              }
            }
          }
        }

        if (window.render && !window.state?.transferLog?.active) window.render();
        if (!silent && novosItensEncontrados > 0) {
          toast(`Sincronizado: ${novosItensEncontrados} novo(s) item(ns) do MacMini!`, "success");
        }
        return true;
      }
    }
  } catch (e) {
    if (!silent) console.warn("[ComboDrive Server] Erro ao sincronizar com servidor local:", e);
  }
  return false;
}

// Sincronização periódica em segundo plano a cada 15 segundos
setInterval(() => {
  if (serverState.online) {
    sincronizarComServidorLocal(true);
  }
}, 15000);

// Auto-recuperação 24/7 ao reconectar à rede
window.addEventListener('online', () => {
  console.log("[ComboDrive Server 24/7] Rede restaurada. Reconectando ao MacMini Server...");
  testarServidorLocal().then(ok => {
    if (ok) sincronizarComServidorLocal(true);
  });
});

async function deletarArquivoServidorMacMini(relPath) {
  if (!serverState.online || !relPath) return false;
  try {
    const resp = await fetch(`${serverState.url}/api/file?path=${encodeURIComponent(relPath)}`, {
      method: 'DELETE'
    });
    return resp.ok;
  } catch (e) {
    console.warn("[Servidor MacMini] Falha ao deletar via API:", e);
    return false;
  }
}

async function criarPastaServidorMacMini(relPath) {
  if (!serverState.online || !relPath) return false;
  try {
    const resp = await fetch(`${serverState.url}/api/folder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPath: relPath })
    });
    return resp.ok;
  } catch (e) {
    console.warn("[Servidor MacMini] Falha ao criar pasta via API:", e);
    return false;
  }
}

function enviarArquivoViaServidor(file, targetRelPath, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('targetPath', targetRelPath || '');
    formData.append('files', file);

    xhr.open('POST', `${serverState.url}/api/upload`, true);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && typeof onProgress === 'function') {
        const percent = Math.round((e.loaded / e.total) * 100);
        onProgress(percent, e.loaded, e.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          resolve(res);
        } catch (err) {
          resolve({ success: true });
        }
      } else {
        reject(new Error(`Falha no upload: HTTP ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('Erro de conexão de rede'));
    xhr.ontimeout = () => reject(new Error('Tempo limite de upload excedido'));

    xhr.send(formData);
  });
}

async function moverItemParaLixeiraNoServidor(relPath) {
  if (!serverState.online || !relPath) return false;
  try {
    const resp = await fetch(`${serverState.url}/api/trash/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: relPath })
    });
    return resp.ok;
  } catch(e) {
    console.warn("[Servidor MacMini] Falha ao mover para lixeira física:", e);
    return false;
  }
}

async function restaurarItemDaLixeiraNoServidor(relPath) {
  if (!serverState.online || !relPath) return false;
  try {
    const resp = await fetch(`${serverState.url}/api/trash/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: relPath })
    });
    return resp.ok;
  } catch(e) {
    console.warn("[Servidor MacMini] Falha ao restaurar da lixeira física:", e);
    return false;
  }
}

async function excluirPermanenteLixeiraNoServidor(paths) {
  if (!serverState.online || !paths || !paths.length) return false;
  try {
    const resp = await fetch(`${serverState.url}/api/trash/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths })
    });
    return resp.ok;
  } catch(e) {
    console.warn("[Servidor MacMini] Falha ao excluir da lixeira física:", e);
    return false;
  }
}

async function moverItemNoServidor(sourcePath, destPath) {
  if (!serverState.online || !sourcePath || !destPath) return false;
  try {
    const resp = await fetch(`${serverState.url}/api/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourcePath, destPath })
    });
    return resp.ok;
  } catch(e) {
    console.warn("[Servidor MacMini] Falha ao mover item fisicamente:", e);
    return false;
  }
}

window.deletarArquivoServidorMacMini = deletarArquivoServidorMacMini;
window.moverItemParaLixeiraNoServidor = moverItemParaLixeiraNoServidor;
window.restaurarItemDaLixeiraNoServidor = restaurarItemDaLixeiraNoServidor;
window.excluirPermanenteLixeiraNoServidor = excluirPermanenteLixeiraNoServidor;
window.moverItemNoServidor = moverItemNoServidor;
