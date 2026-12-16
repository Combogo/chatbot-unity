/* ============================================================
   COMBODRIVE — MULTIMEDIA & 3D PREVIEW ENGINE
   Visualização de imagens, HEIC Apple, PDF, áudio, vídeo, código e 3D
   ============================================================ */

const PREVIEW_EXTENSIONS = [
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic', 'heif',
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'pages',
  'csv', 'cs', 'json', 'txt', 'md', 'js', 'ts',
  'mp3', 'wav', 'ogg', 'm4a', 'flac',
  'mp4', 'mov', 'mkv', 'm4v', 'mpeg', 'mpg', 'webm',
  'fbx', 'obj', 'stl'
];

async function openPreview(id) {
  const f = state.files.find(x => x.id === id);
  if (!f) return;
  const ext = fileExtension(f);
  if (!PREVIEW_EXTENSIONS.includes(ext)) {
    toast('Pré-visualização direta não disponível para este formato. Clique em Baixar.', 'default');
    return;
  }

  // Se o servidor local estiver ativo e o arquivo tiver relativePath
  if (serverState.online && f.relativePath) {
    f.previewUrl = `${serverState.url}/api/file/stream?path=${encodeURIComponent(f.relativePath)}`;
  }

  state.previewFileId = id;
  render();

  // Se o blob ainda não estiver carregado na memória local
  if (!f.blobUrl && !f.sourceFile && !f.previewUrl) {
    if (p2pState.ehHostMacMini) {
      if (typeof obterBlobDoHostDB === 'function') {
        const b = await obterBlobDoHostDB(id, f.name, f.tenant);
        if (b) {
          f.blobUrl = URL.createObjectURL(b);
          f.sourceFile = b;
          render();
        }
      }
    } else if (p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
      toast(`Carregando pré-visualização de "${f.name}" do MacMini...`, 'default');
      if (typeof solicitarPreviewP2P === 'function') {
        solicitarPreviewP2P(id);
      }
    }
  }
}

function closePreview() {
  state.previewFileId = null;
  render();
}

function PreviewModal(f) {
  const ext = fileExtension(f);
  const source = f.previewUrl || f.blobUrl;
  const images = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext);
  const isHeic = ['heic', 'heif'].includes(ext);
  const media = ['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext);
  const video = ['mp4', 'mov', 'mkv', 'm4v', 'mpeg', 'mpg', 'webm'].includes(ext);
  const text = ['csv', 'cs', 'json', 'txt', 'md', 'js', 'ts', 'html', 'css', 'py'].includes(ext);
  const threeD = ['fbx', 'obj', 'stl'].includes(ext);
  let content = '';

  if (source && images) {
    content = `<div class="flex items-center justify-center max-h-[70vh] overflow-hidden bg-black/30 rounded-lg p-2"><img src="${source}" alt="${f.name}" class="max-h-[65vh] max-w-full object-contain rounded shadow-lg"/></div>`;
  } else if (source && isHeic) {
    content = `<div class="flex flex-col items-center justify-center max-h-[70vh] overflow-hidden bg-black/30 rounded-lg p-2 min-h-[300px]" id="heic-preview-container"><div class="flex items-center gap-2 text-sm text-text-muted">${Icon("progress_activity", "animate-spin text-brand")} Convertendo foto HEIC da Apple...</div></div>`;
    setTimeout(async () => {
      const cont = document.getElementById('heic-preview-container');
      if (!cont) return;
      try {
        let blobToConvert = f.sourceFile;
        if (!blobToConvert && source) {
          const r = await fetch(source);
          blobToConvert = await r.blob();
        }
        if (blobToConvert && window.heic2any) {
          const convertedBlob = await window.heic2any({ blob: blobToConvert, toType: "image/jpeg", quality: 0.85 });
          const imgUrl = URL.createObjectURL(Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob);
          cont.innerHTML = `<img src="${imgUrl}" alt="${f.name}" class="max-h-[65vh] max-w-full object-contain rounded shadow-lg"/>`;
        } else {
          cont.innerHTML = `<p class="text-sm text-text-muted">Não foi possível decodificar a foto HEIC.</p>`;
        }
      } catch (err) {
        console.warn("Erro HEIC:", err);
        cont.innerHTML = `<p class="text-sm text-text-muted">Pré-visualização HEIC indisponível no navegador atual.</p>`;
      }
    }, 50);
  } else if (source && ext === 'pdf') {
    content = `<iframe src="${source}" title="Pré-visualização de ${f.name}" class="w-full h-[68vh] bg-white rounded-lg border-0"></iframe>`;
  } else if (source && media) {
    content = `<div class="p-10 flex flex-col items-center justify-center h-64 bg-surface-3 rounded-xl">${Icon('music_note', 'text-[48px] text-brand mb-4')}<audio controls class="w-full max-w-md" src="${source}"></audio></div>`;
  } else if (source && video) {
    content = `
    <div class="flex items-center justify-center bg-black rounded-lg p-1">
      <video controls autoplay class="w-full max-h-[68vh] bg-black rounded-lg" src="${source}">
        Seu navegador não suporta a reprodução deste contêiner de vídeo (${ext}).
      </video>
    </div>`;
  } else if (source && text) {
    content = `<pre id="preview-text" class="p-4 h-[55vh] overflow-auto text-xs font-mono text-text-secondary bg-surface-3 rounded-lg whitespace-pre-wrap">Carregando conteúdo...</pre>`;
  } else if (source && threeD) {
    content = `<div id="preview-3d" class="h-[55vh] min-h-64 bg-surface rounded-lg overflow-hidden"></div>`;
    setTimeout(() => render3DPreview(f), 0);
  } else {
    content = `<div class="h-64 flex flex-col items-center justify-center text-center text-text-muted p-6">${Icon('visibility_off', 'text-[36px] mb-2')} Conteúdo não baixado localmente ainda. Clique em Baixar para obter o arquivo do MacMini.</div>`;
  }

  setTimeout(async () => {
    if (source && text && (f.sourceFile || f.blobUrl || source)) {
      const el = document.getElementById('preview-text');
      if (el) {
        if (f.sourceFile) {
          el.textContent = await f.sourceFile.text();
        } else {
          try {
            const resp = await fetch(source);
            el.textContent = await resp.text();
          } catch (e) {
            el.textContent = "Não foi possível carregar o texto.";
          }
        }
      }
    }
  }, 0);

  return `
  <div class="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center" onclick="if(event.target===this)closePreview()">
    <section class="w-full max-w-5xl bg-surface-2 border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
      <header class="flex items-center gap-3 p-4 border-b border-border">
        <div class="w-9 h-9 rounded-lg bg-surface-3 flex items-center justify-center">${Icon(fileIcon(f), 'text-brand')}</div>
        <div class="flex-1 min-w-0"><h3 class="font-semibold truncate text-text-primary text-sm sm:text-base">${f.name}</h3><p class="text-xs text-text-muted uppercase">${ext} · ${f.size}</p></div>
        <div class="flex items-center gap-2">
          <button onclick="downloadEntity('${f.id}')" class="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow">${Icon('download', 'text-[16px]')} Baixar</button>
          <button onclick="closePreview()" aria-label="Fechar" class="p-2 rounded-lg hover:bg-surface-3 text-text-muted hover:text-text-primary">${Icon('close')}</button>
        </div>
      </header>
      <div class="p-4 overflow-auto flex-1">${content}</div>
    </section>
  </div>`;
}

async function render3DPreview(f) {
  const mount = document.getElementById('preview-3d');
  if (!mount || (!f.blobUrl && !f.previewUrl)) return;
  try {
    const [THREE, { OrbitControls }, { STLLoader }, { OBJLoader }, { FBXLoader }] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/STLLoader.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/OBJLoader.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/FBXLoader.js')
    ]);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#131315');
    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, .1, 1000);
    camera.position.set(3, 2, 4);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(4, 5, 3);
    scene.add(light);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    const url = f.previewUrl || f.blobUrl;
    const ext = fileExtension(f);
    const loader = ext === 'stl' ? new STLLoader() : ext === 'obj' ? new OBJLoader() : new FBXLoader();
    loader.load(url, loaded => {
      const object = ext === 'stl' ? new THREE.Mesh(loaded, new THREE.MeshStandardMaterial({ color: 0xff7a00, roughness: .55 })) : loaded;
      const box = new THREE.Box3().setFromObject(object);
      const center = box.getCenter(new THREE.Vector3());
      object.position.sub(center);
      const size = box.getSize(new THREE.Vector3()).length() || 1;
      camera.position.set(size * 1.3, size * .8, size * 1.3);
      controls.update();
      scene.add(object);
    }, undefined, () => {
      mount.innerHTML = '<p class="p-6 text-sm text-text-muted">Não foi possível carregar este modelo 3D.</p>';
    });
    (function animate() {
      if (!document.body.contains(mount)) return;
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    })();
  } catch (e) {
    mount.innerHTML = '<p class="p-6 text-sm text-text-muted">O renderizador 3D não está disponível no momento.</p>';
  }
}
