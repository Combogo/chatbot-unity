/* ============================================================
   COMBODRIVE — STATE & UTILS ENGINE
   Gerenciamento do estado global, constantes, permissões e formatadores
   ============================================================ */

const uid = () => Math.random().toString(36).slice(2, 10);

const CHUNK_SIZE = 256 * 1024; // 256 KB por chunk (Streaming binário suave sem sobrecarga de memória)
const DB_NAME = 'ComboDriveMacMiniDB';
const DB_STORE = 'arquivos_storage';
const DB_CHUNKS_STORE = 'transferencias_parciais';
const TOTAL_STORAGE = 5 * 1024 ** 3;

// Integração Global com o Servidor Local Nativo do MacMini (Opção A)
window.serverState = {
  url: localStorage.getItem('combodrive_server_url') || 'http://localhost:5050',
  online: false,
  storageRoot: localStorage.getItem('combodrive_macmini_custom_path') || '',
  lastCheck: 0
};
const serverState = window.serverState;

// Estado P2P / WebRTC
window.p2pState = {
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
const p2pState = window.p2pState;

// Estado Global da Aplicação SPA
window.state = {
  auth: { loggedIn: true, user: { name: "", email: "", initials: "", isAdmin: false, role: "membro", roles: ["membro"] } },
  view: "grid",        // grid | list
  breadcrumb: [],
  spaces: [],          // [ { id, name, icon, locked, tenant } ]
  files: [],           // [ { id, name, type, parent, space, size, modified, owner, favorite, trashed, sharedFlag, locked, tenant, sha256, relativePath } ]
  previewFileId: null,
  trashSelection: [],
  fileSelection: [],
  showHelp: false,
  showModalPerfil: false,
  showModalApoio: false,
  editingUserRoles: null, // { id, name, email, roles }
  uploadStatus: null,
  logs: [],            // [ { id, when, who, action } ]
  users: [],           // [ { id, name, email, role, roles, active } ]
  share: {             // Preenchido dinamicamente via /share/:token
    token: null,
    fileName: "",
    size: "",
    type: "",
    sharedBy: "",
    expiresAt: 0,
    downloadState: "idle",
    progress: 0
  },
  storageQuery: "",
  storageSpaceFilter: "all",
  storageTypeFilter: "all",
  storageSortCol: "name",
  storageSortDir: "asc",
  storageSelection: [],
  transferLog: null    // Drawer de transferências
};
const state = window.state;

/* ---------- FORMATADORES E ÍCONES ---------- */
const Icon = (name, cls = "") => `<span class="material-symbols-outlined ${cls}">${name}</span>`;

const BrandLogo = (extra = "") => `
  <div class="brand-logo flex items-center gap-2.5 ${extra}" aria-label="COMBODRIVE">
    <span class="w-8 h-8 rounded-lg bg-brand flex items-center justify-center shrink-0 shadow-glow">${Icon('cloud', 'text-white text-[20px] icon-fill')}</span>
    <span class="whitespace-nowrap flex items-center gap-0.5" style="font-size: 1.2rem; font-weight: 800; letter-spacing: 0.02em; font-family: 'Inter', sans-serif; text-transform: uppercase;">
      <span class="text-brand font-black italic">COMBO</span><span class="text-text-primary font-black">DRIVE</span>
    </span>
  </div>`;

function toast(msg, type = "default", undoAction = null) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  const colors = {
    default: "bg-surface-2 border-border text-text-primary",
    success: "bg-surface-2 border-success text-success",
    error: "bg-surface-2 border-error text-error",
    warning: "bg-surface-2 border-warning text-warning"
  }[type] || "bg-surface-2 border-border text-text-primary";

  el.className = `toast-in flex items-center gap-3 px-4 py-3 rounded-xl border shadow-2xl text-sm ${colors}`;
  el.innerHTML = `
    <span>${msg}</span>
    ${undoAction ? `<button onclick="${undoAction}; this.parentElement.remove();" class="text-xs text-brand font-semibold hover:underline ml-2">Desfazer</button>` : ""}
  `;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    el.style.transition = "all .2s ease-out";
    setTimeout(() => el.remove(), 200);
  }, 3500);
}

function formatarBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatarTempoRestante(segundos) {
  if (!segundos || !isFinite(segundos) || segundos <= 0) return 'Calculando...';
  if (segundos < 60) return `~${Math.ceil(segundos)}s restantes`;
  const minutos = Math.floor(segundos / 60);
  const segRest = Math.ceil(segundos % 60);
  if (minutos < 60) return `~${minutos}m ${segRest}s restantes`;
  const horas = Math.floor(minutos / 60);
  return `~${horas}h ${minutos % 60}m restantes`;
}

function storageBytes(value) {
  if (!value) return 0;
  const match = String(value).trim().match(/^([\d.]+)\s*(KB|MB|GB|TB)$/i);
  if (!match) return 0;
  const units = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
  return Number(match[1]) * units[match[2].toUpperCase()];
}

function formatStorage(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(bytes >= 10 * 1024 ** 3 ? 0 : 1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function usedStorage(list) {
  return list.filter(f => f.type === 'file' && !f.trashed).reduce((sum, f) => sum + storageBytes(f.size), 0);
}

function fileIcon(f) {
  if (f.type === "folder") return "folder";
  const ext = fileExtension(f);
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "heif"].includes(ext)) return "image";
  if (["pdf"].includes(ext)) return "picture_as_pdf";
  if (["mp4", "mov", "mkv", "m4v", "mpeg", "mpg", "webm"].includes(ext)) return "movie";
  if (["mp3", "wav", "ogg", "m4a", "flac"].includes(ext)) return "music_note";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "folder_zip";
  if (["doc", "docx", "pages", "txt", "md"].includes(ext)) return "article";
  if (["xls", "xlsx", "numbers", "csv"].includes(ext)) return "table_chart";
  if (["ppt", "pptx", "key"].includes(ext)) return "slideshow";
  if (["js", "ts", "cs", "json", "html", "css", "py", "cpp", "c", "java"].includes(ext)) return "code";
  if (["fbx", "obj", "stl"].includes(ext)) return "view_in_ar";
  if (["apk"].includes(ext)) return "android";
  return "description";
}

function fileExtension(f) {
  return (f.name || '').split('.').pop().toLowerCase();
}

function formatarRoleBadgeHTML(roleName) {
  const r = (roleName || '').toLowerCase();
  if (r === 'host') return `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30 uppercase">Host</span>`;
  if (r === 'adm') return `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-error/20 text-error border border-error/30 uppercase">Adm Combogó</span>`;
  if (r === 'combogo') return `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-brand/20 text-brand border border-brand/30 uppercase">Combogó</span>`;
  if (r === 'admamana') return `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase">Adm Amana</span>`;
  if (r === 'amana') return `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-green-500/20 text-green-400 border border-green-500/30 uppercase">Amana</span>`;
  return `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase">Aluno</span>`;
}

function formatarRolesTexto(rolesList) {
  const roles = (Array.isArray(rolesList) && rolesList.length > 0) ? rolesList : ['aluno'];
  return roles.map(r => {
    const rl = (r || '').toLowerCase();
    if (rl === 'host') return 'Host';
    if (rl === 'adm') return 'Adm Combogó';
    if (rl === 'admamana') return 'Adm Amana';
    if (rl === 'combogo') return 'Combogó';
    if (rl === 'amana') return 'Amana';
    return 'Aluno';
  }).join(' · ');
}

/* ---------- SISTEMA DE PERMISSÕES MULTI-TENANT ---------- */
function userHasRole(roleName) {
  const user = state.auth.user;
  if (!user) return false;
  const target = (roleName || '').toLowerCase();
  if (user.roles && Array.isArray(user.roles)) {
    return user.roles.some(r => (r || '').toLowerCase() === target);
  }
  return (user.role || '').toLowerCase() === target;
}

function userIsHost() { return userHasRole('host'); }
function userIsAdmCombogo() { return userHasRole('adm'); }
function userIsAdmAmana() { return userHasRole('admamana'); }
function userHasCombogoRole() { return userHasRole('combogo'); }
function userHasAmanaRole() { return userHasRole('amana'); }

function userCanAccessCombogo(locked = false) {
  if (userIsHost()) return true;
  if (userIsAdmCombogo()) return true; // Adm Combogó acessa mesmo trancado
  if (userHasCombogoRole()) {
    return !locked; // Usuário combogo só acessa se NÃO estiver bloqueado por adm
  }
  return false;
}

function userCanAccessAmana(locked = false) {
  if (userIsHost()) return true;
  if (userIsAdmAmana()) return true; // Adm Amana acessa mesmo trancado
  if (userHasAmanaRole()) {
    return !locked; // Usuário amana só acessa se NÃO estiver bloqueado por admAmana
  }
  return false;
}

function canAccessSpace(space) {
  if (!space) return false;
  if (userIsHost()) return true; // Host tem acesso total irrestrito
  
  const tenant = (space.tenant || 'combogo').toLowerCase();
  if (tenant === 'amana') {
    return userCanAccessAmana(space.locked);
  }
  return userCanAccessCombogo(space.locked);
}

function canAccess(f) {
  if (userIsHost()) return true; // Host tem acesso irrestrito
  
  if (f.space) {
    const s = state.spaces.find(x => x.id === f.space);
    if (s && !canAccessSpace(s)) return false;
  }

  const tenant = (f.tenant || 'combogo').toLowerCase();
  if (tenant === 'amana') {
    return userCanAccessAmana(f.locked);
  }
  return userCanAccessCombogo(f.locked);
}

/* ---------- ROTEAMENTO SPA ---------- */
const ROUTES = [
  { path: "/dashboard", name: "Dashboard" },
  { path: "/spaces/:id", name: "Espaço" },
  { path: "/files", name: "Arquivos" },
  { path: "/search", name: "Pesquisa" },
  { path: "/favorites", name: "Favoritos" },
  { path: "/shared", name: "Compartilhados" },
  { path: "/trash", name: "Lixeira" },
  { path: "/admin/users", name: "Usuários" },
  { path: "/admin/spaces", name: "Espaços (Admin)" },
  { path: "/admin/storage", name: "Armazenamento" },
  { path: "/admin/logs", name: "Registros" },
  { path: "/share/:token", name: "Download externo", public: true },
];

function currentPath() {
  if (location.hash && location.hash.length > 1) {
    return location.hash.slice(1);
  }
  const urlParams = new URLSearchParams(location.search);
  const shareToken = urlParams.get('share') || urlParams.get('token') || urlParams.get('file');
  if (shareToken) {
    return `/share/${shareToken}`;
  }
  return "/dashboard";
}
function navigate(path) { location.hash = path; }

function matchRoute(path) {
  const segs = path.split("/").filter(Boolean);
  for (const r of ROUTES) {
    const rsegs = r.path.split("/").filter(Boolean);
    if (rsegs.length !== segs.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < rsegs.length; i++) {
      if (rsegs[i].startsWith(":")) params[rsegs[i].slice(1)] = segs[i];
      else if (rsegs[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params };
  }
  return null;
}
