/* ============================================================
   COMBODRIVE — UI & SPA ENGINE
   Componentes, Telas, Drawer de Transferências, Modais e Roteamento
   ============================================================ */


/* ============================================================
   COMBODRIVE — APP SHELL (SPA, roteamento por hash)
   Estado único em memória. Sem dependência de backend real —
   todas as ações abaixo são funcionais no cliente (mock),
   prontas para trocar por chamadas de API depois.
   ============================================================ */



function iniciarLogTransferencia(title, totalFiles, totalBytes) {
  state.transferLog = {
    active: true,
    title: title || "Transferindo arquivos",
    total: totalFiles || 0,
    completed: 0,
    totalBytes: totalBytes || 0,
    transferredBytes: 0,
    startTime: Date.now(),
    lastCalcTime: Date.now(),
    currentFileName: "",
    speedText: "",
    timeText: "Calculando tempo...",
    items: [],
    minimized: false,
    paused: false,
    cancelled: false
  };
  renderTransferDrawer();
}

function atualizarProgressoGeralTransferencia(fileName, bytesLoadedDelta) {
  const log = state.transferLog;
  if (!log || !log.active) return;

  if (fileName) log.currentFileName = fileName;
  if (bytesLoadedDelta > 0) {
    log.transferredBytes = Math.min(log.totalBytes || Infinity, log.transferredBytes + bytesLoadedDelta);
  }

  // Cálculo de velocidade e tempo restante (ETA)
  const now = Date.now();
  const elapsedSec = (now - log.startTime) / 1000;

  if (elapsedSec > 0.5 && log.transferredBytes > 0) {
    const speedBytesSec = log.transferredBytes / elapsedSec;
    const remainingBytes = Math.max(0, (log.totalBytes || 0) - log.transferredBytes);
    const remainingSec = speedBytesSec > 0 ? Math.ceil(remainingBytes / speedBytesSec) : 0;
    
    const speedFormatted = formatStorage(speedBytesSec) + '/s';
    let timeFormatted = 'Calculando tempo...';

    if (remainingBytes <= 0 || log.completed >= log.total) {
      timeFormatted = 'Concluído';
    } else if (remainingSec < 60) {
      timeFormatted = `~${remainingSec}s restantes (${speedFormatted})`;
    } else {
      const mins = Math.ceil(remainingSec / 60);
      timeFormatted = `~${mins} min restantes (${speedFormatted})`;
    }
    log.speedText = speedFormatted;
    log.timeText = timeFormatted;
  }

  const percent = log.totalBytes > 0 
    ? Math.min(100, Math.round((log.transferredBytes / log.totalBytes) * 100))
    : Math.min(100, Math.round((log.completed / (log.total || 1)) * 100));

  // Atualização direta do DOM para 60fps sem recriar a árvore inteira da página
  const elPercent = document.getElementById('drawer-global-percent');
  const elBar = document.getElementById('drawer-global-bar');
  const elFile = document.getElementById('drawer-current-file');
  const elBytes = document.getElementById('drawer-global-bytes');
  const elTime = document.getElementById('drawer-global-time');

  if (elPercent) elPercent.textContent = `${percent}%`;
  if (elBar) elBar.style.width = `${percent}%`;
  if (elFile && log.currentFileName) elFile.textContent = log.currentFileName;
  if (elBytes) elBytes.textContent = `${formatStorage(log.transferredBytes)} de ${formatStorage(log.totalBytes || 0)}`;
  if (elTime) elTime.textContent = log.timeText;

  // Se o drawer ainda não foi inserido no DOM, chama renderTransferDrawer
  if (!elBar) {
    renderTransferDrawer();
  }
}

function alternarPausaTransferenciaGeral() {
  if (!state.transferLog) return;
  state.transferLog.paused = !state.transferLog.paused;
  renderTransferDrawer();
}

function cancelarTransferenciaGeral() {
  if (!state.transferLog) return;
  state.transferLog.cancelled = true;
  state.transferLog.active = false;
  toast("Transferência cancelada.", "error");
  renderTransferDrawer();
}

function adicionarItemLogTransferencia(nome, status, errorMsg = "", fileSize = 0, deltaJaRegistrado = false) {
  if(!state.transferLog) return;
  state.transferLog.items.unshift({
    name: nome,
    status: status,
    error: errorMsg,
    time: new Date().toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit', second:'2-digit' })
  });
  if(status === 'success' || status === 'error') {
    state.transferLog.completed++;
    if (!deltaJaRegistrado && fileSize && state.transferLog.transferredBytes < state.transferLog.totalBytes) {
      state.transferLog.transferredBytes = Math.min(state.transferLog.totalBytes, state.transferLog.transferredBytes + fileSize);
    }
  }
  atualizarProgressoGeralTransferencia();
}

function concluirLogTransferencia() {
  if(!state.transferLog) return;
  state.transferLog.transferredBytes = state.transferLog.totalBytes;
  renderTransferDrawer();
}

window.iniciarLogTransferencia = iniciarLogTransferencia;
window.atualizarProgressoGeralTransferencia = atualizarProgressoGeralTransferencia;
window.adicionarItemLogTransferencia = adicionarItemLogTransferencia;
window.concluirLogTransferencia = concluirLogTransferencia;
window.fecharLogTransferencia = fecharLogTransferencia;
window.alternarPausaTransferenciaGeral = alternarPausaTransferenciaGeral;
window.cancelarTransferenciaGeral = cancelarTransferenciaGeral;

function fecharLogTransferencia() {
  state.transferLog = {
    active: false,
    title: "",
    total: 0,
    completed: 0,
    items: [],
    minimized: false
  };
  renderTransferDrawer();
}

function alternarMinimizarLogTransferencia() {
  if(!state.transferLog) return;
  state.transferLog.minimized = !state.transferLog.minimized;
  renderTransferDrawer();
}

function renderTransferDrawer() {
  let drawer = document.getElementById('transfer-drawer-root');
  if(!drawer) {
    drawer = document.createElement('div');
    drawer.id = 'transfer-drawer-root';
    drawer.className = 'fixed bottom-4 right-4 z-[9999] flex flex-col items-end pointer-events-none';
    document.body.appendChild(drawer);
  }

  const log = state.transferLog;
  if(!log || !log.active) {
    drawer.innerHTML = '';
    return;
  }

  const sucessoCount = log.items.filter(i => i.status === 'success').length;
  const erroCount = log.items.filter(i => i.status === 'error').length;
  const emAndamento = log.completed < log.total && !log.cancelled;
  const percent = log.totalBytes > 0 
    ? Math.min(100, Math.round((log.transferredBytes / log.totalBytes) * 100))
    : Math.min(100, Math.round((log.completed / (log.total || 1)) * 100));

  if(log.minimized) {
    drawer.innerHTML = `
      <div class="pointer-events-auto bg-surface-2 border border-border shadow-2xl rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:border-brand transition-all fade-in text-xs" onclick="alternarMinimizarLogTransferencia()">
        <div class="w-7 h-7 rounded-full ${emAndamento ? (log.paused ? 'bg-warning/20 text-warning' : 'bg-brand/20 text-brand animate-spin') : (erroCount ? 'bg-error/20 text-error' : 'bg-success/20 text-success')} flex items-center justify-center font-bold">
          ${emAndamento ? (log.paused ? Icon('pause','text-[15px]') : Icon('sync', 'text-[15px]')) : (erroCount ? Icon('warning', 'text-[15px]') : Icon('check', 'text-[15px]'))}
        </div>
        <div>
          <p class="font-semibold text-text-primary flex items-center gap-2">
            <span>${log.title}</span>
            <span class="text-brand font-mono">${percent}%</span>
          </p>
          <p class="text-[10px] text-text-muted">${log.completed}/${log.total} arquivos • ${formatarBytes(log.transferredBytes)}</p>
        </div>
        <button onclick="event.stopPropagation(); fecharLogTransferencia();" class="p-1 hover:text-error text-text-muted ml-2">${Icon('close', 'text-[16px]')}</button>
      </div>`;
    return;
  }

  drawer.innerHTML = `
    <div class="pointer-events-auto w-[380px] max-w-[92vw] bg-surface-2 border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[420px] fade-in">
      <!-- Header do Drawer -->
      <div class="bg-surface-3 px-4 py-3 border-b border-border flex items-center justify-between">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-2.5 h-2.5 rounded-full ${emAndamento ? (log.paused ? 'bg-warning' : 'bg-brand animate-pulse') : (erroCount ? 'bg-error' : 'bg-success')}"></div>
          <span class="font-semibold text-xs text-text-primary truncate">${log.title}</span>
          ${log.paused ? '<span class="px-1.5 py-0.5 bg-warning/20 text-warning text-[10px] font-bold rounded">PAUSADO</span>' : ''}
        </div>
        <div class="flex items-center gap-1">
          <button onclick="alternarMinimizarLogTransferencia()" title="Minimizar" class="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-4">${Icon('remove', 'text-[16px]')}</button>
          <button onclick="fecharLogTransferencia()" title="Fechar e limpar" class="p-1 rounded text-text-muted hover:text-error hover:bg-surface-4">${Icon('close', 'text-[16px]')}</button>
        </div>
      </div>

      <!-- Barra de Progresso Geral & Estimativa de Tempo -->
      <div class="p-3 bg-surface border-b border-border flex flex-col gap-2">
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium text-text-primary truncate max-w-[200px]" id="drawer-current-file">
            ${log.currentFileName || (emAndamento ? 'Enviando arquivos...' : 'Transferência finalizada')}
          </span>
          <span class="font-mono font-bold text-brand" id="drawer-global-percent">${percent}%</span>
        </div>

        <div class="h-2 bg-surface-3 rounded-full overflow-hidden">
          <div id="drawer-global-bar" class="h-full ${log.paused ? 'bg-warning' : 'bg-brand'} rounded-full transition-all duration-150" style="width: ${percent}%"></div>
        </div>

        <div class="flex items-center justify-between text-[11px] text-text-muted">
          <span id="drawer-global-bytes">${formatStorage(log.transferredBytes)} de ${formatStorage(log.totalBytes || 0)}</span>
          <span class="font-medium text-text-secondary" id="drawer-global-time">${emAndamento ? (log.paused ? 'Pausado' : (log.timeText || 'Calculando tempo...')) : 'Concluído'}</span>
        </div>

        <!-- Controles: Pausar/Retomar e Cancelar -->
        ${emAndamento ? `
          <div class="flex items-center justify-end gap-2 pt-1 border-t border-border/40 mt-1">
            <button onclick="alternarPausaTransferenciaGeral()" class="px-2.5 py-1 bg-surface-3 hover:bg-surface-4 border border-border rounded-lg text-xs text-text-primary flex items-center gap-1.5 transition-colors cursor-pointer">
              ${Icon(log.paused ? 'play_arrow' : 'pause', 'text-[14px] text-brand')}
              <span>${log.paused ? 'Retomar' : 'Pausar'}</span>
            </button>
            <button onclick="cancelarTransferenciaGeral()" class="px-2.5 py-1 bg-error/10 hover:bg-error/20 border border-error/20 rounded-lg text-xs text-error flex items-center gap-1.5 transition-colors cursor-pointer">
              ${Icon('stop', 'text-[14px] text-error')}
              <span>Cancelar</span>
            </button>
          </div>
        ` : ''}
      </div>

      <!-- Resumo / Itens Processados -->
      <div class="px-4 py-1.5 bg-surface-3/50 border-b border-border/50 flex items-center justify-between text-[10px] text-text-muted">
        <span>${log.completed} de ${log.total} arquivos</span>
        <span class="flex items-center gap-2">
          ${sucessoCount ? `<span class="text-success font-medium flex items-center gap-0.5">${Icon('check_circle','text-[12px]')} ${sucessoCount}</span>` : ''}
          ${erroCount ? `<span class="text-error font-medium flex items-center gap-0.5">${Icon('error','text-[12px]')} ${erroCount}</span>` : ''}
        </span>
      </div>

      <!-- Lista Rolável de Arquivos -->
      <div class="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5 max-h-[180px]">
        ${log.items.length === 0 ? `<div class="p-3 text-center text-xs text-text-muted">Iniciando upload dos arquivos...</div>` : ''}
        ${log.items.slice(0, 30).map(item => `
          <div class="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-surface-3/40 border border-border/40 text-xs">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              ${item.status === 'success' ? Icon('check_circle', 'text-success text-[15px] shrink-0') : (item.status === 'error' ? Icon('error', 'text-error text-[15px] shrink-0') : Icon('sync', 'text-brand text-[15px] animate-spin shrink-0'))}
              <div class="min-w-0 flex-1">
                <p class="font-medium text-text-primary truncate text-[11px]">${item.name}</p>
                ${item.error ? `<p class="text-[10px] text-error truncate">${item.error}</p>` : ''}
              </div>
            </div>
            <span class="text-[10px] text-text-muted shrink-0">${item.time || ''}</span>
          </div>
        `).join('')}
      </div>
    </div>`;
}

/* ---------- API DE INTEGRAÇÃO ----------
   A plataforma hospedeira chama ComboDrive.init(config) após carregar o iframe/embed.
   Exemplo:
     ComboDrive.init({
       user:   { name:"Ana Lima", email:"ana@acme.com", initials:"AL", isAdmin:true },
       spaces: [ { id:"mkt", name:"Marketing", icon:"campaign", locked:false } ],
       files:  [ { id:"f1", name:"Logo.png", type:"file", space:"mkt", size:"240KB", modified:"hoje", owner:"Ana Lima", favorite:false, trashed:false, sharedFlag:false, locked:false } ],
       users:  [ { id:"u1", name:"Ana Lima", email:"ana@acme.com", role:"Administrador", active:true } ],
       logs:   [ { id:"l1", when:"há 5 min", who:"Ana Lima", action:"fez upload de Logo.png" } ],
       share:  null,  // ou objeto com os dados de compartilhamento externo
     });
   ================================================================= */
window.ComboDrive = {
  init(config = {}){
    if(config.user)   Object.assign(state.auth.user, config.user);
    if(config.spaces) state.spaces = config.spaces;
    if(config.files)  state.files  = config.files;
    if(config.users)  state.users  = config.users;
    if(config.logs)   state.logs   = config.logs;
    if(config.share)  Object.assign(state.share, config.share);
    render();
  },
  // Permite que a plataforma hospedeira atualize partes do estado depois do init:
  setUser(user)    { Object.assign(state.auth.user, user); render(); },
  setFiles(files)  { state.files = files; render(); },
  setSpaces(sp)    { state.spaces = sp; render(); },
  setUsers(users)  { state.users = users; render(); },
  setLogs(logs)    { state.logs = logs; render(); },
};

/* ---------- ROTEAMENTO ---------- */
/* Rotas da SPA. /login é gerenciado pela plataforma hospedeira. */




window.addEventListener("hashchange", render);
window.addEventListener("DOMContentLoaded", render);

/* ---------- LAYOUT: SIDEBAR + TOPBAR ---------- */




function SidebarContent(activePath){
  const item = (path, icon, label) => `
    <a href="#${path}" onclick="closeMobileSidebar()" class="sidebar-link ${activePath===path?'active':''} flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-surface-3 hover:text-text-primary transition-colors">
      ${Icon(icon,"text-[20px]")}<span>${label}</span>
    </a>`;
  
  return `
    <div class="px-5 mb-6">
      ${BrandLogo('text-[28px] font-bold')}
    </div>
    <nav class="flex-1 overflow-y-auto px-3 flex flex-col gap-1">
      ${item("/dashboard","dashboard","Dashboard")}
      <div class="mt-4 mb-1 px-3 text-[11px] uppercase tracking-wider text-text-muted font-medium">Espaços</div>
      ${state.spaces.filter(canAccessSpace).map(s => item(`/spaces/${s.id}`, s.icon, `${s.name}${s.locked?' · ADM':''}${s.tenant==='amana'?' (Amana)':''}`)).join("")}
      <div class="mt-4 mb-1 px-3 text-[11px] uppercase tracking-wider text-text-muted font-medium">Biblioteca</div>
      ${item("/files","folder","Arquivos")}
      ${item("/favorites","star","Favoritos")}
      ${item("/shared","share","Compartilhados")}
      ${item("/trash","delete","Lixeira")}
      ${(userIsHost() || userIsAdmCombogo() || userIsAdmAmana()) ? `
        <div class="mt-4 mb-1 px-3 text-[11px] uppercase tracking-wider text-text-muted font-medium">Administração</div>
        ${item("/admin/spaces","workspaces","Espaços")}
        ${item("/admin/storage","database","Armazenamento")}
        ${item("/admin/logs","history_edu","Registros")}
        ${item("/admin/users","group","Usuários e Cargos")}
      ` : ''}
    </nav>
    <div class="px-4 mt-auto pt-4 border-t border-border flex flex-col gap-2.5 relative">
      <!-- Minha Conta / Perfil com Menu Flutuante -->
      <div class="relative">
        <button id="btn-drive-profile" onclick="toggleProfileMenu(event)" title="Minha Conta"
                class="flex items-center gap-3 px-2 py-2 rounded-lg bg-surface-3 hover:bg-surface-4 border border-border transition-colors text-text-primary text-left w-full cursor-pointer">
          <div class="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-xs font-bold text-white shrink-0 shadow-glow">
            ${state.auth.user.initials || 'CB'}
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-xs font-semibold truncate">${state.auth.user.name || 'Minha Conta'}</p>
            <p class="text-[10px] text-text-muted truncate font-medium text-brand">${formatarRolesTexto(state.auth.user.roles || [state.auth.user.role])}</p>
          </div>
        </button>

        <!-- Menu Flutuante do Perfil (Meu Perfil + Sair da Conta) -->
        <div id="drive-profile-menu" class="hidden absolute left-0 bottom-full mb-2 w-full bg-surface-2/95 backdrop-blur-md border border-border rounded-xl shadow-2xl p-1.5 z-50 fade-in">
          <button onclick="abrirMeuPerfilFromMenu()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-3 transition-colors cursor-pointer text-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            <span>Meu Perfil</span>
          </button>
          <hr class="my-1 border-border/60">
          <button onclick="sairDaContaComboDrive()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-error hover:bg-error/10 transition-colors cursor-pointer text-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span>Sair da Conta</span>
          </button>
        </div>
      </div>

      <!-- Apoie o Projeto -->
      <button onclick="abrirModalApoioComboDrive()"
              class="flex items-center justify-center gap-2 py-2 px-3 rounded-lg hover:bg-surface-3 transition-colors text-xs font-medium text-text-secondary w-full cursor-pointer">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#ff4d4d" stroke="#ff4d4d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-top: -1px;">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
        </svg>
        <span>Apoie o Projeto</span>
      </button>
    </div>`;
}

function Sidebar(activePath){
  return `
  <aside class="hidden md:flex md:flex-col w-[260px] shrink-0 h-screen sticky top-0 border-r border-border bg-surface-2 py-lg">
    ${SidebarContent(activePath)}
  </aside>`;
}

function closeMobileSidebar(){
  const mob = document.getElementById('mobile-sidebar');
  if(mob) mob.classList.add('hidden');
}
function toggleMobileSidebar(){
  const mob = document.getElementById('mobile-sidebar');
  if(mob) mob.classList.toggle('hidden');
}

function Topbar(title){
  return `
  <header class="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-border bg-surface/80 backdrop-blur px-5 py-3">
    <div class="flex items-center gap-3">
      <button class="md:hidden p-1.5 rounded-lg border border-border bg-surface-2 text-text-secondary hover:text-text-primary" onclick="toggleMobileSidebar()">${Icon("menu")}</button>
      <h2 class="text-lg font-semibold">${title}</h2>
    </div>
    <div class="flex-1 max-w-md hidden sm:block">
      <div class="relative">
        ${Icon("search","absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-[20px]")}
        <input id="global-search" onkeydown="if(event.key==='Enter'){navigate('/search'); doSearch(this.value);}"
          type="text" placeholder="Pesquisar arquivos e pastas..."
          class="w-full bg-surface-2 border border-border rounded-lg pl-10 pr-3 py-2 text-sm text-text-primary placeholder-text-muted focus:border-brand outline-none"/>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <!-- Badge da Pasta do Host MacMini (somente Host) -->
      ${userIsHost() ? `
        <div onclick="abrirConfiguracaoPastaMacMini()" title="Clique para alterar a pasta de armazenamento no MacMini"
             class="cursor-pointer flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-surface-2 hover:bg-surface-3 transition-all text-xs">
          ${Icon('folder_open', 'text-brand text-[17px]')}
          <span class="font-medium text-text-primary max-w-[140px] sm:max-w-[200px] truncate" id="host-folder-label">
            ${serverState.storageRoot ? serverState.storageRoot.split('/').filter(Boolean).pop() || serverState.storageRoot : (window.hostDirHandle && window.hostDirHandle.name ? window.hostDirHandle.name : (localStorage.getItem('combodrive_saved_folder_name') || 'Pasta MacMini (Clique)'))}
          </span>
        </div>
      ` : ''}

      <!-- Indicador de Status do Servidor / Host Conectado (Visível para todos os usuários) -->
      ${(() => {
        const isOnline = userIsHost() ? serverState.online : (p2pState.peerIdHostMacMini ? true : serverState.online);
        const statusLabel = userIsHost() ? (isOnline ? 'SERVER ONLINE' : 'SERVER OFFLINE') : (isOnline ? 'HOST ONLINE' : 'HOST OFFLINE');
        const tooltip = isOnline 
          ? (userIsHost() ? 'Servidor MacMini Online (Clique para gerenciar)' : 'MacMini Host Conectado — Pronto para enviar e receber') 
          : (userIsHost() ? 'Servidor MacMini Offline (Clique para configurar)' : 'MacMini Host Desconectado no momento');
        return `
        <div ${userIsHost() ? `onclick="window.abrirConfiguracaoServidorModal ? window.abrirConfiguracaoServidorModal() : testarServidorLocal().then(ok => { if(ok) sincronizarComServidorLocal(); render(); })"` : `onclick="toast('${isOnline ? 'Você está conectado ao MacMini Host! Pronto para transferências.' : 'O MacMini Host está temporariamente desconectado.'}', '${isOnline ? 'success' : 'warning'}')"`}
             title="${tooltip}"
             class="cursor-pointer flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono select-none transition-all ${isOnline ? 'border-success/30 bg-success/10 text-success hover:bg-success/20 shadow-glow' : 'border-error/30 bg-error/10 text-error hover:bg-error/20'}">
          <span class="relative flex h-2 w-2">
            <span class="${isOnline ? 'animate-ping' : ''} absolute inline-flex h-full w-full rounded-full ${isOnline ? 'bg-success' : 'bg-error'} opacity-75"></span>
            <span class="relative inline-flex rounded-full h-2 w-2 ${isOnline ? 'bg-success' : 'bg-error'}"></span>
          </span>
          <span class="font-bold text-[11px]">${statusLabel}</span>
        </div>
        `;
      })()}

      <!-- Grid de apps / Serviços Combogó -->
      <div class="relative" id="apps-menu-wrapper">
        <button id="apps-btn" title="Serviços Combogó" onclick="toggleAppsMenu()" class="w-9 h-9 rounded-lg border border-border bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-brand flex items-center justify-center transition-colors cursor-pointer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="4" height="4" rx="1"></rect>
            <rect x="10" y="3" width="4" height="4" rx="1"></rect>
            <rect x="17" y="3" width="4" height="4" rx="1"></rect>
            <rect x="3" y="10" width="4" height="4" rx="1"></rect>
            <rect x="10" y="10" width="4" height="4" rx="1"></rect>
            <rect x="17" y="10" width="4" height="4" rx="1"></rect>
            <rect x="3" y="17" width="4" height="4" rx="1"></rect>
            <rect x="10" y="17" width="4" height="4" rx="1"></rect>
            <rect x="17" y="17" width="4" height="4" rx="1"></rect>
          </svg>
        </button>
        <div id="apps-dropdown" class="hidden absolute right-0 top-11 w-72 bg-surface-2 border border-border rounded-xl shadow-2xl p-3 fade-in z-50">
          <div class="font-semibold text-xs text-brand uppercase tracking-wider px-1 pb-2 mb-2 border-b border-border/50">
            Serviços Combogó
          </div>
          <div class="grid grid-cols-2 gap-2">
            <!-- Card do ComboBoy -->
            <a href="../index.html" onclick="closeAppsMenu()" class="flex flex-col items-center justify-center gap-2 p-3 bg-surface-3/50 hover:bg-surface-3 border border-border/60 hover:border-brand/40 rounded-xl transition-all text-center group cursor-pointer">
              <div class="w-10 h-10 rounded-xl bg-brand flex items-center justify-center shadow-glow overflow-hidden p-1.5">
                <img src="../assets/icons/comboboy.svg" alt="ComboBoy" class="w-full h-full object-contain filter drop-shadow"/>
              </div>
              <div class="text-center">
                <div class="text-xs font-bold uppercase tracking-wide">
                  <span class="text-brand font-black italic">COMBO</span><span class="text-text-primary font-black">BOY</span>
                </div>
                <div class="text-[10px] text-text-muted mt-0.5">AI Engine Chat</div>
              </div>
            </a>

            <!-- Card Em Breve: ComboAgile -->
            <div class="flex flex-col items-center justify-center gap-2 p-3 bg-surface-3/20 border border-border/30 rounded-xl text-center opacity-50 cursor-not-allowed">
              <div class="w-10 h-10 rounded-xl bg-surface-3 border border-border flex items-center justify-center text-text-muted">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M2 12h5l2 8 4-16 2 8h7"></path>
                </svg>
              </div>
              <div class="text-center">
                <div class="text-xs font-medium text-text-muted">Em Breve</div>
                <div class="text-[10px] text-text-muted/60 mt-0.5">ComboAgile</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </header>`;
}

function toggleAppsMenu(){
  const d = document.getElementById('apps-dropdown');
  if(!d) return;
  d.classList.toggle('hidden');
  if(!d.classList.contains('hidden')){
    setTimeout(()=>document.addEventListener('click', _appsOutsideClick, {once:true}), 0);
  }
}
function closeAppsMenu(){
  document.getElementById('apps-dropdown')?.classList.add('hidden');
}
function _appsOutsideClick(e){
  const wrapper = document.getElementById('apps-menu-wrapper');
  if(wrapper && !wrapper.contains(e.target)) closeAppsMenu();
}

function Shell(title, contentHtml, activePath){
  return `
  <div class="flex relative min-h-screen">
    ${Sidebar(activePath)}
    
    <!-- Mobile Sidebar Drawer Overlay -->
    <div id="mobile-sidebar" class="hidden md:hidden fixed inset-0 z-[100] flex">
      <div class="fixed inset-0 bg-black/60 backdrop-blur-sm" onclick="closeMobileSidebar()"></div>
      <aside class="relative w-[280px] max-w-[85vw] h-full bg-surface-2 border-r border-border py-6 flex flex-col z-10 shadow-2xl">
        <button onclick="closeMobileSidebar()" class="absolute top-4 right-4 p-2 text-text-muted hover:text-text-primary">
          ${Icon("close","text-[22px]")}
        </button>
        ${SidebarContent(activePath)}
      </aside>
    </div>

    <div class="flex-1 min-w-0 flex flex-col">
      ${Topbar(title)}
      <main class="p-4 sm:p-6 fade-in flex-1">${contentHtml}</main>
    </div>
  </div>`;
}

/* ---------- COMPONENTES REUTILIZÁVEIS ---------- */
function Button({label, icon, variant="primary", onclick="", extra=""}){
  const base = "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all active:scale-[0.98]";
  const variants = {
    primary: "bg-brand hover:bg-brand-hover text-white shadow-glow",
    secondary: "bg-surface-3 hover:bg-surface-4 text-text-primary border border-border",
    ghost: "hover:bg-surface-3 text-text-secondary hover:text-text-primary",
    danger: "bg-error/10 hover:bg-error/20 text-error",
  };
  return `<button onclick="${onclick}" class="${base} ${variants[variant]} ${extra}">${icon?Icon(icon,"text-[18px]"):""}${label}</button>`;
}

function EmptyState(icon, title, subtitle, actionHtml=""){
  return `
  <div class="flex flex-col items-center justify-center text-center py-20 border border-dashed border-border rounded-xl">
    <div class="w-16 h-16 rounded-full bg-surface-3 flex items-center justify-center mb-4">${Icon(icon,"text-[30px] text-text-muted")}</div>
    <h3 class="font-semibold text-text-primary mb-1">${title}</h3>
    <p class="text-sm text-text-muted max-w-sm mb-4">${subtitle}</p>
    ${actionHtml}
  </div>`;
}















function openEntity(kind,id){ closeContextMenu(); if(kind==='space') navigate(`/spaces/${id}`); else { const f=state.files.find(x=>x.id===id); if(f?.type==='folder') openFolder(id); else if(f) openPreview(id); } }
function closeContextMenu(){
  const existing = document.getElementById('drive-context-menu');
  if(existing) existing.remove();
}

function showContextMenu(event, kind, id){
  if(event){
    event.preventDefault();
    event.stopPropagation();
  }
  closeContextMenu();

  const isSpace = kind === 'space';
  const entity = isSpace ? state.spaces.find(s => s.id === id) : state.files.find(f => f.id === id);
  if(!entity) return;

  const menu = document.createElement('div');
  menu.id = 'drive-context-menu';
  menu.className = 'fixed z-[9999] min-w-[200px] bg-surface-2 border border-border rounded-xl shadow-2xl p-1.5 fade-in text-xs flex flex-col gap-0.5';

  const posX = Math.min(event.clientX || (window.innerWidth / 2), window.innerWidth - 220);
  const posY = Math.min(event.clientY || (window.innerHeight / 2), window.innerHeight - 280);
  menu.style.left = `${Math.max(10, posX)}px`;
  menu.style.top = `${Math.max(10, posY)}px`;

  let itemsHtml = '';

  if(isSpace){
    itemsHtml = `
      <button onclick="closeContextMenu(); navigate('/spaces/${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
        ${Icon('folder_open', 'text-[16px] text-brand')} Abrir Espaço
      </button>
      <button onclick="renameEntity('space', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
        ${Icon('edit', 'text-[16px] text-text-muted')} Renomear
      </button>
      ${state.auth.user.isAdmin ? `
        <button onclick="toggleExclusiveAccess('space', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon(entity.locked ? 'lock_open' : 'lock', 'text-[16px] text-brand')} ${entity.locked ? 'Liberar para Membros' : 'Bloquear (Somente ADM)'}
        </button>
      ` : ''}
      <hr class="my-1 border-border/60">
      <button onclick="deleteEntity('space', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-error hover:bg-error/10 transition-colors text-left cursor-pointer">
        ${Icon('delete', 'text-[16px] text-error')} Excluir Espaço
      </button>
    `;
  } else {
    const isFolder = entity.type === 'folder';
    itemsHtml = `
      ${isFolder ? `
        <button onclick="closeContextMenu(); openFolder('${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon('folder_open', 'text-[16px] text-brand')} Abrir Pasta
        </button>
        <button onclick="closeContextMenu(); downloadEntity('${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon('download', 'text-[16px] text-brand')} Baixar Pasta
        </button>
        <button onclick="shareEntity('file', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon('share', 'text-[16px] text-info')} Compartilhar Link da Pasta
        </button>
      ` : `
        <button onclick="closeContextMenu(); downloadEntity('${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon('download', 'text-[16px] text-brand')} Baixar
        </button>
        <button onclick="closeContextMenu(); openPreview('${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon('visibility', 'text-[16px] text-text-muted')} Pré-visualizar
        </button>
        <button onclick="shareEntity('file', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon('share', 'text-[16px] text-info')} Compartilhar Link
        </button>
        <button onclick="toggleFavorite('${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon(entity.favorite ? 'star' : 'star_border', `text-[16px] ${entity.favorite ? 'text-warning' : 'text-text-muted'}`)} ${entity.favorite ? 'Remover dos Favoritos' : 'Adicionar aos Favoritos'}
        </button>
      `}
      <button onclick="openMoveModal('${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
        ${Icon('drive_file_move', 'text-[16px] text-brand')} Mover para...
      </button>
      <button onclick="renameEntity('file', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
        ${Icon('edit', 'text-[16px] text-text-muted')} Renomear
      </button>
      ${(state.auth.user.isAdmin && isFolder) ? `
        <button onclick="toggleExclusiveAccess('file', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-text-primary hover:bg-surface-3 transition-colors text-left cursor-pointer">
          ${Icon(entity.locked ? 'lock_open' : 'lock', 'text-[16px] text-brand')} ${entity.locked ? 'Liberar para Membros' : 'Bloquear (Somente ADM)'}
        </button>
      ` : ''}
      <hr class="my-1 border-border/60">
      <button onclick="deleteEntity('file', '${id}')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-error hover:bg-error/10 transition-colors text-left cursor-pointer">
        ${Icon('delete', 'text-[16px] text-error')} Mover para Lixeira
      </button>
    `;
  }

  menu.innerHTML = itemsHtml;
  document.body.appendChild(menu);

  setTimeout(() => {
    document.addEventListener('click', closeContextMenu, { once: true });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeContextMenu(); }, { once: true });
  }, 0);
}

function toggleExclusiveAccess(kind,id){
  const canEdit = state.auth.user.isAdmin || userIsHost() || userIsAdmCombogo() || userIsAdmAmana();
  if(!canEdit) { toast('Apenas administradores podem alterar este acesso.','error'); return; }
  const isSpace = kind === 'space';
  const entity = isSpace ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
  closeContextMenu(); if(!entity) return;
  entity.locked = !entity.locked;
  toast(entity.locked ? `“${entity.name}” agora é exclusivo do ADM` : `Acesso liberado para “${entity.name}”`, 'success');
  render();

  if(isSpace && window.atualizarEspacoNoFirestore){
    window.atualizarEspacoNoFirestore(id, { locked: entity.locked });
  } else if(!isSpace && window.atualizarArquivoNoFirestore){
    window.atualizarArquivoNoFirestore(id, { locked: entity.locked });
  }
}
function contextButton(kind,id){ return `<button aria-label="Mais ações" title="Mais ações" onclick="showContextMenu(event,'${kind}','${id}')" class="p-1.5 rounded hover:bg-surface-4">${Icon('more_vert','text-[20px] text-text-muted')}</button>`; }
function renameEntity(kind,id){
  const entity = kind==='space' ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
  closeContextMenu(); if(!entity) return;
  const rawName = prompt(`Novo nome ${kind==='space'?'do espaço':'do item'}:`, entity.name);
  if(!rawName?.trim()) return;
  const name = rawName.trim().normalize('NFC');
  if (name === entity.name) return;

  const oldName = entity.name;
  const oldRelPath = entity.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(entity) : entity.name);
  
  let newRelPath = name;
  if (oldRelPath && oldRelPath.includes('/')) {
    const parts = oldRelPath.split('/');
    parts[parts.length - 1] = name;
    newRelPath = parts.join('/');
  }

  entity.name = name;
  entity.relativePath = newRelPath;

  // Se for pasta, atualiza o relativePath de todos os filhos recursivos
  if (kind === 'file' && entity.type === 'folder' && oldRelPath && newRelPath) {
    const childrenIds = typeof coletarIdsFilhosRecursivo === 'function' ? coletarIdsFilhosRecursivo(id) : [];
    const children = state.files.filter(f => childrenIds.includes(f.id));
    children.forEach(child => {
      if (child.relativePath) {
        child.relativePath = child.relativePath.replace(oldRelPath, newRelPath);
        if (window.atualizarArquivoNoFirestore) {
          window.atualizarArquivoNoFirestore(child.id, { relativePath: child.relativePath });
        }
      }
    });
  }

  // Renomeia fisicamente no disco do Mac Mini
  if (window.moverItemNoServidor && oldRelPath && newRelPath && oldRelPath !== newRelPath) {
    window.moverItemNoServidor(oldRelPath, newRelPath);
  }

  toast('Nome atualizado com sucesso','success');
  render();

  if(kind==='space' && window.atualizarEspacoNoFirestore){
    window.atualizarEspacoNoFirestore(id, { name, relativePath: newRelPath });
  } else if(kind==='file' && window.atualizarArquivoNoFirestore){
    window.atualizarArquivoNoFirestore(id, { name, relativePath: newRelPath });
  }
}
function shareEntity(kind,id){
  const entity = kind==='space' ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
  closeContextMenu(); if(!entity) return;
  if(kind==='file') {
    entity.sharedFlag = true;
    if (window.atualizarArquivoNoFirestore) {
      window.atualizarArquivoNoFirestore(id, { sharedFlag: true });
    }
  }
  
  const link = `${location.origin}${location.pathname}#/share/${id}`;
  if(navigator.clipboard) {
    navigator.clipboard.writeText(link).then(()=>{
      toast(`Link de compartilhamento de “${entity.name}” copiado!`, 'success');
    }).catch(()=>{
      prompt("Copie o link de compartilhamento:", link);
    });
  } else {
    prompt("Copie o link de compartilhamento:", link);
  }

  if(window.registrarLog) {
    window.registrarLog(`gerou link de compartilhamento para "${entity.name}"`);
  }
  render();
}
function deleteEntity(kind,id){
  const entity = kind==='space' ? state.spaces.find(s=>s.id===id) : state.files.find(f=>f.id===id);
  closeContextMenu(); if(!entity) return;
  const detail = kind==='space' ? ` Isso excluirá permanentemente todos os ${state.files.filter(f=>f.space===id).length} item(ns) pertencentes a este espaço.` : ' O item poderá ser restaurado pela Lixeira.';
  if(!confirm(`Excluir “${entity.name}”?${detail}`)) return;

  if(kind==='space'){
    const itemsInSpace = state.files.filter(f=>f.space===id);
    itemsInSpace.forEach(f => {
      if (window.excluirArquivoNoFirestore) window.excluirArquivoNoFirestore(f.id);
    });
    state.files = state.files.filter(f=>f.space!==id);
    state.spaces = state.spaces.filter(s=>s.id!==id);
    if(state.storageSelection) {
      state.storageSelection = state.storageSelection.filter(x => !itemsInSpace.some(i => i.id === x));
    }

    // Exclui fisicamente a pasta do espaço no MacMini para não ser recriada
    if (typeof deletarArquivoServidorMacMini === 'function') {
      deletarArquivoServidorMacMini(entity.name);
    }
    if (typeof excluirPermanenteLixeiraNoServidor === 'function') {
      excluirPermanenteLixeiraNoServidor([entity.name]);
    }

    navigate('/dashboard');
    toast(`Espaço “${entity.name}” e todos os seus arquivos foram excluídos com sucesso.`, 'error');
    if (window.excluirEspacoNoFirestore) {
      window.excluirEspacoNoFirestore(id);
    }
  } else trashFile(id);
}

let selectedMoveDest = null;

function openMoveModal(id) {
  closeContextMenu();
  const file = state.files.find(f => f.id === id);
  if (!file) return;

  selectedMoveDest = null;
  let modal = document.getElementById('move-modal-root');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'move-modal-root';
    document.body.appendChild(modal);
  }

  const isFolder = file.type === 'folder';
  const forbiddenIds = new Set([id]);
  if (isFolder) {
    coletarIdsFilhosRecursivo(id).forEach(cid => forbiddenIds.add(cid));
  }

  const validFolders = (state.files || []).filter(f => f.type === 'folder' && !f.trashed && !forbiddenIds.has(f.id));

  modal.innerHTML = `
    <div class="fixed inset-0 bg-black/70 backdrop-blur-sm z-[10000] flex items-center justify-center p-4 fade-in" onclick="if(event.target===this) fecharMoveModal()">
      <div class="bg-surface-2 border border-border rounded-xl shadow-2xl max-w-md w-full overflow-hidden flex flex-col max-h-[85vh]">
        <div class="p-4 bg-surface-3 border-b border-border flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-brand/10 flex items-center justify-center text-brand">
              ${Icon('drive_file_move', 'text-[20px]')}
            </div>
            <div>
              <h3 class="font-semibold text-sm text-text-primary">Mover “${file.name}”</h3>
              <p class="text-[11px] text-text-muted">Selecione a pasta ou espaço de destino</p>
            </div>
          </div>
          <button onclick="fecharMoveModal()" class="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-4">${Icon('close', 'text-[18px]')}</button>
        </div>

        <div class="p-4 overflow-y-auto flex-1 flex flex-col gap-1.5 max-h-[360px]">
          <!-- Opção: Meu Drive (Raiz) -->
          <div onclick="selecionarDestinoMove(null, null, 'combogo', 'Meu Drive (Raiz)', this)" class="dest-option flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-brand hover:bg-surface-3 transition-colors cursor-pointer" data-id="root">
            <div class="w-8 h-8 rounded-lg bg-surface-3 flex items-center justify-center text-brand shrink-0">
              ${Icon('hard_drive', 'text-[18px]')}
            </div>
            <div class="flex-1 min-w-0">
              <p class="font-medium text-xs text-text-primary">Meu Drive (Raiz)</p>
              <p class="text-[10px] text-text-muted">Pasta principal fora de espaços</p>
            </div>
          </div>

          <!-- Espaços -->
          <div class="text-[11px] font-semibold text-text-muted uppercase tracking-wider mt-2 mb-1 px-1">Espaços</div>
          ${(state.spaces || []).map(sp => `
            <div onclick="selecionarDestinoMove('${sp.id}', null, '${sp.tenant || 'combogo'}', 'Espaço: ${sp.name}', this)" class="dest-option flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-brand hover:bg-surface-3 transition-colors cursor-pointer" data-id="${sp.id}">
              <div class="w-8 h-8 rounded-lg bg-brand/10 flex items-center justify-center text-brand shrink-0">
                ${Icon('folder_shared', 'text-[18px]')}
              </div>
              <div class="flex-1 min-w-0">
                <p class="font-medium text-xs text-text-primary truncate">${sp.name}</p>
                <p class="text-[10px] text-text-muted">${sp.tenant === 'amana' ? 'Espaço Amana' : 'Espaço Combogó'}</p>
              </div>
            </div>
          `).join('')}

          <!-- Pastas Criadas -->
          ${validFolders.length > 0 ? `
            <div class="text-[11px] font-semibold text-text-muted uppercase tracking-wider mt-2 mb-1 px-1">Pastas</div>
            ${validFolders.map(fld => {
              const sp = (state.spaces || []).find(s => s.id === fld.space);
              const pathStr = getItemPath(fld);
              return `
                <div onclick="selecionarDestinoMove('${fld.space || ''}', '${fld.id}', '${fld.tenant || (sp ? sp.tenant : 'combogo')}', 'Pasta: ${fld.name}', this)" class="dest-option flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-brand hover:bg-surface-3 transition-colors cursor-pointer" data-id="${fld.id}">
                  <div class="w-8 h-8 rounded-lg bg-surface-3 flex items-center justify-center text-brand shrink-0">
                    ${Icon('folder', 'text-[18px]')}
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="font-medium text-xs text-text-primary truncate">${fld.name}</p>
                    <p class="text-[10px] text-text-muted truncate">${pathStr}</p>
                  </div>
                </div>
              `;
            }).join('')}
          ` : ''}
        </div>

        <div class="p-3 bg-surface-3 border-t border-border flex items-center justify-between">
          <span id="move-dest-label" class="text-xs text-text-muted truncate max-w-[200px]">Nenhum local selecionado</span>
          <div class="flex items-center gap-2">
            <button onclick="fecharMoveModal()" class="px-3 py-1.5 rounded-lg text-xs hover:bg-surface-4 text-text-muted hover:text-text-primary transition-colors cursor-pointer">Cancelar</button>
            <button id="btn-confirm-move" disabled onclick="confirmarMoverItem('${id}')" class="px-4 py-1.5 rounded-lg text-xs bg-brand hover:bg-brand-hover text-white font-medium opacity-50 cursor-not-allowed transition-all cursor-pointer">Mover para cá</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function selecionarDestinoMove(spaceId, parentId, tenant, name, el) {
  selectedMoveDest = { spaceId: spaceId || null, parentId: parentId || null, tenant: tenant || 'combogo', name };
  
  const label = document.getElementById('move-dest-label');
  if (label) {
    label.textContent = `Destino: ${name}`;
    label.classList.remove('text-text-muted');
    label.classList.add('text-brand', 'font-medium');
  }

  const btn = document.getElementById('btn-confirm-move');
  if (btn) {
    btn.disabled = false;
    btn.removeAttribute('disabled');
    btn.classList.remove('opacity-50', 'cursor-not-allowed');
  }

  document.querySelectorAll('.dest-option').forEach(item => {
    item.classList.remove('border-brand', 'bg-brand/10');
  });
  if (el) {
    el.classList.add('border-brand', 'bg-brand/10');
  }
}

function fecharMoveModal() {
  const modal = document.getElementById('move-modal-root');
  if (modal) modal.innerHTML = '';
  selectedMoveDest = null;
}

async function confirmarMoverItem(id) {
  if (!selectedMoveDest) return;
  const file = state.files.find(f => f.id === id);
  if (!file) return;

  const { spaceId, parentId, tenant, name: destName } = selectedMoveDest;
  const oldRelPath = file.relativePath || (typeof calcularCaminhoRelativoItem === 'function' ? calcularCaminhoRelativoItem(file) : file.name);

  // Calcula novo relativePath
  let newBasePath = "";
  if (parentId) {
    const parentFolder = state.files.find(f => f.id === parentId);
    if (parentFolder) {
      newBasePath = parentFolder.relativePath || (typeof calcularCaminhoRelativoItem === 'function' ? calcularCaminhoRelativoItem(parentFolder) : parentFolder.name);
    }
  } else if (spaceId) {
    const sp = state.spaces.find(s => s.id === spaceId);
    if (sp) newBasePath = sp.name;
  }

  const newRelPath = newBasePath ? `${newBasePath}/${file.name}` : file.name;

  // 1. Move fisicamente no MacMini se o servidor estiver online
  if (oldRelPath && newRelPath && oldRelPath !== newRelPath && window.moverItemNoServidor) {
    await window.moverItemNoServidor(oldRelPath, newRelPath);
  }

  // 2. Atualiza no Firestore
  const updateData = {
    space: spaceId,
    parent: parentId,
    tenant: tenant,
    relativePath: newRelPath
  };

  file.space = spaceId;
  file.parent = parentId;
  file.tenant = tenant;
  file.relativePath = newRelPath;

  if (window.atualizarArquivoNoFirestore) {
    window.atualizarArquivoNoFirestore(id, updateData);
  }

  // 3. Se for pasta, atualiza os subitens recursivos
  if (file.type === 'folder') {
    const childrenIds = coletarIdsFilhosRecursivo(file.id);
    const children = state.files.filter(f => childrenIds.includes(f.id));
    children.forEach(child => {
      child.space = spaceId;
      child.tenant = tenant;
      if (child.relativePath && oldRelPath) {
        child.relativePath = child.relativePath.replace(oldRelPath, newRelPath);
      }
      if (window.atualizarArquivoNoFirestore) {
        window.atualizarArquivoNoFirestore(child.id, {
          space: spaceId,
          tenant: tenant,
          relativePath: child.relativePath
        });
      }
    });
  }

  if (window.registrarLog) {
    window.registrarLog(`moveu "${file.name}" para ${destName}`);
  }

  fecharMoveModal();
  toast(`“${file.name}” movido para ${destName} com sucesso!`, 'success');
  render();
}

/* ---------- DRAG AND DROP ENGINE (Mover & Upload) ---------- */
let draggedItemId = null;

function handleItemDragStart(e, id) {
  draggedItemId = id;
  if (e.dataTransfer) {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  }
}

function handleItemDragOver(e) {
  if (draggedItemId) {
    e.preventDefault();
  }
}

function handleFolderDragOver(e, el) {
  e.preventDefault();
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = draggedItemId ? 'move' : 'copy';
  }
  if (el) {
    el.classList.add('border-brand', 'bg-brand/10', 'scale-[1.02]');
  }
}

function handleFolderDragLeave(e, el) {
  if (el) {
    el.classList.remove('border-brand', 'bg-brand/10', 'scale-[1.02]');
  }
}

async function handleFolderDrop(e, targetFolderId) {
  e.preventDefault();
  e.stopPropagation();
  
  const el = e.currentTarget;
  if (el) {
    el.classList.remove('border-brand', 'bg-brand/10', 'scale-[1.02]');
  }

  // 1. Caso seja drop de um arquivo/pasta já existente no Drive (Mover)
  const movedId = draggedItemId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : null);
  draggedItemId = null;

  if (movedId && movedId !== targetFolderId) {
    const targetFolder = state.files.find(f => f.id === targetFolderId);
    if (!targetFolder || targetFolder.type !== 'folder') return;
    
    // Evita mover pasta para dentro de si mesma
    const descendants = coletarIdsFilhosRecursivo(movedId);
    if (descendants.includes(targetFolderId)) {
      toast("Não é possível mover uma pasta para dentro dela mesma.", "error");
      return;
    }

    selectedMoveDest = {
      spaceId: targetFolder.space || null,
      parentId: targetFolder.id,
      tenant: targetFolder.tenant || 'combogo',
      name: targetFolder.name
    };
    await confirmarMoverItem(movedId);
    return;
  }

  // 2. Caso seja drop de arquivos externos vindos do computador (Upload para dentro da pasta)
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    const targetFolder = state.files.find(f => f.id === targetFolderId);
    if (!targetFolder) return;
    
    // Configura upload com parent = targetFolderId
    const currentFiles = Array.from(e.dataTransfer.files);
    const mockEvent = { target: { files: currentFiles }, parentOverride: targetFolder.id, spaceOverride: targetFolder.space };
    await handleDirectUploadWithTarget(currentFiles, targetFolder.id, targetFolder.space, targetFolder.tenant);
  }
}

function handleGeneralDragOver(e) {
  e.preventDefault();
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy';
  }
}

async function handleGeneralDrop(e) {
  // Se foi drop em pasta, o stopPropagation já tratou
  if (draggedItemId) {
    draggedItemId = null;
    return;
  }
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    const curSpace = currentSpaceFilter();
    const curParent = state.breadcrumb[state.breadcrumb.length - 1] || null;
    await handleDirectUploadWithTarget(files, curParent, curSpace);
  }
}

async function handleDirectUploadWithTarget(files, parentId, spaceId, tenantOverride) {
  files = files.filter(f => !deveIgnorarArquivo(f.name));
  if (!files.length) return;

  let tenant = tenantOverride || 'combogo';
  if (spaceId) {
    const sp = state.spaces.find(s => s.id === spaceId);
    if (sp && sp.tenant) tenant = sp.tenant;
  } else if (userCanAccessAmana() && !userCanAccessCombogo()) {
    tenant = 'amana';
  }

  const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  iniciarLogTransferencia(`Envio de ${files.length} item(ns)`, files.length, totalBytes);

  let targetDiskRel = "";
  if (spaceId) {
    const sp = state.spaces.find(s => s.id === spaceId);
    if (sp) targetDiskRel = sp.name;
  }
  if (parentId) {
    const chain = [];
    let curP = parentId;
    while (curP) {
      const pf = state.files.find(f => f.id === curP);
      if (!pf) break;
      chain.unshift(pf.name);
      curP = pf.parent;
    }
    if (chain.length > 0) {
      targetDiskRel = targetDiskRel ? `${targetDiskRel}/${chain.join('/')}` : chain.join('/');
    }
  }

  for (const file of files) {
    if (state.transferLog && state.transferLog.cancelled) break;
    try {
      if (serverState.online && window.enviarArquivoViaServidor) {
        await window.enviarArquivoViaServidor(file, targetDiskRel, (pct) => {
          atualizarProgressoItemLog(file.name, pct);
        });
      } else {
        await window.finishUpload(file);
      }
      adicionarItemLogTransferencia(file.name, "success", "", file.size);
    } catch(err) {
      adicionarItemLogTransferencia(file.name, "error", err.message || "Erro no envio", file.size);
    }
  }

  concluirLogTransferencia();
  if (window.sincronizarComServidorLocal) {
    await window.sincronizarComServidorLocal(true);
  }
  render();
}

window.handleItemDragStart = handleItemDragStart;
window.handleItemDragOver = handleItemDragOver;
window.handleFolderDragOver = handleFolderDragOver;
window.handleFolderDragLeave = handleFolderDragLeave;
window.handleFolderDrop = handleFolderDrop;
window.handleGeneralDragOver = handleGeneralDragOver;
window.handleGeneralDrop = handleGeneralDrop;

window.openMoveModal = openMoveModal;
window.selecionarDestinoMove = selecionarDestinoMove;
window.fecharMoveModal = fecharMoveModal;
window.confirmarMoverItem = confirmarMoverItem;

function FileRow(f){
  const isFolder = f.type === 'folder';
  return `
  <div class="group flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-3 border border-transparent hover:border-border transition-all cursor-pointer select-none"
       draggable="true"
       ondragstart="handleItemDragStart(event, '${f.id}')"
       ondragover="${isFolder ? `handleFolderDragOver(event, this)` : `handleItemDragOver(event)`}"
       ondragleave="${isFolder ? `handleFolderDragLeave(event, this)` : ``}"
       ondrop="${isFolder ? `handleFolderDrop(event, '${f.id}')` : ``}"
       oncontextmenu="showContextMenu(event,'file','${f.id}')" onclick="${f.type==='folder' ? `openFolder('${f.id}')` : `openPreview('${f.id}')`}">
    <input type="checkbox" ${state.fileSelection.includes(f.id)?'checked':''} onclick="event.stopPropagation()" onchange="toggleFileSelection('${f.id}',this.checked)" aria-label="Selecionar ${f.name}" class="rounded border-border bg-surface text-brand focus:ring-brand"/>
    <div class="w-9 h-9 rounded-lg bg-surface-3 flex items-center justify-center shrink-0">
      ${Icon(fileIcon(f), `text-[20px] ${f.type==='folder'?'text-brand':'text-text-secondary'}`)}
    </div>
    <div class="flex-1 min-w-0">
      <p class="text-sm text-text-primary truncate">${f.name}</p>
      <p class="text-xs text-text-muted">${f.type==='folder'?'Pasta':f.size} · ${f.modified}</p>
    </div>
    ${f.favorite ? Icon("star","text-warning text-[18px]") : ""}
    ${f.locked ? Icon("lock","text-brand text-[17px]") : ""}
    ${f.sharedFlag ? Icon("share","text-info text-[16px]") : ""}
    <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onclick="event.stopPropagation()">${contextButton('file',f.id)}</div>
  </div>`;
}

function FileGridCard(f){
  const isFolder = f.type === 'folder';
  return `
  <div class="group relative flex flex-col items-center text-center p-4 rounded-xl border border-border hover:border-border-hover bg-surface-2 cursor-pointer transition-all select-none"
       draggable="true"
       ondragstart="handleItemDragStart(event, '${f.id}')"
       ondragover="${isFolder ? `handleFolderDragOver(event, this)` : `handleItemDragOver(event)`}"
       ondragleave="${isFolder ? `handleFolderDragLeave(event, this)` : ``}"
       ondrop="${isFolder ? `handleFolderDrop(event, '${f.id}')` : ``}"
       oncontextmenu="showContextMenu(event,'file','${f.id}')" onclick="${f.type==='folder' ? `openFolder('${f.id}')` : `openPreview('${f.id}')`}">
    <div class="w-14 h-14 rounded-xl bg-surface-3 flex items-center justify-center mb-3">
      ${Icon(fileIcon(f), `text-[26px] ${f.type==='folder'?'text-brand':'text-text-secondary'}`)}
    </div>
    <p class="text-sm text-text-primary truncate w-full">${f.name}</p>
    <p class="text-xs text-text-muted mt-0.5">${f.type==='folder'?'Pasta':f.size}</p>
    <input type="checkbox" ${state.fileSelection.includes(f.id)?'checked':''} onclick="event.stopPropagation()" onchange="toggleFileSelection('${f.id}',this.checked)" aria-label="Selecionar ${f.name}" class="absolute top-3 left-3 rounded border-border bg-surface text-brand focus:ring-brand"/>
    ${f.locked ? `<span class="absolute bottom-2 left-2">${Icon('lock','text-brand text-[16px]')}</span>` : ''}
    <span onclick="event.stopPropagation()" class="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">${contextButton('file',f.id)}</span>
  </div>`;
}

function FileList(list){
  list = list.filter(canAccess);
  if(!list.length) return EmptyState("folder_open","Nada por aqui ainda","Envie um arquivo ou crie uma pasta para começar.",
    Button({label:"Enviar arquivo", icon:"upload_file", onclick:"triggerUpload()"}));
  const selected = state.fileSelection.filter(id=>list.some(f=>f.id===id)).length;
  const bulk = `<div class="flex flex-wrap items-center justify-between gap-2 mb-3 px-1"><label class="flex items-center gap-2 text-xs text-text-muted"><input type="checkbox" ${selected===list.length?'checked':''} onchange="toggleAllFiles('${list.map(f=>f.id).join(',')}',this.checked)" class="rounded border-border bg-surface text-brand focus:ring-brand"/> Selecionar todos</label>${selected?`<div class="flex items-center gap-2 text-xs"><span class="text-text-muted">${selected} selecionado(s)</span>${Button({label:'Mover para lixeira',icon:'delete',variant:'danger',extra:'px-3 py-1.5 text-xs',onclick:'trashSelectedFiles()'})}</div>`:''}</div>`;
  return bulk + (state.view==="grid"
    ? `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" ondragover="handleGeneralDragOver(event)" ondrop="handleGeneralDrop(event)">${list.map(FileGridCard).join("")}</div>`
    : `<div class="flex flex-col gap-1" ondragover="handleGeneralDragOver(event)" ondrop="handleGeneralDrop(event)">${list.map(FileRow).join("")}</div>`);
}

/* ---------- PRÉ-VISUALIZAÇÃO / APIs P2P ---------- */

function Toolbar(scopeLabel){
  return `
  ${HelpPanel()}
  ${state.uploadStatus ? `
    <div class="mb-4 bg-surface-2 border border-border rounded-xl p-4 shadow-lg" id="transfer-progress-box">
      <div class="flex items-center justify-between text-xs text-text-secondary mb-2">
        <span class="font-medium flex items-center gap-2">
          ${Icon(state.uploadStatus.tipo==='download'?'download':'upload','text-brand text-[18px]')}
          <span class="text-text-primary font-semibold">${state.uploadStatus.tipo==='download'?'Baixando':'Enviando'} ${state.uploadStatus.name}</span>
          ${state.uploadStatus.paused ? '<span class="bg-warning/20 text-warning px-2 py-0.5 rounded text-[11px] font-bold">PAUSADO</span>' : ''}
        </span>
        <div class="flex items-center gap-2">
          <span class="font-mono text-text-muted text-[11px]" id="transfer-progress-text">${state.uploadStatus.progress}%</span>
          ${state.uploadStatus.tipo==='download' ? `
            <button onclick="togglePauseDownload('${state.uploadStatus.idArquivo}')" class="px-2 py-1 bg-surface-3 hover:bg-surface-4 border border-border rounded text-xs text-text-primary flex items-center gap-1">
              ${Icon(state.uploadStatus.paused?'play_arrow':'pause','text-[14px] text-brand')} ${state.uploadStatus.paused?'Continuar':'Pausar'}
            </button>
          ` : ''}
          <button onclick="cancelarTransferencia('${state.uploadStatus.idArquivo}')" class="px-2 py-1 bg-error/10 hover:bg-error/20 border border-error/20 rounded text-xs text-error flex items-center gap-1">
            ${Icon('close','text-[14px]')} Cancelar
          </button>
        </div>
      </div>
      <div class="h-2 bg-surface-3 rounded-full overflow-hidden">
        <div id="transfer-progress-bar" class="h-full ${state.uploadStatus.paused?'bg-warning':'bg-brand'} rounded-full transition-all duration-150" style="width:${state.uploadStatus.progress}%"></div>
      </div>
    </div>` : ''}
  <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
    <div class="flex items-center gap-2 text-sm text-text-muted">
      ${scopeLabel}
    </div>
    <div class="flex items-center gap-2">
      ${Button({label:"Nova pasta", icon:"create_new_folder", variant:"secondary", onclick:"createFolder()"})}
      ${Button({label:"Enviar arquivo", icon:"upload_file", onclick:"triggerUpload()", extra:"bg-brand hover:bg-brand-hover text-white shadow-glow"})}
      ${Button({label:"Enviar pasta", icon:"drive_folder_upload", variant:"secondary", onclick:"triggerFolderUpload()", extra:"hidden sm:inline-flex"})}
      <div class="flex items-center bg-surface-2 border border-border rounded-lg p-0.5 ml-1">
        <button onclick="setView('grid')" class="p-1.5 rounded ${state.view==='grid'?'bg-surface-4 text-text-primary':'text-text-muted'}">${Icon("grid_view","text-[18px]")}</button>
        <button onclick="setView('list')" class="p-1.5 rounded ${state.view==='list'?'bg-surface-4 text-text-primary':'text-text-muted'}">${Icon("view_list","text-[18px]")}</button>
      </div>
    </div>
  </div>
  <!-- Inputs nativos invisíveis com suporte multiplataforma (iOS, Android, Mac, Windows) -->
  <input type="file" id="hidden-upload" class="hidden" multiple onchange="handleUpload(event)"/>
  <input type="file" id="hidden-folder-upload" class="hidden" webkitdirectory directory mozdirectory onchange="handleFolderUpload(event)"/>`;
}

/* ---------- AÇÕES (mutam estado + re-renderizam) ---------- */
function setView(v){ state.view=v; render(); }
function toggleFavorite(id){
  const f = state.files.find(x=>x.id===id); if(!f) return;
  f.favorite = !f.favorite;
  toast(f.favorite ? `"${f.name}" adicionado aos favoritos` : `"${f.name}" removido dos favoritos`, "success");
  render();
}
function trashFile(id){
  const f = state.files.find(x => x.id === id); 
  if (!f) return;

  const idsParaLixeira = [id, ...coletarIdsFilhosRecursivo(id)];
  const items = state.files.filter(x => idsParaLixeira.includes(x.id));
  
  items.forEach(item => {
    item.trashed = true;
    item.trashedAt = Date.now();
    if (window.atualizarArquivoNoFirestore) {
      window.atualizarArquivoNoFirestore(item.id, { trashed: true, trashedAt: Date.now() });
    }
  });

  const relPath = f.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(f) : f.name);
  if (relPath && window.moverItemParaLixeiraNoServidor) {
    window.moverItemParaLixeiraNoServidor(relPath);
  } else if (relPath && window.deletarArquivoServidorMacMini) {
    window.deletarArquivoServidorMacMini(relPath);
  }
  if (relPath && typeof p2pState !== 'undefined' && p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
    p2pState.conexaoAoHost.send({ tipo: 'HOST_MOVER_LIXEIRA', relPath });
  }

  if (window.registrarLog) {
    window.registrarLog(`moveu "${f.name}" para a lixeira`);
  }

  toast(`"${f.name}" movido para a lixeira`, 'default', `restoreFile('${id}')`);
  render();
}

function restoreFile(id){
  const f = state.files.find(x => x.id === id); 
  if (!f) return;

  const idsParaRestaurar = [id, ...coletarIdsFilhosRecursivo(id)];
  const items = state.files.filter(x => idsParaRestaurar.includes(x.id));

  items.forEach(item => {
    item.trashed = false;
    if (window.atualizarArquivoNoFirestore) {
      window.atualizarArquivoNoFirestore(item.id, { trashed: false });
    }
  });

  const relPath = f.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(f) : f.name);
  if (relPath && window.restaurarItemDaLixeiraNoServidor) {
    window.restaurarItemDaLixeiraNoServidor(relPath);
  }
  if (relPath && typeof p2pState !== 'undefined' && p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
    p2pState.conexaoAoHost.send({ tipo: 'HOST_RESTAURAR_LIXEIRA', relPath });
  }

  state.trashSelection = (state.trashSelection || []).filter(x => !idsParaRestaurar.includes(x));

  if (window.registrarLog) {
    window.registrarLog(`restaurou "${f.name}" da lixeira`);
  }

  toast(`"${f.name}" restaurado com sucesso`, "success");
  render();
}
function coletarIdsFilhosRecursivo(parentFolderId) {
  let ids = [];
  const diretos = state.files.filter(f => f.parent === parentFolderId);
  for (const d of diretos) {
    ids.push(d.id);
    if (d.type === 'folder') {
      ids = ids.concat(coletarIdsFilhosRecursivo(d.id));
    }
  }
  return ids;
}

function getItemPath(f){
  if(!f) return '';
  if(f.space){ return state.spaces.find(s=>s.id===f.space)?.name || 'Espaço removido'; }
  const folders = [];
  let parentId = f.parent;
  while(parentId){
    const parent = state.files.find(x=>x.id===parentId);
    if(!parent) break;
    folders.unshift(parent.name); parentId = parent.parent;
  }
  return ['Meu Drive', ...folders].join(' / ');
}

function toggleTrashSelection(id, checked){
  state.trashSelection = checked ? [...new Set([...state.trashSelection,id])] : state.trashSelection.filter(x=>x!==id);
  render();
}

function openTrashFolder(folderId) {
  state.trashBreadcrumb = state.trashBreadcrumb || [];
  state.trashBreadcrumb.push(folderId);
  state.trashSelection = [];
  render();
}

function navigateTrashBreadcrumb(index) {
  if (index === -1) {
    state.trashBreadcrumb = [];
  } else {
    state.trashBreadcrumb = (state.trashBreadcrumb || []).slice(0, index + 1);
  }
  state.trashSelection = [];
  render();
}

function toggleAllTrash(checked){
  state.trashBreadcrumb = state.trashBreadcrumb || [];
  const currentTrashParentId = state.trashBreadcrumb.length ? state.trashBreadcrumb[state.trashBreadcrumb.length - 1] : null;
  const allTrashed = state.files.filter(f => f.trashed);

  let visibleList = [];
  if (currentTrashParentId) {
    visibleList = allTrashed.filter(f => f.parent === currentTrashParentId);
  } else {
    const trashedIdsSet = new Set(allTrashed.map(f => f.id));
    visibleList = allTrashed.filter(f => !f.parent || !trashedIdsSet.has(f.parent));
  }

  if (checked) {
    const ids = visibleList.map(f => f.id);
    state.trashSelection = [...new Set([...(state.trashSelection || []), ...ids])];
  } else {
    const idsSet = new Set(visibleList.map(f => f.id));
    state.trashSelection = (state.trashSelection || []).filter(id => !idsSet.has(id));
  }
  render();
}

function openStorageFolder(folderId) {
  state.storageFolderId = folderId;
  state.storageSelection = [];
  render();
}

function navigateStorageBreadcrumb(folderId) {
  state.storageFolderId = folderId;
  state.storageSelection = [];
  render();
}

function toggleStorageSort(col){
  if(state.storageSortCol === col){
    state.storageSortDir = state.storageSortDir === 'asc' ? 'desc' : 'asc';
  } else {
    state.storageSortCol = col;
    state.storageSortDir = 'asc';
  }
  render();
}

function updateStorageSearch(val){
  state.storageQuery = val || '';
  // Filtra e atualiza dinamicamente o corpo da tabela sem recriar o input para não perder o foco
  const tbody = document.getElementById('storage-table-body');
  const countEl = document.getElementById('storage-count-label');
  if (tbody) {
    const allPhysicalItems = state.files.filter(f => !f.trashed);
    const q = (state.storageQuery || '').toLowerCase().trim();
    const spaceFilter = state.storageSpaceFilter || 'all';
    const typeFilter = state.storageTypeFilter || 'all';
    const sortCol = state.storageSortCol || 'name';
    const sortDir = state.storageSortDir || 'asc';
    const dirFactor = sortDir === 'asc' ? 1 : -1;

    let visibleItems = allPhysicalItems.filter(f => {
      const matchQuery = !q || f.name.toLowerCase().includes(q) || getItemPath(f).toLowerCase().includes(q);
      const matchSpace = spaceFilter === 'all' || (spaceFilter === 'root' ? !f.space : f.space === spaceFilter);
      const matchType = typeFilter === 'all' || f.type === typeFilter;
      return matchQuery && matchSpace && matchType;
    });

    visibleItems.sort((a, b) => {
      if (sortCol === 'name') {
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) * dirFactor;
      } else if (sortCol === 'size') {
        const szA = a.type === 'folder' ? usedStorage(state.files.filter(x => x.parent === a.id && !x.trashed)) : (a.rawBytes || storageBytes(a.size));
        const szB = b.type === 'folder' ? usedStorage(state.files.filter(x => x.parent === b.id && !x.trashed)) : (b.rawBytes || storageBytes(b.size));
        return (szA - szB) * dirFactor;
      } else if (sortCol === 'path') {
        return getItemPath(a).localeCompare(getItemPath(b), undefined, { sensitivity: 'base' }) * dirFactor;
      } else if (sortCol === 'modified') {
        return ((a.timestamp || 0) - (b.timestamp || 0)) * dirFactor;
      } else if (sortCol === 'owner') {
        return (a.owner || '').localeCompare(b.owner || '', undefined, { sensitivity: 'base' }) * dirFactor;
      }
      return 0;
    });

    if (countEl) countEl.textContent = `${visibleItems.length} de ${allPhysicalItems.length} itens listados`;

    const rows = visibleItems.map(f => {
      const isFolder = f.type === 'folder';
      const childrenIds = isFolder ? coletarIdsFilhosRecursivo(f.id) : [];
      const directChildren = isFolder ? state.files.filter(x => x.parent === f.id && !x.trashed) : [];
      const recursiveFiles = isFolder ? state.files.filter(x => childrenIds.includes(x.id) && x.type === 'file' && !x.trashed) : [];
      const folderBytes = isFolder ? usedStorage(recursiveFiles) : 0;
      const sizeDisplay = isFolder ? (childrenIds.length ? `${childrenIds.length} subitens (${formatStorage(folderBytes)})` : 'Pasta vazia') : f.size;
      const fullPath = getItemPath(f);
      const isSelected = (state.storageSelection || []).includes(f.id);

      return `
      <tr class="border-b border-border last:border-0 hover:bg-surface-3/50 transition-colors ${isSelected ? 'bg-brand/5' : ''}">
        <td class="py-3 px-3">
          <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleStorageItemSelection('${f.id}', this.checked)" aria-label="Selecionar ${f.name}" class="rounded border-border bg-surface text-brand focus:ring-brand cursor-pointer"/>
        </td>
        <td class="py-3 px-3">
          <div class="flex items-center gap-2.5 min-w-[200px] cursor-pointer" onclick="${isFolder ? `openStorageFolder('${f.id}')` : `openPreview('${f.id}')`}">
            ${Icon(fileIcon(f), `text-[20px] shrink-0 ${isFolder ? 'text-brand' : 'text-text-secondary'}`)}
            <div class="min-w-0">
              <p class="font-medium text-text-primary truncate text-xs sm:text-sm hover:text-brand transition-colors flex items-center gap-2">
                ${f.name}
                ${isFolder ? `<span class="px-1.5 py-0.2 rounded text-[10px] bg-brand/10 text-brand font-normal">${directChildren.length} direto(s)</span>` : ''}
              </p>
              <p class="text-[10px] text-text-muted sm:hidden truncate">${fullPath}</p>
            </div>
          </div>
        </td>
        <td class="py-3 px-3 whitespace-nowrap">
          <span class="px-2 py-0.5 rounded text-[11px] font-mono ${isFolder ? 'bg-surface-3 text-text-muted' : 'bg-brand/10 text-brand font-medium'}">
            ${sizeDisplay}
          </span>
        </td>
        <td class="py-3 px-3 text-text-secondary whitespace-nowrap text-xs">
          <span class="max-w-[220px] truncate block text-text-muted" title="${fullPath}">${fullPath}</span>
        </td>
        <td class="py-3 px-3 text-text-secondary whitespace-nowrap text-xs">${f.modified || 'hoje'}</td>
        <td class="py-3 px-3 text-text-secondary whitespace-nowrap text-xs">${f.owner || 'MacMini Host'}</td>
        <td class="py-3 px-3 text-right whitespace-nowrap">
          <div class="flex items-center justify-end gap-1">
            ${isFolder ? `
              <button title="Abrir pasta no armazenamento" onclick="openStorageFolder('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
                ${Icon('folder_open', 'text-[18px]')}
              </button>
              <button title="Baixar pasta" onclick="downloadEntity('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
                ${Icon('download', 'text-[18px]')}
              </button>
            ` : `
              <button title="Baixar arquivo" onclick="downloadEntity('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
                ${Icon('download', 'text-[18px]')}
              </button>
            `}
            <button title="Mover item" onclick="openMoveModal('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
              ${Icon('drive_file_move', 'text-[18px]')}
            </button>
            <button title="Mover para lixeira" onclick="if(confirm('Mover “${f.name}” para a lixeira?')) trashFile('${f.id}')" class="p-1.5 rounded text-error hover:bg-error/10 cursor-pointer">
              ${Icon('delete', 'text-[18px]')}
            </button>
          </div>
        </td>
      </tr>`;
    }).join('');

    tbody.innerHTML = rows || `<tr><td colspan="7" class="p-8 text-center text-text-muted text-xs">Nenhum arquivo ou pasta encontrado com “${state.storageQuery}”.</td></tr>`;
  }
}

function getVisibleStorageItems() {
  const allPhysicalItems = (state.files || []).filter(f => !f.trashed);
  const q = (state.storageQuery || '').toLowerCase().trim();
  const spaceFilter = state.storageSpaceFilter || 'all';
  const typeFilter = state.storageTypeFilter || 'all';

  return allPhysicalItems.filter(f => {
    const matchQuery = !q || f.name.toLowerCase().includes(q) || getItemPath(f).toLowerCase().includes(q);
    const matchSpace = spaceFilter === 'all' || (spaceFilter === 'root' ? !f.space : f.space === spaceFilter);
    const matchType = typeFilter === 'all' || f.type === typeFilter;
    return matchQuery && matchSpace && matchType;
  });
}

function toggleStorageItemSelection(id, checked){
  if(!state.storageSelection) state.storageSelection = [];
  state.storageSelection = checked ? [...new Set([...state.storageSelection, id])] : state.storageSelection.filter(x => x !== id);
  render();
}

function toggleAllStorageItems(checked){
  const visibleItems = getVisibleStorageItems();
  const ids = visibleItems.map(f => f.id);
  if(checked){
    state.storageSelection = [...new Set([...(state.storageSelection || []), ...ids])];
  } else {
    state.storageSelection = (state.storageSelection || []).filter(id => !ids.includes(id));
  }
  render();
}

async function deleteSelectedStorageItems(){
  const selected = (state.storageSelection || []).slice();
  if(!selected.length) return;
  if(!confirm(`Mover ${selected.length} item(ns) selecionado(s) para a lixeira?`)) return;

  // Indexação em O(N) para coletar todos os filhos recursivos
  const childrenByParent = new Map();
  for (const f of state.files) {
    if (f.parent) {
      if (!childrenByParent.has(f.parent)) childrenByParent.set(f.parent, []);
      childrenByParent.get(f.parent).push(f.id);
    }
  }

  const todosIdsSet = new Set(selected);
  const queue = [...selected];
  while (queue.length > 0) {
    const parentId = queue.pop();
    const children = childrenByParent.get(parentId);
    if (children && children.length > 0) {
      for (const cid of children) {
        if (!todosIdsSet.has(cid)) {
          todosIdsSet.add(cid);
          queue.push(cid);
        }
      }
    }
  }

  const itemsToTrash = state.files.filter(f => todosIdsSet.has(f.id));

  // Marca como trashed no estado local imediatamente
  itemsToTrash.forEach(item => {
    item.trashed = true;
    item.trashedAt = Date.now();
    if (window.atualizarArquivoNoFirestore) {
      window.atualizarArquivoNoFirestore(item.id, { trashed: true, trashedAt: Date.now() });
    }
  });

  // Move fisicamente os itens para a pasta de Lixeira no MacMini
  for (const item of itemsToTrash) {
    const relPath = item.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(item) : item.name);
    if (relPath && window.moverItemParaLixeiraNoServidor) {
      window.moverItemParaLixeiraNoServidor(relPath);
    }
  }

  state.storageSelection = [];
  toast(`${selected.length} item(ns) movido(s) para a lixeira`, 'default');
  render();
}

// Download de Pasta Completa (Híbrido: Gravação Direta em Disco ou Fila em Lote)
async function baixarPastaComoZip(folderObj) {
  const folderName = folderObj.name || "Pasta";
  toast(`Preparando download da pasta "${folderName}"...`, "default");

  // Coleta recursiva de todos os arquivos filhos da pasta
  const childFiles = [];
  function coletarArquivosPasta(fId, currentRelPath) {
    const directItems = (state.files || []).filter(f => f.parent === fId && !f.trashed);
    for (const item of directItems) {
      const itemRel = currentRelPath ? `${currentRelPath}/${item.name}` : item.name;
      if (item.type === 'file') {
        childFiles.push({ item, pathInFolder: itemRel });
      } else if (item.type === 'folder') {
        coletarArquivosPasta(item.id, itemRel);
      }
    }
  }

  // Se os arquivos filhos não estão em memória (ex: visitante no link de compartilhamento), busca no Firestore
  if (!state.files || state.files.filter(f => f.parent === folderObj.id).length === 0) {
    if (window.db) {
      try {
        const { collection, getDocs } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const snap = await getDocs(collection(window.db, "combodrive_arquivos"));
        if (!snap.empty) {
          const dbFiles = [];
          snap.forEach(d => dbFiles.push(d.data()));
          dbFiles.forEach(df => {
            const idx = (state.files || []).findIndex(x => x.id === df.id);
            if (idx >= 0) state.files[idx] = df;
            else (state.files || []).push(df);
          });
        }
      } catch(e) {
        console.warn("Erro ao buscar catálogo completo para download da pasta:", e);
      }
    }
  }

  coletarArquivosPasta(folderObj.id, "");

  if (!childFiles.length) {
    toast(`A pasta "${folderName}" está vazia.`, "warning");
    return;
  }

  // 1. Tenta Gravação Direta no Disco do Usuário via File System Access API (Chrome, Edge, Opera, Brave)
  let rootDirHandle = null;
  if (typeof window.showDirectoryPicker === 'function') {
    try {
      const selectedParentDir = await window.showDirectoryPicker({ mode: 'readwrite' });
      if (selectedParentDir) {
        rootDirHandle = await selectedParentDir.getDirectoryHandle(folderName, { create: true });
      }
    } catch(pickerErr) {
      if (pickerErr.name === 'AbortError') {
        toast("Download da pasta cancelado pelo usuário.", "default");
        return;
      }
      console.log("[Directory Picker] Não selecionado ou não suportado, usando download em lote:", pickerErr);
    }
  }

  const totalBytes = childFiles.reduce((acc, c) => acc + (c.item.rawBytes || 0), 0);
  iniciarLogTransferencia(`Pasta: ${folderName}`, childFiles.length, totalBytes);

  // Auxiliar para obter/criar subdiretórios no File System Access API
  async function resolverSubdiretorioHandle(baseHandle, relativePath) {
    const parts = relativePath.split('/').filter(Boolean);
    parts.pop(); // Remove o nome do arquivo
    let curr = baseHandle;
    for (const part of parts) {
      curr = await curr.getDirectoryHandle(part, { create: true });
    }
    return curr;
  }

  // 2. Processa o download de cada arquivo da pasta com concorrência controlada
  const CONCURRENCY = rootDirHandle ? 3 : 2;
  let queueIdx = 0;

  async function worker() {
    while (queueIdx < childFiles.length) {
      if (state.transferLog && state.transferLog.cancelled) break;
      while (state.transferLog && state.transferLog.paused && !state.transferLog.cancelled) {
        await new Promise(r => setTimeout(r, 300));
      }
      if (state.transferLog && state.transferLog.cancelled) break;

      const idx = queueIdx++;
      const { item, pathInFolder } = childFiles[idx];
      atualizarProgressoGeralTransferencia(item.name, 0);

      try {
        let blob = null;
        const fileRelPath = item.relativePath || (typeof window.calcularCaminhoRelativoItem === 'function' ? window.calcularCaminhoRelativoItem(item) : item.name);

        // 1. Gravação Direta no Disco do Usuário via File System Access API (Zero RAM, suporta pastas de 32GB+ e arquivos de 10GB+)
        if (rootDirHandle && serverState.online && fileRelPath) {
          try {
            const resp = await fetch(`${serverState.url}/api/file/stream?path=${encodeURIComponent(fileRelPath)}&download=true`, {
              headers: { 'Bypass-Tunnel-Reminder': 'true' }
            });
            if (resp.ok && resp.body) {
              const targetDir = await resolverSubdiretorioHandle(rootDirHandle, pathInFolder);
              const fileHandle = await targetDir.getFileHandle(item.name, { create: true });
              const writable = await fileHandle.createWritable();
              await resp.body.pipeTo(writable);
              adicionarItemLogTransferencia(item.name, "success", "", item.rawBytes || 0);
              continue;
            }
          } catch(streamErr) {
            console.warn("Erro ao fazer stream direto para disco, tentando fallback:", streamErr);
          }
        }

        // 2. Se o MacMini HTTP estiver disponível localmente (Fallback sem Directory Picker)
        if (serverState.online && fileRelPath) {
          const a = document.createElement('a');
          a.href = `${serverState.url}/api/file/stream?path=${encodeURIComponent(fileRelPath)}&download=true`;
          a.download = item.name;
          a.target = '_blank';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { try { document.body.removeChild(a); } catch(e) {} }, 2000);
          await new Promise(r => setTimeout(r, 600)); // Pequena pausa entre downloads para o navegador não bloquear
          adicionarItemLogTransferencia(item.name, "success", "", item.rawBytes || 0);
          continue;
        }

        // 3. Se estiver no próprio MacMini Host (IndexedDB / Local)
        if (!blob && typeof obterBlobDoHostDB === 'function') {
          try {
            blob = await obterBlobDoHostDB(item.id, item.name, item.tenant);
          } catch(e) {}
        }

        // 4. Se for cliente remoto via WebRTC P2P
        if (!blob && typeof window.solicitarBlobViaP2P === 'function') {
          try {
            blob = await window.solicitarBlobViaP2P(item.id, item.name, item.tenant);
          } catch(e) {}
        }

        if (blob) {
          if (rootDirHandle) {
            const targetDir = await resolverSubdiretorioHandle(rootDirHandle, pathInFolder);
            const fileHandle = await targetDir.getFileHandle(item.name, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
          } else {
            baixarBlob(blob, item.name);
            await new Promise(r => setTimeout(r, 500));
          }
          adicionarItemLogTransferencia(item.name, "success", "", blob.size);
        } else {
          adicionarItemLogTransferencia(item.name, "error", "Não encontrado no host", 0);
        }
      } catch(err) {
        console.error("Erro ao baixar arquivo da pasta:", item.name, err);
        adicionarItemLogTransferencia(item.name, "error", err.message || "Erro", 0);
      }
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(CONCURRENCY, childFiles.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  concluirLogTransferencia();
  toast(`Download da pasta "${folderName}" concluído!`, "success");
}

window.baixarPastaComoZip = baixarPastaComoZip;

function deleteForever(id){
  const f = state.files.find(x=>x.id===id);
  if(!f) return;
  const name = f.name;

  const idsParaRemover = [...new Set([id, ...coletarIdsFilhosRecursivo(id)])];
  const itemsToDelete = state.files.filter(fileItem => idsParaRemover.includes(fileItem.id));

  // Atualiza estado local imediatamente
  state.files = state.files.filter(fileItem => !idsParaRemover.includes(fileItem.id));
  state.trashSelection = (state.trashSelection || []).filter(x => !idsParaRemover.includes(x));
  if (state.storageSelection) {
    state.storageSelection = state.storageSelection.filter(x => !idsParaRemover.includes(x));
  }

  // 1. Exclusão no Firestore
  if (window.excluirLoteArquivosNoFirestore) {
    window.excluirLoteArquivosNoFirestore(idsParaRemover, itemsToDelete).catch(() => {});
  } else {
    itemsToDelete.forEach(item => {
      if (window.excluirArquivoNoFirestore) {
        window.excluirArquivoNoFirestore(item.id);
      }
    });
  }

  // 2. Exclusão permanente da Lixeira física no MacMini
  const paths = itemsToDelete.map(item => item.relativePath || (typeof calcularCaminhoRelativoItem === 'function' ? calcularCaminhoRelativoItem(item) : item.name)).filter(Boolean);
  if (paths.length > 0 && window.excluirPermanenteLixeiraNoServidor) {
    window.excluirPermanenteLixeiraNoServidor(paths);
  }
  if (typeof p2pState !== 'undefined' && p2pState.conexaoAoHost && p2pState.conexaoAoHost.open) {
    p2pState.conexaoAoHost.send({ tipo: 'HOST_EXCLUIR_LOTE_ARQUIVOS', ids: idsParaRemover, paths });
  }

  toast(`"${name}" e subitens excluídos permanentemente`, "error");
  if (window.registrarLog) {
    window.registrarLog(`excluiu permanentemente "${name}"`);
  }
  render();
}

function deleteSelectedForever(){
  const selected = (state.trashSelection || []).slice();
  if(!selected.length || !confirm(`Excluir permanentemente ${selected.length} item(ns)? Essa ação não pode ser desfeita.`)) return;

  // Indexação em O(N) para alta performance
  const childrenByParent = new Map();
  for (const f of state.files) {
    if (f.parent) {
      if (!childrenByParent.has(f.parent)) childrenByParent.set(f.parent, []);
      childrenByParent.get(f.parent).push(f.id);
    }
  }

  const todosIdsSet = new Set(selected);
  const queue = [...selected];
  while (queue.length > 0) {
    const parentId = queue.pop();
    const children = childrenByParent.get(parentId);
    if (children && children.length > 0) {
      for (const cid of children) {
        if (!todosIdsSet.has(cid)) {
          todosIdsSet.add(cid);
          queue.push(cid);
        }
      }
    }
  }

  const todosIds = Array.from(todosIdsSet);
  const itemsToDelete = state.files.filter(f => todosIdsSet.has(f.id));

  state.files = state.files.filter(f => !todosIdsSet.has(f.id));
  state.trashSelection = [];
  if (state.storageSelection) {
    state.storageSelection = state.storageSelection.filter(x => !todosIdsSet.has(x));
  }

  // 1. Exclusão no Firestore
  if (window.excluirLoteArquivosNoFirestore) {
    window.excluirLoteArquivosNoFirestore(todosIds, itemsToDelete).catch(() => {});
  } else {
    itemsToDelete.forEach(item => {
      if(window.excluirArquivoNoFirestore) window.excluirArquivoNoFirestore(item.id);
    });
  }

  // 2. Exclusão permanente da Lixeira física no MacMini
  const paths = itemsToDelete.map(item => item.relativePath || (typeof calcularCaminhoRelativoItem === 'function' ? calcularCaminhoRelativoItem(item) : item.name)).filter(Boolean);
  if (paths.length > 0 && window.excluirPermanenteLixeiraNoServidor) {
    window.excluirPermanenteLixeiraNoServidor(paths);
  }

  toast(`${selected.length} item(ns) excluído(s) permanentemente.`, 'error');
  render();
}
function toggleFileSelection(id, checked){
  state.fileSelection = checked ? [...new Set([...state.fileSelection,id])] : state.fileSelection.filter(x=>x!==id);
  render();
}
function toggleAllFiles(ids, checked){ state.fileSelection = checked ? String(ids).split(',').filter(Boolean) : []; render(); }
function trashSelectedFiles(){
  const selected = state.fileSelection.slice(); if(!selected.length) return;
  selected.forEach(id=>{ const f=state.files.find(x=>x.id===id); if(f){ f.originalPath=getItemPath(f); f.trashed=true; } });
  state.fileSelection=[]; toast(`${selected.length} item(ns) movido(s) para a lixeira`, 'default', `restoreMany('${selected.join(',')}')`); render();
}
function restoreMany(ids){ String(ids).split(',').filter(Boolean).forEach(id=>{const f=state.files.find(x=>x.id===id);if(f)f.trashed=false;}); toast('Itens restaurados','success'); render(); }
function toggleHelp(){ state.showHelp=!state.showHelp; render(); }
function HelpPanel(){ return state.showHelp ? `<div class="mb-4 bg-brand-soft border border-brand/25 rounded-xl p-4 text-sm"><div class="flex items-start gap-3"><div>${Icon('lightbulb','text-brand')}</div><div class="flex-1"><p class="font-medium mb-1">Dicas rápidas</p><p class="text-text-secondary">Use os três pontos ou o botão direito para ações. Selecione vários itens para agir em lote. O cadeado indica conteúdo exclusivo do ADM; links externos permitem compartilhar sem conta.</p></div><button onclick="toggleHelp()" aria-label="Fechar dicas" class="text-text-muted hover:text-text-primary">${Icon('close','text-[18px]')}</button></div></div>` : ''; }
function triggerUpload(){
  const inp = document.getElementById("hidden-upload");
  if(inp){
    inp.removeAttribute("webkitdirectory");
    inp.removeAttribute("directory");
    inp.setAttribute("multiple", "multiple");
    inp.value = "";
    inp.click();
  }
}

function triggerFolderUpload(){
  const inp = document.getElementById("hidden-folder-upload");
  if(inp){
    inp.value = "";
    inp.click();
  }
}



async function handleUpload(e){
  let files = Array.from(e.target.files || []);
  files = files.filter(f => !deveIgnorarArquivo(f.name));
  if(!files.length) return;

  const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  iniciarLogTransferencia(`Envio de ${files.length} arquivo(s)`, files.length, totalBytes);

  for(const file of files){
    if (state.transferLog && state.transferLog.cancelled) break;

    // Aguarda caso o usuário tenha pausado a transferência
    while (state.transferLog && state.transferLog.paused && !state.transferLog.cancelled) {
      await new Promise(r => setTimeout(r, 300));
    }
    if (state.transferLog && state.transferLog.cancelled) break;

    atualizarProgressoGeralTransferencia(file.name, 0);

    try {
      if(window.finishUpload) {
        await window.finishUpload(file);
      }
      adicionarItemLogTransferencia(file.name, "success", "", file.size);
    } catch(err) {
      console.error("Erro no upload do arquivo:", file.name, err);
      adicionarItemLogTransferencia(file.name, "error", err.message || "Falha no envio", file.size);
    }
  }

  concluirLogTransferencia();
  if (window.registrarLog && files.length > 0) {
    window.registrarLog(`enviou ${files.length} arquivo(s) (${formatStorage(totalBytes)})`).catch(()=>{});
  }
  if (window.agendarRenderDebounced) {
    window.agendarRenderDebounced(true);
  } else {
    render();
  }
}

async function handleFolderUpload(e){
  let files = Array.from(e.target.files || []);
  files = files.filter(f => {
    const fileName = f.name || f.webkitRelativePath?.split('/').pop();
    return !deveIgnorarArquivo(fileName);
  });
  if(!files.length) return;

  const currentSpace = currentSpaceFilter();
  const rootParentId = state.breadcrumb[state.breadcrumb.length - 1] || null;

  // Determina o prefixo de caminho relativo da pasta atual onde o upload foi iniciado
  let currentBaseRelPath = "";
  if (currentSpace) {
    const sp = state.spaces.find(s => s.id === currentSpace);
    if (sp) currentBaseRelPath = sp.name;
  }
  if (rootParentId) {
    const folderChain = [];
    let currP = rootParentId;
    while (currP) {
      const pf = state.files.find(f => f.id === currP);
      if (!pf) break;
      folderChain.unshift(pf.name);
      currP = pf.parent;
    }
    if (folderChain.length > 0) {
      currentBaseRelPath = currentBaseRelPath ? `${currentBaseRelPath}/${folderChain.join('/')}` : folderChain.join('/');
    }
  }

  const folderIdCache = {}; // pathRelativoString -> folderId
  const folderDiskPathCache = {}; // pathRelativoString -> exactRelDiskPath

  const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  const nomePastaRaiz = files[0]?.webkitRelativePath?.split('/')[0] || "Upload de pasta";
  iniciarLogTransferencia(`Pasta: ${nomePastaRaiz}`, files.length, totalBytes);

  // 1. Extrai todos os caminhos únicos de diretórios ordenados por nível de profundidade
  const allDirPathsSet = new Set();
  for (const file of files) {
    const rel = (file.webkitRelativePath || file.name).normalize('NFC');
    const parts = rel.split('/');
    parts.pop(); // Remove nome do arquivo
    let accum = "";
    for (const seg of parts) {
      accum = accum ? `${accum}/${seg}` : seg;
      allDirPathsSet.add(accum);
    }
  }

  const sortedDirPaths = Array.from(allDirPathsSet).sort((a, b) => a.split('/').length - b.split('/').length);

  // 2. Cria as pastas no Firestore e no Servidor MacMini de forma garantida e sequencial
  for (const dirPath of sortedDirPaths) {
    const parts = dirPath.split('/');
    const folderName = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parentId = parentPath ? folderIdCache[parentPath] : rootParentId;

    const fullDiskRelPath = currentBaseRelPath ? `${currentBaseRelPath}/${dirPath}` : dirPath;
    folderDiskPathCache[dirPath] = fullDiskRelPath;

    let existingFolder = state.files.find(f => f.type === 'folder' && f.name === folderName && f.parent === parentId && !f.trashed);

    if (!existingFolder) {
      const newFolderId = `folder-${uid()}`;
      let tenant = 'combogo';
      if (currentSpace) {
        const sp = state.spaces.find(s => s.id === currentSpace);
        if (sp && sp.tenant) tenant = sp.tenant;
      } else if (parentId) {
        const p = state.files.find(x => x.id === parentId);
        if (p && p.tenant) tenant = p.tenant;
      } else if (userCanAccessAmana() && !userCanAccessCombogo()) {
        tenant = 'amana';
      }

      existingFolder = {
        id: newFolderId,
        name: folderName,
        type: "folder",
        parent: parentId,
        space: currentSpace,
        tenant: tenant,
        relativePath: fullDiskRelPath,
        size: "",
        modified: "agora",
        owner: state.auth.user.name || "Usuário",
        favorite: false,
        trashed: false,
        sharedFlag: false,
        timestamp: Date.now()
      };

      state.files.push(existingFolder);

      if (window.salvarPastaNoFirestore) {
        await window.salvarPastaNoFirestore(existingFolder);
      }
      if (typeof criarPastaServidorMacMini === 'function') {
        await criarPastaServidorMacMini(fullDiskRelPath);
      }
    }

    folderIdCache[dirPath] = existingFolder.id;
  }

  // 3. Envio acelerado dos arquivos com caminhos relativos e destinos exatos
  const CONCURRENCY = 4;
  let queueIndex = 0;

  async function worker() {
    while (queueIndex < files.length) {
      if (state.transferLog && state.transferLog.cancelled) break;

      while (state.transferLog && state.transferLog.paused && !state.transferLog.cancelled) {
        await new Promise(r => setTimeout(r, 300));
      }
      if (state.transferLog && state.transferLog.cancelled) break;

      const idx = queueIndex++;
      const file = files[idx];
      if (!file) break;

      const relativePath = (file.webkitRelativePath || file.name).normalize('NFC');
      const pathParts = relativePath.split('/');
      const fileName = pathParts.pop();
      const folderPathStr = pathParts.join('/');
      const parentId = folderIdCache[folderPathStr] || rootParentId;
      const explicitFolderRelPath = folderDiskPathCache[folderPathStr] || (currentBaseRelPath ? `${currentBaseRelPath}/${folderPathStr}` : folderPathStr);

      if (deveIgnorarArquivo(fileName)) continue;

      atualizarProgressoGeralTransferencia(fileName, 0);

      try {
        if (window.finishUpload) {
          await window.finishUpload(file, parentId, currentSpace, explicitFolderRelPath);
        }
        adicionarItemLogTransferencia(fileName, "success", "", file.size, true);
      } catch (err) {
        console.error("Erro ao enviar arquivo da pasta:", fileName, err);
        adicionarItemLogTransferencia(fileName, "error", err.message || "Erro", file.size);
      }
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(CONCURRENCY, files.length); i++) {
    workers.push(worker());
  }

  await Promise.all(workers);

  concluirLogTransferencia();
  if (window.registrarLog && files.length > 0) {
    window.registrarLog(`enviou a pasta "${nomePastaRaiz}" (${files.length} arquivos, ${formatStorage(totalBytes)})`).catch(()=>{});
  }
  if (window.agendarRenderDebounced) {
    window.agendarRenderDebounced(true);
  } else {
    render();
  }
}
async function createFolder(){
  const rawName = prompt("Nome da nova pasta:", "Nova pasta");
  if(!rawName?.trim()) return;
  const name = rawName.trim().normalize('NFC');
  const parentId = state.breadcrumb[state.breadcrumb.length-1] || null;
  const spaceId = currentSpaceFilter();

  let tenant = 'combogo';
  if (spaceId) {
    const sp = state.spaces.find(s => s.id === spaceId);
    if (sp && sp.tenant) tenant = sp.tenant;
  } else if (parentId) {
    const pai = state.files.find(x => x.id === parentId);
    if (pai && pai.tenant) tenant = pai.tenant;
    if (pai && pai.space) {
      const sp = state.spaces.find(s => s.id === pai.space);
      if (sp && sp.tenant) tenant = sp.tenant;
    }
  } else if (userCanAccessAmana() && !userCanAccessCombogo()) {
    tenant = 'amana';
  }

  let relativePath = "";
  if (parentId) {
    const pai = state.files.find(x => x.id === parentId);
    if (pai && pai.relativePath) {
      relativePath = `${pai.relativePath}/${name}`;
    } else {
      const folderChain = [];
      let currP = parentId;
      while (currP) {
        const pf = state.files.find(f => f.id === currP);
        if (!pf) break;
        folderChain.unshift(pf.name);
        currP = pf.parent;
      }
      if (spaceId) {
        const sp = state.spaces.find(s => s.id === spaceId);
        if (sp) folderChain.unshift(sp.name);
      }
      folderChain.push(name);
      relativePath = folderChain.join('/');
    }
  } else if (spaceId) {
    const sp = state.spaces.find(s => s.id === spaceId);
    if (sp) relativePath = `${sp.name}/${name}`;
    else relativePath = name;
  } else {
    relativePath = name;
  }

  const id = `folder-${uid()}`;
  const pastaObj = {
    id,
    name,
    type: "folder",
    parent: parentId,
    space: spaceId,
    tenant,
    relativePath,
    size: "",
    rawBytes: 0,
    modified: "agora",
    owner: state.auth?.user?.name || "Usuário",
    favorite: false,
    trashed: false,
    sharedFlag: false,
    timestamp: Date.now()
  };
  
  state.files.push(pastaObj);
  toast(`Pasta "${name}" criada`, "success");
  render();

  if (window.salvarPastaNoFirestore) {
    await window.salvarPastaNoFirestore(pastaObj);
  }
  if (typeof criarPastaServidorMacMini === 'function') {
    await criarPastaServidorMacMini(relativePath);
  }
}
function currentSpaceFilter(){
  const m = matchRoute(currentPath());
  return (m && m.route.path==="/spaces/:id") ? m.params.id : null;
}
function doSearch(q){ state.searchQuery = q; render(); }

/* ---------- TELAS ---------- */

function Screen_Dashboard(){
  const recent = state.files.filter(f=>!f.trashed).slice(0,6);
  const totalBytes = usedStorage(state.files);
  const totalDiskQuota = (window.macminiStorageEstimate && window.macminiStorageEstimate.quota) ? window.macminiStorageEstimate.quota : TOTAL_STORAGE;
  const usedPct  = Math.min(100, Math.round(totalBytes / totalDiskQuota * 100));
  const stats = [
    { label:"Arquivos",   value: state.files.filter(f=>!f.trashed && f.type==='file').length,   icon:"description" },
    { label:"Pastas",     value: state.files.filter(f=>!f.trashed && f.type==='folder').length,  icon:"folder" },
    { label:"Favoritos",  value: state.files.filter(f=>f.favorite && !f.trashed).length,         icon:"star" },
    { label:"Na lixeira", value: state.files.filter(f=>f.trashed).length,                        icon:"delete" },
  ];
  const statCards = stats.map(s=>`
    <div class="bg-surface-2 border border-border rounded-xl p-4 flex items-center gap-3">
      <div class="w-10 h-10 rounded-lg bg-brand-soft flex items-center justify-center">${Icon(s.icon,"text-brand text-[20px]")}</div>
      <div><p class="text-xl font-bold leading-none">${s.value}</p><p class="text-xs text-text-muted mt-1">${s.label}</p></div>
    </div>`).join("");

  const storageCard = `
    <div class="bg-surface-2 border border-border rounded-xl p-4 mb-6">
      <div class="flex items-center justify-between mb-2">
        <p class="text-sm font-medium flex items-center gap-2">${Icon('database','text-[18px] text-brand')} Armazenamento em Disco (${window.hostDirHandle ? window.hostDirHandle.name : 'MacMini SSD'})</p>
        <a href="#/admin/storage" class="text-xs text-brand hover:text-brand-hover">Ver detalhes</a>
      </div>
      <div class="w-full h-1.5 bg-surface-3 rounded-full overflow-hidden mb-2">
        <div class="h-full bg-brand rounded-full transition-all" style="width:${usedPct}%"></div>
      </div>
      <p class="text-xs text-text-muted">${formatStorage(totalBytes)} usados de ${formatStorage(totalDiskQuota)} (${usedPct}%)</p>
    </div>`;

  const accessibleSpaces = state.spaces.filter(canAccessSpace);
  const spaceCards = accessibleSpaces.length
    ? accessibleSpaces.map(s=>`
      <div oncontextmenu="showContextMenu(event,'space','${s.id}')" class="bg-surface-2 border border-border hover:border-border-hover rounded-xl p-4 flex items-center gap-3 transition-colors">
        <div class="w-10 h-10 rounded-lg bg-surface-3 flex items-center justify-center">${Icon(s.icon,"text-[20px]")}</div>
        <a href="#/spaces/${s.id}" class="flex-1 min-w-0">
          <p class="text-sm font-medium flex items-center gap-1">${s.name}${s.locked?Icon('lock','text-brand text-[15px]'):''}${s.tenant==='amana'?' <span class=\"text-[10px] text-success bg-success/10 px-1.5 py-0.5 rounded\">Amana</span>':''}</p>
          <p class="text-xs text-text-muted">${formatStorage(usedStorage(state.files.filter(f=>f.space===s.id)))} utilizados · ${state.files.filter(f=>f.space===s.id&&!f.trashed).length} itens</p>
        </a>
        <div onclick="event.stopPropagation()">${contextButton('space',s.id)}</div>
      </div>`).join("")
    : `<div class="col-span-2 text-center py-8 border border-dashed border-border rounded-xl text-text-muted text-sm">Nenhum espaço acessível no seu perfil.</div>`;

  return `
    ${storageCard}
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">${statCards}</div>
    <div class="flex items-center justify-between mb-3"><h3 class="font-semibold">Seus espaços</h3></div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">${spaceCards}</div>
  `;
}

function openFolder(id){
  state.breadcrumb.push(id);
  const curSpace = currentSpaceFilter();
  if(curSpace){
    navigate(`/spaces/${curSpace}`);
  } else {
    navigate("/files");
  }
  render();
}

function Screen_Space(id){
  const space = state.spaces.find(s=>s.id===id);
  if(!space) return Screen_404();
  if(space.locked && !state.auth.user.isAdmin) return EmptyState('lock','Espaço restrito','Este espaço está disponível somente para o administrador.');
  
  const parentId = state.breadcrumb[state.breadcrumb.length-1] || null;
  // Se estiver na raiz do espaço, mostra itens com space===id e parent===null
  // Se estiver dentro de uma subpasta do espaço, mostra itens com parent===parentId
  const list = state.files.filter(f => !f.trashed && (parentId ? f.parent === parentId : (f.space === id && !f.parent)));

  const crumbs = [`<button onclick="state.breadcrumb=[];render();" class="hover:text-text-primary flex items-center gap-1">${Icon(space.icon,"text-[16px]")} ${space.name}</button>`]
    .concat(state.breadcrumb.map((fId,i)=>{
      const f = state.files.find(x=>x.id===fId);
      return `<button onclick="state.breadcrumb=state.breadcrumb.slice(0,${i+1});render();" class="hover:text-text-primary">${f?f.name:"..."}</button>`;
    }));

  return `
    ${Toolbar(`<div class="flex items-center gap-1.5 flex-wrap">${crumbs.join(`<span class="text-text-muted/50">/</span>`)}</div>`)}
    ${FileList(list)}
  `;
}

function Screen_Files(){
  const parentId = state.breadcrumb[state.breadcrumb.length-1] || null;
  const list = state.files.filter(f=>!f.trashed && f.parent===parentId && !f.space);
  const crumbs = [`<button onclick="state.breadcrumb=[];render();" class="hover:text-text-primary">Meu Drive</button>`]
    .concat(state.breadcrumb.map((id,i)=>{
      const f = state.files.find(x=>x.id===id);
      return `<button onclick="state.breadcrumb=state.breadcrumb.slice(0,${i+1});render();" class="hover:text-text-primary">${f?f.name:"..."}</button>`;
    }));
  return `
    ${Toolbar(`<div class="flex items-center gap-1.5 flex-wrap">${crumbs.join(`<span class="text-text-muted/50">/</span>`)}</div>`)}
    ${FileList(list)}
  `;
}

function Screen_Filtered(kind){
  const cfg = {
    favorites: { pred:f=>f.favorite && !f.trashed, label:"Favoritos", icon:"star_border" },
    shared:    { pred:f=>f.sharedFlag && !f.trashed, label:"Compartilhados", icon:"share" },
  }[kind];
  const list = state.files.filter(cfg.pred);
  return `${Toolbar("")}${FileList(list)}`;
}

function Screen_Search(){
  const q = (state.searchQuery||"").toLowerCase().trim();
  const list = q ? state.files.filter(f=>!f.trashed && f.name.toLowerCase().includes(q)) : [];
  return `
    <div class="mb-4">
      <input id="search-input" value="${state.searchQuery||''}" oninput="doSearch(this.value)" placeholder="Digite para pesquisar em todos os arquivos..."
        class="w-full bg-surface-2 border border-border rounded-lg px-4 py-3 text-sm focus:border-brand outline-none"/>
    </div>
    ${q ? (list.length ? FileList(list) : EmptyState("search_off","Nenhum resultado", `Nada encontrado para "${q}".`))
        : EmptyState("search","Pesquise seus arquivos","Digite um termo acima para buscar em pastas, espaços e arquivos.")}
  `;
}

function Screen_Trash(){
  state.trashBreadcrumb = state.trashBreadcrumb || [];
  const allTrashed = state.files.filter(f => f.trashed);
  if (state.trashBreadcrumb.length > 0) {
    const lastId = state.trashBreadcrumb[state.trashBreadcrumb.length - 1];
    if (!allTrashed.some(f => f.id === lastId)) {
      state.trashBreadcrumb = [];
    }
  }
  const currentTrashParentId = state.trashBreadcrumb.length ? state.trashBreadcrumb[state.trashBreadcrumb.length - 1] : null;

  let list = [];
  if (currentTrashParentId) {
    // Itens dentro da pasta da lixeira que está sendo navegada
    list = allTrashed.filter(f => f.parent === currentTrashParentId);
  } else {
    // Raiz da lixeira: Mostra apenas os itens raiz excluídos (cujo pai não está na lixeira)
    const trashedIdsSet = new Set(allTrashed.map(f => f.id));
    list = allTrashed.filter(f => !f.parent || !trashedIdsSet.has(f.parent));
  }

  const selectedCount = (state.trashSelection || []).filter(id => list.some(f => f.id === id)).length;

  // Breadcrumbs da Lixeira
  const crumbs = [`<button onclick="navigateTrashBreadcrumb(-1)" class="hover:text-text-primary text-brand font-medium flex items-center gap-1">${Icon('delete','text-[16px]')} Lixeira</button>`]
    .concat(state.trashBreadcrumb.map((id, i) => {
      const f = state.files.find(x => x.id === id);
      const isLast = i === state.trashBreadcrumb.length - 1;
      return `<button onclick="navigateTrashBreadcrumb(${i})" class="${isLast ? 'text-text-primary font-semibold' : 'hover:text-text-primary text-text-muted'}">${f ? f.name : "..."}</button>`;
    }));

  const rows = list.map(f => {
    const isFolder = f.type === 'folder';
    const childrenCount = isFolder ? coletarIdsFilhosRecursivo(f.id).length : 0;
    const isSelected = (state.trashSelection || []).includes(f.id);

    return `
    <div class="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-border bg-surface-2 hover:bg-surface-3 transition-colors ${isSelected ? 'border-brand/40 bg-brand/5' : ''}">
      <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleTrashSelection('${f.id}', this.checked)" aria-label="Selecionar ${f.name}" class="rounded border-border bg-surface text-brand focus:ring-brand cursor-pointer"/>
      <div class="w-9 h-9 rounded-lg bg-surface-3 flex items-center justify-center shrink-0 cursor-pointer" onclick="${isFolder ? `openTrashFolder('${f.id}')` : ''}">
        ${Icon(fileIcon(f), `text-[20px] ${isFolder ? 'text-brand' : 'text-text-secondary'}`)}
      </div>
      <div class="flex-1 min-w-0 cursor-pointer" onclick="${isFolder ? `openTrashFolder('${f.id}')` : ''}">
        <p class="text-sm font-medium text-text-primary truncate flex items-center gap-2">
          ${f.name}
          ${isFolder ? `<span class="px-1.5 py-0.5 rounded text-[10px] bg-brand/10 text-brand font-normal">${childrenCount} subitem(ns)</span>` : ''}
        </p>
        <p class="text-xs text-text-muted truncate">
          ${isFolder ? 'Pasta organizada' : f.size} <span class="mx-1">·</span> Origem: ${f.originalPath || getItemPath(f)}
        </p>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${isFolder ? `
          <button title="Abrir pasta na lixeira" onclick="openTrashFolder('${f.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-surface-3 hover:bg-surface-4 text-text-primary border border-border flex items-center gap-1 cursor-pointer">
            ${Icon('folder_open', 'text-[15px] text-brand')} Ver Conteúdo
          </button>
        ` : ''}
        ${Button({ label: "Restaurar", icon: "restore", variant: "secondary", extra: "text-xs px-2.5 py-1.5", onclick: `restoreFile('${f.id}')` })}
        ${Button({ label: "Excluir", icon: "delete_forever", variant: "danger", extra: "text-xs px-2.5 py-1.5", onclick: `if(confirm('Excluir permanentemente “${f.name}”${isFolder ? ' e todos os seus subitens' : ''}? Essa ação não pode ser desfeita.')) deleteForever('${f.id}')` })}
      </div>
    </div>`;
  }).join("");

  return allTrashed.length ? `
    <div class="flex flex-col gap-3">
      <!-- Breadcrumb Bar -->
      <div class="flex items-center gap-2 px-3 py-2 bg-surface-2 border border-border rounded-xl text-xs flex-wrap">
        ${crumbs.join(`<span class="text-text-muted/50">/</span>`)}
      </div>

      <!-- Ações em Lote -->
      <div class="flex flex-wrap items-center justify-between gap-3 bg-surface-2 border border-border rounded-xl px-4 py-3">
        <label class="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
          <input type="checkbox" ${list.length > 0 && selectedCount === list.length ? 'checked' : ''} onchange="toggleAllTrash(this.checked)" class="rounded border-border bg-surface text-brand focus:ring-brand cursor-pointer"/>
          Selecionar todos (${list.length} item(ns) ${state.trashBreadcrumb.length ? 'nesta pasta' : 'na raiz'})
        </label>
        <div class="flex items-center gap-3">
          <span class="text-xs text-text-muted">${selectedCount ? `${selectedCount} selecionado(s)` : 'Selecione itens para excluir ou restaurar'}</span>
          ${Button({ label: "Excluir selecionados", icon: "delete_forever", variant: "danger", extra: selectedCount ? 'text-xs px-3 py-1.5' : 'text-xs px-3 py-1.5 opacity-50 pointer-events-none', onclick: 'deleteSelectedForever()' })}
        </div>
      </div>

      <div class="flex flex-col gap-2">${rows.length ? rows : `<div class="p-8 text-center text-text-muted text-xs bg-surface-2 border border-border rounded-xl">Esta pasta na lixeira está vazia.</div>`}</div>
    </div>`
    : EmptyState("delete_outline", "A lixeira está vazia", "Itens excluídos aparecem aqui e mantêm suas pastas organizadas antes de serem removidos definitivamente.");
}

function Screen_AdminUsers(){
  const canEdit = userIsHost() || userIsAdmCombogo() || userIsAdmAmana();

  const rows = state.users.map(u=>{
    let rawRoles = u.roles;
    if (!Array.isArray(rawRoles)) {
      rawRoles = [u.role || 'aluno'];
    }
    const rolesBadges = rawRoles.map(r => {
      const rl = (typeof r === 'string' ? r : (r?.name || r?.role || String(r || ''))).toLowerCase().trim();
      if(rl==='host') return `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30 uppercase tracking-wide">Host</span>`;
      if(rl==='adm') return `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-error/20 text-error border border-error/30 uppercase tracking-wide">Adm Combogó</span>`;
      if(rl==='combogo') return `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-brand/20 text-brand border border-brand/30 uppercase tracking-wide">Combogó</span>`;
      if(rl==='admamana') return `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-success/20 text-success border border-success/30 uppercase tracking-wide">Adm Amana</span>`;
      if(rl==='amana') return `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wide">Amana</span>`;
      return `<span class="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-surface-4 text-text-muted uppercase tracking-wide">${rl || 'Aluno'}</span>`;
    }).join(' ');

    return `
    <tr class="border-b border-border last:border-0 hover:bg-surface-3/30 transition-colors">
      <td class="py-3.5 px-4 flex items-center gap-3">
        <div class="w-9 h-9 rounded-full bg-brand/15 border border-brand/30 flex items-center justify-center text-xs font-bold text-brand shadow-glow shrink-0">
          ${(u.name||u.email||'U').slice(0,2).toUpperCase()}
        </div>
        <div class="min-w-0">
          <p class="font-semibold text-text-primary text-sm truncate">${u.name || 'Sem nome'}</p>
          <p class="text-xs text-text-muted truncate sm:hidden">${u.email}</p>
        </div>
      </td>
      <td class="py-3.5 px-4 text-text-secondary hidden sm:table-cell text-xs font-mono">${u.email}</td>
      <td class="py-3.5 px-4">
        <div class="flex flex-wrap gap-1.5">${rolesBadges}</div>
      </td>
      <td class="py-3.5 px-4 text-right">
        ${canEdit ? `
          <button onclick="abrirModalEditarRoles('${u.id}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-3 hover:bg-surface-4 text-text-primary border border-border transition-colors cursor-pointer">
            ${Icon('tune', 'text-[15px] text-brand')}
            <span>Modificar Cargos</span>
          </button>
        ` : `<span class="text-xs text-text-muted">Ativo</span>`}
      </td>
    </tr>`;
  }).join("");

  return `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div>
        <h3 class="font-bold text-lg text-text-primary flex items-center gap-2">
          ${Icon('manage_accounts', 'text-brand text-[24px]')}
          Gerenciamento de Membros e Cargos
        </h3>
        <p class="text-xs text-text-muted mt-0.5">Defina as permissões de acesso para os Espaços Combogó, Amana Labs e Host diretamente pelo painel.</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-xs text-text-muted bg-surface-2 border border-border px-3 py-1.5 rounded-lg font-medium">
          ${state.users.length} usuário(s) cadastrado(s)
        </span>
      </div>
    </div>
    <div class="bg-surface-2 border border-border rounded-xl overflow-hidden shadow-lg">
      <table class="w-full text-sm text-left">
        <thead class="bg-surface-3 text-text-muted text-xs uppercase font-semibold">
          <tr>
            <th class="py-3 px-4">Usuário</th>
            <th class="py-3 px-4 hidden sm:table-cell">E-mail</th>
            <th class="py-3 px-4">Cargos / Permissões Ativas</th>
            <th class="py-3 px-4 text-right">Ação</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">${rows.length ? rows : `<tr><td colspan="4" class="p-8 text-center text-text-muted text-xs">Nenhum usuário cadastrado no Firebase ainda.</td></tr>`}</tbody>
      </table>
    </div>`;
}

window.abrirModalEditarRoles = function(uidAlvo) {
  const u = state.users.find(x => x.id === uidAlvo);
  if (!u) return;
  let rawRoles = u.roles;
  if (!Array.isArray(rawRoles)) {
    rawRoles = [u.role || 'aluno'];
  }
  const currentRoles = rawRoles.map(r => (typeof r === 'string' ? r : (r?.name || r?.role || String(r || ''))).toLowerCase().trim());
  state.editingUserRoles = {
    id: u.id,
    name: u.name || u.email,
    email: u.email,
    roles: currentRoles
  };
  render();
};

window.fecharModalEditarRoles = function() {
  state.editingUserRoles = null;
  render();
};

window.salvarRolesUsuarioModal = async function(form) {
  if (!state.editingUserRoles) return;
  const uidAlvo = state.editingUserRoles.id;
  const formData = new FormData(form);
  const selectedRoles = formData.getAll('roles');
  
  if (!selectedRoles.length) {
    selectedRoles.push('aluno');
  }

  try {
    if (window.db && typeof window.doc === 'function') {
      const { updateDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
      await updateDoc(window.doc(window.db, "usuarios", uidAlvo), {
        roles: selectedRoles,
        role: selectedRoles[0]
      });
    }
    if (window.registrarLog) {
      window.registrarLog(`alterou as permissões de "${state.editingUserRoles.name}" para: ${selectedRoles.join(', ')}`);
    }
    toast(`Cargos de "${state.editingUserRoles.name}" atualizados com sucesso!`, "success");
    state.editingUserRoles = null;
    render();
  } catch(e) {
    console.error("Erro ao salvar roles:", e);
    toast("Erro ao atualizar cargos do usuário.", "error");
  }
};
function createSpace(){
  const rawName = prompt('Nome do novo espaço:', 'Novo espaço');
  if(!rawName?.trim()) return;
  const name = rawName.trim().normalize('NFC');

  let tenant = 'combogo';
  if (userIsHost() || (userCanAccessCombogo() && userCanAccessAmana())) {
    const esc = prompt('Para qual organização deseja criar este espaço?\n1 - Combogó\n2 - Amana', '1');
    tenant = (esc === '2' || esc?.toLowerCase() === 'amana') ? 'amana' : 'combogo';
  } else if (userCanAccessAmana() && !userCanAccessCombogo()) {
    tenant = 'amana';
  }

  const id = `space-${uid()}`;
  const espacoObj = { id, name, icon:'folder', color:'brand', tenant, locked:false, timestamp: Date.now() };
  state.spaces.push(espacoObj);
  toast(`Espaço “${name}” (${tenant==='amana'?'Amana':'Combogó'}) criado`, 'success');
  render();

  if (window.salvarEspacoNoFirestore) {
    window.salvarEspacoNoFirestore(espacoObj);
  }
}

function Screen_AdminSpaces(){
  const rows = state.spaces.map(s=>{
    const spaceItems = state.files.filter(f=>f.space===s.id && !f.trashed);
    const count = spaceItems.length;
    const usedBytes = usedStorage(spaceItems);
    const pct = Math.min(100, Math.round(usedBytes / TOTAL_STORAGE * 100));
    return `
    <div class="bg-surface-2 border border-border rounded-xl p-4">
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-lg bg-surface-3 flex items-center justify-center">${Icon(s.icon,"text-[18px]")}</div>
        <div class="flex-1"><p class="text-sm font-medium flex items-center gap-1">${s.name}${s.locked?Icon('lock','text-brand text-[15px]'):''}${s.tenant==='amana'?' <span class="text-[10px] text-success bg-success/10 px-1.5 py-0.5 rounded">Amana</span>':''}</p><p class="text-xs text-text-muted">${count} itens · ${formatStorage(usedBytes)} usados de ${formatStorage(TOTAL_STORAGE)}</p></div>
        ${Button({label:s.locked?'Liberar':'Somente ADM', icon:s.locked?'lock_open':'lock', variant:'secondary', extra:'text-xs px-3 py-1.5', onclick:`toggleExclusiveAccess('space','${s.id}')`})}
      </div>
      <div class="flex items-center justify-between text-xs text-text-muted mb-1.5"><span>Armazenamento</span><span>${pct}%</span></div>
      <div class="w-full h-1.5 bg-surface-3 rounded-full overflow-hidden"><div class="h-full bg-brand rounded-full" style="width:${pct}%"></div></div>
    </div>`;
  }).join("");
  return `
    <div class="flex items-center justify-between gap-3 mb-4"><div><h3 class="font-semibold">Espaços</h3><p class="text-xs text-text-muted mt-0.5">Gerencie os espaços da plataforma.</p></div>${Button({label:'Novo espaço', icon:'add', onclick:'createSpace()'})}</div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${rows}</div>`;
}

function Screen_AdminStorage(){
  // Inclui todos os itens ativos (arquivos, pastas e subpastas) presentes no armazenamento do MacMini
  const allPhysicalItems = state.files.filter(f => !f.trashed);
  const allFiles = allPhysicalItems.filter(f => f.type === 'file');
  const allFolders = allPhysicalItems.filter(f => f.type === 'folder');

  const usedBytes = usedStorage(allFiles);
  const totalDiskQuota = (window.macminiStorageEstimate && window.macminiStorageEstimate.quota) ? window.macminiStorageEstimate.quota : TOTAL_STORAGE;
  const used = Math.min(100, Math.round(usedBytes / totalDiskQuota * 100));
  
  const q = (state.storageQuery || '').toLowerCase().trim();
  const spaceFilter = state.storageSpaceFilter || 'all';
  const typeFilter = state.storageTypeFilter || 'all'; // 'all', 'file', 'folder'
  const viewMode = state.storageViewMode || 'hierarchical'; // 'hierarchical' | 'flat'
  const currentFolderId = state.storageFolderId || null;
  const sortCol = state.storageSortCol || 'name';
  const sortDir = state.storageSortDir || 'asc';
  const dirFactor = sortDir === 'asc' ? 1 : -1;

  let visibleItems = allPhysicalItems.filter(f => {
    const matchQuery = !q || f.name.toLowerCase().includes(q) || getItemPath(f).toLowerCase().includes(q);
    const matchSpace = spaceFilter === 'all' || (spaceFilter === 'root' ? !f.space : f.space === spaceFilter);
    const matchType = typeFilter === 'all' || f.type === typeFilter;

    // Se estiver pesquisando, pesquisa em toda a base
    if (q) return matchQuery && matchSpace && matchType;

    // Modo Hierárquico (Pastas Organizadas)
    if (viewMode === 'hierarchical') {
      if (currentFolderId) {
        return f.parent === currentFolderId && matchType;
      } else {
        const isRootItem = !f.parent || (spaceFilter !== 'all' && spaceFilter !== 'root' && f.space === spaceFilter && !f.parent);
        return isRootItem && matchSpace && matchType;
      }
    }

    return matchQuery && matchSpace && matchType;
  });

  // Ordenação das Colunas
  visibleItems.sort((a, b) => {
    if (sortCol === 'name') {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) * dirFactor;
    } else if (sortCol === 'size') {
      const szA = a.type === 'folder' ? usedStorage(state.files.filter(x => x.parent === a.id && !x.trashed)) : (a.rawBytes || storageBytes(a.size));
      const szB = b.type === 'folder' ? usedStorage(state.files.filter(x => x.parent === b.id && !x.trashed)) : (b.rawBytes || storageBytes(b.size));
      return (szA - szB) * dirFactor;
    } else if (sortCol === 'path') {
      return getItemPath(a).localeCompare(getItemPath(b), undefined, { sensitivity: 'base' }) * dirFactor;
    } else if (sortCol === 'modified') {
      return ((a.timestamp || 0) - (b.timestamp || 0)) * dirFactor;
    } else if (sortCol === 'owner') {
      return (a.owner || '').localeCompare(b.owner || '', undefined, { sensitivity: 'base' }) * dirFactor;
    }
    return 0;
  });

  const selectedCount = (state.storageSelection || []).filter(id => visibleItems.some(f => f.id === id)).length;
  const trashedBytes = usedStorage(state.files.filter(f => f.trashed && f.type === 'file'));

  function sortIcon(colName) {
    if (sortCol !== colName) return Icon('swap_vert', 'text-[14px] opacity-40 group-hover:opacity-100');
    return sortDir === 'asc' ? Icon('arrow_upward', 'text-[14px] text-brand') : Icon('arrow_downward', 'text-[14px] text-brand');
  }

  // Breadcrumbs da Aba de Armazenamento
  const storageCrumbs = [`<button onclick="navigateStorageBreadcrumb(null)" class="hover:text-text-primary ${!currentFolderId ? 'text-text-primary font-semibold' : 'text-brand font-medium'} flex items-center gap-1">${Icon('hard_drive','text-[15px]')} Raiz do Armazenamento</button>`];
  if (currentFolderId) {
    const chain = [];
    let cur = state.files.find(f => f.id === currentFolderId);
    while (cur) {
      chain.unshift(cur);
      cur = state.files.find(f => f.id === cur.parent);
    }
    chain.forEach((fld, idx) => {
      const isLast = idx === chain.length - 1;
      storageCrumbs.push(`<button onclick="navigateStorageBreadcrumb('${fld.id}')" class="${isLast ? 'text-text-primary font-semibold' : 'text-brand hover:text-text-primary'}">${fld.name}</button>`);
    });
  }

  const rows = visibleItems.map(f => {
    const isFolder = f.type === 'folder';
    const childrenIds = isFolder ? coletarIdsFilhosRecursivo(f.id) : [];
    const directChildren = isFolder ? state.files.filter(x => x.parent === f.id && !x.trashed) : [];
    const recursiveFiles = isFolder ? state.files.filter(x => childrenIds.includes(x.id) && x.type === 'file' && !x.trashed) : [];
    const folderBytes = isFolder ? usedStorage(recursiveFiles) : 0;
    const sizeDisplay = isFolder ? (childrenIds.length ? `${childrenIds.length} subitens (${formatStorage(folderBytes)})` : 'Pasta vazia') : f.size;
    const fullPath = getItemPath(f);
    const isSelected = (state.storageSelection || []).includes(f.id);

    return `
    <tr class="border-b border-border last:border-0 hover:bg-surface-3/50 transition-colors ${isSelected ? 'bg-brand/5' : ''}">
      <td class="py-3 px-3">
        <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleStorageItemSelection('${f.id}', this.checked)" aria-label="Selecionar ${f.name}" class="rounded border-border bg-surface text-brand focus:ring-brand cursor-pointer"/>
      </td>
      <td class="py-3 px-3">
        <div class="flex items-center gap-2.5 min-w-[200px] cursor-pointer" onclick="${isFolder ? `openStorageFolder('${f.id}')` : `openPreview('${f.id}')`}">
          ${Icon(fileIcon(f), `text-[20px] shrink-0 ${isFolder ? 'text-brand' : 'text-text-secondary'}`)}
          <div class="min-w-0">
            <p class="font-medium text-text-primary truncate text-xs sm:text-sm hover:text-brand transition-colors flex items-center gap-2">
              ${f.name}
              ${isFolder ? `<span class="px-1.5 py-0.2 rounded text-[10px] bg-brand/10 text-brand font-normal">${directChildren.length} direto(s)</span>` : ''}
            </p>
            <p class="text-[10px] text-text-muted sm:hidden truncate">${fullPath}</p>
          </div>
        </div>
      </td>
      <td class="py-3 px-3 whitespace-nowrap">
        <span class="px-2 py-0.5 rounded text-[11px] font-mono ${isFolder ? 'bg-surface-3 text-text-muted' : 'bg-brand/10 text-brand font-medium'}">
          ${sizeDisplay}
        </span>
      </td>
      <td class="py-3 px-3 text-text-secondary whitespace-nowrap text-xs">
        <span class="max-w-[220px] truncate block text-text-muted" title="${fullPath}">${fullPath}</span>
      </td>
      <td class="py-3 px-3 text-text-secondary whitespace-nowrap text-xs">${f.modified || 'hoje'}</td>
      <td class="py-3 px-3 text-text-secondary whitespace-nowrap text-xs">${f.owner || 'MacMini Host'}</td>
      <td class="py-3 px-3 text-right whitespace-nowrap">
        <div class="flex items-center justify-end gap-1">
          ${isFolder ? `
            <button title="Abrir pasta no armazenamento" onclick="openStorageFolder('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
              ${Icon('folder_open', 'text-[18px]')}
            </button>
            <button title="Baixar pasta" onclick="downloadEntity('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
              ${Icon('download', 'text-[18px]')}
            </button>
          ` : `
            <button title="Baixar arquivo" onclick="downloadEntity('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
              ${Icon('download', 'text-[18px]')}
            </button>
          `}
          <button title="Mover item" onclick="openMoveModal('${f.id}')" class="p-1.5 rounded hover:bg-surface-3 text-text-secondary hover:text-brand cursor-pointer">
            ${Icon('drive_file_move', 'text-[18px]')}
          </button>
          <button title="Mover para lixeira" onclick="if(confirm('Mover “${f.name}” para a lixeira?')) trashFile('${f.id}')" class="p-1.5 rounded text-error hover:bg-error/10 cursor-pointer">
            ${Icon('delete', 'text-[18px]')}
          </button>
        </div>
      </td>
    </tr>`;
  }).join('');

  return `
  <div class="bg-surface-2 border border-border rounded-xl p-6 max-w-2xl mb-6">
    <div class="flex items-center justify-between mb-2">
      <p class="text-sm text-text-secondary flex items-center gap-2 font-medium">
        ${Icon('hard_drive', 'text-brand text-[18px]')}
        Espaço em Disco (${window.hostDirHandle ? window.hostDirHandle.name : (localStorage.getItem('combodrive_saved_folder_name') || 'Pasta MacMini')})
      </p>
      <p class="text-sm font-medium">${formatStorage(usedBytes)} de ${formatStorage(totalDiskQuota)} (${used}%)</p>
    </div>
    <div class="w-full h-2.5 bg-surface-3 rounded-full overflow-hidden mb-6"><div class="h-full bg-brand rounded-full transition-all duration-300" style="width:${used}%"></div></div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
      <div><p class="text-text-muted text-xs mb-1">Arquivos</p><p class="font-semibold">${allFiles.length} (${formatStorage(usedBytes)})</p></div>
      <div><p class="text-text-muted text-xs mb-1">Pastas / Subpastas</p><p class="font-semibold">${allFolders.length}</p></div>
      <div><p class="text-text-muted text-xs mb-1">Lixeira</p><p class="font-semibold">${formatStorage(trashedBytes)}</p></div>
      <div><p class="text-text-muted text-xs mb-1">Espaço Livre</p><p class="font-semibold text-success">${formatStorage(Math.max(0,totalDiskQuota-usedBytes))}</p></div>
    </div>
  </div>

  <section class="bg-surface-2 border border-border rounded-xl overflow-hidden shadow-lg">
    <!-- Barra Superior com Filtros, Modo de Visualização e Busca -->
    <div class="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-surface-2/80">
      <div>
        <h3 class="font-semibold text-text-primary">Itens Físicos do MacMini</h3>
        <p id="storage-count-label" class="text-xs text-text-muted mt-0.5">${visibleItems.length} de ${allPhysicalItems.length} itens listados</p>
      </div>

      ${selectedCount > 0 ? `
        <div class="flex items-center gap-3 bg-brand/10 border border-brand/30 px-3 py-1.5 rounded-lg text-xs fade-in">
          <span class="font-semibold text-brand">${selectedCount} item(ns) selecionado(s)</span>
          <button onclick="deleteSelectedStorageItems()" class="px-3 py-1 bg-error hover:bg-error/80 text-white font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer">
            ${Icon('delete', 'text-[15px]')} Mover para Lixeira
          </button>
        </div>
      ` : ''}
      
      <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <!-- Modo de Visualização: Organizado por Pastas vs Lista Plana -->
        <div class="flex items-center bg-surface border border-border rounded-lg p-0.5">
          <button onclick="state.storageViewMode='hierarchical';render()" class="px-2.5 py-1 text-xs rounded font-medium transition-colors ${viewMode==='hierarchical'?'bg-brand text-white':'text-text-muted hover:text-text-primary'}">
            Pastas
          </button>
          <button onclick="state.storageViewMode='flat';render()" class="px-2.5 py-1 text-xs rounded font-medium transition-colors ${viewMode==='flat'?'bg-brand text-white':'text-text-muted hover:text-text-primary'}">
            Plano
          </button>
        </div>

        <!-- Filtro por Tipo -->
        <select onchange="state.storageTypeFilter=this.value;render()" class="bg-surface border border-border rounded-lg px-2.5 py-2 text-xs focus:border-brand outline-none text-text-primary cursor-pointer">
          <option value="all" ${typeFilter==='all'?'selected':''}>Todos os tipos</option>
          <option value="file" ${typeFilter==='file'?'selected':''}>Apenas Arquivos</option>
          <option value="folder" ${typeFilter==='folder'?'selected':''}>Pastas e Subpastas</option>
        </select>

        <!-- Filtro por Espaço -->
        <select onchange="state.storageSpaceFilter=this.value;state.storageFolderId=null;render()" class="bg-surface border border-border rounded-lg px-2.5 py-2 text-xs focus:border-brand outline-none text-text-primary cursor-pointer">
          <option value="all" ${spaceFilter==='all'?'selected':''}>Todos os locais</option>
          <option value="root" ${spaceFilter==='root'?'selected':''}>Meu Drive (Raiz)</option>
          ${state.spaces.map(s=>`<option value="${s.id}" ${spaceFilter===s.id?'selected':''}>${s.name}</option>`).join('')}
        </select>

        <!-- Campo de Pesquisa Fluída -->
        <div class="relative flex-1 sm:w-56">
          ${Icon('search','absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-[16px]')}
          <input id="storage-search-input" value="${state.storageQuery||''}" oninput="updateStorageSearch(this.value)" placeholder="Buscar nome ou caminho..." class="w-full bg-surface border border-border rounded-lg pl-8 pr-3 py-2 text-xs focus:border-brand outline-none text-text-primary"/>
        </div>
      </div>
    </div>

    <!-- Navegação por Pastas no Armazenamento (Breadcrumb) -->
    ${(viewMode === 'hierarchical' && !q) ? `
      <div class="flex items-center gap-2 px-4 py-2 bg-surface-3/40 border-b border-border text-xs flex-wrap">
        ${storageCrumbs.join(`<span class="text-text-muted/50">/</span>`)}
      </div>
    ` : ''}

    <!-- Tabela com Ordenação nas Colunas e Seleção Múltipla -->
    <div class="overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-surface-3/60 text-text-muted text-xs uppercase tracking-wider select-none">
          <tr>
            <th class="py-2.5 px-3 w-10">
              <input type="checkbox" ${selectedCount === visibleItems.length && visibleItems.length > 0 ? 'checked' : ''} onchange="toggleAllStorageItems(this.checked)" class="rounded border-border bg-surface text-brand focus:ring-brand cursor-pointer"/>
            </th>
            <th class="py-2.5 px-3 cursor-pointer group hover:text-text-primary transition-colors" onclick="toggleStorageSort('name')">
              <div class="flex items-center gap-1"><span>Nome do Item</span>${sortIcon('name')}</div>
            </th>
            <th class="py-2.5 px-3 cursor-pointer group hover:text-text-primary transition-colors" onclick="toggleStorageSort('size')">
              <div class="flex items-center gap-1"><span>Tamanho / Conteúdo</span>${sortIcon('size')}</div>
            </th>
            <th class="py-2.5 px-3 cursor-pointer group hover:text-text-primary transition-colors" onclick="toggleStorageSort('path')">
              <div class="flex items-center gap-1"><span>Local no MacMini</span>${sortIcon('path')}</div>
            </th>
            <th class="py-2.5 px-3 cursor-pointer group hover:text-text-primary transition-colors" onclick="toggleStorageSort('modified')">
              <div class="flex items-center gap-1"><span>Modificado</span>${sortIcon('modified')}</div>
            </th>
            <th class="py-2.5 px-3 cursor-pointer group hover:text-text-primary transition-colors" onclick="toggleStorageSort('owner')">
              <div class="flex items-center gap-1"><span>Responsável</span>${sortIcon('owner')}</div>
            </th>
            <th class="py-2.5 px-3 text-right">Ações</th>
          </tr>
        </thead>
        <tbody id="storage-table-body">
          ${rows || `<tr><td colspan="7" class="p-8 text-center text-text-muted text-xs">Nenhum arquivo ou pasta encontrado no MacMini.</td></tr>`}
        </tbody>
      </table>
    </div>
  </section>`;
}

function Screen_AdminLogs(){
  const rows = state.logs.map(l=>`
    <div class="flex items-start gap-3 py-3 border-b border-border last:border-0">
      <div class="w-8 h-8 rounded-full bg-surface-3 flex items-center justify-center shrink-0">${Icon("history_edu","text-[16px] text-brand")}</div>
      <div class="flex-1 min-w-0">
        <p class="text-sm"><span class="font-semibold text-text-primary">${l.who || 'Sistema'}</span> <span class="text-text-secondary">${l.action}</span></p>
        <span class="text-[11px] text-text-muted">${l.when || 'agora'}</span>
      </div>
    </div>`).join("");
  return `
    <div class="flex items-center justify-between mb-4">
      <div>
        <h3 class="font-semibold">Registros de Auditoria (Logs)</h3>
        <p class="text-xs text-text-muted">Histórico de ações e transferências no ComboDrive.</p>
      </div>
      ${userIsHost() ? Button({label:"Limpar Registros", icon:"delete_sweep", variant:"secondary", extra:"text-xs px-3 py-1.5", onclick:"limparLogsFirestore()"}) : ''}
    </div>
    <div class="bg-surface-2 border border-border rounded-xl px-4 py-2">${rows.length ? rows : `<div class="p-8 text-center text-text-muted text-sm">Nenhum registro ainda.</div>`}</div>`;
}

function Screen_Settings(){
  return `
  <div class="max-w-lg flex flex-col gap-6">
    <div class="bg-surface-2 border border-border rounded-xl p-5">
      <h3 class="font-semibold mb-4">Perfil</h3>
      <form onsubmit="event.preventDefault(); const fd=new FormData(this); state.auth.user.name=fd.get('name'); state.auth.user.email=fd.get('email'); state.auth.user.initials=fd.get('name').split(' ').map(n=>n[0]).join('').toUpperCase(); toast('Configurações salvas','success'); render();" class="flex flex-col gap-3">
        <div><label class="text-xs text-text-secondary mb-1 block">Nome</label><input name="name" value="${state.auth.user.name}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm focus:border-brand outline-none"/></div>
        <div><label class="text-xs text-text-secondary mb-1 block">E-mail</label><input name="email" value="${state.auth.user.email}" class="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm focus:border-brand outline-none"/></div>
        <button type="submit" class="self-start mt-1 bg-brand hover:bg-brand-hover text-white text-sm font-medium px-4 py-2 rounded-lg">Salvar alterações</button>
      </form>
    </div>
    <div class="bg-surface-2 border border-border rounded-xl p-5">
      <h3 class="font-semibold mb-1">Zona de risco</h3>
      <p class="text-xs text-text-muted mb-3">Ações abaixo são permanentes.</p>
      ${Button({label:"Esvaziar lixeira", icon:"delete_forever", variant:"danger", onclick:"if(confirm('Esvaziar a lixeira?')){state.files=state.files.filter(f=>!f.trashed); toast('Lixeira esvaziada','success'); render();}"})}
    </div>
  </div>`;
}

/* ---------- TELA: DOWNLOAD EXTERNO DINÂMICO ---------- */
function Screen_Share(token){
  let file = state.files.find(x => x.id === token);

  // Se o arquivo ainda não foi carregado (visitante público sem login), busca metadados no Firestore e via P2P
  if (!file && token) {
    if (typeof window.carregarItemCompartilhadoPublico === 'function') {
      window.carregarItemCompartilhadoPublico(token);
    }
    if (window.p2pState && window.p2pState.conexaoAoHost && window.p2pState.conexaoAoHost.open) {
      window.p2pState.conexaoAoHost.send({ tipo: 'REQUEST_INFO', token });
    }
  }

  const isFolder = file ? file.type === 'folder' : false;
  const fileName = file ? file.name : (state.share.fileName || "Carregando arquivo...");
  const fileSize = file ? (isFolder ? 'Pasta Compartilhada' : file.size) : (state.share.size || "—");
  const fileOwner = file ? (file.owner || "MacMini Host") : (state.share.sharedBy || "Equipe Combogó");
  const ext = file ? (isFolder ? 'PASTA' : fileExtension(file)) : "—";
  let actionArea = '';
  if (state.uploadStatus && state.uploadStatus.idArquivo === token) {
    actionArea = `
      <div class="w-full bg-surface-3 border border-brand/40 rounded-xl p-4 flex flex-col gap-2">
        <div class="flex items-center justify-between text-xs font-semibold">
          <span class="text-brand flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-brand animate-pulse"></span> Baixando do MacMini...</span>
          <span id="share-progress-percent" class="text-text-primary font-mono">${state.uploadStatus.progress}%</span>
        </div>
        <div class="w-full bg-surface-2 rounded-full h-2.5 overflow-hidden">
          <div id="share-progress-bar" class="bg-brand h-full transition-all duration-150" style="width: ${state.uploadStatus.progress}%"></div>
        </div>
      </div>`;
  } else {
    actionArea = `
      <button id="btn-share-download" onclick="downloadEntity('${token}')" ontouchend="downloadEntity('${token}')" class="w-full bg-brand hover:bg-brand-hover focus:ring-2 focus:ring-brand focus:ring-opacity-50 text-white font-bold py-3.5 px-5 rounded-xl flex items-center justify-center gap-2 transition-all duration-200 transform active:scale-[0.98] shadow-glow group cursor-pointer text-base select-none">
        ${Icon(isFolder ? "folder" : "download","text-[22px] transition-transform group-hover:-translate-y-0.5")} ${isFolder ? 'Baixar Pasta Completa' : 'Baixar Arquivo'}
      </button>`;
  }

  return `
  <div class="min-h-screen flex items-center justify-center p-4 md:p-8 relative overflow-hidden">
    <div class="ambient-glow"></div>
    <main class="w-full max-w-[480px] bg-surface-2 border border-border rounded-xl shadow-2xl relative z-10 flex flex-col">
      <header class="p-6 pb-0 flex justify-center w-full">
        ${BrandLogo('text-[31px] font-bold')}
      </header>
      <div class="p-8 flex flex-col items-center text-center">
        <div class="w-32 h-32 bg-surface-3 rounded-full flex items-center justify-center mb-6 shadow-inner border border-border relative">
          <div class="absolute inset-0 rounded-full border border-border opacity-50 scale-110"></div>
          <div class="absolute inset-0 rounded-full border border-border opacity-25 scale-125"></div>
          ${Icon(file ? fileIcon(file) : (isFolder ? "folder_zip" : "description"), `text-[64px] text-brand icon-fill`)}
        </div>
        <h2 class="text-xl font-bold mb-1 truncate w-full px-2 text-text-primary" title="${fileName}">${fileName}</h2>
        <div class="flex items-center gap-2 text-sm text-text-secondary">
          <span class="text-xs uppercase tracking-wider">${fileSize}</span>
          <span class="w-1 h-1 rounded-full bg-border-hover"></span>
          <span class="text-xs uppercase font-mono">${ext}</span>
        </div>
        <div class="w-full h-px bg-border my-6"></div>
        <div class="flex flex-col gap-3 w-full text-left mb-6">
          <div class="flex items-center gap-3 bg-surface p-2.5 rounded-lg border border-border">
            <div class="w-10 h-10 rounded-full bg-surface-3 flex items-center justify-center text-brand">${Icon("person","text-text-secondary")}</div>
            <div class="flex flex-col"><span class="text-[11px] uppercase tracking-wide text-text-secondary">Compartilhado por</span><span class="text-sm font-medium text-text-primary">${fileOwner}</span></div>
          </div>
          <div class="flex items-center gap-3 bg-surface p-2.5 rounded-lg border border-border">
            <div class="w-10 h-10 rounded-full bg-surface-3 flex items-center justify-center text-brand">${Icon("security","text-text-secondary")}</div>
            <div class="flex flex-col"><span class="text-[11px] uppercase tracking-wide text-text-secondary">Integridade do Arquivo</span><span class="text-xs font-mono truncate max-w-[260px] text-text-muted">${file?.sha256 || 'Verificação P2P / MacMini Ativa'}</span></div>
          </div>
        </div>
        ${actionArea}
      </div>
    </main>
  </div>`;
}
function startShareDownload(){
  const s = state.share;
  if(Date.now() > s.expiresAt) { s.downloadState="expired"; render(); return; }
  s.downloadState = "downloading"; s.progress = 0;
  render();
  const btn = setInterval(()=>{
    s.progress = Math.min(100, s.progress + Math.round(8 + Math.random()*14));
    const btnEl = document.querySelector('#app footer button');
    if(btnEl) btnEl.innerHTML = `${Icon("progress_activity","animate-spin text-[18px]")} Baixando... ${s.progress}%`;
    if(s.progress >= 100){
      clearInterval(btn);
      s.downloadState = "done";
      toast(`"${s.fileName}" baixado com sucesso`, "success");
      render();
    }
  }, 220);
}
function restartShareDownload(){ state.share.downloadState="idle"; render(); }

function Screen_404(){
  return `
  <div class="min-h-screen flex flex-col items-center justify-center text-center p-6">
    ${Icon("error","text-[48px] text-text-muted mb-3")}
    <h1 class="text-xl font-semibold mb-1">Página não encontrada</h1>
    <p class="text-text-muted text-sm mb-4">Essa tela ainda não existe ou o link está incorreto.</p>
    ${Button({label:"Ir para o Dashboard", onclick:"navigate('/dashboard')"})}
  </div>`;
}

/* ---------- RENDER PRINCIPAL ---------- */
function render(){
  const path = currentPath();
  const match = matchRoute(path);
  const app = document.getElementById("app");

  if(!match){ app.innerHTML = Screen_404(); return; }
  const { route, params } = match;

  let html = "";
  switch(route.path){
    case "/share/:token": html = Screen_Share(params.token); break;
    case "/dashboard": html = Shell("Dashboard", Screen_Dashboard(), path); break;
    case "/spaces/:id": {
      const sp = state.spaces.find(s=>s.id===params.id);
      html = sp ? Shell(sp.name, Screen_Space(params.id), `/spaces/${params.id}`) : Screen_404();
      break;
    }
    case "/files": html = Shell("Arquivos", Screen_Files(), path); break;
    case "/search": html = Shell("Pesquisa", Screen_Search(), path); break;
    case "/favorites": html = Shell("Favoritos", Screen_Filtered("favorites"), path); break;
    case "/shared": html = Shell("Compartilhados", Screen_Filtered("shared"), path); break;
    case "/trash": html = Shell("Lixeira", Screen_Trash(), path); break;
    case "/admin/spaces": html = Shell("Espaços", Screen_AdminSpaces(), path); break;
    case "/admin/storage": html = Shell("Armazenamento", Screen_AdminStorage(), path); break;
    case "/admin/logs": html = Shell("Registros", Screen_AdminLogs(), path); break;
    case "/admin/users": html = Shell("Usuários e Cargos", Screen_AdminUsers(), path); break;
    default: html = Screen_404();
  }
  const preview = state.previewFileId ? state.files.find(f=>f.id===state.previewFileId) : null;
  const modalsHtml = `
    <!-- MODAL PERFIL COMBODRIVE -->
    <div class="modal-overlay ${state.showModalPerfil ? 'flex' : 'hidden'} fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm p-4 items-center justify-center" onclick="if(event.target===this)fecharModalPerfilComboDrive()">
      <div class="modal-content w-full max-w-lg bg-surface-2 border border-border rounded-xl shadow-2xl p-6 relative">
        <button onclick="fecharModalPerfilComboDrive()" class="absolute top-4 right-4 p-1.5 text-text-muted hover:text-text-primary rounded-lg">${Icon('close','text-[20px]')}</button>
        <h3 class="font-bold text-lg mb-4 flex items-center gap-2 text-text-primary">
          ${Icon('person','text-brand text-[22px]')} Meu Perfil
        </h3>
        <form onsubmit="event.preventDefault(); salvarPerfilComboDrive(this);" class="flex flex-col gap-4">
          <div>
            <label class="text-xs text-text-secondary mb-1 block">Nome de Exibição</label>
            <input name="name" value="${state.auth.user.name || ''}" class="w-full bg-surface border border-border rounded-lg px-3.5 py-2.5 text-sm focus:border-brand outline-none text-text-primary"/>
          </div>
          <div>
            <label class="text-xs text-text-secondary mb-1 block">E-mail</label>
            <input value="${state.auth.user.email || ''}" disabled class="w-full bg-surface-3 border border-border rounded-lg px-3.5 py-2.5 text-sm text-text-muted cursor-not-allowed"/>
          </div>
          <div>
            <label class="text-xs text-text-secondary mb-1 block">Cargos / Permissões</label>
            <div class="flex flex-wrap items-center gap-1.5 p-2 bg-surface rounded-lg border border-border">
              ${(state.auth.user.roles || [state.auth.user.role || 'aluno']).map(formatarRoleBadgeHTML).join(' ')}
            </div>
          </div>

          <!-- SEÇÃO RETRÁTIL SENSÍVEL (ZONA DE PERIGO) -->
          <details class="border border-error/30 rounded-lg bg-error/5 overflow-hidden text-left">
            <summary class="p-3 text-xs font-semibold text-error cursor-pointer select-none flex items-center justify-between hover:bg-error/10 transition-colors">
              <span class="flex items-center gap-1.5">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                Área Sensível (Zona de Perigo)
              </span>
              <span class="text-[11px] text-text-muted font-normal">Clique para expandir</span>
            </summary>
            <div class="p-3 border-t border-error/20 bg-surface-3/30 text-xs">
              <p class="text-text-muted text-[11px] mb-3 leading-relaxed">
                A exclusão da conta é permanente e irreversível. Todos os seus dados de perfil, credenciais e acessos serão removidos do Firebase.
              </p>
              <button type="button" onclick="deletarContaComboDrive()" class="w-full py-2 px-3 bg-error/15 hover:bg-error/25 border border-error text-error rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                Deletar Minha Conta Permanentemente
              </button>
            </div>
          </details>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-border mt-2">
            <button type="button" onclick="fecharModalPerfilComboDrive()" class="px-4 py-2 rounded-lg bg-surface-3 hover:bg-surface-4 text-text-secondary text-sm font-medium">Cancelar</button>
            <button type="submit" class="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-glow">Salvar Alterações</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL EDITAR CARGOS DE USUÁRIO (HOST/ADMIN) -->
    <div class="modal-overlay ${state.editingUserRoles ? 'flex' : 'hidden'} fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm p-4 items-center justify-center" onclick="if(event.target===this)fecharModalEditarRoles()">
      <div class="modal-content w-full max-w-md bg-surface-2 border border-border rounded-2xl shadow-2xl p-6 relative">
        <button onclick="fecharModalEditarRoles()" class="absolute top-4 right-4 p-1.5 text-text-muted hover:text-text-primary rounded-lg">${Icon('close','text-[20px]')}</button>
        <div class="flex items-center gap-3 mb-4">
          <div class="w-10 h-10 rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand shadow-glow shrink-0">
            ${Icon('badge', 'text-[22px]')}
          </div>
          <div>
            <h3 class="font-bold text-base text-text-primary">Editar Cargos de Acesso</h3>
            <p class="text-xs text-text-muted">${state.editingUserRoles?.name || ''} (${state.editingUserRoles?.email || ''})</p>
          </div>
        </div>

        <form onsubmit="event.preventDefault(); salvarRolesUsuarioModal(this);" class="flex flex-col gap-4">
          <div class="text-xs text-text-muted mb-1">
            Selecione as organizações e permissões para este membro:
          </div>

          <div class="flex flex-col gap-2.5 bg-surface-3/50 p-3.5 rounded-xl border border-border">
            <!-- Opção Host -->
            <label class="flex items-center justify-between p-2.5 rounded-lg bg-surface-2 border border-border hover:border-purple-500/50 cursor-pointer transition-colors">
              <div class="flex items-center gap-2.5">
                <input type="checkbox" name="roles" value="host" ${state.editingUserRoles?.roles?.includes('host') ? 'checked' : ''} class="w-4 h-4 rounded text-brand accent-brand cursor-pointer"/>
                <div>
                  <div class="text-xs font-bold text-purple-400">HOST MACMINI</div>
                  <div class="text-[10px] text-text-muted">Acesso irrestrito a todas as pastas locais do MacMini</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30 uppercase">Host</span>
            </label>

            <!-- Opção Adm Combogó -->
            <label class="flex items-center justify-between p-2.5 rounded-lg bg-surface-2 border border-border hover:border-error/50 cursor-pointer transition-colors">
              <div class="flex items-center gap-2.5">
                <input type="checkbox" name="roles" value="adm" ${state.editingUserRoles?.roles?.includes('adm') ? 'checked' : ''} class="w-4 h-4 rounded text-brand accent-brand cursor-pointer"/>
                <div>
                  <div class="text-xs font-bold text-error">ADMINISTRADOR COMBOGÓ</div>
                  <div class="text-[10px] text-text-muted">Gestão total dos espaços e arquivos Combogó</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-error/20 text-error border border-error/30 uppercase">Adm</span>
            </label>

            <!-- Opção Membro Combogó -->
            <label class="flex items-center justify-between p-2.5 rounded-lg bg-surface-2 border border-border hover:border-brand/50 cursor-pointer transition-colors">
              <div class="flex items-center gap-2.5">
                <input type="checkbox" name="roles" value="combogo" ${state.editingUserRoles?.roles?.includes('combogo') ? 'checked' : ''} class="w-4 h-4 rounded text-brand accent-brand cursor-pointer"/>
                <div>
                  <div class="text-xs font-bold text-brand">EQUIPE COMBOGÓ</div>
                  <div class="text-[10px] text-text-muted">Acesso aos projetos e arquivos do time Combogó</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-brand/20 text-brand border border-brand/30 uppercase">Combogó</span>
            </label>

            <!-- Opção Adm Amana -->
            <label class="flex items-center justify-between p-2.5 rounded-lg bg-surface-2 border border-border hover:border-success/50 cursor-pointer transition-colors">
              <div class="flex items-center gap-2.5">
                <input type="checkbox" name="roles" value="admAmana" ${state.editingUserRoles?.roles?.includes('admamana') ? 'checked' : ''} class="w-4 h-4 rounded text-brand accent-brand cursor-pointer"/>
                <div>
                  <div class="text-xs font-bold text-success">ADMINISTRADOR AMANA LABS</div>
                  <div class="text-[10px] text-text-muted">Gestão total dos espaços e arquivos Amana</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-success/20 text-success border border-success/30 uppercase">Adm Amana</span>
            </label>

            <!-- Opção Membro Amana -->
            <label class="flex items-center justify-between p-2.5 rounded-lg bg-surface-2 border border-border hover:border-emerald-500/50 cursor-pointer transition-colors">
              <div class="flex items-center gap-2.5">
                <input type="checkbox" name="roles" value="amana" ${state.editingUserRoles?.roles?.includes('amana') ? 'checked' : ''} class="w-4 h-4 rounded text-brand accent-brand cursor-pointer"/>
                <div>
                  <div class="text-xs font-bold text-emerald-400">EQUIPE AMANA LABS</div>
                  <div class="text-[10px] text-text-muted">Acesso aos projetos e arquivos do time Amana</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase">Amana</span>
            </label>

            <!-- Opção Aluno / Membro Comum -->
            <label class="flex items-center justify-between p-2.5 rounded-lg bg-surface-2 border border-border hover:border-text-muted/50 cursor-pointer transition-colors">
              <div class="flex items-center gap-2.5">
                <input type="checkbox" name="roles" value="aluno" ${state.editingUserRoles?.roles?.includes('aluno') ? 'checked' : ''} class="w-4 h-4 rounded text-brand accent-brand cursor-pointer"/>
                <div>
                  <div class="text-xs font-bold text-text-primary">ALUNO / MEMBRO GERAL</div>
                  <div class="text-[10px] text-text-muted">Acesso padrão aos arquivos compartilhados</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-4 text-text-muted uppercase">Aluno</span>
            </label>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-border mt-2">
            <button type="button" onclick="fecharModalEditarRoles()" class="px-4 py-2 rounded-xl bg-surface-3 hover:bg-surface-4 text-text-secondary text-xs font-semibold cursor-pointer">Cancelar</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold shadow-glow cursor-pointer">Salvar Cargos no Firebase</button>
          </div>
        </form>
      </div>
    </div>`;

  app.innerHTML = html + (preview ? PreviewModal(preview) : '') + modalsHtml;
}

window.toggleProfileMenu = function(e){
  if(e) e.stopPropagation();
  const m = document.getElementById('drive-profile-menu');
  if(!m) return;
  const isHidden = m.classList.contains('hidden');
  document.querySelectorAll('#drive-profile-menu').forEach(el => el.classList.add('hidden'));
  if(isHidden) {
    m.classList.remove('hidden');
    setTimeout(() => {
      document.addEventListener('click', closeProfileMenu, { once: true });
    }, 0);
  }
};

window.closeProfileMenu = function(){
  document.querySelectorAll('#drive-profile-menu').forEach(el => el.classList.add('hidden'));
};

window.abrirMeuPerfilFromMenu = function(){
  closeProfileMenu();
  abrirModalPerfilComboDrive();
};

window.sairDaContaComboDrive = async function(){
  closeProfileMenu();
  if(!confirm("Deseja realmente sair da sua conta?")) return;
  try {
    if(auth) {
      await auth.signOut();
    }
  } catch(e){}
  toast("Você saiu da conta.", "default");
  setTimeout(() => { window.location.href = "../index.html"; }, 800);
};

window.abrirModalPerfilComboDrive = function(){ state.showModalPerfil = true; render(); };
window.fecharModalPerfilComboDrive = function(){ state.showModalPerfil = false; render(); };
window.abrirModalApoioComboDrive = function(){ state.showModalApoio = true; render(); };
window.fecharModalApoioComboDrive = function(){ state.showModalApoio = false; render(); };

window.salvarPerfilComboDrive = async function(form){
  const fd = new FormData(form);
  const novoNome = fd.get('name')?.trim();
  if(!novoNome) return;
  state.auth.user.name = novoNome;
  state.auth.user.initials = novoNome.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase();
  
  if(p2pState.usuario) {
    try {
      await updateDoc(doc(db, "usuarios", p2pState.usuario.uid), {
        nome: novoNome,
        displayName: novoNome
      });
    } catch(e){}
  }
  toast("Perfil atualizado com sucesso!", "success");
  fecharModalPerfilComboDrive();
};

window.deletarContaComboDrive = async function(){
  const conf = prompt('ATENÇÃO: Digite "DELETAR" em maiúsculas para excluir permanentemente sua conta e todos os dados:');
  if (conf !== 'DELETAR') {
    toast("Exclusão cancelada.", "default");
    return;
  }

  try {
    if (p2pState.usuario) {
      await deleteDoc(doc(db, "usuarios", p2pState.usuario.uid));
      await p2pState.usuario.delete();
    }
    toast("Conta excluída com sucesso.", "error");
    setTimeout(() => { window.location.href = "../index.html"; }, 1200);
  } catch(e) {
    console.error("Erro ao deletar conta:", e);
    if (e.code === 'auth/requires-recent-login') {
      alert("Por segurança, faça login novamente no ComboBoy antes de excluir sua conta.");
    } else {
      toast("Erro ao excluir conta.", "error");
    }
  }
};
