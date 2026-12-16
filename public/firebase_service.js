import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, updateDoc, deleteDoc, onSnapshot, query, where, arrayUnion, deleteField, FieldPath, runTransaction } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { SVG_CHECK, SVG_WARN, mostrarToast, formatarNomeUsuario, formatarDataHora, atualizarIndicadorApiKey, aplicarTamanhosFonte, getMeme } from './utils.js';

import { coreState } from './state.js';
import { renderizarSidebar, renderizarChat, resetarVisualizacaoChat, fecharModalAuth, fecharModalPerfil, abrirProfileMenu, iniciarTour, carregarProjetosLocais, atualizarBotaoPerfilGlobal, atualizarPainelNotificacoesUnificado, aplicarOrdemProjetosLocal, aplicarTema } from './app.js';
import { sairDaChamada, renderizarUsuariosNaChamada, renderizarChatLateral, verificarNovosPeers, atualizarBotoesChamada } from './webrtc_service.js';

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
export const auth = getAuth(app);
export const db = getFirestore(app);

// ==========================================================
// 1. MOTOR DE TRANSAÇÕES E CONCORRÊNCIA
// ==========================================================
export async function transacionarProjeto(projId, mutador, retries = 3) {
    if (!projId) return;
    const ref = doc(db, "projetos", projId);
    for (let attempt = 0; attempt < retries; attempt++) {
        try {
            await runTransaction(db, async (t) => {
                const snap = await t.get(ref);
                if (!snap.exists()) return;
                const data = snap.data();
                const dataClone = JSON.parse(JSON.stringify(data));
                const updatePayload = mutador(dataClone); 
                if (updatePayload && Object.keys(updatePayload).length > 0) {
                    t.update(ref, updatePayload);
                }
            });
            return; // Sucesso!
        } catch (e) {
            if (attempt === retries - 1) {
                console.warn("[Firestore Concurrência] Tentativa final de gravação via updateDoc:", e);
                try {
                    const snap = await getDoc(ref);
                    if (snap.exists()) {
                        const payload = mutador(JSON.parse(JSON.stringify(snap.data())));
                        if (payload) await updateDoc(ref, payload);
                    }
                } catch(err){}
            } else {
                await new Promise(r => setTimeout(r, 100 * (attempt + 1)));
            }
        }
    }
}

export function modificarProjeto(indexProj, mutadorLocalEServer) {
    const projLocal = coreState.projetos[indexProj];
    if (!projLocal) return;

    mutadorLocalEServer(projLocal);
    
    if (coreState.usuarioAtual && projLocal.id) {
        transacionarProjeto(projLocal.id, (dataBD) => {
            return mutadorLocalEServer(dataBD);
        });
    } else {
        localStorage.setItem('unity_projetos_locais', JSON.stringify(coreState.projetos));
    }
}

// ==========================================================
// 2. PRESENÇA EM TEMPO REAL BLINDADA E LIMPEZA GLOBAL
// ==========================================================
export function limparMinhaPresencaRapida() {
    if (!coreState.usuarioAtual) return;
    const email = coreState.usuarioAtual.email;
    coreState.projetos.forEach((proj) => {
        if(proj.id) {
            let mudou = false;
            let updates = {};
            if (proj.presenca && proj.presenca[email] !== undefined) {
                delete proj.presenca[email];
                updates.presenca = proj.presenca;
                mudou = true;
            }
            if (proj.tela === email) {
                proj.tela = null;
                updates.tela = null;
                mudou = true;
            }
            if (proj.cameras && proj.cameras[email]) {
                delete proj.cameras[email];
                updates.cameras = proj.cameras;
                mudou = true;
            }
            if (proj.chamada && proj.chamada[email]) {
                delete proj.chamada[email];
                updates.chamada = proj.chamada;
                mudou = true;
            }
            if (mudou) {
                updateDoc(doc(db, "projetos", proj.id), updates).catch(()=>{});
            }
        }
    });
}

export async function limparMinhaPresencaGlobal() {
    if (!coreState.usuarioAtual) return;
    const email = coreState.usuarioAtual.email;
    let promessas = [];
    
    coreState.projetos.forEach((proj) => {
        if(proj.id) {
            const ref = doc(db, "projetos", proj.id);
            let mudou = false;
            let updates = {};
            if (proj.presenca && proj.presenca[email] !== undefined) {
                delete proj.presenca[email];
                updates.presenca = proj.presenca;
                mudou = true;
            }
            if (proj.tela === email) {
                proj.tela = null;
                updates.tela = null;
                mudou = true;
            }
            if (proj.cameras && proj.cameras[email]) {
                delete proj.cameras[email];
                updates.cameras = proj.cameras;
                mudou = true;
            }
            if (proj.chamada && proj.chamada[email]) {
                delete proj.chamada[email];
                updates.chamada = proj.chamada;
                mudou = true;
            }
            if (mudou) {
                promessas.push(updateDoc(ref, updates).catch(()=>{}));
            }
        }
    });
    
    sairDaChamada(true); 
    try { await Promise.all(promessas); } catch(e) { }
}

export async function adicionarPresencaLocal() {
    if (!coreState.usuarioAtual || coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null || !coreState.projetos[coreState.idProjetoAtivo] || !coreState.projetos[coreState.idProjetoAtivo].id) return;
    
    const email = coreState.usuarioAtual.email;
    const projAtivo = coreState.projetos[coreState.idProjetoAtivo];
    if (!projAtivo.presenca) projAtivo.presenca = {};
    
    const dadosPresenca = { conv: coreState.idConversaAtiva, lastSeen: Date.now() };
    projAtivo.presenca[email] = dadosPresenca;

    const refAtivo = doc(db, "projetos", projAtivo.id);
    updateDoc(refAtivo, { presenca: projAtivo.presenca }).catch(e=>{});

    // Limpa a presença do usuário de todos os outros projetos no Firestore
    coreState.projetos.forEach((proj, idx) => {
        if (idx !== coreState.idProjetoAtivo && proj.id && proj.presenca && proj.presenca[email] !== undefined) {
            delete proj.presenca[email];
            const refOutro = doc(db, "projetos", proj.id);
            updateDoc(refOutro, { presenca: proj.presenca }).catch(e=>{});
        }
    });
}

// Heartbeat automático a cada 15s para renovar presença de usuários ativos
setInterval(() => {
    if (coreState.usuarioAtual && document.visibilityState === 'visible') {
        adicionarPresencaLocal();
    }
}, 15000);

window.addEventListener('beforeunload', limparMinhaPresencaRapida);
document.addEventListener('visibilitychange', () => {
    if(document.visibilityState === 'hidden') {
        limparMinhaPresencaRapida();
    } else {
        adicionarPresencaLocal();
    }
});

// ==========================================================
// 3. AUTH E GESTÃO DE PERFIL COM NÍVEIS
// ==========================================================
export function iniciarEscutaUsuarios() {
    onSnapshot(collection(db, "usuarios"), (snapshot) => {
        snapshot.forEach(doc => { const data = doc.data(); if(data.email && data.nome) coreState.mapUsuarios[data.email] = data.nome; });
        atualizarBotaoPerfilGlobal();
        renderizarSidebar();
        if (coreState.idProjetoAtivo !== null && coreState.idConversaAtiva !== null) {
            renderizarChat();
            renderizarUsuariosNaChamada();
        }
    }, (e) => { console.warn("Escuta restrita."); });
}

onAuthStateChanged(auth, async (user) => {
    fecharModalAuth();
    const btnProfile = document.getElementById('btn-profile-menu');
    const btnNotif = document.getElementById('btn-notif-header');

    if (user) {
        coreState.usuarioAtual = user;

        const btnApiKey = document.getElementById('btn-menu-apikey');
        const btnGrid = document.getElementById('btn-grid-servicos');
        if(btnApiKey) btnApiKey.style.display = 'flex';
        if(btnNotif) btnNotif.style.display = 'flex';

        try {
            const docSnap = await getDoc(doc(db, "usuarios", user.uid));
            if (docSnap.exists()) {
                const data = docSnap.data();
                coreState.perfilGlobalData.profissao = data.profissao || "";
                coreState.perfilGlobalData.tags = data.tags || [];
                coreState.perfilGlobalData.nivel = data.nivel || "six_seven";
                
                // Determina o cargo/roles do usuário lido estritamente do Firestore (suporta array 'roles' ou string 'role')
                let roles = [];
                if (data.roles && Array.isArray(data.roles)) {
                    roles = data.roles;
                } else if (data.role) {
                    roles = [data.role];
                } else {
                    roles = ['aluno'];
                }
                coreState.perfilGlobalData.roles = roles;
                coreState.perfilGlobalData.role = roles[0] || 'aluno';
                coreState.tagsSelecionadas = data.tags || [];

                // Exibe o botão de Grid de Serviços se tiver qualquer role de equipe ou host (alunos não têm acesso ao ComboDrive)
                const temAcessoDrive = roles.some(r => ['host', 'adm', 'combogo', 'admAmana', 'amana'].includes(r));
                if (btnGrid) {
                    if (temAcessoDrive) {
                        btnGrid.style.display = 'flex';
                    } else {
                        btnGrid.style.display = 'none';
                    }
                }

                // Removida gravacao de chave no localStorage para seguranca estrita em memoria RAM
                localStorage.removeItem('unity_google_api_key');
                if (data.googleApiKey) {
                    coreState.userApiKey = data.googleApiKey;
                    document.getElementById('input-api-key').value = coreState.userApiKey;
                } else {
                    coreState.userApiKey = '';
                    document.getElementById('input-api-key').value = '';
                }

                if (data.prefChatFs !== undefined) { coreState.prefChatFs = parseFloat(data.prefChatFs); localStorage.setItem('unity_pref_chat_fs', data.prefChatFs); }
                if (data.prefCodeFs !== undefined) { coreState.prefCodeFs = parseFloat(data.prefCodeFs); localStorage.setItem('unity_pref_code_fs', data.prefCodeFs); }
                if (data.prefTemaIndex !== undefined) { coreState.prefTemaIndex = parseInt(data.prefTemaIndex, 10); localStorage.setItem('unity_pref_tema_index', data.prefTemaIndex); }
                if (data.prefDetalhado !== undefined) { coreState.prefDetalhado = data.prefDetalhado === true || data.prefDetalhado === 'true'; localStorage.setItem('unity_pref_detalhado', coreState.prefDetalhado); }
                if (data.prefComentado !== undefined) { coreState.prefComentado = data.prefComentado === true || data.prefComentado === 'true'; localStorage.setItem('unity_pref_comentado', coreState.prefComentado); }

                aplicarTamanhosFonte(coreState.prefChatFs, coreState.prefCodeFs);
                aplicarTema(coreState.prefTemaIndex);
                if (window.mudarTamanhoResposta) window.mudarTamanhoResposta(coreState.prefDetalhado, true);
            } else { 
                coreState.userApiKey = ''; 
                document.getElementById('input-api-key').value = ''; 
                if (btnGrid) btnGrid.style.display = 'none';
            }
        } catch(e) {}
        
        iniciarEscutaUsuarios(); 
        atualizarBotaoPerfilGlobal();
        atualizarIndicadorApiKey(coreState.userApiKey);
        iniciarEscutaProjetosNuvem(user.email);
        iniciarEscutaConvites(user.email);
        iniciarEscutaNotificacoes(user.email);
        
        if (localStorage.getItem('comboboy_tour') !== 'true') iniciarTour();

    } else {
        coreState.usuarioAtual = null;
        coreState.mapUsuarios = {};
        coreState.perfilGlobalData = { profissao: "", tags: [], nivel: "six_seven", role: "aluno" };
        
        if(btnProfile) {
            btnProfile.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span class="texto-btn">Minha Conta</span>`;
        }
        
        const btnApiKey = document.getElementById('btn-menu-apikey');
        const btnGrid = document.getElementById('btn-grid-servicos');
        if(btnApiKey) btnApiKey.style.display = 'none';
        if(btnNotif) btnNotif.style.display = 'none';
        if(btnGrid) btnGrid.style.display = 'none';
        const servMenu = document.getElementById('services-menu');
        if(servMenu) servMenu.style.display = 'none';

        localStorage.removeItem('unity_google_api_key');
        coreState.userApiKey = '';
        document.getElementById('input-api-key').value = '';
        atualizarIndicadorApiKey(coreState.userApiKey);
        
        carregarProjetosLocais();
        resetarVisualizacaoChat();
    }
});

export async function loginEmail(email, senha) {
    const errorMsg = document.getElementById('auth-error-msg');
    if(!email || !senha) { errorMsg.innerText = "Preencha tudo."; return; }
    errorMsg.innerText = "Conectando..."; errorMsg.style.color = "#c9d1d9";
    try { await signInWithEmailAndPassword(auth, email, senha); } catch(e) { errorMsg.style.color = "#ff7b72"; errorMsg.innerText = "Erro: Credenciais inválidas."; }
}

export async function cadastroEmail(email, senha) {
    const errorMsg = document.getElementById('auth-error-msg');
    if(!email || senha.length < 6) { errorMsg.style.color = "#ff7b72"; errorMsg.innerText = "E-mail e Senha (>6)."; return; }
    errorMsg.innerText = "Criando..."; errorMsg.style.color = "#c9d1d9";
    try { await createUserWithEmailAndPassword(auth, email, senha); } catch(e) { errorMsg.style.color = "#ff7b72"; errorMsg.innerText = "Erro ao criar conta."; }
}

export async function loginGoogle() {
    try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch(e) { document.getElementById('auth-error-msg').innerText = "Falha ao abrir Google."; }
}

export async function confirmarLogout() {
    if (confirm("Tem certeza que deseja sair da sua conta?")) {
        if (typeof window.cancelarTodasAsRespostas === 'function') {
            window.cancelarTodasAsRespostas();
        }
        try { document.getElementById('profile-menu').style.display = 'none'; } catch(e) {}
        try { await limparMinhaPresencaGlobal(); } catch(e) {}
        try { await signOut(auth); } catch(e) {}
        window.location.reload(); 
    }
}

export async function salvarPerfil(nome, profissao, tags, nivel) {
    if(!coreState.usuarioAtual) return;
    try {
        if(nome && nome !== coreState.usuarioAtual.displayName) await updateProfile(coreState.usuarioAtual, { displayName: nome });
        await setDoc(doc(db, "usuarios", coreState.usuarioAtual.uid), { 
            nome: nome, profissao: profissao, tags: tags, nivel: nivel, email: coreState.usuarioAtual.email 
        }, { merge: true });
        
        coreState.perfilGlobalData.profissao = profissao; 
        coreState.perfilGlobalData.tags = [...tags];
        coreState.perfilGlobalData.nivel = nivel;
        fecharModalPerfil(); 
        mostrarToast(getMeme('sucesso'), "rgba(46, 204, 113, 0.9)", SVG_CHECK);
    } catch(e) { mostrarToast(getMeme('erro'), "rgba(218, 54, 51, 0.9)", SVG_WARN); }
}

export async function deletarContaUsuario() {
    if (!coreState.usuarioAtual) return;
    const user = coreState.usuarioAtual;
    const userUid = user.uid;
    const userEmail = user.email;

    const confirmacao1 = confirm("⚠️ ATENÇÃO: Deseja realmente excluir sua conta permanentemente?\n\nTodos os seus dados de perfil e configurações serão excluídos do sistema.");
    if (!confirmacao1) return;

    const confirmacao2 = prompt("Para confirmar a exclusão permanente, digite a palavra 'DELETAR':");
    if (confirmacao2 !== "DELETAR") {
        mostrarToast("Exclusão cancelada. O texto digitado não confere.", "rgba(245, 130, 32, 0.9)", SVG_WARN);
        return;
    }

    try {
        if (typeof window.cancelarTodasAsRespostas === 'function') {
            window.cancelarTodasAsRespostas();
        }

        // 1. Limpa presenças do usuário
        try { await limparMinhaPresencaGlobal(); } catch(e) {}

        // 2. Remove o usuário dos membros dos projetos ou remove projetos vazios de sua posse
        try {
            for (const proj of coreState.projetos) {
                if (proj.id && proj.membros && proj.membros.includes(userEmail)) {
                    if (proj.membros.length <= 1) {
                        // Único membro: deleta o projeto
                        await deleteDoc(doc(db, "projetos", proj.id));
                    } else {
                        // Remove dos membros
                        const novosMembros = proj.membros.filter(m => m !== userEmail);
                        await updateDoc(doc(db, "projetos", proj.id), { membros: novosMembros });
                    }
                }
            }
        } catch(e) {
            console.warn("Erro ao limpar vínculos de projetos:", e);
        }

        // 3. Deleta o documento do usuário no Firestore
        try {
            await deleteDoc(doc(db, "usuarios", userUid));
        } catch(e) {
            console.warn("Erro ao deletar doc usuario:", e);
        }

        // 4. Deleta a conta de autenticação no Firebase Auth
        await user.delete();

        // 5. Limpeza local e reload
        localStorage.clear();
        alert("Sua conta foi excluída com sucesso.");
        window.location.reload();

    } catch (err) {
        console.error("Erro ao deletar conta:", err);
        if (err.code === 'auth/requires-recent-login') {
            alert("⚠️ Por motivos de segurança, para excluir sua conta é necessário ter feito login recentemente.\n\nPor favor, faça logout, entre novamente e tente excluir em seguida.");
        } else {
            mostrarToast("Erro ao excluir conta: " + err.message, "rgba(218, 54, 51, 0.9)", SVG_WARN);
        }
    }
}

export function iniciarEscutaProjetosNuvem(email) {
    const q = query(collection(db, "projetos"), where("membros", "array-contains", email));
    onSnapshot(q, (snapshot) => {
        let idProjAntigo = coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo] ? coreState.projetos[coreState.idProjetoAtivo].id : null;
        coreState.projetos = [];
        snapshot.forEach((doc) => { 
            const data = doc.data() || {};
            if (!data.conversas || !Array.isArray(data.conversas)) data.conversas = [];
            data.conversas.forEach(c => {
                if (!c.mensagens) c.mensagens = [];
                if (!c.mensagensResearch) c.mensagensResearch = [...c.mensagens];
                if (!c.mensagensAgent) c.mensagensAgent = [];
            });
            coreState.projetos.push({ id: doc.id, ...data }); 
        });
        
        aplicarOrdemProjetosLocal();

        if (idProjAntigo) {
            const novoIndex = coreState.projetos.findIndex(p => p.id === idProjAntigo);
            if (novoIndex !== -1) {
                coreState.idProjetoAtivo = novoIndex;
                if (!coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva]) resetarVisualizacaoChat();
            } else { resetarVisualizacaoChat(); }
        } else if (coreState.projetos.length > 0 && coreState.projetos[0].conversas && coreState.projetos[0].conversas.length > 0) {
            coreState.idProjetoAtivo = 0;
            coreState.idConversaAtiva = 0;
            const inputContainer = document.getElementById('input-container');
            if (inputContainer) inputContainer.classList.add('ativo');
        }

        renderizarSidebar();
        if (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo] && coreState.projetos[coreState.idProjetoAtivo].conversas && coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva]) {
            renderizarChat();
            renderizarChatLateral();
            verificarNovosPeers();
            renderizarUsuariosNaChamada();
            atualizarBotoesChamada();
        }
    }, (e) => { console.warn("Escuta Bloqueada."); });
}

export function iniciarEscutaConvites(email) {
    const q = query(collection(db, "convites"), where("destinatario", "==", email), where("status", "==", "pendente"));
    onSnapshot(q, (snapshot) => { 
        coreState.cacheConvites = []; 
        snapshot.forEach((docSnap) => { coreState.cacheConvites.push({ id: docSnap.id, ...docSnap.data() }); }); 
        atualizarPainelNotificacoesUnificado(); 
    }, (e) => {});
}

export function iniciarEscutaNotificacoes(email) {
    const q = query(collection(db, "notificacoes"), where("destinatario", "==", email));
    onSnapshot(q, (snapshot) => { 
        coreState.cacheNotifs = []; 
        snapshot.forEach((docSnap) => { coreState.cacheNotifs.push({ id: docSnap.id, ...docSnap.data() }); }); 
        atualizarPainelNotificacoesUnificado(); 
    }, (e) => {});
}

export async function responderConvite(conviteId, projetoId, remetente, projetoNome, aceitar) {
    const box = document.getElementById(`convite-${conviteId}`); if(box) box.style.display = 'none';
    try {
        if (aceitar && projetoId) { await updateDoc(doc(db, "projetos", projetoId), { membros: arrayUnion(coreState.usuarioAtual.email) }); mostrarToast(getMeme('sucesso'), "rgba(46, 204, 113, 0.9)", SVG_CHECK);
        } else { mostrarToast("Convite recusado.", "rgba(218, 54, 51, 0.9)", SVG_WARN); }
        await deleteDoc(doc(db, "convites", conviteId));
        await addDoc(collection(db, "notificacoes"), { destinatario: remetente, mensagem: `<b>${formatarNomeUsuario(coreState.usuarioAtual.email)}</b> ${aceitar ? "aceitou" : "recusou"} seu convite para <b>${projetoNome}</b>.`, timestamp: Date.now() });
        document.getElementById('notifications-menu').style.display = 'none';
    } catch(e) { if(box) box.style.display = 'block'; mostrarToast(getMeme('erro'), "rgba(218, 54, 51, 0.9)", SVG_WARN); }
}

export async function apagarNotificacao(event, notifId) {
    event.stopPropagation();
    const box = document.getElementById(`notif-${notifId}`); if(box) box.style.display = 'none'; 
    try { await deleteDoc(doc(db, "notificacoes", notifId)); } catch(e) { if(box) box.style.display = 'flex'; }
}