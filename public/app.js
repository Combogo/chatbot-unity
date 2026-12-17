import { coreState } from './state.js';
import { collection, addDoc, deleteDoc, doc, setDoc, updateDoc, arrayRemove, FieldPath } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { db, auth, loginEmail, cadastroEmail, loginGoogle, confirmarLogout, salvarPerfil, deletarContaUsuario, modificarProjeto, responderConvite, apagarNotificacao, limparMinhaPresencaGlobal, adicionarPresencaLocal } from './firebase_service.js';
import { toggleSidebarColab, fecharSidebarColab, toggleChatScope, renderizarChatLateral, enviarMensagemLateral, renderizarUsuariosNaChamada, abrirModalDevices, salvarDevices, fecharModalDevices, atualizarBotoesChamada, toggleChamada, toggleAudio, toggleCamera, compartilharTela, inicializarRedimensionadores, preInicializarPeer, inicializarAutocompletarMencao, inicializarRedimensionadorSidebarDireita, sairDaChamada } from './webrtc_service.js';
import { SVG_CHECK, SVG_SETTINGS, SVG_DOWNLOAD, SVG_FOLDER, SVG_SAVE, SVG_EDIT, SVG_ARCHIVE, SVG_FILE, SVG_TRASH, SVG_WARN, SVG_CLOCK, SVG_SPINNER, SVG_COPY, SVG_SHARE, getMeme, formatarNomeUsuario, formatarDataHora, mostrarToast, aplicarTamanhosFonte, atualizarIndicadorApiKey, redimensionarEComprimirImagem, formatarBlocosDeCodigo, salvarArquivoNativo, conectarPastaUnityNativa, escreverArquivoProjetoUnity, apagarArquivoProjetoUnity, lerArquivosPastaUnity, consultarBaseConhecimentoUnity } from './utils.js';
import { construirContextoSecondBrain, aplicarBrainDelta, carregarBrainDoDiscoSeExistir, conectarPastaSecondBrain, exportarSecondBrainMarkdown, carregarSecondBrain, limparSecondBrain } from './brain_service.js';

const API_CHAT_URL = '/api/chat';

function atualizarStatusSecondBrainUI() {
    const pIdx = coreState.idProjetoAtivo ?? 0;
    const proj = coreState.projetos[pIdx];
    const brain = carregarSecondBrain(proj, pIdx);
    const totalItens = (brain.decisoes?.length || 0) + (brain.scripts?.length || 0) + (brain.sistemas?.length || 0);
    const emDisco = Boolean(coreState.pastaBrainHandle || coreState.pastaUnityHandle);
    const el = document.getElementById('status-second-brain');
    if (el) {
        el.innerText = emDisco
            ? `${totalItens} notas • .md local`
            : `${totalItens} notas • navegador`;
    }
    const pillLabel = document.getElementById('pill-second-brain-label');
    if (pillLabel) {
        pillLabel.innerText = totalItens > 0 ? `Brain (${totalItens})` : 'Brain';
    }
}

const SVG_BOLT = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`;

function selecionarModeloModo(modo) {
    const modoNormalizado = modo === 'fast' ? 'fast' : 'smart';
    coreState.modeloModo = modoNormalizado;
    localStorage.setItem('unity_modelo_modo', modoNormalizado);

    const labelEl = document.getElementById('model-dropdown-label');
    const iconEl = document.getElementById('model-dropdown-icon');
    if (labelEl) labelEl.innerText = modoNormalizado === 'fast' ? 'Rápido' : 'Inteligente';
    if (iconEl) iconEl.innerHTML = modoNormalizado === 'fast' ? SVG_BOLT : SVG_CHIP;

    document.querySelectorAll('.model-dropup-option').forEach(opt => {
        const isAtivo = opt.dataset.model === modoNormalizado;
        opt.classList.toggle('active', isAtivo);
        opt.setAttribute('aria-selected', isAtivo ? 'true' : 'false');
    });
}

function fecharDropdownModelo() {
    const wrapper = document.getElementById('model-dropdown-wrapper');
    const trigger = document.getElementById('btn-model-dropdown');
    if (wrapper) wrapper.classList.remove('open');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

export { coreState };

const SVG_REPLY = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>`;
const SVG_CHIP = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="15" x2="23" y2="15"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="15" x2="4" y2="15"></line></svg>`;
const SVG_RAM = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 19v2M10 19v2M14 19v2M18 19v2M6 3v2M10 3v2M14 3v2M18 3v2M2 7h20v10H2z"></path></svg>`;

export const TEMAS = [
    { 
        id: 'comboboy', 
        nome: 'ComboBoy - Default', 
        brand: '#F3721B', 
        brandRgb: '243, 114, 27', 
        brandHover: '#ff8c3a', 
        brandGlow: 'rgba(243, 114, 27, 0.4)', 
        brandTag: '#F3721B',
        brandTagRgb: '243, 114, 27',
        bgDark: '#0d1117', 
        bgCard: 'rgba(22, 27, 34, 0.95)', 
        sidebarBg: '#161b22',
        bubbleBg: 'linear-gradient(135deg, #e06c00 0%, #b35600 100%)'
    },
    { 
        id: 'jogos-digitais', 
        nome: 'Jogos Digitais', 
        brand: '#06B9D0', 
        brandRgb: '6, 185, 208', 
        brandHover: '#25d5eb', 
        brandGlow: 'rgba(6, 185, 208, 0.4)', 
        brandTag: '#06B9D0',
        brandTagRgb: '6, 185, 208',
        bgDark: '#07131d', 
        bgCard: 'rgba(12, 30, 45, 0.95)', 
        sidebarBg: '#0b1c2b',
        bubbleBg: 'linear-gradient(135deg, #04707e 0%, #02434c 100%)'
    },
    { 
        id: 'unicap', 
        nome: 'UNICAP', 
        brand: '#C2842E', 
        brandRgb: '194, 132, 46', 
        brandHover: '#da9739', 
        brandGlow: 'rgba(194, 132, 46, 0.4)', 
        brandTag: '#C2842E',
        brandTagRgb: '194, 132, 46',
        bgDark: '#14110d', 
        bgCard: 'rgba(28, 24, 18, 0.95)', 
        sidebarBg: '#201b14',
        bubbleBg: 'linear-gradient(135deg, #a66f24 0%, #7d5218 100%)'
    },
    { 
        id: 'eva-01', 
        nome: 'EVA 01', 
        brand: '#27C93F',            // Verde Neon EVA para ícones e fontes de destaque!
        brandRgb: '39, 201, 63', 
        brandHover: '#35e64f', 
        brandGlow: 'rgba(39, 201, 63, 0.4)', 
        brandTag: '#9d4edd',         // Roxo EVA para tags!
        brandTagRgb: '157, 78, 221',
        bgDark: '#0c0714', 
        bgCard: 'rgba(20, 11, 33, 0.95)', 
        sidebarBg: '#150c24',
        bubbleBg: 'linear-gradient(135deg, #6c23b3 0%, #461475 100%)'
    },
    { 
        id: 'allblack', 
        nome: 'AllBlack', 
        brand: '#8b949e', 
        brandRgb: '139, 148, 158', 
        brandHover: '#c9d1d9', 
        brandGlow: 'rgba(139, 148, 158, 0.4)', 
        brandTag: '#8b949e',
        brandTagRgb: '139, 148, 158',
        bgDark: '#000000', 
        bgCard: 'rgba(15, 15, 15, 0.95)', 
        sidebarBg: '#090909',
        bubbleBg: 'linear-gradient(135deg, #2d3136 0%, #1a1d20 100%)'
    }
];

export function aplicarTema(indexTema) {
    if (indexTema < 0) indexTema = TEMAS.length - 1;
    if (indexTema >= TEMAS.length) indexTema = 0;

    coreState.prefTemaIndex = indexTema;
    const tema = TEMAS[indexTema];

    document.documentElement.style.setProperty('--brand-color', tema.brand);
    document.documentElement.style.setProperty('--brand-rgb', tema.brandRgb);
    document.documentElement.style.setProperty('--brand-hover', tema.brandHover);
    document.documentElement.style.setProperty('--brand-glow', tema.brandGlow);
    document.documentElement.style.setProperty('--brand-accent', tema.brandAccent || tema.brand);
    document.documentElement.style.setProperty('--brand-tag-color', tema.brandTag || tema.brand);
    document.documentElement.style.setProperty('--brand-tag-rgb', tema.brandTagRgb || tema.brandRgb);
    document.documentElement.style.setProperty('--brand-bubble-bg', tema.bubbleBg);
    document.documentElement.style.setProperty('--bg-dark', tema.bgDark);
    document.documentElement.style.setProperty('--bg-card', tema.bgCard);
    document.documentElement.style.setProperty('--sidebar-bg', tema.sidebarBg);

    const label = document.getElementById('label-theme-name');
    if (label) {
        label.innerText = tema.nome;
        label.style.color = tema.brandTag || tema.brand;
    }

    localStorage.setItem('unity_pref_tema_index', indexTema);

    if (coreState.usuarioAtual) {
        setDoc(doc(db, "usuarios", coreState.usuarioAtual.uid), {
            prefTemaIndex: indexTema
        }, { merge: true }).catch(e => {});
    }
}

aplicarTamanhosFonte(coreState.prefChatFs, coreState.prefCodeFs);
aplicarTema(coreState.prefTemaIndex);

function escapeHTML(str) {
    if(!str) return '';
    return str.replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag));
}

const dynamicStyles = document.createElement('style');
dynamicStyles.innerHTML = `.historico-item:hover { border-color: #F58220 !important; } .btn-reply:hover { background: rgba(245, 130, 32, 0.1) !important; color: #F58220 !important; }`;
document.head.appendChild(dynamicStyles);

// ==========================================================
// 2. EVENT DELEGATION (DELEGAÇÃO NATIVA PURA)
// ==========================================================
function inicializarAppDOM() {
    const bind = (id, event, handler) => { const el = document.getElementById(id); if (el) el.addEventListener(event, handler); };

    bind('btn-login-email', 'click', () => loginEmail(document.getElementById('email-input').value, document.getElementById('senha-input').value));
    bind('btn-cadastro-email', 'click', () => cadastroEmail(document.getElementById('email-input').value, document.getElementById('senha-input').value));
    bind('btn-login-google', 'click', loginGoogle);
    bind('btn-auth-fechar', 'click', fecharModalAuth);
    
    bind('tour-btn-next', 'click', avancarTour);
    bind('btn-toggle-sidebar', 'click', alternarSidebar);
    bind('sidebar-backdrop', 'click', alternarSidebar);
    bind('btn-novo-projeto', 'click', abrirModal);
    
    bind('btn-config-menu', 'click', abrirConfigMenu);
    
    bind('btn-profile-menu', 'click', (e) => { 
        if(coreState.usuarioAtual) abrirProfileMenu(e); 
        else abrirModalAuth(); 
    });

    bind('btn-apoio', 'click', abrirModalApoio);
    bind('btn-mobile-sidebar', 'click', alternarSidebar);
    bind('btn-historico-header', 'click', abrirMenuHistorico);
    bind('btn-colab-header', 'click', toggleSidebarColab);
    bind('btn-notif-header', 'click', abrirMenuNotificacoes);
    bind('btn-grid-servicos', 'click', abrirMenuServicos);

    bind('btn-cancelar-reply', 'click', cancelarResposta);
    bind('btn-remover-anexo', 'click', removerAnexo);
    bind('input-anexo', 'change', lidarComAnexo);
    bind('btn-anexo', 'click', () => document.getElementById('input-anexo').click());
    bind('mensagem', 'keydown', lidarComTecla);
    bind('mensagem', 'input', (e) => { ajustarAltura(e.target); validarInput(); });
    bind('btn-acao', 'click', lidarComAcao);

    bind('btn-call-join', 'click', toggleChamada);
    bind('btn-call-mic', 'click', toggleAudio);
    bind('btn-call-cam', 'click', toggleCamera);
    bind('btn-call-screen', 'click', compartilharTela);
    bind('btn-call-settings', 'click', abrirModalDevices);
    bind('btn-chat-scope', 'click', toggleChatScope);
    bind('btn-send-lateral', 'click', enviarMensagemLateral);

    bind('menu-btn-meuperfil', 'click', abrirModalPerfil);
    bind('menu-btn-sair', 'click', confirmarLogout);
    bind('menu-btn-ajuda', 'click', (e) => { e.stopPropagation(); iniciarTour(); });
    bind('menu-btn-personalizar', 'click', togglePersonalizar);
    
    bind('btn-theme-prev', 'click', () => aplicarTema(coreState.prefTemaIndex - 1));
    bind('btn-theme-next', 'click', () => aplicarTema(coreState.prefTemaIndex + 1));
    bind('btn-font-chat-dec', 'click', () => ajustarFonte('chat', -0.05));
    bind('btn-font-chat-inc', 'click', () => ajustarFonte('chat', 0.05));
    bind('btn-font-code-dec', 'click', () => ajustarFonte('code', -0.05));
    bind('btn-font-code-inc', 'click', () => ajustarFonte('code', 0.05));
    bind('check-pref-comentado', 'change', salvarPersonalizacao);
    bind('btn-resp-prev', 'click', () => mudarTamanhoResposta(false));
    bind('btn-resp-next', 'click', () => mudarTamanhoResposta(true));
    bind('toggle-ask-save', 'change', () => { 
        localStorage.setItem('unity_config_ask_save', document.getElementById('toggle-ask-save').checked); 
        mostrarToast(getMeme('sucesso'), 'rgba(245, 130, 32, 0.9)', SVG_SETTINGS); 
    });
    bind('toggle-codigo-planejamento', 'change', () => {
        const checked = document.getElementById('toggle-codigo-planejamento').checked;
        coreState.prefGerarCodigoPlanejamento = checked;
        localStorage.setItem('unity_pref_codigo_planejamento', checked ? 'true' : 'false');
        mostrarToast(checked ? 'Código no planejamento ativado.' : 'Modo econômico (código ao Macetar) ativado.', 'rgba(245, 130, 32, 0.9)', SVG_SETTINGS);
    });
    bind('toggle-exibir-tokens', 'change', () => {
        const checked = document.getElementById('toggle-exibir-tokens').checked;
        coreState.prefExibirTokens = checked;
        localStorage.setItem('unity_pref_exibir_tokens', checked ? 'true' : 'false');
        renderizarChat();
        mostrarToast(checked ? 'Exibição de tokens ativada.' : 'Estatísticas de tokens ocultadas.', 'rgba(245, 130, 32, 0.9)', SVG_SETTINGS);
    });
    bind('btn-menu-apikey', 'click', abrirModalApiKey);
    bind('btn-brain-pasta', 'click', async () => {
        const pIdx = coreState.idProjetoAtivo ?? 0;
        const proj = coreState.projetos[pIdx] || { nome: 'Projeto Local' };
        const res = await conectarPastaSecondBrain(proj, pIdx);
        if (res.ok) {
            atualizarStatusSecondBrainUI();
            mostrarToast(`Second Brain sincronizado em ${res.nomePasta}/.comboboy_brain/`, 'rgba(46, 204, 113, 0.9)', SVG_FOLDER);
        } else if (res.motivo === 'unsupported') {
            mostrarToast('Seu navegador não suporta acesso direto a pastas. Use "Exportar .md".', 'rgba(245, 130, 32, 0.9)', SVG_WARN);
        }
    });
    bind('btn-brain-exportar', 'click', () => {
        const pIdx = coreState.idProjetoAtivo ?? 0;
        const proj = coreState.projetos[pIdx] || { nome: 'Projeto Local' };
        exportarSecondBrainMarkdown(proj, pIdx);
        mostrarToast('Second Brain exportado em .md!', 'rgba(46, 204, 113, 0.9)', SVG_DOWNLOAD);
    });
    bind('pill-second-brain', 'click', () => {
        const pIdx = coreState.idProjetoAtivo ?? 0;
        const proj = coreState.projetos[pIdx] || { nome: 'Projeto Local' };
        exportarSecondBrainMarkdown(proj, pIdx);
        mostrarToast('Second Brain exportado em .md!', 'rgba(46, 204, 113, 0.9)', SVG_DOWNLOAD);
    });
    bind('btn-model-dropdown', 'click', (e) => {
        e.stopPropagation();
        const wrapper = document.getElementById('model-dropdown-wrapper');
        const trigger = document.getElementById('btn-model-dropdown');
        if (!wrapper) return;
        const abriu = wrapper.classList.toggle('open');
        if (trigger) trigger.setAttribute('aria-expanded', abriu ? 'true' : 'false');
    });
    document.querySelectorAll('.model-dropup-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
            e.stopPropagation();
            const modo = opt.dataset.model === 'fast' ? 'fast' : 'smart';
            selecionarModeloModo(modo);
            fecharDropdownModelo();
            mostrarToast(
                modo === 'fast' ? 'Modo Rápido ativado (gemini-3.8-flash).' : 'Modo Inteligente ativado (gemini-4-hydrogen low).',
                'rgba(245, 130, 32, 0.9)',
                SVG_CHIP
            );
        });
    });
    selecionarModeloModo(coreState.modeloModo || 'smart');
    atualizarStatusSecondBrainUI();

    // BINDING DO BOTÃO DE SLASH COMMANDS (/) E POPUP
    bind('btn-slash-commands', 'click', (e) => {
        e.stopPropagation();
        const menu = document.getElementById('slash-commands-menu');
        if (menu) menu.style.display = (menu.style.display === 'none' || !menu.style.display) ? 'flex' : 'none';
    });

    document.addEventListener('click', (e) => {
        const menu = document.getElementById('slash-commands-menu');
        if (menu && !menu.contains(e.target) && e.target.id !== 'btn-slash-commands') {
            menu.style.display = 'none';
        }
    });

    bind('btn-remover-slash-tag', 'click', () => {
        coreState.activeSlashCommand = null;
        const tagContainer = document.getElementById('slash-tag-preview-container');
        if (tagContainer) tagContainer.style.display = 'none';
    });

    document.querySelectorAll('.slash-item').forEach(item => {
        item.addEventListener('click', () => {
            const cmd = (item.getAttribute('data-cmd') || '').trim();
            const tagContainer = document.getElementById('slash-tag-preview-container');
            const tagLabel = document.getElementById('slash-tag-label');
            if (cmd && tagContainer && tagLabel) {
                coreState.activeSlashCommand = cmd;
                tagLabel.innerText = cmd;
                tagContainer.style.display = 'flex';
                const textarea = document.getElementById('mensagem');
                if (textarea) textarea.focus();
            }
            const menu = document.getElementById('slash-commands-menu');
            if (menu) menu.style.display = 'none';
        });
    });

    // BINDINGS DAS SUB-ABAS DE MODO E PASTA UNITY
    bind('pill-mode-research', 'click', () => alternarModoIA('research'));
    bind('pill-mode-agent', 'click', () => alternarModoIA('agent'));
    bind('btn-conectar-pasta-unity', 'click', conectarPastaUnityNativa);
    bind('btn-instalar-bridge', 'click', async () => {
        const btnText = document.getElementById('btn-instalar-bridge-text');
        const btnBridge = document.getElementById('btn-instalar-bridge');

        if (coreState.bridgeActiveToggle) {
            coreState.bridgeActiveToggle = false;
            coreState.unityBridgeOnline = false;
            if (btnText) btnText.innerText = "Alive Bridge";
            if (btnBridge) btnBridge.classList.remove('injetado');
            mostrarToast("⚡ Alive Bridge desativado.", "rgba(245, 130, 32, 0.9)", SVG_WARN);
            renderizarChat();
            return;
        }

        coreState.bridgeActiveToggle = true;
        await instalarUnityBridgeNativo();
        if (btnText) btnText.innerText = "🟢 Alive Injetado!";
        if (btnBridge) btnBridge.classList.add('injetado');
        verificarStatusUnityBridge();
    });

    // BINDINGS DO WIDGET FLUTUANTE DE ROLAGEM DO CHAT (SUBIR/DESCER)
    bind('btn-scroll-top', 'click', () => {
        const chatBox = document.getElementById('chat');
        if (chatBox) chatBox.scrollTo({ top: 0, behavior: 'smooth' });
    });
    bind('btn-scroll-bottom', 'click', () => {
        const chatBox = document.getElementById('chat');
        if (chatBox) chatBox.scrollTo({ top: chatBox.scrollHeight, behavior: 'smooth' });
    });

    bind('btn-fechar-perfil', 'click', fecharModalPerfil);
    bind('btn-cancelar-perfil', 'click', fecharModalPerfil);
    bind('btn-salvar-perfil', 'click', () => {
        const askSave = document.getElementById('toggle-ask-save');
        if (askSave) localStorage.setItem('unity_config_ask_save', askSave.checked ? 'true' : 'false');
        salvarPerfil(document.getElementById('input-perfil-nome').value.trim(), document.getElementById('input-perfil-profissao').value.trim(), coreState.tagsSelecionadas, coreState.perfilGlobalData.nivel);
    });
    bind('btn-deletar-conta', 'click', deletarContaUsuario);
    
    bind('btn-nivel-chupetinha', 'click', () => selecionarNivel('chupetinha'));
    bind('btn-nivel-six_seven', 'click', () => selecionarNivel('six_seven'));
    bind('btn-nivel-nextagebb', 'click', () => selecionarNivel('nextagebb'));

    bind('btn-fechar-devices', 'click', fecharModalDevices);
    bind('btn-cancelar-devices', 'click', fecharModalDevices);
    bind('btn-salvar-devices', 'click', salvarDevices);

    bind('btn-fechar-projeto', 'click', fecharModal);
    bind('btn-cancelar-projeto', 'click', fecharModal);
    bind('btn-salvar-projeto', 'click', confirmarProjeto);

    bind('btn-fechar-compartilhar', 'click', () => { document.getElementById('modal-compartilhar').style.display='none'; });
    bind('btn-convidar-compartilhar', 'click', confirmarCompartilhamento);

    bind('btn-fechar-renomear', 'click', fecharModalRenomear);
    bind('btn-cancelar-renomear', 'click', fecharModalRenomear);
    bind('btn-salvar-renomear', 'click', confirmarRenomear);

    bind('btn-fechar-apikey', 'click', () => { document.getElementById('modal-apikey').style.display='none'; });
    bind('btn-cancelar-apikey', 'click', () => { document.getElementById('modal-apikey').style.display='none'; });
    bind('btn-salvar-apikey', 'click', salvarApiKey);

    bind('btn-fechar-apoio', 'click', fecharModalApoio);

    const inputPesquisa = document.getElementById('input-pesquisa-sidebar');
    const btnLimparPesquisa = document.getElementById('btn-limpar-pesquisa');

    if (inputPesquisa) {
        inputPesquisa.addEventListener('input', () => {
            if (btnLimparPesquisa) {
                btnLimparPesquisa.style.display = inputPesquisa.value ? 'block' : 'none';
            }
            renderizarSidebar();
        });
    }

    if (btnLimparPesquisa) {
        btnLimparPesquisa.addEventListener('click', () => {
            if (inputPesquisa) {
                inputPesquisa.value = '';
                btnLimparPesquisa.style.display = 'none';
                inputPesquisa.focus();
                renderizarSidebar();
            }
        });
    }

    const listaProj = document.getElementById('lista-projetos');
    if (listaProj) {
        listaProj.addEventListener('click', (e) => {
            const btnOptions = e.target.closest('.btn-options-proj');
            if (btnOptions) {
                e.stopPropagation();
                abrirMenuContexto(e, 'projeto', btnOptions.dataset.proj);
                return;
            }

            const btnNovaConv = e.target.closest('.btn-new-conv');
            if (btnNovaConv) {
                novaConversa(btnNovaConv.dataset.proj, e);
                return;
            }

            const header = e.target.closest('.projeto-header');
            if (header) {
                alternarPasta(header.dataset.proj);
                return;
            }
            
            const convItem = e.target.closest('.conversa-item');
            if (convItem) {
                selecionarConversa(convItem.dataset.proj, convItem.dataset.conv);
            }
        });

        listaProj.addEventListener('contextmenu', (e) => {
            const header = e.target.closest('.projeto-header');
            if (header) {
                e.preventDefault();
                return;
            }
            const convItem = e.target.closest('.conversa-item');
            if (convItem) {
                e.preventDefault();
                abrirMenuContexto(e, 'conversa', convItem.dataset.proj, convItem.dataset.conv);
            }
        });
    }

    const chatEl = document.getElementById('chat');
    if (chatEl) {
        chatEl.addEventListener('click', (e) => {
            const btnReply = e.target.closest('.btn-reply');
            if (btnReply) { prepararResposta(btnReply.dataset.idx); return; }

            const btnApagarMsg = e.target.closest('.btn-apagar-msg-chat');
            if (btnApagarMsg) { apagarMensagemChat(parseInt(btnApagarMsg.dataset.idx, 10)); return; }

            const btnToggle = e.target.closest('.btn-toggle-comentarios');
            if (btnToggle) { window.toggleComentarios(btnToggle); return; }

            const btnBaixar = e.target.closest('.btn-baixar-codigo');
            if (btnBaixar) { window.baixarCodigo(btnBaixar.parentElement.parentElement.nextElementSibling.innerText, btnBaixar.dataset.lang); return; }

            const btnCopiar = e.target.closest('.btn-copiar-codigo');
            if (btnCopiar) { window.copiar(btnCopiar, btnCopiar.parentElement.parentElement.nextElementSibling.innerText); return; }
        });
    }

    const histPopup = document.getElementById('lista-historico-popup');
    if (histPopup) {
        histPopup.addEventListener('click', (e) => {
            const item = e.target.closest('.historico-item');
            if (item) { irParaMensagem(item.dataset.idx); }
        });
    }

    const notifPopup = document.getElementById('lista-notificacoes-popup');
    if (notifPopup) {
        notifPopup.addEventListener('click', (e) => {
            const btnAceitar = e.target.closest('.btn-aceitar-convite');
            const btnRecusar = e.target.closest('.btn-recusar-convite');
            const btnApagarNotif = e.target.closest('.btn-apagar-notif');
            if (btnAceitar) { responderConvite(btnAceitar.dataset.cid, btnAceitar.dataset.pid, btnAceitar.dataset.rem, btnAceitar.dataset.pnome, true); }
            if (btnRecusar) { responderConvite(btnRecusar.dataset.cid, btnRecusar.dataset.pid, btnRecusar.dataset.rem, btnRecusar.dataset.pnome, false); }
            if (btnApagarNotif) { apagarNotificacao(e, btnApagarNotif.dataset.nid); }
        });
    }

    const ctxMenu = document.getElementById('context-menu');
    if (ctxMenu) {
        ctxMenu.addEventListener('click', (e) => {
            e.stopPropagation();
            const btnZip = e.target.closest('#btn-ctx-zip');
            const btnMd = e.target.closest('#btn-ctx-md');
            const btnColab = e.target.closest('#btn-ctx-colab');
            const btnEditP = e.target.closest('#btn-ctx-edit-proj');
            const btnRenP = e.target.closest('#btn-ctx-ren-proj');
            const btnRenC = e.target.closest('#btn-ctx-ren-conv');
            const btnDelP = e.target.closest('#btn-ctx-del-proj');
            const btnDelC = e.target.closest('#btn-ctx-del-conv');
            const btnSairColab = e.target.closest('#btn-ctx-sair-colab');

            const { indexProj, indexConv } = coreState.alvoMenu || {};

            ctxMenu.style.display = 'none';

            if (btnZip) { exportarProjetoZip(indexProj); return; }
            if (btnMd) { exportarConversaMD(indexProj, indexConv); return; }
            if (btnColab) { abrirModalCompartilhar(); return; }
            if (btnEditP) { abrirModalEditarProjeto(); return; }
            if (btnRenP || btnRenC) { abrirModalRenomear(); return; }
            if (btnDelP) { deletarProjeto(); return; }
            if (btnDelC) { deletarConversa(); return; }
            if (btnSairColab) { sairDoProjetoColab(); return; }
        });
    }

    document.addEventListener('click', (e) => { 
        if (!e.target.closest('#config-menu') && !e.target.closest('#btn-config-menu')) { const m = document.getElementById('config-menu'); if(m) m.style.display = 'none'; }
        if (!e.target.closest('#profile-menu') && !e.target.closest('#btn-profile-menu')) { const m = document.getElementById('profile-menu'); if(m) m.style.display = 'none'; }
        if (!e.target.closest('#notifications-menu') && !e.target.closest('#btn-notif-header')) { const m = document.getElementById('notifications-menu'); if(m) m.style.display = 'none'; }
        if (!e.target.closest('#services-menu') && !e.target.closest('#btn-grid-servicos')) { 
            const m = document.getElementById('services-menu'); 
            if(m) m.style.display = 'none'; 
            const btnG = document.getElementById('btn-grid-servicos');
            if (btnG) btnG.classList.remove('active');
        }
        if (!e.target.closest('#historico-menu') && !e.target.closest('#btn-historico-header')) { const m = document.getElementById('historico-menu'); if(m) m.style.display = 'none'; }
        if (!e.target.closest('#model-dropdown-wrapper')) { fecharDropdownModelo(); }
        if (!e.target.closest('#context-menu') && !e.target.closest('.projeto-header') && !e.target.closest('.conversa-item')) { const m = document.getElementById('context-menu'); if(m) m.style.display = 'none'; }
    });

    const dropZone = document.getElementById('main-input-wrapper');
    if (dropZone) {
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); if (coreState.idProjetoAtivo !== null && coreState.idConversaAtiva !== null) dropZone.classList.add('drag-over'); });
        dropZone.addEventListener('dragleave', (e) => { e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over'); });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over');
            if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) { mostrarToast("Selecione uma conversa primeiro!", 'rgba(245, 130, 32, 0.9)', SVG_WARN); return; }

            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                const file = e.dataTransfer.files[0];
                const validExtensions = ['.cs', '.txt', '.js', '.json'];
                const isValidExt = validExtensions.some(ext => file.name.toLowerCase().endsWith(ext));
                if (file.type.startsWith('image/') || isValidExt) lidarComAnexo(file);
                else mostrarToast(getMeme('aviso'), 'rgba(245, 130, 32, 0.9)', SVG_WARN);
            }
        });
    }

    carregarProjetosLocais();
    renderizarSidebar();
    inicializarRedimensionadores();
    inicializarAutocompletarMencao();
    inicializarRedimensionadorSidebarDireita();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarAppDOM);
} else {
    inicializarAppDOM();
}

function irParaMensagem(idx) {
    const el = document.getElementById(`msg-wrapper-${idx}`);
    if(el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const bubble = el.querySelector('.balao');
        if(bubble) {
            const oldBoxShadow = bubble.style.boxShadow;
            bubble.style.boxShadow = '0 0 0 3px #F58220';
            setTimeout(() => { bubble.style.boxShadow = oldBoxShadow; }, 1500);
        }
        document.getElementById('historico-menu').style.display = 'none';
    }
}

// ==========================================================
// 3. LÓGICA DE UI E MODAIS EXPORTADAS
// ==========================================================
export function fecharModalAuth() { const m = document.getElementById('modal-auth'); if(m) m.style.display = 'none'; }
function abrirModalAuth() { document.getElementById('auth-error-msg').innerText = ''; document.getElementById('modal-auth').style.display = 'flex'; }
export function fecharModalPerfil() { document.getElementById('modal-perfil').style.display = 'none'; }
export function abrirModalApoio() { document.getElementById('modal-apoio').style.display = 'flex'; }
function fecharModalApoio() { document.getElementById('modal-apoio').style.display = 'none'; }

export function carregarProjetosLocais() {
    const salvo = localStorage.getItem('unity_projetos_locais');
    if (salvo) { 
        try {
            coreState.projetos = JSON.parse(salvo);
        } catch(e) {
            coreState.projetos = [];
        }
    } else { 
        coreState.projetos = []; 
    }
    
    (coreState.projetos || []).forEach(proj => {
        if (!proj.conversas || !Array.isArray(proj.conversas)) proj.conversas = [];
        proj.conversas.forEach(conv => {
            if (!conv.mensagens) conv.mensagens = [];
            if (!conv.mensagensResearch) conv.mensagensResearch = [...conv.mensagens];
            if (!conv.mensagensAgent) conv.mensagensAgent = [];
        });
    });

    renderizarSidebar();

    if (coreState.idProjetoAtivo === null && coreState.projetos.length > 0 && coreState.projetos[0].conversas && coreState.projetos[0].conversas.length > 0) {
        selecionarConversa(0, 0);
    }
}

export function abrirProfileMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('profile-menu');
    const btn = document.getElementById('btn-profile-menu').getBoundingClientRect();
    if (menu.style.display === 'block') { menu.style.display = 'none'; } 
    else {
        document.getElementById('config-menu').style.display = 'none';
        document.getElementById('notifications-menu').style.display = 'none';
        document.getElementById('historico-menu').style.display = 'none';
        menu.style.display = 'block'; menu.style.left = (btn.left + 10) + 'px'; menu.style.top = 'auto'; menu.style.bottom = (window.innerHeight - btn.top + 10) + 'px';
    }
}

export function posicionarMenuServicos() {
    const menu = document.getElementById('services-menu');
    const btnEl = document.getElementById('btn-grid-servicos');
    if (!menu || !btnEl || menu.style.display !== 'block') return;

    const btn = btnEl.getBoundingClientRect();
    menu.style.position = 'fixed';
    menu.style.top = (btn.bottom + 10) + 'px';
    menu.style.zIndex = '100005';

    const btnCenter = btn.left + (btn.width / 2);
    const menuWidth = 280;
    let targetLeft = btnCenter - (menuWidth / 2);

    if (targetLeft + menuWidth > window.innerWidth - 10) {
        targetLeft = window.innerWidth - menuWidth - 10;
    }
    if (targetLeft < 10) {
        targetLeft = 10;
    }

    menu.style.left = targetLeft + 'px';
    menu.style.right = 'auto';
}

function abrirMenuServicos(event) {
    event.stopPropagation();
    const menu = document.getElementById('services-menu');
    const btn = document.getElementById('btn-grid-servicos');
    if (!menu) return;
    if (menu.style.display === 'block') {
        menu.style.display = 'none';
        if (btn) btn.classList.remove('active');
    } else {
        document.getElementById('config-menu').style.display = 'none';
        document.getElementById('profile-menu').style.display = 'none';
        document.getElementById('historico-menu').style.display = 'none';
        document.getElementById('notifications-menu').style.display = 'none';
        menu.style.display = 'block';
        if (btn) btn.classList.add('active');
        posicionarMenuServicos();
    }
}

export function posicionarMenuNotificacoes() {
    const menu = document.getElementById('notifications-menu');
    const btnEl = document.getElementById('btn-notif-header');
    if (!menu || !btnEl || menu.style.display !== 'block') return;

    const btn = btnEl.getBoundingClientRect();
    menu.style.position = 'fixed';
    menu.style.top = (btn.bottom + 10) + 'px';
    menu.style.zIndex = '100005';

    const btnCenter = btn.left + (btn.width / 2);
    const menuWidth = 300;
    let targetLeft = btnCenter - (menuWidth / 2);

    if (targetLeft + menuWidth > window.innerWidth - 10) {
        targetLeft = window.innerWidth - menuWidth - 10;
    }
    if (targetLeft < 10) {
        targetLeft = 10;
    }

    menu.style.left = targetLeft + 'px';
    menu.style.right = 'auto';
}

function abrirMenuNotificacoes(event) {
    event.stopPropagation();
    const menu = document.getElementById('notifications-menu'); 
    if (menu.style.display === 'block') { 
        menu.style.display = 'none'; 
    } else {
        document.getElementById('config-menu').style.display = 'none'; 
        document.getElementById('profile-menu').style.display = 'none'; 
        document.getElementById('historico-menu').style.display = 'none';
        const servMenu = document.getElementById('services-menu');
        if (servMenu) servMenu.style.display = 'none';
        menu.style.display = 'block'; 
        posicionarMenuNotificacoes();
    }
}

window.addEventListener('resize', () => {
    posicionarMenuNotificacoes();
    posicionarMenuServicos();
});

export function atualizarPainelNotificacoesUnificado() {
    const listaNotif = document.getElementById('lista-notificacoes-popup'); listaNotif.innerHTML = '';
    const totalItens = coreState.cacheConvites.length + coreState.cacheNotifs.length;
    document.getElementById('badge-notificacao').style.display = totalItens > 0 ? 'block' : 'none';
    if (totalItens === 0) { listaNotif.innerHTML = `<div style="color: #8b949e; font-size: 0.85rem; text-align: center; padding: 10px;">Nenhuma notificação.</div>`; return; }

    coreState.cacheConvites.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).forEach((convite) => {
        listaNotif.innerHTML += `
            <div style="background: rgba(255,255,255,0.03); padding: 8px; border-radius: 6px; margin-bottom: 6px; font-size: 0.85rem; border: 1px solid rgba(245, 130, 32, 0.2);">
                <div style="color: #e6edf3; margin-bottom: 6px;"><b>${escapeHTML(formatarNomeUsuario(convite.remetente))}</b> convidou você para <b>${escapeHTML(convite.projetoNome)}</b></div>
                <div style="display: flex; gap: 6px;">
                    <button class="btn-aceitar-convite" data-cid="${convite.id}" data-pid="${convite.projetoId}" data-rem="${convite.remetente}" data-pnome="${convite.projetoNome}" style="flex:1; background:#2ea043; color:white; border:none; padding:4px; border-radius:4px; cursor:pointer; font-weight:600;">Aceitar</button>
                    <button class="btn-recusar-convite" data-cid="${convite.id}" data-pid="${convite.projetoId}" data-rem="${convite.remetente}" data-pnome="${convite.projetoNome}" style="flex:1; background:#da3633; color:white; border:none; padding:4px; border-radius:4px; cursor:pointer; font-weight:600;">Recusar</button>
                </div>
            </div>`;
    });
    coreState.cacheNotifs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).forEach((notif) => {
        listaNotif.innerHTML += `
            <div style="background: rgba(255,255,255,0.03); padding: 8px; border-radius: 6px; margin-bottom: 6px; font-size: 0.85rem;">
                <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
                    <span style="color: #e6edf3; flex: 1;">${DOMPurify.sanitize(notif.mensagem)}</span>
                    <button class="btn-apagar-notif" data-nid="${notif.id}" style="background: transparent; border: none; color: #8b949e; cursor: pointer; padding: 2px; font-weight: bold; line-height: 1;">✕</button>
                </div>
            </div>`;
    });
}

function selecionarNivel(nivelID) {
    coreState.perfilGlobalData.nivel = nivelID;
    document.querySelectorAll('.level-btn').forEach(btn => btn.classList.remove('active'));
    const btnSelecionado = document.getElementById(`btn-nivel-${nivelID}`);
    if (btnSelecionado) btnSelecionado.classList.add('active');
}

export function atualizarBotaoPerfilGlobal() {
    if(!coreState.usuarioAtual) return;
    const userEmail = coreState.usuarioAtual.email;
    const nomeAtual = coreState.mapUsuarios[userEmail] || coreState.usuarioAtual.displayName || formatarNomeUsuario(userEmail);
    const photoUrl = coreState.usuarioAtual.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(nomeAtual)}&background=21262d&color=c9d1d9&rounded=true`;
    const btnProfile = document.getElementById('btn-profile-menu');
    if(btnProfile) btnProfile.innerHTML = `<img src="${photoUrl}" alt="Avatar" style="width: 24px; height: 24px; border-radius: 50%; object-fit: cover;"> <span class="texto-btn" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHTML(nomeAtual)}</span>`;
}

function renderizarTags() {
    const TAGS_DISPONIVEIS = ["Programador C#", "Mecânicas", "Bot AI", "Level Design", "Animation 2D", "Animation 3D", "Banco de dados", "Tech Artist", "UI/UX", "VFX", "Multiplayer/Netcode", "Mobile", "VR/AR", "Game Design", "Sound Design", "Monetização", "Shader Graph", "Cinematics"];
    const container = document.getElementById('container-tags');
    if(!container) return;
    container.innerHTML = '';
    TAGS_DISPONIVEIS.forEach(tag => {
        const isSelected = coreState.tagsSelecionadas.includes(tag);
        const span = document.createElement('span'); span.className = `tag-badge ${isSelected ? 'selected' : ''}`; span.innerText = tag;
        span.onclick = () => {
            if(coreState.tagsSelecionadas.includes(tag)) { coreState.tagsSelecionadas = coreState.tagsSelecionadas.filter(t => t !== tag); } else { coreState.tagsSelecionadas.push(tag); }
            renderizarTags();
        };
        container.appendChild(span);
    });
}

function abrirModalPerfil() {
    document.getElementById('profile-menu').style.display = 'none';
    if(!coreState.usuarioAtual) return;
    document.getElementById('input-perfil-nome').value = coreState.mapUsuarios[coreState.usuarioAtual.email] || coreState.usuarioAtual.displayName || formatarNomeUsuario(coreState.usuarioAtual.email);
    document.getElementById('input-perfil-profissao').value = coreState.perfilGlobalData.profissao;
    const askSaveToggle = document.getElementById('toggle-ask-save');
    if (askSaveToggle) {
        askSaveToggle.checked = localStorage.getItem('unity_config_ask_save') === 'true';
    }
    const codPlanToggle = document.getElementById('toggle-codigo-planejamento');
    if (codPlanToggle) {
        codPlanToggle.checked = coreState.prefGerarCodigoPlanejamento;
    }
    const exibirTokensToggle = document.getElementById('toggle-exibir-tokens');
    if (exibirTokensToggle) {
        exibirTokensToggle.checked = coreState.prefExibirTokens !== false;
    }
    coreState.tagsSelecionadas = [...coreState.perfilGlobalData.tags];
    renderizarTags();
    selecionarNivel(coreState.perfilGlobalData.nivel || 'six_seven');

    const roleBadge = document.getElementById('badge-perfil-role');
    const roleDesc = document.getElementById('desc-perfil-role');
    if (roleBadge && roleDesc) {
        const roles = coreState.perfilGlobalData.roles || [coreState.perfilGlobalData.role || 'aluno'];
        const roleBadgesHTML = roles.map(r => {
            if (r === 'host') return `<span style="font-size: 0.75rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(163, 113, 247, 0.2); color: #bc8cff; border: 1px solid rgba(163, 113, 247, 0.4); text-transform: uppercase;">Host</span>`;
            if (r === 'adm') return `<span style="font-size: 0.75rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(218, 54, 51, 0.2); color: #ff7b72; border: 1px solid rgba(218, 54, 51, 0.4); text-transform: uppercase;">Adm Combogó</span>`;
            if (r === 'combogo') return `<span style="font-size: 0.75rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(245, 130, 32, 0.2); color: #F58220; border: 1px solid rgba(245, 130, 32, 0.4); text-transform: uppercase;">Combogó</span>`;
            if (r === 'admAmana') return `<span style="font-size: 0.75rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(46, 204, 113, 0.2); color: #2ecc71; border: 1px solid rgba(46, 204, 113, 0.4); text-transform: uppercase;">Adm Amana</span>`;
            if (r === 'amana') return `<span style="font-size: 0.75rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(39, 174, 96, 0.2); color: #27ae60; border: 1px solid rgba(39, 174, 96, 0.4); text-transform: uppercase;">Amana</span>`;
            return `<span style="font-size: 0.75rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(56, 139, 253, 0.15); color: #58a6ff; border: 1px solid rgba(56, 139, 253, 0.3); text-transform: uppercase;">Aluno</span>`;
        }).join(' ');

        roleBadge.parentElement.innerHTML = `
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
                ${roleBadgesHTML}
            </div>
            <span id="desc-perfil-role" style="font-size: 0.78rem; color: #8b949e; margin-left: 8px;">${roles.includes('host') ? 'Servidor Central P2P' : roles.some(r => ['adm','combogo','admAmana','amana'].includes(r)) ? 'Acesso ao ComboDrive' : 'Acesso padrão'}</span>
        `;
    }

    document.getElementById('modal-perfil').style.display = 'flex';
}

function abrirModalEditarProjeto() {
    document.getElementById('context-menu').style.display = 'none';
    if (coreState.alvoMenu.indexProj === null) return;
    const proj = coreState.projetos[coreState.alvoMenu.indexProj];
    if (!proj) return;

    window._editandoProjetoIndex = coreState.alvoMenu.indexProj;

    const modalTitle = document.querySelector('#modal-projeto h3');
    const confirmBtn = document.getElementById('btn-salvar-projeto');
    if (modalTitle) modalTitle.innerText = 'Editar Projeto';
    if (confirmBtn) confirmBtn.innerText = 'Salvar Alterações';

    document.getElementById('input-nome-projeto').value = proj.nome || '';
    document.getElementById('input-genero-projeto').value = proj.genero || '';
    document.getElementById('input-desc-projeto').value = proj.descricao || '';

    document.getElementById('modal-projeto').style.display = 'flex';
}

function abrirMenuContexto(event, tipo, indexProj, indexConv = null) {
    coreState.alvoMenu = { tipo, indexProj, indexConv };
    const menu = document.getElementById('context-menu');
    let menuHTML = '';
    
    if (tipo === 'projeto') {
        const isDonoProjeto = !coreState.usuarioAtual || !coreState.projetos[indexProj].membros || coreState.projetos[indexProj].membros[0] === coreState.usuarioAtual.email;
        const isMembroConvidado = coreState.usuarioAtual && coreState.projetos[indexProj].membros && coreState.projetos[indexProj].membros[0] !== coreState.usuarioAtual.email && coreState.projetos[indexProj].membros.includes(coreState.usuarioAtual.email);

        if (coreState.usuarioAtual && coreState.projetos[indexProj].id) {
            menuHTML += `<div class="context-item" style="color:#F58220" id="btn-ctx-colab">${SVG_SHARE} Gerenciar Colab</div><hr style="margin:5px 0; border-color:rgba(255,255,255,0.05);">`;
        }
        if (isDonoProjeto) {
            menuHTML += `<div class="context-item" id="btn-ctx-edit-proj">${SVG_EDIT} Editar Projeto</div>`;
        }
        menuHTML += `<div class="context-item" id="btn-ctx-zip">${SVG_ARCHIVE} Baixar (.zip)</div>`;
        if (isDonoProjeto) {
            menuHTML += `<div class="context-item danger" id="btn-ctx-del-proj">${SVG_TRASH} Apagar Projeto</div>`;
        } else if (isMembroConvidado) {
            menuHTML += `<div class="context-item danger" id="btn-ctx-sair-colab"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg> Sair do Colab</div>`;
        }
    } else {
        const conv = coreState.projetos[indexProj].conversas[indexConv];
        const isDonoConversa = !coreState.usuarioAtual || !conv.criador || conv.criador === coreState.usuarioAtual.email;
        menuHTML = `<div class="context-item" id="btn-ctx-ren-conv">${SVG_EDIT} Renomear Conversa</div><div class="context-item" id="btn-ctx-md">${SVG_FILE} Baixar (.md)</div>`;
        if (isDonoConversa) menuHTML += `<div class="context-item danger" id="btn-ctx-del-conv">${SVG_TRASH} Apagar Conversa</div>`;
    }
    
    menu.innerHTML = menuHTML;
    menu.style.display = 'block';
    
    // Posicionamento inteligente para não ser cortado nas bordas
    const menuW = 200;
    const menuH = 220;
    let pageX = event.pageX || (event.clientX + window.scrollX);
    let pageY = event.pageY || (event.clientY + window.scrollY);

    if (pageX + menuW > window.innerWidth) pageX = window.innerWidth - menuW - 10;
    if (pageY + menuH > window.innerHeight + window.scrollY) pageY = window.innerHeight + window.scrollY - menuH - 10;

    menu.style.left = pageX + 'px';
    menu.style.top = pageY + 'px';
    menu.style.zIndex = '100010';

    const bColab = document.getElementById('btn-ctx-colab'); if(bColab) bColab.onclick = abrirModalCompartilhar;
    const bEditP = document.getElementById('btn-ctx-edit-proj'); if(bEditP) bEditP.onclick = abrirModalEditarProjeto;
    const bRenC = document.getElementById('btn-ctx-ren-conv'); if(bRenC) bRenC.onclick = abrirModalRenomear;
    const bZip = document.getElementById('btn-ctx-zip'); if(bZip) bZip.onclick = (e) => { e.stopPropagation(); exportarProjetoZip(indexProj); };
    const bMd = document.getElementById('btn-ctx-md'); if(bMd) bMd.onclick = (e) => { e.stopPropagation(); exportarConversaMD(indexProj, indexConv); };
    const bDelP = document.getElementById('btn-ctx-del-proj'); if(bDelP) bDelP.onclick = deletarProjeto;
    const bDelC = document.getElementById('btn-ctx-del-conv'); if(bDelC) bDelC.onclick = deletarConversa;
    const bSairC = document.getElementById('btn-ctx-sair-colab'); if(bSairC) bSairC.onclick = sairDoProjetoColab;
}

function abrirModal() { 
    window._editandoProjetoIndex = null;
    const modalTitle = document.querySelector('#modal-projeto h3');
    const confirmBtn = document.getElementById('btn-salvar-projeto');
    if (modalTitle) modalTitle.innerText = 'Novo Projeto';
    if (confirmBtn) confirmBtn.innerText = 'Criar Projeto';

    document.getElementById('input-nome-projeto').value = ''; 
    document.getElementById('input-genero-projeto').value = '';
    document.getElementById('input-desc-projeto').value = '';
    document.getElementById('modal-projeto').style.display = 'flex'; 
    document.getElementById('input-nome-projeto').focus(); 
}

function fecharModal() { document.getElementById('modal-projeto').style.display = 'none'; }
function fecharModalRenomear() { document.getElementById('modal-renomear').style.display = 'none'; }
function abrirModalApiKey() { document.getElementById('config-menu').style.display = 'none'; document.getElementById('modal-apikey').style.display = 'flex'; }

function abrirModalRenomear() {
    const modal = document.getElementById('modal-renomear');
    const inputNome = document.getElementById('input-nome-renomear');
    const tituloModal = document.getElementById('titulo-modal-renomear');
    if (!modal || !inputNome || !coreState.alvoMenu) return;

    const { tipo, indexProj, indexConv } = coreState.alvoMenu;
    let nomeAtual = '';
    if (tipo === 'projeto') {
        nomeAtual = coreState.projetos[indexProj]?.nome || '';
        if (tituloModal) tituloModal.innerText = 'Renomear Projeto';
    } else {
        nomeAtual = coreState.projetos[indexProj]?.conversas?.[indexConv]?.nome || '';
        if (tituloModal) tituloModal.innerText = 'Renomear Conversa';
    }

    inputNome.value = nomeAtual;
    modal.style.display = 'flex';
    inputNome.focus();
    inputNome.select();
}

function confirmarProjeto() {
    const nome = document.getElementById('input-nome-projeto').value.trim(); 
    const genero = document.getElementById('input-genero-projeto').value.trim(); 
    const descricao = document.getElementById('input-desc-projeto').value.trim();
    if (!nome) return; 
    fecharModal(); 

    if (window._editandoProjetoIndex !== null && window._editandoProjetoIndex !== undefined) {
        const idx = window._editandoProjetoIndex;
        window._editandoProjetoIndex = null;
        modificarProjeto(idx, (p) => {
            p.nome = nome;
            p.genero = genero;
            p.descricao = descricao;
            return { nome: nome, genero: genero, descricao: descricao };
        });
        renderizarSidebar();
        mostrarToast("Projeto editado com sucesso!", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
        return;
    }

    if (coreState.usuarioAtual) {
        addDoc(collection(db, "projetos"), { nome: nome, genero: genero, descricao: descricao, aberto: true, conversas: [], membros: [coreState.usuarioAtual.email], presenca: {} });
        mostrarToast(getMeme('sucesso'), 'rgba(245, 130, 32, 0.9)', SVG_FOLDER); 
    } else { 
        coreState.projetos.push({ nome: nome, genero: genero, descricao: descricao, aberto: true, conversas: [] }); 
        localStorage.setItem('unity_projetos_locais', JSON.stringify(coreState.projetos)); 
        renderizarSidebar(); 
    }
}

function confirmarRenomear() {
    const novo = document.getElementById('input-nome-renomear').value.trim(); 
    if (!novo || !coreState.alvoMenu) return;
    const { tipo, indexProj, indexConv } = coreState.alvoMenu;

    modificarProjeto(indexProj, (proj) => {
        if (tipo === 'projeto') {
            proj.nome = novo; 
        } else if (proj.conversas && proj.conversas[indexConv]) {
            proj.conversas[indexConv].nome = novo;
        }
        return { nome: proj.nome, conversas: proj.conversas };
    });
    renderizarSidebar(); 
    if (coreState.idProjetoAtivo === indexProj && coreState.idConversaAtiva === indexConv && coreState.projetos[indexProj]?.conversas?.[indexConv]) {
        document.getElementById('header-title').innerText = `${escapeHTML(coreState.projetos[indexProj].nome)} / ${escapeHTML(coreState.projetos[indexProj].conversas[indexConv].nome)}`;
    }
    fecharModalRenomear();
    mostrarToast("Conversa renomeada!", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
}

function salvarApiKey() { 
    coreState.userApiKey = document.getElementById('input-api-key').value.trim(); 
    localStorage.removeItem('unity_google_api_key');
    if (coreState.usuarioAtual) { try { setDoc(doc(db, "usuarios", coreState.usuarioAtual.uid), { googleApiKey: coreState.userApiKey }, { merge: true }); } catch(e) {} }
    document.getElementById('modal-apikey').style.display = 'none'; atualizarIndicadorApiKey(coreState.userApiKey); mostrarToast(getMeme('sucesso'), 'rgba(245, 130, 32, 0.9)', SVG_SETTINGS); 
}

function alternarSidebar() { 
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (window.innerWidth <= 768) {
        sidebar.classList.toggle('open');
        backdrop.classList.toggle('active');
    } else {
        sidebar.classList.toggle('recolhido');
    }
}

export function obterEstadosAbertosLocais() {
    try {
        const key = coreState.usuarioAtual ? `comboboy_open_projects_${coreState.usuarioAtual.email}` : 'comboboy_open_projects_local';
        return JSON.parse(localStorage.getItem(key)) || {};
    } catch(e) { return {}; }
}

export function salvarEstadoAbertoLocal(projKey, estaAberto) {
    try {
        const key = coreState.usuarioAtual ? `comboboy_open_projects_${coreState.usuarioAtual.email}` : 'comboboy_open_projects_local';
        const map = obterEstadosAbertosLocais();
        map[projKey] = estaAberto;
        localStorage.setItem(key, JSON.stringify(map));
    } catch(e) {}
}

export function obterOrdemProjetosLocal() {
    try {
        const key = coreState.usuarioAtual ? `comboboy_project_order_${coreState.usuarioAtual.email}` : 'comboboy_project_order_local';
        return JSON.parse(localStorage.getItem(key)) || [];
    } catch(e) { return []; }
}

export function salvarOrdemProjetosLocal() {
    try {
        const key = coreState.usuarioAtual ? `comboboy_project_order_${coreState.usuarioAtual.email}` : 'comboboy_project_order_local';
        const ordemKeys = coreState.projetos.map(p => p.id || p.nome);
        localStorage.setItem(key, JSON.stringify(ordemKeys));
    } catch(e) {}
}

export function aplicarOrdemProjetosLocal() {
    const ordemSalva = obterOrdemProjetosLocal();
    if (!ordemSalva || ordemSalva.length === 0) return;

    coreState.projetos.sort((a, b) => {
        const keyA = a.id || a.nome;
        const keyB = b.id || b.nome;
        const idxA = ordemSalva.indexOf(keyA);
        const idxB = ordemSalva.indexOf(keyB);
        if (idxA === -1 && idxB === -1) return 0;
        if (idxA === -1) return 1;
        if (idxB === -1) return -1;
        return idxA - idxB;
    });
}

function alternarPasta(indexProj) { 
    const proj = coreState.projetos[indexProj];
    if (!proj) return;
    const projKey = proj.id || proj.nome;
    const mapAbertos = obterEstadosAbertosLocais();
    const estadoAtual = mapAbertos[projKey] !== undefined ? mapAbertos[projKey] : (proj.aberto !== false);
    const novoEstado = !estadoAtual;
    salvarEstadoAbertoLocal(projKey, novoEstado);
    proj.aberto = novoEstado;
    renderizarSidebar(); 
}

function abrirConfigMenu(e) { 
    e.stopPropagation(); 
    const menu = document.getElementById('config-menu'); 
    const btn = document.getElementById('btn-config-menu').getBoundingClientRect(); 
    if (menu.style.display === 'block') { 
        menu.style.display = 'none'; 
    } else { 
        document.getElementById('profile-menu').style.display = 'none'; 
        document.getElementById('notifications-menu').style.display = 'none'; 
        document.getElementById('historico-menu').style.display = 'none';
        menu.style.display = 'block'; 

        if (btn.top > window.innerHeight / 2) {
            menu.style.bottom = (window.innerHeight - btn.top + 8) + 'px'; 
            menu.style.top = 'auto'; 
        } else {
            menu.style.top = (btn.bottom + 8) + 'px'; 
            menu.style.bottom = 'auto'; 
        }

        if (btn.left > window.innerWidth / 2) {
            menu.style.right = Math.max(10, (window.innerWidth - btn.right)) + 'px';
            menu.style.left = 'auto';
        } else {
            menu.style.left = (btn.left + 10) + 'px';
            menu.style.right = 'auto';
        }
    } 
}

function togglePersonalizar(event) {
    if (event) event.stopPropagation();
    const content = document.getElementById('accordion-personalizar');
    const chevron = document.getElementById('icon-chevron-personalizar');
    if (content.style.display === 'none' || content.style.display === '') {
        content.style.display = 'flex'; chevron.style.transform = 'rotate(180deg)';
        document.getElementById('label-chat-fs').innerText = coreState.prefChatFs.toFixed(2);
        document.getElementById('label-code-fs').innerText = coreState.prefCodeFs.toFixed(2);
        document.getElementById('check-pref-comentado').checked = coreState.prefComentado;
    } else {
        content.style.display = 'none'; chevron.style.transform = 'rotate(0deg)';
    }
}
function ajustarFonte(tipo, valor) {
    if (tipo === 'chat') { coreState.prefChatFs = Math.max(0.7, Math.min(1.5, coreState.prefChatFs + valor)); document.getElementById('label-chat-fs').innerText = coreState.prefChatFs.toFixed(2); } 
    else { coreState.prefCodeFs = Math.max(0.7, Math.min(1.5, coreState.prefCodeFs + valor)); document.getElementById('label-code-fs').innerText = coreState.prefCodeFs.toFixed(2); }
    salvarPersonalizacao();
    aplicarTamanhosFonte(coreState.prefChatFs, coreState.prefCodeFs);
}

function mudarTamanhoResposta(detalhado, start = false) {
    coreState.prefDetalhado = detalhado;
    const label = document.getElementById('label-resp-size');
    if (label) label.innerText = coreState.prefDetalhado ? "Detalhadas" : "Curtas";
    const btnPrev = document.getElementById('btn-resp-prev');
    if (btnPrev) btnPrev.disabled = !coreState.prefDetalhado;
    const btnNext = document.getElementById('btn-resp-next');
    if (btnNext) btnNext.disabled = coreState.prefDetalhado;
    if (!start) salvarPersonalizacao();
}
window.mudarTamanhoResposta = mudarTamanhoResposta;

function salvarPersonalizacao() {
    const elComentado = document.getElementById('check-pref-comentado');
    if (elComentado) coreState.prefComentado = elComentado.checked;

    localStorage.setItem('unity_pref_chat_fs', coreState.prefChatFs);
    localStorage.setItem('unity_pref_code_fs', coreState.prefCodeFs);
    localStorage.setItem('unity_pref_comentado', coreState.prefComentado);
    localStorage.setItem('unity_pref_detalhado', coreState.prefDetalhado);

    if (coreState.usuarioAtual) {
        setDoc(doc(db, "usuarios", coreState.usuarioAtual.uid), {
            prefChatFs: coreState.prefChatFs,
            prefCodeFs: coreState.prefCodeFs,
            prefTemaIndex: coreState.prefTemaIndex,
            prefDetalhado: coreState.prefDetalhado,
            prefComentado: coreState.prefComentado
        }, { merge: true }).catch(e => console.warn("Erro ao salvar preferencias na nuvem:", e));
    }
}

function confirmarCompartilhamento() {
    const email = document.getElementById('input-email-convite').value.trim();
    if (email && coreState.usuarioAtual && coreState.alvoMenu.indexProj !== null) {
        const proj = coreState.projetos[coreState.alvoMenu.indexProj];
        addDoc(collection(db, "convites"), { projetoId: proj.id, projetoNome: proj.nome, remetente: coreState.usuarioAtual.email, destinatario: email, status: "pendente", timestamp: Date.now() }).then(() => {
            document.getElementById('input-email-convite').value = ''; document.getElementById('modal-compartilhar').style.display='none'; mostrarToast('Convite enviado!', 'rgba(46, 204, 113, 0.9)', SVG_SHARE);
        });
    }
}

// CORREÇÃO: Função de remover usuários refeita com Mutação Segura
function abrirModalCompartilhar() {
    document.getElementById('context-menu').style.display = 'none'; document.getElementById('input-email-convite').value = '';
    const container = document.getElementById('lista-colaboradores-atual'); container.innerHTML = '';
    if (coreState.alvoMenu.indexProj !== null) {
        const proj = coreState.projetos[coreState.alvoMenu.indexProj]; const membros = proj.membros || [];
        membros.forEach(email => {
            const row = document.createElement('div'); row.className = 'colaborador-row';
            const badgeDono = (email === membros[0]) ? ' <span style="font-size:0.75rem; background:rgba(245,130,32,0.2); color:#F58220; padding:1px 6px; border-radius:4px; margin-left:6px;">Dono</span>' : '';
            row.innerHTML = `<span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width: 260px;" title="${escapeHTML(email)}">${escapeHTML(formatarNomeUsuario(email))}${badgeDono}</span>`;
            if (email !== membros[0]) {
                const btnRemover = document.createElement('button'); btnRemover.className = 'btn-remover-collab'; btnRemover.innerText = 'Remover';
                btnRemover.onclick = () => {
                    if (confirm(`Deseja remover ${formatarNomeUsuario(email)}?`)) {
                        modificarProjeto(coreState.alvoMenu.indexProj, (p) => {
                            if (p.membros) p.membros = p.membros.filter(m => m !== email);
                            if (p.presenca && p.presenca[email] !== undefined) delete p.presenca[email];
                            if (p.chamada && p.chamada[email] !== undefined) delete p.chamada[email];
                            if (p.tela === email) p.tela = null;
                            return { membros: p.membros, presenca: p.presenca || {}, chamada: p.chamada || {}, tela: p.tela || null };
                        });
                        abrirModalCompartilhar();
                    }
                };
                row.appendChild(btnRemover);
            }
            container.appendChild(row);
        });
    }
    document.getElementById('modal-compartilhar').style.display = 'flex';
}

export function renderizarSidebar() {
    const container = document.getElementById('lista-projetos');
    if(!container) return;
    container.innerHTML = ''; 

    const termoPesquisa = (document.getElementById('input-pesquisa-sidebar')?.value || '').trim().toLowerCase();

    const mapAbertos = obterEstadosAbertosLocais();

    coreState.projetos.forEach((proj, indexProj) => {
        if (!proj.conversas || !Array.isArray(proj.conversas)) proj.conversas = [];
        const projKey = proj.id || proj.nome;
        const estaAberto = mapAbertos[projKey] !== undefined ? mapAbertos[projKey] : (proj.aberto !== false);
        proj.aberto = estaAberto;

        // Se houver termo de busca, verifica se o projeto, alguma conversa ou criador de conversa bate com o termo
        const nomeProj = (proj.nome || '').toLowerCase();
        const bateuProjeto = termoPesquisa === '' || nomeProj.includes(termoPesquisa);

        // Conversas que batem com a busca
        const conversasFiltradas = proj.conversas.map((conv, cIdx) => {
            const nomeConv = (conv.nome || '').toLowerCase();
            const criadorEmail = (conv.criador || '').toLowerCase();
            const criadorNome = (coreState.mapUsuarios[conv.criador] || formatarNomeUsuario(conv.criador) || '').toLowerCase();
            const bateuConv = termoPesquisa === '' || nomeConv.includes(termoPesquisa) || criadorEmail.includes(termoPesquisa) || criadorNome.includes(termoPesquisa);
            return { conv, cIdx, bateu: bateuConv };
        });

        const temConversaBateu = conversasFiltradas.some(item => item.bateu);

        // Se nem o projeto nem nenhuma conversa bateu com o termo de pesquisa, não exibe
        if (!bateuProjeto && !temConversaBateu) {
            return;
        }

        // Se está pesquisando e uma conversa bateu, força abertura da pasta para facilitar visualização
        const deveEstarAberto = (termoPesquisa !== '') ? true : proj.aberto;

        const iconePasta = deveEstarAberto 
            ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand-color, #F58220)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M5 19l1.89-9H22l-2 9H5z"></path><path d="M5 19H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v2"></path></svg>`
            : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8b949e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`;
        const safeProjNome = escapeHTML(proj.nome);
        const inicialProjeto = safeProjNome.charAt(0).toUpperCase();

        const projetoDiv = document.createElement('div');
        projetoDiv.className = 'projeto-item';
        projetoDiv.setAttribute('draggable', 'true');
        projetoDiv.setAttribute('data-proj', indexProj);

        projetoDiv.innerHTML = `
            <div class="projeto-header" data-proj="${indexProj}">
                <div class="projeto-avatar" title="${safeProjNome}">${inicialProjeto}</div>
                <div class="projeto-titulo" style="display:flex; align-items:center; gap:6px; overflow:hidden;">
                    ${iconePasta}
                    <span class="projeto-titulo-texto" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${safeProjNome}</span>
                </div>
                <div class="projeto-acoes" style="display:flex; align-items:center; gap:2px; flex-shrink:0;">
                    <button class="icon-btn btn-options-proj" title="Opções do Projeto" data-proj="${indexProj}">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.5"></circle><circle cx="12" cy="5" r="1.5"></circle><circle cx="12" cy="19" r="1.5"></circle></svg>
                    </button>
                    <button class="icon-btn btn-new-conv" title="Nova Conversa" data-proj="${indexProj}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                    </button>
                </div>
            </div>
            <div class="lista-conversas ${deveEstarAberto ? 'aberta' : ''}" id="conversas-${indexProj}"></div>
        `;

        projetoDiv.addEventListener('dragstart', (e) => {
            e.stopPropagation();
            e.dataTransfer.setData('text/plain', String(indexProj));
            e.dataTransfer.effectAllowed = 'move';
            projetoDiv.classList.add('dragging');
        });

        projetoDiv.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            projetoDiv.classList.add('drag-over');
        });

        projetoDiv.addEventListener('dragleave', (e) => {
            e.stopPropagation();
            projetoDiv.classList.remove('drag-over');
        });

        projetoDiv.addEventListener('dragend', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.projeto-item').forEach(el => {
                el.classList.remove('dragging', 'drag-over');
            });
        });

        projetoDiv.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            document.querySelectorAll('.projeto-item').forEach(el => {
                el.classList.remove('dragging', 'drag-over');
            });

            const fromIndexStr = e.dataTransfer.getData('text/plain');
            if (fromIndexStr === '') return;

            const fromIndex = parseInt(fromIndexStr, 10);
            const toIndex = indexProj;

            if (fromIndex === toIndex || isNaN(fromIndex) || isNaN(toIndex)) return;

            const [itemMovido] = coreState.projetos.splice(fromIndex, 1);
            coreState.projetos.splice(toIndex, 0, itemMovido);

            if (coreState.idProjetoAtivo !== null) {
                if (coreState.idProjetoAtivo === fromIndex) {
                    coreState.idProjetoAtivo = toIndex;
                } else if (fromIndex < coreState.idProjetoAtivo && toIndex >= coreState.idProjetoAtivo) {
                    coreState.idProjetoAtivo--;
                } else if (fromIndex > coreState.idProjetoAtivo && toIndex <= coreState.idProjetoAtivo) {
                    coreState.idProjetoAtivo++;
                }
            }

            if (!coreState.usuarioAtual) {
                localStorage.setItem('unity_projetos_locais', JSON.stringify(coreState.projetos));
            }
            
            salvarOrdemProjetosLocal();

            renderizarSidebar();
            mostrarToast("Ordem dos projetos atualizada!", "rgba(245, 130, 32, 0.9)", SVG_FOLDER);
        });

        container.appendChild(projetoDiv);

        const containerConversas = document.getElementById(`conversas-${indexProj}`);
        
        (proj.conversas || []).forEach((conv, indexConv) => {
            // Se houver pesquisa ativa e esta conversa não bater com a busca, e o projeto também não bateu diretamente pelo nome, oculta a conversa
            if (termoPesquisa !== '') {
                const nomeConv = (conv.nome || '').toLowerCase();
                const criadorEmail = (conv.criador || '').toLowerCase();
                const criadorNome = (coreState.mapUsuarios[conv.criador] || formatarNomeUsuario(conv.criador) || '').toLowerCase();
                const bateu = nomeConv.includes(termoPesquisa) || criadorEmail.includes(termoPesquisa) || criadorNome.includes(termoPesquisa) || bateuProjeto;
                if (!bateu) return;
            }

            const estaProcessando = conv.processando === true;
            const estaAtiva = (coreState.idProjetoAtivo == indexProj && coreState.idConversaAtiva == indexConv);
            
            let emailsNaConversa = [];
            if (proj.presenca) {
                const agora = Date.now();
                const timeoutPresenca = 45000; // 45s de inatividade -> offline
                Object.entries(proj.presenca).forEach(([emailUser, val]) => {
                    if (proj.membros && !proj.membros.includes(emailUser)) return;
                    let cIdx = val;
                    let lastSeen = null;
                    if (typeof val === 'object' && val !== null) {
                        cIdx = val.conv;
                        lastSeen = val.lastSeen;
                    }
                    if (lastSeen && (agora - lastSeen > timeoutPresenca)) return;
                    if (cIdx == indexConv) emailsNaConversa.push(emailUser);
                });
            }

            let avataresPresencaHTML = '';
            if (emailsNaConversa.length > 0) {
                const maxAvatars = 2;
                avataresPresencaHTML += `<div style="display:flex; align-items:center;">`;
                emailsNaConversa.slice(0, maxAvatars).forEach((email, idx) => {
                    const nome = formatarNomeUsuario(email);
                    const avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(nome)}&background=21262d&color=c9d1d9&rounded=true`;
                    const margin = idx > 0 ? '-8px' : '0';
                    const zIndex = 10 - idx;
                    // CORREÇÃO: Borda verde brilhante para quem está na WebRTC!
                    const isNaChamada = proj.chamada && proj.chamada[email];
                    const avatarBorder = isNaChamada ? 'border: 2px solid #2ea043;' : 'border: 2px solid #161b22;';
                    avataresPresencaHTML += `<img src="${avatar}" title="${escapeHTML(nome)}" style="width: 20px; height: 20px; border-radius: 50%; ${avatarBorder} object-fit: cover; margin-left: ${margin}; z-index: ${zIndex}; position: relative; box-shadow: ${isNaChamada ? '0 0 5px rgba(46,160,67,0.5)' : 'none'};">`;
                });

                if (emailsNaConversa.length > maxAvatars) {
                    const extrasCount = emailsNaConversa.length - maxAvatars;
                    const nomesOcultos = emailsNaConversa.slice(maxAvatars).map(e => formatarNomeUsuario(e)).join(', ');
                    avataresPresencaHTML += `<div class="mais-colabs" onclick="event.stopPropagation(); window.mostrarToast('Também na sala: ${escapeHTML(nomesOcultos)}', 'rgba(245, 130, 32, 0.9)')" style="width: 20px; height: 20px; border-radius: 50%; background: #F58220; color: white; font-size: 0.65rem; display: flex; align-items: center; justify-content: center; font-weight: bold; border: 2px solid #161b22; margin-left: -8px; position: relative; z-index: 0; cursor: pointer; transition: 0.2s;" title="Mais colaboradores">+${extrasCount}</div>`;
                }
                avataresPresencaHTML += `</div>`;
            }

            const convDiv = document.createElement('div');
            convDiv.id = `conv-${indexProj}-${indexConv}`;
            convDiv.className = `conversa-item ${estaAtiva ? 'ativa' : ''} ${estaProcessando ? 'processando' : ''}`;
            convDiv.dataset.proj = indexProj;
            convDiv.dataset.conv = indexConv;
            convDiv.innerHTML = `
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width: calc(100% - 50px); pointer-events: none;">${escapeHTML(conv.nome)}</span>
                <span style="display:flex; align-items:center; flex-shrink:0; pointer-events: none;">${avataresPresencaHTML} <span class="status-icon">${estaProcessando ? SVG_SPINNER : ''}</span></span>
            `;
            
            convDiv.setAttribute('draggable', 'true');
            convDiv.ondragstart = (e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({ p: indexProj, c: indexConv }));
                convDiv.classList.add('dragging');
            };
            convDiv.ondragend = () => convDiv.classList.remove('dragging');
            convDiv.ondragover = (e) => { e.preventDefault(); convDiv.classList.add('drag-over-conv'); };
            convDiv.ondragleave = () => convDiv.classList.remove('drag-over-conv');
            
            convDiv.ondrop = (e) => {
                e.preventDefault();
                convDiv.classList.remove('drag-over-conv');
                try {
                    const data = JSON.parse(e.dataTransfer.getData('application/json'));
                    if (data.p == indexProj && data.c !== indexConv) {
                        modificarProjeto(indexProj, (projDB) => {
                            const itemMovido = projDB.conversas.splice(data.c, 1)[0];
                            projDB.conversas.splice(indexConv, 0, itemMovido);
                            
                            if (coreState.idProjetoAtivo == indexProj) {
                                if (coreState.idConversaAtiva == data.c) coreState.idConversaAtiva = indexConv;
                                else if (data.c < coreState.idConversaAtiva && indexConv >= coreState.idConversaAtiva) coreState.idConversaAtiva--;
                                else if (data.c > coreState.idConversaAtiva && indexConv <= coreState.idConversaAtiva) coreState.idConversaAtiva++;
                            }
                            return { conversas: projDB.conversas };
                        });
                        adicionarPresencaLocal(); 
                        renderizarSidebar();
                    }
                } catch(err) {}
            };
            
            containerConversas.appendChild(convDiv);
        });
    });

    if (termoPesquisa !== '' && container.children.length === 0) {
        container.innerHTML = `
            <div style="color: #8b949e; font-size: 0.8rem; text-align: center; padding: 20px 10px; line-height: 1.4;">
                Nenhum projeto ou conversa encontrado para "<b>${escapeHTML(termoPesquisa)}</b>".
            </div>
        `;
    }

    atualizarEstadoBotaoEnvio();
}

async function deletarConversa() {
    document.getElementById('context-menu').style.display = 'none';
    if (confirm('Apagar esta conversa?')) {
        const pIdx = coreState.alvoMenu.indexProj; const cIdx = coreState.alvoMenu.indexConv;
        modificarProjeto(pIdx, (proj) => {
            proj.conversas.splice(cIdx, 1);
            if (coreState.idProjetoAtivo == pIdx) { 
                if (coreState.idConversaAtiva == cIdx) { coreState.idProjetoAtivo=null; coreState.idConversaAtiva=null; } 
                else if (coreState.idConversaAtiva > cIdx) { coreState.idConversaAtiva--; } 
            }
            return { conversas: proj.conversas };
        });
        renderizarSidebar(); coreState.idProjetoAtivo===null ? resetarVisualizacaoChat() : renderizarChat();
    }
}

async function deletarProjeto() {
    document.getElementById('context-menu').style.display = 'none';
    if (confirm('Apagar permanentemente o projeto?')) {
        const pIdx = coreState.alvoMenu.indexProj;
        if (coreState.usuarioAtual && coreState.projetos[pIdx].id) {
            await deleteDoc(doc(db, "projetos", coreState.projetos[pIdx].id));
        } else { 
            coreState.projetos.splice(pIdx, 1); 
            localStorage.setItem('unity_projetos_locais', JSON.stringify(coreState.projetos)); 
        }
        
        if (coreState.idProjetoAtivo == pIdx) { coreState.idProjetoAtivo=null; coreState.idConversaAtiva=null; } 
        else if (coreState.idProjetoAtivo > pIdx) { coreState.idProjetoAtivo--; }
        
        renderizarSidebar(); coreState.idProjetoAtivo===null ? resetarVisualizacaoChat() : renderizarChat();
    }
}

async function sairDoProjetoColab() {
    document.getElementById('context-menu').style.display = 'none';
    if (!coreState.usuarioAtual) return;
    const pIdx = coreState.alvoMenu.indexProj;
    const proj = coreState.projetos[pIdx];
    if (!proj || !proj.id) return;

    if (confirm(`Deseja realmente sair da colaboração do projeto "${proj.nome}"?`)) {
        try {
            await updateDoc(doc(db, "projetos", proj.id), {
                membros: arrayRemove(coreState.usuarioAtual.email)
            });

            if (coreState.idProjetoAtivo == pIdx) {
                coreState.idProjetoAtivo = null;
                coreState.idConversaAtiva = null;
                resetarVisualizacaoChat();
            } else if (coreState.idProjetoAtivo > pIdx) {
                coreState.idProjetoAtivo--;
            }

            mostrarToast("Você saiu da colaboração do projeto.", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
            renderizarSidebar();
        } catch (err) {
            console.error("Erro ao sair do projeto:", err);
            mostrarToast("Erro ao sair do projeto.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
        }
    }
}


// ==========================================================
// 4. SISTEMA DE ANEXOS E RESPONDER (REPLY)
// ==========================================================
function atualizarBordasInput() {
    const replyCont = document.getElementById('reply-preview-container');
    const anexoCont = document.getElementById('anexo-preview-container');
    const replyAtivo = replyCont && replyCont.style.display === 'flex';
    const anexoAtivo = anexoCont && anexoCont.style.display === 'flex';
    
    if(replyAtivo || anexoAtivo) {
        document.getElementById('main-input-wrapper').style.borderRadius = '0 0 16px 16px';
    } else {
        document.getElementById('main-input-wrapper').style.borderRadius = '16px';
    }
}

function prepararResposta(idx) {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const msg = coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva].mensagens[idx];
    coreState.mensagemRespondidaTexto = msg.texto;
    
    const previewContainer = document.getElementById('reply-preview-container');
    const previewText = document.getElementById('reply-preview-text');
    if (previewContainer && previewText) {
        previewText.innerText = msg.texto.substring(0, 80) + (msg.texto.length > 80 ? '...' : '');
        previewContainer.style.display = 'flex';
        atualizarBordasInput();
    }
    document.getElementById('mensagem').focus();
}

function cancelarResposta() {
    coreState.mensagemRespondidaTexto = null;
    const previewContainer = document.getElementById('reply-preview-container');
    if (previewContainer) previewContainer.style.display = 'none';
    atualizarBordasInput();
}

function lidarComAnexo(eventOrFile) {
    const file = eventOrFile.target ? eventOrFile.target.files[0] : eventOrFile;
    if (!file) return;
    document.getElementById('btn-anexo').style.opacity = '0.5';
    
    if (file.type.startsWith('image/')) {
        coreState.anexoTextoConteudo = null; 
        redimensionarEComprimirImagem(file, 1024, function(base64Data, mimeType) {
            coreState.anexoImagemBase64 = base64Data; coreState.anexoImagemMimeType = mimeType;
            document.getElementById('file-preview').style.display = 'none';
            document.getElementById('image-preview').src = coreState.anexoImagemBase64;
            document.getElementById('image-preview').style.display = 'block';
            mostrarPreviewContainer();
        });
    } else {
        coreState.anexoImagemBase64 = null; 
        const reader = new FileReader();
        reader.onload = function(e) {
            coreState.anexoTextoConteudo = e.target.result; coreState.anexoTextoNome = file.name;
            document.getElementById('image-preview').style.display = 'none';
            document.getElementById('file-name').innerText = escapeHTML(coreState.anexoTextoNome);
            document.getElementById('file-preview').style.display = 'flex';
            mostrarPreviewContainer();
        };
        reader.readAsText(file);
    }
}

function mostrarPreviewContainer() {
    document.getElementById('anexo-preview-container').style.display = 'flex';
    atualizarBordasInput();
    document.getElementById('btn-anexo').style.opacity = '1'; validarInput();
}

function removerAnexo() {
    coreState.anexoImagemBase64 = null; coreState.anexoImagemMimeType = null; coreState.anexoTextoConteudo = null; coreState.anexoTextoNome = null;
    document.getElementById('input-anexo').value = '';
    document.getElementById('anexo-preview-container').style.display = 'none';
    atualizarBordasInput();
    validarInput();
}


// ==========================================================
// 5. SISTEMA DE CHAT (Renderização DOMPurify, Envios ImgBB)
// ==========================================================
export function resetarVisualizacaoChat() { 
    limparMinhaPresencaGlobal().catch(() => {});
    coreState.idProjetoAtivo = null; coreState.idConversaAtiva = null; 
    const inputContainer = document.getElementById('input-container');
    if (inputContainer) inputContainer.classList.remove('ativo'); 
    const hTitle = document.getElementById('header-title');
    if (hTitle) hTitle.innerText = 'ComboBoy Researcher';
    const hSub = document.getElementById('header-subtitle');
    if (hSub) hSub.innerText = ''; 
    const btnColab = document.getElementById('btn-colab-header');
    if (btnColab) btnColab.style.display = 'none';
    
    const chatEl = document.getElementById('chat');
    if (chatEl) {
        chatEl.innerHTML = `
            <div id="sem-conversa-msg" style="margin: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; opacity: 0.9; text-align: center; max-width: 500px; padding: 20px;">
                <img src="assets/icons/comboboy.svg" alt="ComboBoy" style="width: 200px; height: 200px; margin-bottom: 10px; filter: drop-shadow(0px 10px 20px rgba(0,0,0,0.5));">
                <h2 style="font-family: 'Alumni Sans SC', sans-serif; font-size: 2.8rem; margin: 0 0 15px 0; font-weight: 700; display:flex; align-items:center; gap:8px;">
                    <div><span style="color: var(--brand-color, #F58220); font-style: italic;">COMBO</span><span style="color: #FFFFFF;">BOY</span></div> 
                </h2>
                <p style="color: #c9d1d9; font-size: 1rem; line-height: 1.5; margin: 0 0 15px 0;">
                    Sou um pesquisador de game engines. Por enquanto, meu conhecimento é focado inteiramente no <b>Unity</b>.
                </p>
                <div style="color: #8b949e; font-size: 0.9rem;">Selecione uma conversa ao lado ou crie um novo projeto para começar.</div>
            </div>`; 
    }
        
    const btnIndice = document.getElementById('btn-historico-header'); if (btnIndice) btnIndice.style.display = 'none';
    const floatNav = document.getElementById('chat-float-nav'); if (floatNav) floatNav.style.display = 'none';
    fecharSidebarColab();
    renderizarSidebar();
}

function selecionarConversa(indexProj, indexConv) {
    indexProj = parseInt(indexProj, 10);
    indexConv = parseInt(indexConv, 10);

    if (isNaN(indexProj) || isNaN(indexConv)) return;

    const mudouProjeto = coreState.idProjetoAtivo !== null && coreState.idProjetoAtivo !== indexProj;

    // Se mudou de projeto, encerra chamadas/transmissões do projeto anterior e limpa presença
    if (mudouProjeto) {
        sairDaChamada(false);
        limparMinhaPresencaGlobal(); 
    }
    
    coreState.idProjetoAtivo = indexProj; 
    coreState.idConversaAtiva = indexConv;
    
    // Atualiza presença local e em nuvem em segundo plano
    adicionarPresencaLocal();
    cancelarResposta();
    
    // Atualiza classes ativas da barra lateral instantaneamente
    document.querySelectorAll('.conversa-item').forEach(el => el.classList.remove('ativa'));
    const itemAtivo = document.getElementById(`conv-${indexProj}-${indexConv}`);
    if (itemAtivo) itemAtivo.classList.add('ativa');

    document.getElementById('input-container').classList.add('ativo');
    const proj = coreState.projetos[indexProj]; 
    const conv = proj ? proj.conversas[indexConv] : null;

    if (proj && conv) {
        document.getElementById('header-title').innerText = `${escapeHTML(proj.nome)} / ${escapeHTML(conv.nome)}`;
        const autorEmail = conv.criador ? conv.criador : (coreState.usuarioAtual ? coreState.usuarioAtual.email : 'Visitante');
        document.getElementById('header-subtitle').innerText = `Criado por: ${formatarNomeUsuario(autorEmail)}`;
    }
    
    document.getElementById('btn-historico-header').style.display = 'flex';
    document.getElementById('btn-colab-header').style.display = 'flex';
    
    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('open');
        const backdrop = document.querySelector('.sidebar-backdrop');
        if (backdrop) backdrop.classList.remove('active');
    }

    renderizarChat(true); 
    renderizarChatLateral();
    renderizarUsuariosNaChamada(); 
    atualizarEstadoBotaoEnvio(); 
    validarInput();
    atualizarBotoesChamada();
    preInicializarPeer();
}

export function navegarConversa(delta) {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const pIdx = coreState.idProjetoAtivo;
    const proj = coreState.projetos[pIdx];
    if (!proj || !proj.conversas || proj.conversas.length <= 1) return;

    let novoConvIdx = coreState.idConversaAtiva + delta;
    if (novoConvIdx < 0) novoConvIdx = proj.conversas.length - 1;
    if (novoConvIdx >= proj.conversas.length) novoConvIdx = 0;

    selecionarConversa(pIdx, novoConvIdx);
}
window.navegarConversa = navegarConversa;

function novaConversa(indexProj, event) {
    event.stopPropagation();
    modificarProjeto(indexProj, (proj) => {
        if(!proj.conversas) proj.conversas = [];
        proj.conversas.push({ 
            nome: `Nova Conversa ${proj.conversas.length + 1}`, criador: coreState.usuarioAtual ? coreState.usuarioAtual.email : 'visitante', processando: false,
            mensagens: [{ papel: 'bot', texto: `Olá, sou o ComboBoy, o que iremos aprender e criar hoje?`, timestamp: Date.now() }] 
        });
        proj.aberto = true;
        return { conversas: proj.conversas, aberto: proj.aberto };
    });
    renderizarSidebar(); selecionarConversa(indexProj, coreState.projetos[indexProj].conversas.length - 1);
}

function abrirMenuHistorico(event) {
    event.stopPropagation();
    const menu = document.getElementById('historico-menu');
    const btn = document.getElementById('btn-historico-header').getBoundingClientRect();
    if (menu.style.display === 'flex') { menu.style.display = 'none'; }
    else {
        document.getElementById('config-menu').style.display = 'none'; document.getElementById('profile-menu').style.display = 'none'; document.getElementById('notifications-menu').style.display = 'none';
        menu.style.display = 'flex'; 
        
        if (window.innerWidth <= 768) {
            menu.style.left = 'auto'; menu.style.right = '15px'; menu.style.transform = 'none';
        } else {
            menu.style.left = (btn.left + (btn.width / 2)) + 'px'; menu.style.transform = 'translateX(-50%)'; 
        }
        menu.style.top = (btn.bottom + 8) + 'px'; 
    }
}

export function apagarMensagemChat(idx) {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const pIdx = coreState.idProjetoAtivo;
    const cIdx = coreState.idConversaAtiva;
    const projLocal = coreState.projetos[pIdx];
    if (!projLocal || !projLocal.conversas || !projLocal.conversas[cIdx]) return;
    
    const convLocal = projLocal.conversas[cIdx];
    const modoAtivo = convLocal.modoAtivo || coreState.modoIA || 'research';

    modificarProjeto(pIdx, (proj) => {
        if (!proj.conversas || !proj.conversas[cIdx]) return null;
        const conv = proj.conversas[cIdx];
        
        let msgApagada = null;
        if (modoAtivo === 'agent') {
            if (conv.mensagensAgent && conv.mensagensAgent[idx]) {
                msgApagada = conv.mensagensAgent[idx];
                conv.mensagensAgent.splice(idx, 1);
            }
        } else {
            if (conv.mensagensResearch && conv.mensagensResearch[idx]) {
                msgApagada = conv.mensagensResearch[idx];
                conv.mensagensResearch.splice(idx, 1);
            }
        }

        // Também remove do array espelhado 'mensagens' para consistência
        if (Array.isArray(conv.mensagens)) {
            if (msgApagada) {
                const idxEspelho = conv.mensagens.indexOf(msgApagada);
                if (idxEspelho !== -1) {
                    conv.mensagens.splice(idxEspelho, 1);
                } else if (conv.mensagens[idx]) {
                    conv.mensagens.splice(idx, 1);
                }
            } else if (conv.mensagens[idx]) {
                conv.mensagens.splice(idx, 1);
            }
        }

        return { conversas: proj.conversas };
    });
    renderizarChat(false);
    mostrarToast("Mensagem apagada.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
}
window.apagarMensagemChat = apagarMensagemChat;

export function alternarModoIA(modo) {
    if (modo !== 'research' && modo !== 'agent') return;
    coreState.modoIA = modo;
    localStorage.setItem('unity_modo_ia', modo);

    if (coreState.idProjetoAtivo !== null && coreState.idConversaAtiva !== null) {
        const pIdx = coreState.idProjetoAtivo;
        const cIdx = coreState.idConversaAtiva;
        if (coreState.projetos[pIdx] && coreState.projetos[pIdx].conversas[cIdx]) {
            modificarProjeto(pIdx, (proj) => {
                if (proj.conversas && proj.conversas[cIdx]) {
                    proj.conversas[cIdx].modoAtivo = modo;
                    return { conversas: proj.conversas };
                }
                return null;
            });
        }
    }

    renderizarChat(false);
}
window.alternarModoIA = alternarModoIA;

export function scrollAoFimDoChat(smooth = true) {
    const chatBox = document.getElementById('chat');
    if (!chatBox) return;
    const scroll = () => {
        chatBox.scrollTo({
            top: chatBox.scrollHeight,
            behavior: smooth ? 'smooth' : 'auto'
        });
    };
    scroll();
    requestAnimationFrame(scroll);
    setTimeout(scroll, 50);
    setTimeout(scroll, 150);
}
window.scrollAoFimDoChat = scrollAoFimDoChat;

export function renderizarChat(forceScrollArg = false) {
    const forceScroll = (typeof forceScrollArg === 'boolean') ? forceScrollArg : false;
    if (coreState.idProjetoAtivo === null || !coreState.projetos[coreState.idProjetoAtivo] || !coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva]) return;
    const chatBox = document.getElementById('chat'); chatBox.innerHTML = ''; 
    const conversa = coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva];
    
    // RETROCOMPATIBILIDADE: Se a conversa não possuir sub-threads, migra o histórico preexistente para mensagensResearch
    if (!conversa.mensagensResearch) {
        conversa.mensagensResearch = Array.isArray(conversa.mensagens) ? [...conversa.mensagens] : [];
    }
    if (!conversa.mensagensAgent) {
        conversa.mensagensAgent = [];
    }

    const modoAtivo = conversa.modoAtivo || coreState.modoIA || 'research';
    coreState.modoIA = modoAtivo;
    conversa.modoAtivo = modoAtivo;

    // Atualiza o estado das Pílulas visuais
    const pillRes = document.getElementById('pill-mode-research');
    const pillAg = document.getElementById('pill-mode-agent');
    const folderBar = document.getElementById('unity-folder-bar');

    if (pillRes && pillAg) {
        pillRes.classList.toggle('active', modoAtivo === 'research');
        pillAg.classList.toggle('active', modoAtivo === 'agent');
    }

    if (folderBar) {
        folderBar.style.display = (modoAtivo === 'agent') ? 'flex' : 'none';
        const folderStatusEl = document.getElementById('unity-folder-status');
        const pillTokensDisp = document.getElementById('pill-tokens-disponiveis');
        
        let totalGlobalTokens = 0;
        (coreState.projetos || []).forEach(p => {
            (p.conversas || []).forEach(c => {
                const msgs = [...(c.mensagens || []), ...(c.mensagensAgent || [])];
                msgs.forEach(m => {
                    if (m.usage && m.usage.total_tokens) totalGlobalTokens += m.usage.total_tokens;
                });
            });
        });

        const tokensDisponiveis = Math.max(0, 1000000 - totalGlobalTokens);

        if (pillTokensDisp) {
            if (coreState.prefExibirTokens !== false) {
                pillTokensDisp.style.display = 'inline-flex';
                pillTokensDisp.innerHTML = `${SVG_CHIP} ${tokensDisponiveis.toLocaleString()} tokens disponíveis`;
            } else {
                pillTokensDisp.style.display = 'none';
            }
        }

        const temPastaConectada = Boolean(coreState.pastaUnityHandle || (coreState.pastaUnityArquivosMemoria && Object.keys(coreState.pastaUnityArquivosMemoria).length > 0));
        const btnBridge = document.getElementById('btn-instalar-bridge');
        if (btnBridge) {
            btnBridge.disabled = !temPastaConectada;
        }

        if (folderStatusEl) {
            const bridgeStr = coreState.unityBridgeOnline 
                ? ` <span style="color:#2ecc71; font-size:0.75rem; font-weight:600; margin-left:8px; display:inline-flex; align-items:center; gap:4px;">🟢 Unity 6.5 Its Alive!</span>` 
                : '';

            if (coreState.pastaUnityHandle) {
                folderStatusEl.innerHTML = `<span style="color:#2ecc71; font-size:0.75rem; margin-right:4px;">●</span><strong style="color:var(--brand-color,#F58220);">${escapeHTML(coreState.pastaUnityNome)}/Assets</strong> (Conectado)${bridgeStr}`;
            } else if (coreState.pastaUnityArquivosMemoria && Object.keys(coreState.pastaUnityArquivosMemoria).length > 0) {
                folderStatusEl.innerHTML = `<span style="color:#2ecc71; font-size:0.75rem; margin-right:4px;">●</span><strong style="color:var(--brand-color,#F58220);">${escapeHTML(coreState.pastaUnityNome)}/Assets</strong> (Leitura Safari)${bridgeStr}`;
            } else {
                folderStatusEl.innerHTML = `Conectar pasta do projeto Unity${bridgeStr}`;
            }
        }
    }

    // Exibe o widget flutuante de navegação do chat
    const floatNav = document.getElementById('chat-float-nav');
    if (floatNav) floatNav.style.display = 'flex';

    // Seleciona a sub-thread de mensagens correspondente à aba ativa
    const listaMensagens = (modoAtivo === 'agent') ? (conversa.mensagensAgent || []) : (conversa.mensagensResearch || []);
    let indiceHTML = '';

    if (listaMensagens.length === 0) {
        if (modoAtivo === 'agent') {
            chatBox.innerHTML = `<div id="sem-conversa-msg" style="margin: auto; color: #8b949e; text-align: center; font-size: 1rem; opacity: 0.9; padding: 20px; max-width: 520px;">
                <img src="assets/icons/comboboy.svg" alt="ComboBoy Agent NOIR" style="width: 140px; height: 140px; margin-bottom: 12px; filter: grayscale(100%) contrast(1.25) brightness(0.85) drop-shadow(0px 10px 20px rgba(0,0,0,0.6));">
                <strong style="color: var(--brand-color, #F58220); font-size: 1.15rem; display: block; margin-bottom: 8px;">Agente Antigravity (Google DeepMind)</strong>
                Conecte a pasta do seu projeto Unity para refatorar código, criar novos scripts C# a partir da base de dados do Unity 6.5!
            </div>`;
        } else {
            chatBox.innerHTML = `<div id="sem-conversa-msg" style="margin: auto; color: #8b949e; text-align: center; font-size: 1rem; opacity: 0.85; padding: 20px; max-width: 500px;">
                <div style="font-size: 2.2rem; margin-bottom: 10px;">🧪</div>
                <strong style="color: var(--brand-color, #F58220); font-size: 1.1rem; display: block; margin-bottom: 6px;">Modo Research</strong>
                Tire dúvidas rápidas sobre Unity 6.5, C#, lógica de programação ou explicações técnicas diretas.
            </div>`;
        }
    }

    listaMensagens.forEach((msg, idx) => {
        const txtMsg = msg.texto || '';
        if (msg.papel === 'system') { 
            chatBox.innerHTML += `<div id="msg-wrapper-${idx}" class="system-msg">${DOMPurify.sanitize(txtMsg)}</div>`; 
        } else {
            let imgHtml = msg.imagem_url ? `<img src="${DOMPurify.sanitize(msg.imagem_url)}" class="balao-imagem">` : '';
            let timeStr = msg.timestamp ? `<span style="font-size: 0.65rem; color: #8b949e; margin-left: 8px; font-weight: normal;">${formatarDataHora(msg.timestamp)}</span>` : '';
            
            if (msg.papel === 'aluno') {
                const nomeAutor = msg.autorEmail ? formatarNomeUsuario(msg.autorEmail) : (msg.autor || 'Colaborador');
                const souEu = !msg.autorEmail || (coreState.usuarioAtual && msg.autorEmail === coreState.usuarioAtual.email);
                
                let btnApagarHtml = '';
                if (souEu) {
                    btnApagarHtml = `<button class="btn-apagar-msg-chat" data-idx="${idx}" style="background:transparent; border:none; color:#da3633; cursor:pointer; font-size:0.65rem; padding:0 4px; display:inline-flex; align-items:center; gap:2px; opacity:0.8; transition:0.2s;" title="Apagar esta mensagem">Apagar</button>`;
                }

                chatBox.innerHTML += `
                <div id="msg-wrapper-${idx}" style="align-self: flex-end; display: flex; flex-direction: column; align-items: flex-end; max-width: 100%;">
                    <span style="font-size: 0.75rem; color: #8b949e; margin-bottom: 4px; margin-right: 12px; font-weight: 500; display: flex; align-items: center; gap: 6px;">
                        ${escapeHTML(nomeAutor)}${timeStr} ${btnApagarHtml}
                    </span>
                    <div class="balao aluno" style="align-self: flex-end; margin: 0;">${imgHtml}${DOMPurify.sanitize(txtMsg.replace(/\n/g, '<br>'))}</div>
                </div>`;
            } else {
                let tokenBadgeHtml = '';
                if (coreState.prefExibirTokens !== false && ((msg.usage && msg.usage.total_tokens) || msg.model)) {
                    const partes = [];
                    if (msg.model) {
                        partes.push(msg.thinking_level ? `${msg.model} (${msg.thinking_level})` : msg.model);
                    }
                    if (msg.latency_ms) {
                        partes.push(`${(msg.latency_ms / 1000).toFixed(1)}s`);
                    }
                    if (msg.usage && msg.usage.total_tokens) {
                        partes.push(`${msg.usage.total_tokens.toLocaleString()} tokens`);
                    }
                    const titleInfo = msg.usage ? `Entrada: ${msg.usage.prompt_tokens} | Saída: ${msg.usage.candidates_tokens}` : 'ComboBoy IA';
                    tokenBadgeHtml = `<span class="token-badge" title="${titleInfo}">${SVG_CHIP} ${partes.join(' • ')}</span>`;
                }

                chatBox.innerHTML += `
                <div id="msg-wrapper-${idx}" style="align-self: flex-start; display: flex; flex-direction: column; align-items: flex-start; width: 100%;">
                    <span style="font-size: 0.75rem; color: #F58220; font-weight: 600; margin-bottom: 4px; margin-left: 12px; letter-spacing: 0.5px; display: flex; align-items: center; gap: 8px;">
                        ComboBoy ${timeStr} ${tokenBadgeHtml}
                    </span>
                    <div class="balao bot" style="margin: 0; padding-bottom: 10px;">
                        ${imgHtml}${DOMPurify.sanitize(window.marked.parse(txtMsg))}
                        <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 8px;">
                            <button class="btn-reply" data-idx="${idx}" style="background:transparent; border:none; color:#8b949e; cursor:pointer; padding: 4px 8px; border-radius: 6px; display:flex; align-items:center; gap: 6px; font-family: 'Space Grotesk', sans-serif; font-size: 0.8rem; font-weight: 500; transition: all 0.2s;" title="Responder a esta mensagem">${SVG_REPLY} Responder</button>
                            <button class="btn-apagar-msg-chat" data-idx="${idx}" style="background:transparent; border:none; color:#da3633; cursor:pointer; padding: 4px 8px; border-radius: 6px; display:flex; align-items:center; gap: 4px; font-family: 'Space Grotesk', sans-serif; font-size: 0.8rem; font-weight: 500; opacity:0.8; transition: all 0.2s;" title="Apagar resposta do ComboBoy">Apagar</button>
                        </div>
                    </div>
                </div>`;
            }
        }

        if(msg.papel === 'aluno') {
            const textoLimpo = (txtMsg || '').replace(/\s+/g, ' ').trim();
            const textoCurto = textoLimpo.length > 90 ? textoLimpo.substring(0, 90) + '...' : textoLimpo;
            indiceHTML += `<div class="historico-item" data-idx="${idx}" title="${escapeHTML(textoLimpo) || 'Imagem Anexada'}">${escapeHTML(textoCurto) || 'Imagem Anexada'}</div>`;
        }
    });
    
    const listaIndice = document.getElementById('lista-historico-popup');
    listaIndice.innerHTML = indiceHTML || `<div class="historico-empty">Nenhuma pergunta nesta conversa.</div>`;

    if (conversa.processando) {
        const textoMeme = conversa.memeAtual || "Pensando na melhor solução...";
        chatBox.innerHTML += `
        <div style="align-self: flex-start; display: flex; flex-direction: column; align-items: flex-start; width: 100%;">
            <span style="font-size: 0.75rem; color: #F58220; font-weight: 600; margin-bottom: 4px; margin-left: 12px; letter-spacing: 0.5px;">ComboBoy</span>
            <div class="balao bot typing-container" style="margin: 0; display: inline-flex; align-items: center; gap: 4px;">
                <span id="loading-meme-text" class="meme-text">${escapeHTML(textoMeme)}</span>
                <div class="typing-indicator"><span></span><span></span><span></span></div>
            </div>
        </div>`;
    }
    
    formatarBlocosDeCodigo(); 
    if (forceScroll) {
        scrollAoFimDoChat(true);
    }
    validarInput();
}

function validarInput() {
    const input = document.getElementById('mensagem'); const btn = document.getElementById('btn-acao');
    if (!input || !btn) return;
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const conv = coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva];
    
    const temPasta = Boolean(coreState.pastaUnityHandle || (coreState.pastaUnityArquivosMemoria && Object.keys(coreState.pastaUnityArquivosMemoria).length > 0));

    if (coreState.modoIA === 'agent' && !temPasta && !conv?.processando) {
        input.disabled = true;
        input.placeholder = "Conecte a pasta do seu projeto Unity acima para usar o Modo Agent...";
        btn.disabled = true;
        btn.style.opacity = '0.5';
        return;
    } else {
        input.disabled = false;
        input.placeholder = "Pergunte, anexe ou arraste um script/print...";
        btn.style.opacity = '1';
    }

    if (!conv?.processando) { btn.disabled = input.value.trim().length === 0 && !coreState.anexoImagemBase64 && !coreState.anexoTextoConteudo; } 
    else { btn.disabled = false; }
}
window.validarInput = validarInput;

export function atualizarEstadoBotaoEnvio() {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const btn = document.getElementById('btn-acao'); const iconSend = document.getElementById('icon-send'); const iconStop = document.getElementById('icon-stop');
    const conv = coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva];

    if (conv?.processando) {
        btn.classList.remove('enviar'); btn.classList.add('stop'); btn.disabled = false; iconSend.style.display = 'none'; iconStop.style.display = 'block'; btn.title = "Cancelar Resposta";
    } else {
        btn.classList.remove('stop'); btn.classList.add('enviar'); iconStop.style.display = 'none'; iconSend.style.display = 'block'; btn.title = "Enviar"; validarInput();
    }
}

export function cancelarTodasAsRespostas() {
    Object.keys(coreState.statusConversas).forEach(chave => {
        if (coreState.statusConversas[chave] && coreState.statusConversas[chave].controller) {
            try { coreState.statusConversas[chave].controller.abort(); } catch(e){}
        }
    });
    coreState.statusConversas = {};
    (coreState.projetos || []).forEach((proj) => {
        (proj.conversas || []).forEach((conv) => {
            if (conv.processando) {
                conv.processando = false;
                delete conv.memeAtual;
            }
        });
    });
}
window.cancelarTodasAsRespostas = cancelarTodasAsRespostas;

function lidarComAcao() {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const pIdx = coreState.idProjetoAtivo; const cIdx = coreState.idConversaAtiva;
    const chave = `${pIdx}_${cIdx}`; 
    const conv = coreState.projetos[pIdx].conversas[cIdx];

    if (conv?.processando) {
        if (coreState.statusConversas[chave] && coreState.statusConversas[chave].controller) {
            try { coreState.statusConversas[chave].controller.abort(); } catch(e){}
        }
        modificarProjeto(pIdx, (proj) => {
            if(proj.conversas && proj.conversas[cIdx]) {
                proj.conversas[cIdx].processando = false;
                delete proj.conversas[cIdx].memeAtual;
            }
            return { conversas: proj.conversas };
        });
        delete coreState.statusConversas[chave];
        renderizarSidebar();
        renderizarChat(); 
        atualizarEstadoBotaoEnvio();
        mostrarToast("Resposta cancelada.", "rgba(245, 130, 32, 0.9)", SVG_WARN);
    } else { enviarMensagem(); }
}

async function enviarMensagem() {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const pIdx = coreState.idProjetoAtivo; const cIdx = coreState.idConversaAtiva;
    const projLocal = coreState.projetos[pIdx]; const chave = `${pIdx}_${cIdx}`;
    
    if (projLocal.conversas[cIdx].processando) return;

    const input = document.getElementById('mensagem'); let textoDigitado = input.value.trim(); let textoFinal = textoDigitado;
    
    if (coreState.activeSlashCommand) {
        textoFinal = `${coreState.activeSlashCommand} ${textoFinal}`.trim();
        coreState.activeSlashCommand = null;
        const tagContainer = document.getElementById('slash-tag-preview-container');
        if (tagContainer) tagContainer.style.display = 'none';
    }

    if (coreState.anexoTextoConteudo) {
        const ext = coreState.anexoTextoNome.split('.').pop().toLowerCase(); const linguagemMarkdown = (ext === 'cs') ? 'csharp' : ext; const quebraLinha = textoDigitado ? '\n\n' : '';
        textoFinal += `${quebraLinha}📄 **Arquivo Anexado (${coreState.anexoTextoNome}):**\n\`\`\`${linguagemMarkdown}\n${coreState.anexoTextoConteudo}\n\`\`\``;
    }
    
    const imgBase64 = coreState.anexoImagemBase64; const imgMime = coreState.anexoImagemMimeType;
    if(!textoFinal && !imgBase64) return;

    let imageUrlForDatabase = null;
    if (imgBase64) {
        mostrarToast("Processando imagem...", "#F58220", SVG_SPINNER);
        try {
            let uploadRes = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image_base64: imgBase64.split(',')[1] })
            }).catch(() => null);

            if (!uploadRes || !uploadRes.ok) {
                uploadRes = await fetch('https://chatbot-unity.onrender.com/api/upload', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ image_base64: imgBase64.split(',')[1] })
                }).catch(() => null);
            }

            if (uploadRes && uploadRes.ok) {
                const uploadData = await uploadRes.json();
                imageUrlForDatabase = uploadData.url;
            } else {
                // Fallback gracioso automatico para base64: Funciona 100% sem depender de servidores externos!
                imageUrlForDatabase = imgBase64;
            }
        } catch(e) {
            imageUrlForDatabase = imgBase64;
        }
    }

    const modoAtual = projLocal.conversas[cIdx].modoAtivo || coreState.modoIA || 'research';
    const autorNome = coreState.usuarioAtual ? (coreState.usuarioAtual.displayName || formatarNomeUsuario(coreState.usuarioAtual.email)) : 'Visitante';
    const autorEmail = coreState.usuarioAtual ? coreState.usuarioAtual.email : null;
    
    const novaMsg = { papel: 'aluno', texto: textoFinal, autor: autorNome, autorEmail: autorEmail, timestamp: Date.now() }; 
    if (imageUrlForDatabase) novaMsg.imagem_url = imageUrlForDatabase; 
    
    // Disparo em ÚNICA transação atômica. O 'processando = true' ocorre instantaneamente na sub-thread correta
    modificarProjeto(pIdx, (proj) => {
        if(!proj.conversas || !proj.conversas[cIdx]) return null;
        const conv = proj.conversas[cIdx];
        if (!conv.mensagensResearch) conv.mensagensResearch = Array.isArray(conv.mensagens) ? [...conv.mensagens] : [];
        if (!conv.mensagensAgent) conv.mensagensAgent = [];
        
        if (modoAtual === 'agent') {
            conv.mensagensAgent.push(novaMsg);
        } else {
            conv.mensagensResearch.push(novaMsg);
        }
        conv.mensagens.push(novaMsg); // Espelhamento para retrocompatibilidade
        
        if (conv.mensagens.length === 2 || conv.mensagensResearch.length === 1 || conv.mensagensAgent.length === 1) {
            if (textoDigitado) conv.nome = textoDigitado.substring(0, 25) + (textoDigitado.length > 25 ? "..." : "");
            else if (coreState.anexoTextoNome) conv.nome = `Análise: ${coreState.anexoTextoNome}`;
            else conv.nome = "Análise de Imagem";
        }
        conv.processando = true;
        conv.memeAtual = getMeme('loading');
        return { conversas: proj.conversas };
    });
    
    removerAnexo(); 
    input.value = ''; input.style.height = 'auto'; renderizarSidebar(); 
    if (coreState.idProjetoAtivo == pIdx && coreState.idConversaAtiva == cIdx) { renderizarChat(true); atualizarEstadoBotaoEnvio(); }

    const controller = new AbortController(); coreState.statusConversas[chave] = { ativa: true, controller: controller };

    const subThreadMsg = (modoAtual === 'agent') ? projLocal.conversas[cIdx].mensagensAgent : projLocal.conversas[cIdx].mensagensResearch;
    const mensagensAnteriores = (subThreadMsg || []).slice(0, -1).filter(m => m.papel !== 'system').slice(-4);
    let contextoHistorico = "";
    if (mensagensAnteriores.length > 0) {
        contextoHistorico = "\n[MEMÓRIA RECENTE DA CONVERSA]:\n" + 
            mensagensAnteriores.map(m => `${m.papel === 'aluno' ? 'Usuário' : 'ComboBoy'}: ${m.texto ? m.texto.substring(0, 500) : ''}`).join('\n');
    }

    // Second Brain do projeto: contexto persistente + roteamento semântico do RAG
    await carregarBrainDoDiscoSeExistir(projLocal, pIdx);
    const brainCtx = construirContextoSecondBrain(projLocal, pIdx, textoFinal);

    let trechoResposta = "";
    if (coreState.mensagemRespondidaTexto) {
        trechoResposta = `\n[RESPONDENDO TRECHO]: "${coreState.mensagemRespondidaTexto.substring(0, 150)}"\n`;
        cancelarResposta();
    }

    let respMsg = null;
    let timerColdStart = setTimeout(() => {
        mostrarToast("Conectando ao servidor do ComboBoy...", "#F58220", SVG_SPINNER);
    }, 4000);

    try {
        let promptInjetado = "";
        if (modoAtual === 'agent') {
            const ragDocsContext = await consultarBaseConhecimentoUnity(textoFinal, brainCtx.topicosRag);
            const temPasta = Boolean(coreState.pastaUnityHandle || (coreState.pastaUnityArquivosMemoria && Object.keys(coreState.pastaUnityArquivosMemoria).length > 0));
            const arquivosLocaisContext = temPasta ? await lerArquivosPastaUnity(coreState.pastaUnityHandle, textoFinal, brainCtx.scriptsPrioritarios) : '';
            const folderStatusStr = coreState.pastaUnityHandle ? `PASTA: Assets/` : `PASTA (SAFARI): Assets/`;
            
            // Inspeção em Tempo Real da Hierarquia e Erros do Console do Unity
            let estadoCenaStr = "";
            let errosConsoleStr = "";
            let estruturaProjetoStr = "";
            if (coreState.unityBridgeOnline) {
                try {
                    mostrarToast("Inspecionando estrutura de pastas, cena e console do Unity...", "var(--brand-color)", SVG_SPINNER);
                    const [resScene, resLogs, resProj] = await Promise.all([
                        fetch('http://127.0.0.1:8080/scene', { signal: AbortSignal.timeout(800) }).then(r => r.json()).catch(() => null),
                        fetch('http://127.0.0.1:8080/logs', { signal: AbortSignal.timeout(800) }).then(r => r.json()).catch(() => null),
                        fetch('http://127.0.0.1:8080/project', { signal: AbortSignal.timeout(800) }).then(r => r.json()).catch(() => null)
                    ]);
                    if (resScene && resScene.scene) {
                        estadoCenaStr = `\n[HIERARQUIA, COMPONENTES E POSIÇÕES DA CENA NO UNITY 6.5]:\n${resScene.scene}\n`;
                    }
                    if (resLogs && resLogs.errors) {
                        errosConsoleStr = `\n[ERROS DO CONSOLE DO UNITY 6.5 PARA CORREÇÃO]:\n${resLogs.errors}\n`;
                    }
                    if (resProj && resProj.files) {
                        estruturaProjetoStr = `\n[ESTRUTURA DE PASTAS E SCRIPTS DO PROJETO UNITY VIA ALIVE BRIDGE]:\n${resProj.files.split(' ; ').join('\n')}\n`;
                    }
                } catch(eBridge) {}
            }

            let instrucaoSlashCommand = "";
            if (textoFinal.startsWith('/corrigir-erro')) {
                instrucaoSlashCommand = "[COMANDO /corrigir-erro]: Analise os erros do Console do Unity fornecidos, identifique o script e proponha a correção.";
            } else if (textoFinal.startsWith('/adicionar')) {
                instrucaoSlashCommand = "[COMANDO /adicionar]: Crie os novos scripts C# ou arquivos de configuração no diretório correto dentro de Assets/.";
            } else if (textoFinal.startsWith('/apagar')) {
                instrucaoSlashCommand = "[COMANDO /apagar]: Localize o arquivo/pasta e emita [DELETAR] Assets/... para remoção.";
            } else if (textoFinal.startsWith('/refaturar')) {
                instrucaoSlashCommand = "[COMANDO /refaturar]: Realize a refatoração multiarquivo e atualize referências nos scripts dependentes.";
            }

            const instrucaoCodigoPlanejamento = coreState.prefGerarCodigoPlanejamento 
                ? "REGRA: Inclua códigos C# e JSON no planejamento." 
                : "REGRA DE ECONOMIA DE TOKENS: NÃO insira blocos de código C# ou JSON nesta etapa. Apresente APENAS o Plano em texto curto com arquivos [CRIAR], [EDITAR], [DELETAR] iniciando com Assets/. Os códigos serão gerados ao clicar em Macetar.";

            const modulosGameDesignContext = extrairModulosInteligentesGameDesign(textoFinal);

            promptInjetado = `[AGENTE ANTIGRAVITY DEEPMIND (MODO ANTIGRAVITY IDE)]
${folderStatusStr}
${instrucaoSlashCommand ? instrucaoSlashCommand + '\n' : ''}
REGRAS DE OURO & SINTAXE ESTRITA C# (UNITY 6.5):
1. ESTRUTURA DE PASTAS E ASSETS (ISOLAMENTO PROFISSIONAL AAA):
   - Aloque TODOS os arquivos do projeto dentro de 'Assets/Project/' (ex: 'Assets/Project/Scripts/Runtime/', 'Assets/Project/Data/Materials/', 'Assets/Project/Prefabs/UI/'). NUNCA salve arquivos soltos na raiz de Assets/.
   - NUNCA use espaços ou caracteres especiais nos caminhos (use apenas PascalCase e Underscore '_').
2. PREFIXOS OBRIGATÓRIOS DE TIPOS DE ASSETS:
   - Materiais: 'M_Nome' (ex: Assets/Project/Data/Materials/M_Metal.mat)
   - Texturas: 'T_Nome_D' (Albedo) / 'T_Nome_N' (Normal Map)
   - Animator Controller: 'AC_Nome' (ex: Assets/Project/Data/Animations/AC_Player.controller)
   - Animações: 'Anim_Nome' (ex: Assets/Project/Data/Animations/Anim_Run.anim)
   - ScriptableObjects: 'SO_Nome' (ex: Assets/Project/ScriptableObjects/SO_PlayerStats.asset)
   - UI Prefabs: 'UI_Nome' (ex: Assets/Project/Prefabs/UI/UI_HealthBar.prefab)
   - Áudios: 'SFX_Nome' / 'Music_Nome'
3. SINTAXE C# PERFEITA, NEW INPUT SYSTEM DIRETO & ZERO ARQUIVOS JSON OU ASMDEF:
   - O nome da classe C# DEVE coincidir 100% com o nome do arquivo.
   - PROIBIDO CRIAR OU GERAR ARQUIVOS DE EXTENSÃO .asmdef, .json OU .inputactions. O Unity compila todo código C# nativamente no 'Assembly-CSharp.dll' sem precisar de nenhum arquivo JSON ou .asmdef. Gere EXCLUSIVAMENTE arquivos C# (.cs) e Materiais (.mat).
   - REGRA OBRIGATÓRIA DE INPUT SYSTEM:
     - PROIBIDO usar o sistema Legacy (NUNCA use Input.GetAxis, Input.GetKeyDown ou Input.GetButtonDown).
     - SEMPRE inclua 'using UnityEngine.InputSystem;' no topo dos scripts que manipulam entradas.
     - Use EXCLUSIVAMENTE a API C# direta do New Input System:
       - Teclado: Keyboard.current.spaceKey.wasPressedThisFrame, Keyboard.current.anyKey.wasPressedThisFrame, Keyboard.current.wKey.isPressed, Keyboard.current.aKey.isPressed, Keyboard.current.sKey.isPressed, Keyboard.current.dKey.isPressed.
       - Mouse: Mouse.current.delta.ReadValue(), Mouse.current.delta.x.ReadValue(), Mouse.current.delta.y.ReadValue(), Mouse.current.leftButton.wasPressedThisFrame, Mouse.current.rightButton.isPressed.
       - SEMPRE proteja a leitura verificando se o dispositivo não é nulo: if (Keyboard.current == null || Mouse.current == null) return;
   - SEMPRE adicione [RequireComponent(typeof(...))] e [DisallowMultipleComponent] nos scripts MonoBehaviour.
   - SEMPRE organize os campos do Inspector com [Header("...")] e [Tooltip("...")].
   - NUNCA dependa de arrastar campos no Inspector. Inicialize TODAS as variáveis no Awake() ou Start() usando GetComponent<T>(), FindFirstObjectByType<T>() ou TryGetComponent<T>().
   - SEMPRE inclua todas as cláusulas using necessárias: using UnityEngine; using System.Collections; using System.Collections.Generic; using TMPro; using UnityEngine.UI; using UnityEngine.SceneManagement; using UnityEngine.InputSystem;
4. ESTRUTURA DO PLANO (3 ETAPAS OBRIGATÓRIAS):
   - **Objetivo do Sistema:** Resumo direto do que será criado ou modificado.
   - **Raciocínio de Arquitetura & Vínculo:** Análise dos objetos/componentes existentes, módulos de Game Design aplicados e especificação de qual script será anexado automaticamente em qual GameObject no Inspector.
   - **Plano de Arquivos:** Lista estrita de [CRIAR], [EDITAR], [DELETAR] iniciando com Assets/Project/.
5. PROIBIDO RIGOROSAMENTE FAZER PERGUNTAS, PERGUNTAS DE RETÓRICA OU PERGUNTAR O QUE O USUÁRIO PRETENDE CRIAR NO FUTURO. NÃO ESCREVA NENHUMA PERGUNTA NO CORPO DA RESPOSTA.
6. SEM EMOJIS NO PLANO DE IMPLEMENTAÇÃO.
7. ${instrucaoCodigoPlanejamento}

[FORMATO DE RESPOSTA OBRIGATÓRIO]:
1. Apresente o PLANO DE IMPLEMENTAÇÃO nas 3 etapas acima.
2. Liste os arquivos com o prefixo Assets/Project/ (ex: [CRIAR] Assets/Project/Scripts/Runtime/Teleporter.cs, [DELETAR] Assets/Project/Scripts/Old.cs).
3. No final absoluto da sua resposta, adicione EXATAMENTE este bloco:

**Deseja prosseguir ou ajustar o plano?**
Clique em **Macetar** para aplicar as alterações na sua pasta ou digite os ajustes desejados no chat.

<div style="margin-top: 15px; text-align: left;"><button class="btn-macetar" type="button">Macetar</button></div>

${estadoCenaStr}${errosConsoleStr}${estruturaProjetoStr}${modulosGameDesignContext}${ragDocsContext ? '[DOCS]:\n' + ragDocsContext + '\n' : ''}${arquivosLocaisContext}
${contextoHistorico}${trechoResposta}
[TAREFA DO USUÁRIO]:
${textoFinal}`;
        } else {
            let instrucaoNivel = "";
            if (coreState.perfilGlobalData.nivel === 'chupetinha') {
                instrucaoNivel = "Explique de forma extremamente simples e didática.";
            } else if (coreState.perfilGlobalData.nivel === 'nextagebb') {
                instrucaoNivel = "Use termos técnicos avançados de arquitetura limpa e alta performance.";
            } else {
                instrucaoNivel = "Responda de forma prática para desenvolvedor Unity.";
            }
            let instrucaoChaves = coreState.prefComentado ? " Não comente chaves isoladas." : "";
            promptInjetado = `[PERSONA: ${instrucaoNivel}${instrucaoChaves}]${contextoHistorico}${trechoResposta}\n[PERGUNTA]:\n${textoFinal}`;
        }

        const headers = { 'Content-Type': 'application/json' };
        if (coreState.usuarioAtual) { 
            try {
                const token = await Promise.race([
                    coreState.usuarioAtual.getIdToken(),
                    new Promise(r => setTimeout(() => r(null), 2500))
                ]);
                if (token) headers['Authorization'] = `Bearer ${token}`;
            } catch(e){}
        }
        if (coreState.userApiKey) headers['x-google-api-key'] = coreState.userApiKey;

        const payload = { 
            texto: promptInjetado, detalhado: coreState.prefDetalhado, codigo_comentado: coreState.prefComentado, gerar_codigo_planejamento: coreState.prefGerarCodigoPlanejamento, profissao: coreState.perfilGlobalData.profissao, tags: coreState.perfilGlobalData.tags,
            projeto_nome: coreState.projetos[pIdx].nome || "", projeto_genero: coreState.projetos[pIdx].genero || "", projeto_descricao: coreState.projetos[pIdx].descricao || "",
            second_brain_context: brainCtx.promptContext || "",
            enable_brain_delta: true,
            modelo_preferido: coreState.modeloModo || 'smart'
        };
        if (imgBase64) { payload.imagem_base64 = imgBase64; payload.mime_type = imgMime; }

        const res = await fetch(API_CHAT_URL, { method: 'POST', headers: headers, body: JSON.stringify(payload), signal: controller.signal });
        
        if (res.status === 429) { 
            respMsg = { papel: 'system', texto: `${SVG_CLOCK} Fomos nerfados! Limite de requisições atingido.` };
        } else if (!res.ok) { 
            let detalheErro = "Falha de Conexão no Servidor"; try { const body = await res.json(); detalheErro = body.detail || detalheErro; } catch(e){} throw new Error(detalheErro); 
        } else { 
            const dados = await res.json(); 
            if (dados.brain_delta) {
                aplicarBrainDelta(projLocal, pIdx, dados.brain_delta).then(resBrain => {
                    if (resBrain && typeof atualizarStatusSecondBrainUI === 'function') {
                        atualizarStatusSecondBrainUI();
                    }
                }).catch(() => {});
            }
            respMsg = {
                papel: 'bot',
                texto: dados.resposta,
                timestamp: Date.now(),
                usage: dados.usage || null,
                model: dados.model || null,
                thinking_level: dados.thinking_level || null,
                latency_ms: dados.latency_ms || null
            };
        }
    } catch (e) {
        respMsg = { papel: 'system', texto: `${SVG_WARN} ${e.name === 'AbortError' ? 'Ação cancelada pelo usuário.' : 'Erro: ' + e.message}` };
    } finally {
        if (timerColdStart) clearTimeout(timerColdStart);

        if (!respMsg) {
            respMsg = { papel: 'system', texto: `${SVG_WARN} Ocorreu uma falha inesperada na resposta do ComboBoy. Tente novamente.` };
        }

        modificarProjeto(pIdx, (proj) => { 
            if(proj.conversas && proj.conversas[cIdx]) {
                const conv = proj.conversas[cIdx];
                conv.processando = false; 
                delete conv.memeAtual;
                if (respMsg) {
                    if (modoAtual === 'agent') {
                        if (!conv.mensagensAgent) conv.mensagensAgent = [];
                        conv.mensagensAgent.push(respMsg);
                    } else {
                        if (!conv.mensagensResearch) conv.mensagensResearch = [];
                        conv.mensagensResearch.push(respMsg);
                    }
                    conv.mensagens.push(respMsg);
                }
            }
            return { conversas: proj.conversas };
        });
        
        delete coreState.statusConversas[chave];
        renderizarSidebar(); 
        if (coreState.idProjetoAtivo == pIdx && coreState.idConversaAtiva == cIdx) { 
            renderizarChat(true); 
            atualizarEstadoBotaoEnvio(); 
        }
    }
}

// ================= CONEXÃO NATIVA UNITY 6.5 LIVE BRIDGE (EDITOR WEBSOCKET/HTTP) =================
export async function instalarUnityBridgeNativo() {
    const scriptCSharpContent = `#if UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;
using UnityEngine.SceneManagement;

[InitializeOnLoad]
public class AliveBridge
{
    private static HttpListener listener;
    private static Thread listenerThread;
    private static readonly object lockObj = new object();
    private static string pendingCommandJson = null;
    private static string pendingWriteFileJson = null;
    private static string pendingPropertyJson = null;
    private static string pendingDynamicJson = null;
    private static readonly List<string> recentErrorLogs = new List<string>();

    // Persistência para sobreviver ao AppDomain Reload (compilação)
    private static void EnqueueAttach(string json)
    {
        string currentQueue = SessionState.GetString("AliveBridge_AttachQueue", "");
        if (string.IsNullOrEmpty(currentQueue)) SessionState.SetString("AliveBridge_AttachQueue", json);
        else SessionState.SetString("AliveBridge_AttachQueue", currentQueue + "|||" + json);
    }

    private static string DequeueAttach()
    {
        string currentQueue = SessionState.GetString("AliveBridge_AttachQueue", "");
        if (string.IsNullOrEmpty(currentQueue)) return null;
        var parts = currentQueue.Split(new string[] { "|||" }, StringSplitOptions.None);
        string result = parts[0];
        if (parts.Length > 1) SessionState.SetString("AliveBridge_AttachQueue", string.Join("|||", parts.Skip(1)));
        else SessionState.EraseString("AliveBridge_AttachQueue");
        return result;
    }

    private static int GetAttachCount()
    {
        string currentQueue = SessionState.GetString("AliveBridge_AttachQueue", "");
        if (string.IsNullOrEmpty(currentQueue)) return 0;
        return currentQueue.Split(new string[] { "|||" }, StringSplitOptions.None).Length;
    }

    private static string currentAttachJson
    {
        get { return SessionState.GetString("AliveBridge_CurrentAttach", ""); }
        set { SessionState.SetString("AliveBridge_CurrentAttach", value ?? ""); }
    }

    private static int attachRetryCount
    {
        get { return SessionState.GetInt("AliveBridge_AttachRetry", 0); }
        set { SessionState.SetInt("AliveBridge_AttachRetry", value); }
    }

    static AliveBridge()
    {
        Application.runInBackground = true;
        Application.logMessageReceivedThreaded += OnLogReceived;
        StartServer();
        EditorApplication.update += Update;
    }

    private static void OnLogReceived(string logString, string stackTrace, LogType type)
    {
        if (type == LogType.Error || type == LogType.Exception)
        {
            lock (lockObj)
            {
                string msg = logString.Length > 200 ? logString.Substring(0, 200) : logString;
                recentErrorLogs.Add(msg);
                if (recentErrorLogs.Count > 10) recentErrorLogs.RemoveAt(0);
            }
        }
    }

    private static void StartServer()
    {
        try
        {
            if (listener != null && listener.IsListening) return;
            listener = new HttpListener();
            listener.Prefixes.Add("http://127.0.0.1:8080/");
            listener.Start();
            listenerThread = new Thread(ListenLoop);
            listenerThread.IsBackground = true;
            listenerThread.Start();
            Debug.Log("⚡ [Alive Bridge Suite 3-Camadas] Servidor ativo em http://127.0.0.1:8080/");
        }
        catch (Exception e)
        {
            Debug.LogWarning("⚠️ [Alive Bridge]: " + e.Message);
        }
    }

    private static string GetGameObjectDetails(GameObject go, int depth)
    {
        if (go == null || depth > 2) return "";
        var comps = go.GetComponents<Component>().Where(c => c != null).Select(c => c.GetType().Name).Take(6);
        string posStr = string.Format("({0:F1},{1:F1},{2:F1})", go.transform.position.x, go.transform.position.y, go.transform.position.z);
        string details = go.name + " [pos:" + posStr + "] (" + string.Join(", ", comps) + ")";
        if (go.transform.childCount > 0)
        {
            var childrenDetails = new List<string>();
            for (int i = 0; i < Math.Min(go.transform.childCount, 5); i++)
            {
                var childGO = go.transform.GetChild(i).gameObject;
                childrenDetails.Add(GetGameObjectDetails(childGO, depth + 1));
            }
            details += " -> [" + string.Join(" | ", childrenDetails) + "]";
        }
        return details;
    }

    private static void ListenLoop()
    {
        while (listener != null && listener.IsListening)
        {
            try
            {
                var context = listener.GetContext();
                var request = context.Request;
                var response = context.Response;
                response.Headers.Add("Access-Control-Allow-Origin", "*");
                response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
                response.Headers.Add("Access-Control-Allow-Headers", "Content-Type");

                if (request.HttpMethod == "OPTIONS")
                {
                    response.StatusCode = 200;
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/status")
                {
                    string statusJson = "{\\"status\\":\\"online\\",\\"version\\":\\"6.5-suite\\",\\"editor\\":\\"Unity 6.5 Alive Suite 3-Camadas\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(statusJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/logs")
                {
                    string logsJoined = "";
                    lock (lockObj)
                    {
                        logsJoined = string.Join(" | ", recentErrorLogs.Select(l => l.Replace((char)34, (char)39).Replace((char)10, (char)32).Replace((char)13, (char)32)));
                    }
                    string logsJson = "{\\"status\\":\\"ok\\",\\"errors\\":\\"" + logsJoined + "\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(logsJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/project")
                {
                    string assetsPath = Application.dataPath;
                    var files = Directory.GetFiles(assetsPath, "*.*", SearchOption.AllDirectories)
                        .Where(f => !f.EndsWith(".meta") && !f.EndsWith(".DS_Store"))
                        .Select(f => f.Replace(Directory.GetParent(assetsPath).FullName + "/", "").Replace(Directory.GetParent(assetsPath).FullName + "\\\\", ""))
                        .Take(60);
                    string projectStr = string.Join(" ; ", files);
                    string projJson = "{\\"status\\":\\"ok\\",\\"files\\":\\"" + projectStr.Replace((char)34, (char)39).Replace((char)10, (char)32).Replace((char)13, (char)32) + "\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(projJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/scene")
                {
                    var rootObjs = SceneManager.GetActiveScene().GetRootGameObjects();
                    var listStr = new List<string>();
                    foreach (var go in rootObjs.Take(15))
                    {
                        listStr.Add(GetGameObjectDetails(go, 0));
                    }
                    string sceneStr = string.Join(" ; ", listStr);
                    string sceneJson = "{\\"status\\":\\"ok\\",\\"scene\\":\\"" + sceneStr.Replace((char)34, (char)39).Replace((char)10, (char)32).Replace((char)13, (char)32) + "\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(sceneJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if ((request.Url.AbsolutePath == "/property" || request.Url.AbsolutePath == "/serialized/set") && request.HttpMethod == "POST")
                {
                    using (var reader = new StreamReader(request.InputStream, request.ContentEncoding))
                    {
                        string body = reader.ReadToEnd();
                        lock (lockObj) { pendingPropertyJson = body; }
                    }
                    string okJson = "{\\"status\\":\\"received\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(okJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/dynamic/execute" && request.HttpMethod == "POST")
                {
                    using (var reader = new StreamReader(request.InputStream, request.ContentEncoding))
                    {
                        string body = reader.ReadToEnd();
                        lock (lockObj) { pendingDynamicJson = body; }
                    }
                    string okJson = "{\\"status\\":\\"received\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(okJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/attach_script" && request.HttpMethod == "POST")
                {
                    using (var reader = new StreamReader(request.InputStream, request.ContentEncoding))
                    {
                        string body = reader.ReadToEnd();
                        lock (lockObj) { EnqueueAttach(body); }
                    }
                    string okJson = "{\\"status\\":\\"received\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(okJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/write_file" && request.HttpMethod == "POST")
                {
                    using (var reader = new StreamReader(request.InputStream, request.ContentEncoding))
                    {
                        string body = reader.ReadToEnd();
                        lock (lockObj) { pendingWriteFileJson = body; }
                    }
                    string okJson = "{\\"status\\":\\"received\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(okJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                if (request.Url.AbsolutePath == "/execute" && request.HttpMethod == "POST")
                {
                    using (var reader = new StreamReader(request.InputStream, request.ContentEncoding))
                    {
                        string body = reader.ReadToEnd();
                        lock (lockObj) { pendingCommandJson = body; }
                    }
                    string okJson = "{\\"status\\":\\"received\\"}";
                    byte[] buffer = Encoding.UTF8.GetBytes(okJson);
                    response.ContentType = "application/json";
                    response.OutputStream.Write(buffer, 0, buffer.Length);
                    response.Close();
                    continue;
                }

                response.StatusCode = 404;
                response.Close();
            }
            catch (Exception) {}
        }
    }

    private static void Update()
    {
        string commandToRun = null;
        string fileToSaveJson = null;
        string propertyToSetJson = null;
        string dynamicToRunJson = null;
        lock (lockObj)
        {
            if (pendingCommandJson != null) { commandToRun = pendingCommandJson; pendingCommandJson = null; }
            if (pendingWriteFileJson != null) { fileToSaveJson = pendingWriteFileJson; pendingWriteFileJson = null; }
            if (pendingPropertyJson != null) { propertyToSetJson = pendingPropertyJson; pendingPropertyJson = null; }
            if (pendingDynamicJson != null) { dynamicToRunJson = pendingDynamicJson; pendingDynamicJson = null; }
            if (!EditorApplication.isCompiling && string.IsNullOrEmpty(currentAttachJson) && GetAttachCount() > 0)
            {
                currentAttachJson = DequeueAttach();
                attachRetryCount = 0;
            }
        }

        if (!string.IsNullOrEmpty(fileToSaveJson)) WriteFileOnMainThread(fileToSaveJson);
        if (!string.IsNullOrEmpty(propertyToSetJson)) SetPropertyOnMainThread(propertyToSetJson);
        if (!string.IsNullOrEmpty(dynamicToRunJson)) ExecuteDynamicOnMainThread(dynamicToRunJson);
        if (!string.IsNullOrEmpty(commandToRun)) ExecuteOnMainThread(commandToRun);

        if (!EditorApplication.isCompiling && !string.IsNullOrEmpty(currentAttachJson))
        {
            bool success = TryAttachScriptsToTargets(currentAttachJson);
            if (success)
            {
                currentAttachJson = null;
                attachRetryCount = 0;
            }
            else
            {
                int retries = attachRetryCount;
                retries++;
                if (retries > 60)
                {
                    Debug.LogWarning("[Alive Bridge] Attach retry limit (60 frames) reached for script. Skipping.");
                    currentAttachJson = null;
                    attachRetryCount = 0;
                }
                else
                {
                    attachRetryCount = retries;
                }
            }
        }
    }

[Serializable]
public class WriteFilePayload
{
    public string path;
    public string content;
}

[Serializable]
public class AttachScriptPayload
{
    public string scriptName;
    public string targetName;
}

[Serializable]
public class PropertyPayload
{
    public string target;
    public string component;
    public string property;
    public string value;
}

[Serializable]
public class DynamicPayload
{
    public string typeName;
    public string methodName;
}

    private static void WriteFileOnMainThread(string jsonPayload)
    {
        try
        {
            var payload = JsonUtility.FromJson<WriteFilePayload>(jsonPayload);
            if (payload != null && !string.IsNullOrEmpty(payload.path) && !string.IsNullOrEmpty(payload.content))
            {
                string relPath = payload.path;
                string content = payload.content;
                string fullPath = Path.Combine(Directory.GetParent(Application.dataPath).FullName, relPath);
                string dir = Path.GetDirectoryName(fullPath);
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                File.WriteAllText(fullPath, content, Encoding.UTF8);
                AssetDatabase.ImportAsset(relPath, ImportAssetOptions.ForceUpdate | ImportAssetOptions.ForceSynchronousImport);
                Debug.Log("⚡ [Alive Bridge Ingestão]: Arquivo " + relPath + " gravado e importado instantaneamente no Unity (" + content.Length + " bytes)!");
            }
        }
        catch (Exception ex)
        {
            Debug.LogError("🔥 [Alive Bridge Write Error]: " + ex.Message);
        }
    }

    private static void SetPropertyOnMainThread(string jsonPayload)
    {
        try
        {
            var payload = JsonUtility.FromJson<PropertyPayload>(jsonPayload);
            if (payload == null) return;
            string targetName = payload.target;
            string compName = payload.component;
            string propName = payload.property;
            string valStr = payload.value;

            GameObject targetGO = GameObject.Find(targetName) ?? Selection.activeGameObject;
            if (targetGO != null)
            {
                Component comp = targetGO.GetComponent(compName);
                if (comp != null)
                {
                    SerializedObject so = new SerializedObject(comp);
                    SerializedProperty sp = so.FindProperty(propName);
                    if (sp != null)
                    {
                        Undo.RecordObject(comp, "Alive Bridge Universal Property Edit");
                        if (sp.propertyType == SerializedPropertyType.Float && float.TryParse(valStr, out float fVal)) sp.floatValue = fVal;
                        else if (sp.propertyType == SerializedPropertyType.Integer && int.TryParse(valStr, out int iVal)) sp.intValue = iVal;
                        else if (sp.propertyType == SerializedPropertyType.Boolean && bool.TryParse(valStr, out bool bVal)) sp.boolValue = bVal;
                        else if (sp.propertyType == SerializedPropertyType.String) sp.stringValue = valStr;
                        so.ApplyModifiedProperties();
                        EditorUtility.SetDirty(comp);
                        Debug.Log("⚡ [Alive Bridge SerializedProperty Engine]: Alterado " + compName + "." + propName + " = " + valStr + " no Inspector!");
                    }
                }
            }
        }
        catch(Exception ex) { Debug.LogError("🔥 [Alive Bridge Property Erro]: " + ex.Message); }
    }

    private static string ExtractJsonField(string json, string fieldName)
    {
        string key = "\\"" + fieldName + "\\":\\"" ;
        int start = json.IndexOf(key);
        if (start < 0) return "";
        start += key.Length;
        int end = json.IndexOf("\\"", start);
        if (end < 0) return "";
        return json.Substring(start, end - start).Replace("\\\\\\"", "\\"").Replace("\\\\n", "\\n");
    }

    private static void ExecuteOnMainThread(string jsonPayload)
    {
        try
        {
            EditorUtility.DisplayProgressBar("⚡ Alive Bridge Sincronizando", "Aplicando alterações na cena e compilando scripts...", 0.5f);
            Debug.Log("⚡ [Alive Bridge Executando]: " + jsonPayload);
            string text = jsonPayload.ToLower();

            GameObject targetGO = null;
            if (text.Contains("capsule"))
            {
                targetGO = GameObject.Find("Alive_Capsule") ?? GameObject.Find("Player_Capsule") ?? GameObject.Find("Capsule");
                if (targetGO == null) {
                    targetGO = GameObject.CreatePrimitive(PrimitiveType.Capsule);
                    targetGO.name = "Alive_Capsule";
                    Undo.RegisterCreatedObjectUndo(targetGO, "Create Capsule via Alive Bridge");
                }
            }
            if (text.Contains("plane"))
            {
                var p = GameObject.Find("Alive_Plane") ?? GameObject.Find("Plane");
                if (p == null) {
                    p = GameObject.CreatePrimitive(PrimitiveType.Plane);
                    p.name = "Alive_Plane";
                    Undo.RegisterCreatedObjectUndo(p, "Create Plane via Alive Bridge");
                }
                if (targetGO == null) targetGO = p;
            }
            if (text.Contains("sphere"))
            {
                var s = GameObject.Find("Alive_Sphere") ?? GameObject.Find("Sphere");
                if (s == null) {
                    s = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                    s.name = "Alive_Sphere";
                    Undo.RegisterCreatedObjectUndo(s, "Create Sphere via Alive Bridge");
                }
                if (targetGO == null) targetGO = s;
            }
            if (text.Contains("cylinder"))
            {
                var cy = GameObject.Find("Alive_Cylinder") ?? GameObject.Find("Cylinder");
                if (cy == null) {
                    cy = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    cy.name = "Alive_Cylinder";
                    Undo.RegisterCreatedObjectUndo(cy, "Create Cylinder via Alive Bridge");
                }
                if (targetGO == null) targetGO = cy;
            }
            if (text.Contains("cube"))
            {
                var cb = GameObject.Find("Alive_Cube") ?? GameObject.Find("Cube");
                if (cb == null) {
                    cb = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    cb.name = "Alive_Cube";
                    Undo.RegisterCreatedObjectUndo(cb, "Create Cube via Alive Bridge");
                }
                if (targetGO == null) targetGO = cb;
            }

            if (targetGO == null) targetGO = Selection.activeGameObject;

            // 2. FÍSICA & RIGIDBODY
            if (text.Contains("rigidbody") && targetGO != null)
            {
                if (targetGO.GetComponent<Rigidbody>() == null)
                {
                    Undo.AddComponent<Rigidbody>(targetGO);
                }
            }

            // 3. UI CANVAS
            if (text.Contains("create_canvas"))
            {
                var canvasGO = new GameObject("Alive_Canvas");
                var canvas = canvasGO.AddComponent<Canvas>();
                canvas.renderMode = RenderMode.ScreenSpaceOverlay;
                canvasGO.AddComponent<UnityEngine.UI.CanvasScaler>();
                canvasGO.AddComponent<UnityEngine.UI.GraphicRaycaster>();
                Undo.RegisterCreatedObjectUndo(canvasGO, "Create Canvas via Alive Bridge");
            }

            // 4. ANIMATOR CONTROLLER (Assets/Project/Data/Animations/AC_Player.controller)
            if (text.Contains("animator"))
            {
                string animDir = "Assets/Project/Data/Animations";
                if (!Directory.Exists(animDir)) Directory.CreateDirectory(animDir);
                string path = animDir + "/AC_Character.controller";
                var controller = UnityEditor.Animations.AnimatorController.CreateAnimatorControllerAtPath(path);
                controller.AddParameter("Speed", AnimatorControllerParameterType.Float);
                controller.AddParameter("IsGrounded", AnimatorControllerParameterType.Bool);
                controller.AddParameter("Attack", AnimatorControllerParameterType.Trigger);
                var rootStateMachine = controller.layers[0].stateMachine;
                var idleState = rootStateMachine.AddState("Idle");
                rootStateMachine.AddState("Run");
                rootStateMachine.defaultState = idleState;
                Undo.RegisterCreatedObjectUndo(controller, "Create Animator Controller");
            }

            // 5. POST-PROCESSING VOLUME (URP/HDRP via Reflection seguro sem CS0246)
            if (text.Contains("postprocess"))
            {
                var volGO = new GameObject("Alive_PostProcessVolume");
                var volumeType = Type.GetType("UnityEngine.Rendering.Volume, Unity.RenderPipelines.Core.Runtime") 
                              ?? Type.GetType("UnityEngine.Rendering.Volume, UnityEngine.CoreModule");
                if (volumeType != null)
                {
                    volGO.AddComponent(volumeType);
                }
                Undo.RegisterCreatedObjectUndo(volGO, "Create PostProcess Volume");
            }

            // 6. GERAÇÃO E CRIAÇÃO AUTOMÁTICA DE PREFABS NA PASTA Assets/Project/Prefabs/
            if (text.Contains("prefab") && targetGO != null)
            {
                string prefDir = "Assets/Project/Prefabs";
                if (!Directory.Exists(prefDir)) Directory.CreateDirectory(prefDir);
                string prefPath = prefDir + "/PF_" + targetGO.name + ".prefab";
                PrefabUtility.SaveAsPrefabAsset(targetGO, prefPath, out bool success);
                if (success) {
                    Debug.Log("⚡ [Alive Bridge Prefab]: Prefab criado com sucesso em " + prefPath + "!");
                }
            }

            // 7. LEVEL DESIGN 3D PROBUILDER (SALA COMPLETA, ESCADAS, PAREDES E ARQUITETURA DE NÍVEL)
            if (text.Contains("probuilder") || text.Contains("level") || text.Contains("sala") || text.Contains("escada") || text.Contains("stair") || text.Contains("room") || text.Contains("cenario") || text.Contains("cenário"))
            {
                var levelGO = GameObject.Find("Alive_ProBuilder_Level") ?? new GameObject("Alive_ProBuilder_Level");
                Undo.RegisterCreatedObjectUndo(levelGO, "Create Level via Alive Bridge");

                var pbMeshType = Type.GetType("UnityEngine.ProBuilder.ProBuilderMesh, Unity.ProBuilder") 
                              ?? Type.GetType("UnityEngine.ProBuilder.ProBuilderMesh, UnityEngine.ProBuilderModule");

                if (pbMeshType != null)
                {
                    Debug.Log("⚡ [Alive Bridge Level Design]: Pacote ProBuilder detectado! Nível 3D sendo estruturado com integração ProBuilder...");
                }

                if (levelGO.transform.childCount == 0)
                {
                    var floor = GameObject.CreatePrimitive(PrimitiveType.Plane);
                    floor.name = "Level_Floor";
                    floor.transform.SetParent(levelGO.transform);
                    floor.transform.localScale = new Vector3(3f, 1f, 3f);

                    var wallNorth = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    wallNorth.name = "Level_Wall_North";
                    wallNorth.transform.SetParent(levelGO.transform);
                    wallNorth.transform.position = new Vector3(0, 2.5f, 15f);
                    wallNorth.transform.localScale = new Vector3(30f, 5f, 1f);

                    var wallSouth = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    wallSouth.name = "Level_Wall_South";
                    wallSouth.transform.SetParent(levelGO.transform);
                    wallSouth.transform.position = new Vector3(0, 2.5f, -15f);
                    wallSouth.transform.localScale = new Vector3(30f, 5f, 1f);

                    var wallEast = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    wallEast.name = "Level_Wall_East";
                    wallEast.transform.SetParent(levelGO.transform);
                    wallEast.transform.position = new Vector3(15f, 2.5f, 0);
                    wallEast.transform.localScale = new Vector3(1f, 5f, 30f);

                    var wallWest = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    wallWest.name = "Level_Wall_West";
                    wallWest.transform.SetParent(levelGO.transform);
                    wallWest.transform.position = new Vector3(-15f, 2.5f, 0);
                    wallWest.transform.localScale = new Vector3(1f, 5f, 30f);

                    if (text.Contains("escada") || text.Contains("stair"))
                    {
                        var stairsParent = new GameObject("Level_Stairs");
                        stairsParent.transform.SetParent(levelGO.transform);
                        for (int step = 0; step < 8; step++)
                        {
                            var stairStep = GameObject.CreatePrimitive(PrimitiveType.Cube);
                            stairStep.name = "Stair_Step_" + step;
                            stairStep.transform.SetParent(stairsParent.transform);
                            stairStep.transform.position = new Vector3(0, (step * 0.3f) + 0.15f, (step * 0.6f) + 2f);
                            stairStep.transform.localScale = new Vector3(4f, 0.3f, 0.6f);
                        }
                    }
                }

                if (targetGO == null) targetGO = levelGO;
            }

            AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
            Debug.Log("🟢 [Alive Bridge] Alterações concluídas com sucesso no Unity 6.5!");
        }
        catch (Exception ex)
        {
            Debug.LogError("🔥 [Alive Bridge Erro]: " + ex.Message);
        }
        finally
        {
            EditorUtility.ClearProgressBar();
        }
    }

    private static bool TryAttachScriptsToTargets(string jsonPayload)
    {
        if (string.IsNullOrEmpty(jsonPayload)) return false;
        try
        {
            var payload = JsonUtility.FromJson<AttachScriptPayload>(jsonPayload);
            if (payload == null || string.IsNullOrEmpty(payload.scriptName)) return false;

            string scriptName = payload.scriptName;
            string targetName = payload.targetName;

            // 1. Busca o tipo C# no Assembly-CSharp pelo nome exato da classe
            Type scriptType = null;
            var assemblies = AppDomain.CurrentDomain.GetAssemblies().Where(a => a.GetName().Name == "Assembly-CSharp");
            foreach (var asm in assemblies)
            {
                scriptType = asm.GetTypes().FirstOrDefault(t => t.Name.Equals(scriptName, StringComparison.OrdinalIgnoreCase) && typeof(MonoBehaviour).IsAssignableFrom(t) && !t.IsAbstract);
                if (scriptType != null) break;
            }

            if (scriptType == null)
            {
                Debug.Log("[Alive Bridge Attach] Aguardando compilacao de " + scriptName + "...");
                return false;
            }

            // 2. Busca o GameObject alvo
            GameObject targetGO = null;
            if (!string.IsNullOrEmpty(targetName) && targetName != "")
            {
                targetGO = GameObject.Find(targetName);
            }
            if (targetGO == null)
            {
                string scriptNameLower = scriptName.ToLower();
                if (scriptNameLower.Contains("camera") || scriptNameLower.Contains("look") || scriptNameLower.Contains("view"))
                {
                    targetGO = GameObject.Find("Main Camera") ?? Camera.main?.gameObject;
                }
                else
                {
                    targetGO = GameObject.Find("Alive_Capsule") ?? GameObject.Find("Player_Capsule") ?? GameObject.Find("Player") ?? GameObject.Find("Capsule")
                            ?? GameObject.Find("Alive_Cube") ?? GameObject.Find("Cube")
                            ?? GameObject.Find("Alive_Sphere") ?? GameObject.Find("Sphere")
                            ?? Selection.activeGameObject;
                }
            }

            if (targetGO == null)
            {
                Debug.LogWarning("[Alive Bridge Attach] Nenhum GameObject encontrado na cena para anexar " + scriptName);
                return true;
            }

            // 3. Anexa o componente se ainda nao existir
            if (targetGO.GetComponent(scriptType) == null)
            {
                Undo.AddComponent(targetGO, scriptType);
                Debug.Log("[Alive Bridge Auto-Attach] Script " + scriptType.Name + " anexado com sucesso no GameObject " + targetGO.name + "!");
            }
            else
            {
                Debug.Log("[Alive Bridge Attach] " + scriptType.Name + " ja existe no GameObject " + targetGO.name);
            }
            return true;
        }
        catch(Exception ex)
        {
            Debug.LogError("[Alive Bridge Attach Error] " + ex.Message);
            return true;
        }
    }
}
#endif`;

    // Verifica se a conexao ja esta respondendo antes de sobreescrever o arquivo
    const jaConectado = await verificarStatusUnityBridge();
    if (jaConectado) {
        mostrarToast("🟢 Alive Bridge já está ativo e respondendo!", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
        return true;
    }

    // Grava o AliveBridge.cs apenas se a porta nao responder
    const res = await escreverArquivoProjetoUnity('Assets/Editor/AliveBridge.cs', scriptCSharpContent);
    if (res) {
        mostrarToast("🟢 AliveBridge.cs gravado em Assets/Editor/! Se o Unity estiver aberto, ele compilará em 3s.", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
        // Aguarda 3.5s para dar tempo do Unity recompilar o script
        setTimeout(verificarStatusUnityBridge, 3500);
    }
    return res;
}
window.instalarUnityBridgeNativo = instalarUnityBridgeNativo;

let falhasSeguidasBridge = 0;
export async function verificarStatusUnityBridge() {
    // Nao faz polling se deslogado, em modo Research, sem pasta ou se o toggle do bridge estiver desligado
    const temPastaConectada = Boolean(coreState.pastaUnityHandle || (coreState.pastaUnityArquivosMemoria && Object.keys(coreState.pastaUnityArquivosMemoria).length > 0));
    if (!coreState.usuarioAtual || coreState.modoIA !== 'agent' || !temPastaConectada || !coreState.bridgeActiveToggle) {
        if (coreState.unityBridgeOnline) {
            coreState.unityBridgeOnline = false;
            renderizarChat();
        }
        return false;
    }

    try {
        const resp = await fetch('http://127.0.0.1:8080/status', { signal: AbortSignal.timeout(800) });
        if (resp.ok) {
            falhasSeguidasBridge = 0;
            if (!coreState.unityBridgeOnline) {
                coreState.unityBridgeOnline = true;
                const btnText = document.getElementById('btn-instalar-bridge-text');
                const btnBridge = document.getElementById('btn-instalar-bridge');
                if (btnText) btnText.innerText = "🟢 Alive Injetado!";
                if (btnBridge) btnBridge.classList.add('injetado');
                mostrarToast("Unity 6.5 Its Alive!", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
                renderizarChat();
            }
            return true;
        }
    } catch(e) {}

    falhasSeguidasBridge++;
    if (falhasSeguidasBridge >= 3 && coreState.unityBridgeOnline) {
        coreState.unityBridgeOnline = false;
        renderizarChat();
    }
    return false;
}

setInterval(verificarStatusUnityBridge, 2500);

let isMacetarEmExecucao = false;

// ================= AÇÃO DO BOTÃO MACETAR (EXECUÇÃO DO AGENTE & WALKTHROUGH) =================
export async function executarAcaoMacetar(btn) {
    if (!btn || isMacetarEmExecucao) return;
    const cIdx = coreState.idConversaAtiva; const pIdx = coreState.idProjetoAtivo;
    if (cIdx === null || pIdx === null) return;

    isMacetarEmExecucao = true;
    btn.disabled = true;
    btn.style.pointerEvents = 'none';
    btn.style.opacity = '0.65';
    btn.innerHTML = `${SVG_SPINNER} Processando Alterações...`;

    try {
        const proj = coreState.projetos[pIdx];
        const conv = proj.conversas[cIdx];
        const msgs = conv.mensagens || [];
        const ultimaMsgBot = msgs.slice().reverse().find(m => m.papel === 'bot' || m.papel === 'assistente' || m.papel === 'system');

        const rawText = ultimaMsgBot ? (ultimaMsgBot.texto || "") : "";

        // Passo 1: Notificação de gravação de arquivos
        mostrarToast("Gravando scripts C# na pasta Assets/...", "var(--brand-color)", SVG_SAVE);

        // Passo 2: Instala o Bridge se ainda não existir
        instalarUnityBridgeNativo();

        // Passo 3: Se o Unity estiver online, aguarda recompilação e transmite alvos estritos
        if (coreState.unityBridgeOnline) {
            mostrarToast("Aguardando recompilação do Unity 6.5...", "var(--brand-color)", SVG_SPINNER);
            setTimeout(() => {
                try {
                    const targets = extrairAlvosCenaComValidadorSemantico(rawText);
                    if (targets.length > 0) {
                        mostrarToast("Injetando componentes e objetos no Alive Bridge...", "var(--brand-color)", SVG_SPINNER);
                        fetch('http://127.0.0.1:8080/execute', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ command: "create_objects", targets: targets })
                        }).then(() => {
                            mostrarToast("Alterações aplicadas com sucesso no Unity 6.5!", "rgba(46, 204, 113, 0.95)", SVG_CHECK);
                        }).catch(() => {});
                    } else {
                        mostrarToast("Scripts gravados com sucesso na pasta Assets/!", "rgba(46, 204, 113, 0.95)", SVG_CHECK);
                    }
                } catch(e) {}
            }, 3000);
        } else {
            mostrarToast("Scripts salvos na pasta Assets/!", "rgba(46, 204, 113, 0.95)", SVG_CHECK);
        }

        // 3. Processa remoções de arquivos
        const regexDeletar = /(?:\[DELETAR\]|\[APAGAR\]|DELETAR:|APAGAR:)\s*`?([A-Za-z0-9_\/\.-]+\.(?:cs|json|asmdef))`?/gi;
        let matchDel;
        const arquivosDeletados = [];
        while ((matchDel = regexDeletar.exec(rawText)) !== null) {
            if (matchDel[1]) {
                const caminhoDel = matchDel[1].trim();
                await apagarArquivoProjetoUnity(caminhoDel);
                arquivosDeletados.push(caminhoDel);
            }
        }

        // 4. Modo de execução e geração de códigos
        const temCodigoNoTexto = /```(?:csharp|cs|json)?[\s\r\n]+([\s\S]*?)```/i.test(rawText);
        let textoComCodigos = rawText;
        let usageExecucao = null;

        const caminhosPlanejados = [];
        const regexCriar = /(?:\[CRIAR\]|\[EDITAR\]|CRIAR:|EDITAR:)\s*`?((?:Assets\/)+[A-Za-z0-9_\/\.-]+\.(?:cs|json|asmdef|mat))`?/gi;
        let matchCriar;
        while ((matchCriar = regexCriar.exec(rawText)) !== null) {
            if (matchCriar[1]) caminhosPlanejados.push(normalizarCaminhoAssets(matchCriar[1].trim()));
        }

        if (!temCodigoNoTexto) {
            try {
                mostrarToast("Agente gerando códigos C# para a execução...", "#F58220", SVG_SPINNER);
                const listaArquivosStr = caminhosPlanejados.length > 0 ? `\nARQUIVOS PLANEJADOS PARA GERAR:\n${caminhosPlanejados.map(f => `- ${f}`).join('\n')}\n` : '';
                const promptExec = `[PERSONA: VOCÊ É O AGENTE ANTIGRAVITY DA GOOGLE DEEPMIND]\nForneça os códigos C# completos para executar o seguinte Plano de Implementação no Unity 6.5:\n\n${rawText}\n${listaArquivosStr}\n[REGRAS ESTRITAS DE RESPOSTA]:\n1. Forneça CADA arquivo dentro de um bloco markdown indicando o caminho exato no comentário inicial, exemplo:\n\`\`\`csharp\n// File: Assets/Project/Scripts/Runtime/CubeMovement.cs\npublic class CubeMovement : MonoBehaviour {\n    // código completo...\n}\n\`\`\`\n2. O nome da classe C# DEVE coincidir 100% com o nome do arquivo.\n3. Forneça código C# limpo, completo e compilável do início ao fim sem omissões. NUNCA CORTE O CÓDIGO NO MEIO. Escreva a classe inteira até o fechamento da última chave '}'.`;
                
                const respExec = await fetch(API_CHAT_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...(coreState.userApiKey ? { 'x-google-api-key': coreState.userApiKey } : {}) },
                    body: JSON.stringify({ texto: promptExec, detalhado: true, gerar_codigo_planejamento: true, enable_brain_delta: false })
                });

                if (respExec.ok) {
                    const dadosExec = await respExec.json();
                    textoComCodigos = dadosExec.resposta || rawText;
                    usageExecucao = dadosExec.usage || null;
                }
            } catch(errExec) {
                console.warn("Erro ao gerar códigos da etapa de execução:", errExec);
            }
        }

        // 5. Extrai e grava blocos de código
        const arquivosSalvos = [];
        const regexCodigo = /```[a-zA-Z0-9_-]*[\s\r\n]*([\s\S]*?)```/gi;
        let matchCode;
        let indexPlanejado = 0;
        while ((matchCode = regexCodigo.exec(textoComCodigos)) !== null) {
            let code = matchCode[1] ? matchCode[1].trim() : "";
            if (code) {
                let caminhoSugerido = null;
                const matchHeaderFile = code.match(/\/\/\s*(?:File|Arquivo|Path):\s*`?((?:Assets\/)+[A-Za-z0-9_\/\.-]+)`?/i);
                if (matchHeaderFile) {
                    caminhoSugerido = normalizarCaminhoAssets(matchHeaderFile[1].trim());
                }

                const matchNomeClass = code.match(/(?:class|interface|struct|enum)\s+([A-Za-z0-9_]+)/);
                if (!caminhoSugerido && matchNomeClass) {
                    const className = matchNomeClass[1];
                    const planejadoMatch = caminhosPlanejados.find(p => p.endsWith(`/${className}.cs`));
                    if (planejadoMatch) {
                        caminhoSugerido = planejadoMatch;
                    } else {
                        caminhoSugerido = `Assets/Project/Scripts/Runtime/${className}.cs`;
                    }
                }

                if (!caminhoSugerido && indexPlanejado < caminhosPlanejados.length) {
                    caminhoSugerido = caminhosPlanejados[indexPlanejado];
                    indexPlanejado++;
                }

                if (caminhoSugerido) {
                    // Bloqueia gravação de arquivos .inputactions, .asmdef ou .json
                    if (caminhoSugerido.endsWith('.inputactions') || caminhoSugerido.endsWith('.asmdef') || caminhoSugerido.endsWith('.json')) {
                        console.warn("Ignorada criação de arquivo de configuração para evitar falhas no Unity:", caminhoSugerido);
                        continue;
                    }
                    caminhoSugerido = normalizarCaminhoAssets(caminhoSugerido);

                    // Valida se o código C# está completo (não foi truncado no meio)
                    const openBraces = (code.match(/\{/g) || []).length;
                    const closeBraces = (code.match(/\}/g) || []).length;
                    const isCodeComplete = !code.includes('class ') || (code.trim().endsWith('}') || openBraces === closeBraces);

                    if (!isCodeComplete) {
                        console.warn("⚠️ Código C# detectado como incompleto/truncado:", caminhoSugerido);
                        mostrarToast(`Completando código C# para ${caminhoSugerido}...`, "#F58220", SVG_SPINNER);
                        try {
                            const respFix = await fetch(API_CHAT_URL, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', ...(coreState.userApiKey ? { 'x-google-api-key': coreState.userApiKey } : {}) },
                                body: JSON.stringify({
                                    texto: `[SISTEMA DE RECUPERAÇÃO DE CÓDIGO COMPLETO]\nO código C# a seguir foi cortado no meio pela metade:\n\`\`\`csharp\n${code}\n\`\`\`\nForneça APENAS o código C# COMPLETO do início ao fim sem omissões, finalizando com a chave '}'.`,
                                    detalhado: true,
                                    gerar_codigo_planejamento: true,
                                    enable_brain_delta: false
                                })
                            });
                            if (respFix.ok) {
                                const dataFix = await respFix.json();
                                const matchFixCode = dataFix.resposta ? dataFix.resposta.match(/```(?:csharp|cs)?[\s\r\n]+([\s\S]*?)```/i) : null;
                                if (matchFixCode && matchFixCode[1]) {
                                    code = matchFixCode[1].trim();
                                }
                            }
                        } catch(eFix) {}
                    }

                    // 1. Envia via Ingestão Instantânea do AliveBridge no Unity (<50ms)
                    if (coreState.unityBridgeOnline) {
                        try {
                            await fetch('http://127.0.0.1:8080/write_file', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ path: caminhoSugerido, content: code }),
                                signal: AbortSignal.timeout(2000)
                            }).catch(() => null);
                        } catch(eBW) {}
                    }

                    // 2. Grava no disco local via Browser File System Handle (Backup)
                    const res = await escreverArquivoProjetoUnity(caminhoSugerido, code);
                    if (res || coreState.unityBridgeOnline) arquivosSalvos.push(caminhoSugerido);
                }
            }
        }

        // 5b. Envia comandos de attach APÓS todos os arquivos terem sido escritos
        if (coreState.unityBridgeOnline && arquivosSalvos.length > 0) {
            const scriptsParaAttach = arquivosSalvos
                .filter(f => f.endsWith('.cs'))
                .map(f => f.split('/').pop().replace('.cs', ''));
            
            if (scriptsParaAttach.length > 0) {
                mostrarToast("Aguardando Unity compilar scripts para anexar nos GameObjects...", "var(--brand-color)", SVG_SPINNER);
                for (const scriptName of scriptsParaAttach) {
                    try {
                        fetch('http://127.0.0.1:8080/attach_script', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ scriptName: scriptName, targetName: "" }),
                            signal: AbortSignal.timeout(2000)
                        }).catch(() => null);
                    } catch(eAttach) {}
                }
            }
        }

        // 6. Fallback de Segurança de Ingestão Garantida (Se 0 arquivos foram salvos no loop primário)
        if (arquivosSalvos.length === 0 && caminhosPlanejados.length > 0) {
            mostrarToast("Gerando e gravando arquivo C# planejado...", "#F58220", SVG_SPINNER);
            for (const fileTarget of caminhosPlanejados) {
                if (fileTarget.endsWith('.cs')) {
                    const fileName = fileTarget.split('/').pop().replace('.cs', '');
                    try {
                        const respDirect = await fetch(API_CHAT_URL, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', ...(coreState.userApiKey ? { 'x-google-api-key': coreState.userApiKey } : {}) },
                            body: JSON.stringify({
                                texto: `[AGENTE INSTANTÂNEO ANTIGRAVITY]\nForneça o código C# COMPLETO do arquivo ${fileTarget} para a classe ${fileName} : MonoBehaviour que executa:\n${rawText}\nResponda estritamente dentro de um bloco markdown:\n\`\`\`csharp\n// File: ${fileTarget}\npublic class ${fileName} : MonoBehaviour {\n    // código completo\n}\n\`\`\``,
                                detalhado: true,
                                gerar_codigo_planejamento: true,
                                enable_brain_delta: false
                            })
                        });
                        if (respDirect.ok) {
                            const dataDirect = await respDirect.json();
                            const directMatch = dataDirect.resposta ? dataDirect.resposta.match(/```[a-zA-Z0-9_-]*[\s\r\n]*([\s\S]*?)```/i) : null;
                            if (directMatch && directMatch[1]) {
                                const directCode = directMatch[1].trim();
                                if (coreState.unityBridgeOnline) {
                                    fetch('http://127.0.0.1:8080/write_file', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ path: fileTarget, content: directCode }),
                                        signal: AbortSignal.timeout(1000)
                                    }).catch(() => null);
                                }
                                const resDirect = await escreverArquivoProjetoUnity(fileTarget, directCode);
                                if (resDirect || coreState.unityBridgeOnline) arquivosSalvos.push(fileTarget);
                            }
                        }
                    } catch(eDirect) {}
                }
            }
        }

        // 6. Relatório Walkthrough
        const resumoSalvos = arquivosSalvos.length > 0 ? arquivosSalvos.map(f => ` - Arquivo gravado/atualizado: \`${f}\``).join('\n') : " - Nenhum arquivo novo gravado.";
        const resumoDeletados = arquivosDeletados.length > 0 ? arquivosDeletados.map(f => ` - Arquivo removido: \`${f}\``).join('\n') : "";
        const resumoBridge = coreState.unityBridgeOnline ? "\n - **Unity Live Bridge:** Objetos e UIs atualizados na cena ativa do Unity 6.5!" : "";

        const walkthroughTexto = `### Walkthrough: Relatório de Execução do Agente\n\nOperações executadas no seu projeto Unity:\n${resumoSalvos}${resumoDeletados ? '\n' + resumoDeletados : ''}${resumoBridge}\n\n**Status:** Sincronização concluída com sucesso!`;

        if (pIdx !== null && cIdx !== null) {
            const msgWalkthrough = { papel: 'bot', texto: walkthroughTexto, timestamp: Date.now(), usage: usageExecucao, isExecucaoMacetar: true };
            modificarProjeto(pIdx, (proj) => {
                if (proj.conversas && proj.conversas[cIdx]) {
                    if (!proj.conversas[cIdx].mensagensAgent) proj.conversas[cIdx].mensagensAgent = [];
                    proj.conversas[cIdx].mensagensAgent.push(msgWalkthrough);
                    proj.conversas[cIdx].mensagens.push(msgWalkthrough);
                }
                return { conversas: proj.conversas };
            });
            renderizarChat(true);
        }
    } catch(errGeneral) {
        console.error("Erro na execução do botão Macetar:", errGeneral);
        mostrarToast("Erro durante a execução do plano.", "#e74c3c", SVG_WARN);
    } finally {
        btn.innerText = "Executado!";
        btn.style.background = "#2ecc71";
        btn.style.opacity = "0.75";
        btn.disabled = true;
        btn.style.pointerEvents = 'none';
        isMacetarEmExecucao = false;
    }
}

export function extrairModulosInteligentesGameDesign(texto) {
    if (!texto) return "";
    const t = texto.toLowerCase();
    const modulos = [];

    // 1. GAME FEEL & MOVIMENTAÇÃO (Coyote Time, Input Buffering, SmoothDamp, Juice)
    if (/\b(?:pulo|pular|movimento|movimentação|mover|andar|correr|dash|plataforma|physics|fisica|física|game feel|juice|player|personagem)\b/i.test(t)) {
        modulos.push(`[MÓDULO GAME FEEL & MOVIMENTAÇÃO AAA]:
- Aplique 'Coyote Time' (tolerância de tempo para pular ao sair da plataforma) e 'Input Buffering' (salvar o clique de pulo no ar).
- Use Mathf.SmoothDamp ou Vector3.Lerp para suavização de velocidade e rotação via Quaternion.Slerp/LookRotation.
- Formate obrigatoriamente campos com [Header("Game Feel & Movimentação")], [Tooltip(...)], [Range(...)].`);
    }

    // 2. COMBATE & AÇÃO (Hitbox/Hurtbox, I-Frames, Hitstop, Knockback, Stagger)
    if (/\b(?:combate|ataque|atacar|espada|arma|tiro|atirar|dano|vida|health|parry|knockback|stagger|hitbox|hurtbox|cooldown|inimigo|boss)\b/i.test(t)) {
        modulos.push(`[MÓDULO COMBATE & AÇÃO AVANÇADA]:
- Separe os conceitos de Hitbox (área de ataque) e Hurtbox (área de dano).
- Implemente 'I-Frames' (quadros de invulnerabilidade pós-dano) e 'Hitstop / Freeze Frame' (micro-pausa no impacto para dar sensação de peso).
- Adicione Cooldowns limpos, Knockback com força vetorial e cálculo de Stagger/Poise.`);
    }

    // 3. IA & NAVEGAÇÃO (NavMeshAgent, FSM - Finite State Machine)
    if (/\b(?:ia|inteligência artificial|inimigo|patrulha|perseguir|agente|navmesh|state machine|fsm|boss)\b/i.test(t)) {
        modulos.push(`[MÓDULO IA & NAVEGAÇÃO EM CENA]:
- Utilize NavMeshAgent (com UnityEngine.AI) para movimentação e desvio de obstáculos.
- Estruture a IA em máquina de estados finitos (FSM: Idle -> Patrol -> Chase -> Attack).
- Implemente área de visão (SphereCast/Raycast) e tempo de antecipação (Telegraphing) antes do ataque.`);
    }

    // 4. EXTENSÃO DO EDITOR & ATRIBUTOS C#
    if (/\b(?:editor|ferramenta|janela|inspetor|customeditor|gizmos|handles|atributo)\b/i.test(t)) {
        modulos.push(`[MÓDULO EXTENSÃO DO EDITOR & FERRAMENTAS]:
- Use [CustomEditor(typeof(T))] ou EditorWindow com UI Toolkit / IMGUI.
- Implemente OnDrawGizmos() ou OnDrawGizmosSelected() para visualizar áreas de ataque e colisão na Scene view.
- Use Undo.RecordObject() e EditorUtility.SetDirty() para persistência segura no Editor.`);
    }

    // 5. OTIMIZAÇÃO & PERFORMANCE (Object Pooling, GC Alloc Zero)
    if (/\b(?:otimizar|otimização|performance|fps|lag|travando|pool|pooling|memoria|memória|gc)\b/i.test(t)) {
        modulos.push(`[MÓDULO OTIMIZAÇÃO & PERFORMANCE AAA]:
- Substitua chamadas repetidas de Instantiate/Destroy pelo UnityEngine.Pool.ObjectPool<T>.
- Evite alocações de memória (GC Alloc) dentro do Update(); reutilize coleções e structs.
- Utilize TryGetComponent<T>() em vez de GetComponent<T>() e prefira referências diretas ou Addressables.`);
    }

    return modulos.length > 0 ? `\n[DIRETIVAS TÉCNICAS ESTRITAS DE GAME DESIGN APLICADAS]:\n${modulos.join('\n\n')}\n` : "";
}

export function extrairAlvosCenaComValidadorSemantico(rawText) {
    if (!rawText) return [];
    const textUser = rawText.toLowerCase();
    const targets = [];

    const isPlanoConversacional = /\b(?:plano de|plano para|seu plano|ajuste o plano|neste plano|sobre o plano|mudar o plano|do plano)\b/i.test(textUser);
    const isPlanoCena = /\b(?:plano 3d|objeto plano|chão|piso|ground|mesh plane|primitiva plano|cenário|cenario|crie um plano|insira um plano|adicionar um plano|coloque um plano|plane)\b/i.test(textUser);
    if (isPlanoCena && !isPlanoConversacional) targets.push("plane");

    // 2. CUBO 3D
    const isCuboConversacional = /\b(?:cubo mágico|cubo de rubik|resolva o cubo|na matriz cubo)\b/i.test(textUser);
    const isCuboCena = /\b(?:cubo 3d|objeto cubo|primitiva cubo|crie um cubo|insira um cubo|adicionar um cubo|coloque um cubo|cubo|cube)\b/i.test(textUser);
    if (isCuboCena && !isCuboConversacional) targets.push("cube");

    const isCapsulaConversacional = /\b(?:cápsula do tempo|resumo da cápsula)\b/i.test(textUser);
    const isCapsulaCena = /\b(?:cápsula 3d|capsula 3d|objeto cápsula|objeto capsula|primitiva cápsula|crie uma cápsula|crie uma capsula|insira uma cápsula|adicionar uma cápsula|coloque uma cápsula|personagem|jogador|player|first-person|primeira pessoa|capsule)\b/i.test(textUser);
    if (isCapsulaCena && !isCapsulaConversacional) targets.push("capsule");

    const isEsferaConversacional = /\b(?:esfera de influência|na esfera da|esfera privada)\b/i.test(textUser);
    const isEsferaCena = /\b(?:esfera 3d|objeto esfera|primitiva esfera|crie uma esfera|insira uma esfera|adicionar uma esfera|coloque uma esfera|bola esfera|sphere)\b/i.test(textUser);
    if (isEsferaCena && !isEsferaConversacional) targets.push("sphere");

    const isCilindroCena = /\b(?:cilindro 3d|objeto cilindro|primitiva cilindro|crie um cilindro|insira um cilindro|adicionar um cilindro|coloque um cilindro|cylinder)\b/i.test(textUser);
    if (isCilindroCena) targets.push("cylinder");

    const isRigidbodyCena = /\b(?:rigidbody|física|fisica|com rigidbody|adicionar rigidbody|adicione rigidbody|componente rigidbody|aplicar física|aplicar fisica)\b/i.test(textUser);
    if (isRigidbodyCena) targets.push("rigidbody");

    const isCanvasCena = /\b(?:create_canvas|canvas ui|interface canvas|criar canvas|crie um canvas|canvas ugui|canvas de interface)\b/i.test(textUser);
    if (isCanvasCena) targets.push("create_canvas");

    const isAnimatorCena = /\b(?:criar animator|controller de animação|animator controller|máquina de estados animator)\b/i.test(textUser);
    if (isAnimatorCena) targets.push("animator");

    const isVolumeSom = /\b(?:volume do som|volume do áudio|volume do audio|aumentar o volume|diminuir o volume)\b/i.test(textUser);
    const isPostProcessCena = /\b(?:postprocess|pós-processamento|pos-processamento|volume postprocess|efeito bloom|volume de pós-processamento)\b/i.test(textUser);
    if (isPostProcessCena && !isVolumeSom) targets.push("postprocess");

    const isLevelCena = /\b(?:probuilder|level|level design|sala|quarto|escada|escadas|stairs|corredor|cenario 3d|cenário 3d|mapa|arena)\b/i.test(textUser);
    if (isLevelCena) targets.push("probuilder_level");

    return targets;
}
window.executarAcaoMacetar = executarAcaoMacetar;

// ESCOUTA GLOBAL DE EVENTOS DO BOTÃO MACETAR (EVENT DELEGATION RESISTENTE A DOMPURIFY)
document.addEventListener('click', (e) => {
    const btnMacetar = e.target.closest('.btn-macetar');
    if (btnMacetar && !btnMacetar.disabled) {
        executarAcaoMacetar(btnMacetar);
    }
});

function ajustarAltura(e) {
    e.style.height = 'auto';
    e.style.height = (e.scrollHeight) + 'px';
    // Só mostra scrollbar quando o conteúdo ultrapassa o max-height (120px)
    const maxH = parseInt(getComputedStyle(e).maxHeight) || 120;
    if (e.scrollHeight > maxH) {
        e.classList.add('overflow-ativo');
    } else {
        e.classList.remove('overflow-ativo');
    }
}
function lidarComTecla(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const btn = document.getElementById('btn-acao'); if (btn.classList.contains('enviar') && !btn.disabled) lidarComAcao(); } }

// ==========================================================
// 6. LÓGICA DO TOUR E MOBILE SWIPE
// ==========================================================
const tourSteps = [
    { target: null, icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`, title: "Bem-vindo ao ComboBoy!", text: "Seu assistente IA especialista em Unity. Sincronize projetos, tire dúvidas com códigos otimizados e colabore em tempo real com sua equipe!" },
    { target: "sidebar", icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`, title: "Seus Projetos", text: "Aqui você cria pastas de projetos e organiza conversas. Seus projetos ficam salvos na nuvem. Você também pode arrastar e soltar conversas!" },
    { target: "input-container", icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`, title: "Área de Pesquisa", text: "Faça perguntas ou arraste imagens e scripts (.cs) diretamente para cá!" },
    { target: "btn-config-menu", icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1 0-2.83 2 2 0 0 1 0-2.83l.06.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`, title: "Configurações", text: "Ajuste o tamanho da fonte, nível de detalhe e insira sua API Key do Google para evitar filas." },
    { target: "btn-colab-header", icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`, title: "Área de Colaboração", text: "Compartilhe tela, faça chat de voz e de texto diretamente com seus colaboradores, sem latência!" }
];

export function iniciarTour() {
    coreState.currentTourStep = 0;
    document.getElementById('config-menu').style.display = 'none';
    if(window.innerWidth <= 768) { document.getElementById('sidebar').classList.add('open'); }
    document.getElementById('btn-colab-header').style.display = 'flex'; 
    document.getElementById('tour-overlay').style.display = 'block';
    renderizarStepTour();
}

function renderizarStepTour() {
    const step = tourSteps[coreState.currentTourStep];
    document.querySelectorAll('.tour-highlight').forEach(el => el.classList.remove('tour-highlight'));
    document.querySelectorAll('.tour-highlight-parent').forEach(el => el.classList.remove('tour-highlight-parent'));
    
    const card = document.getElementById('tour-card');
    card.style.display = 'block';
    document.getElementById('tour-title').innerHTML = `<span style="display:flex; align-items:center; justify-content:center; gap:8px; color: #F58220;">${step.icon} ${step.title}</span>`;
    document.getElementById('tour-text').innerText = step.text;
    document.getElementById('tour-btn-next').innerText = coreState.currentTourStep === tourSteps.length - 1 ? "Finalizar" : "Avançar";
    
    if (step.target) {
        const targetEl = document.getElementById(step.target);
        if(targetEl) {
            targetEl.classList.add('tour-highlight');
            if(targetEl.closest('aside')) targetEl.closest('aside').classList.add('tour-highlight-parent');
            if(targetEl.closest('header')) targetEl.closest('header').classList.add('tour-highlight-parent');
            if(targetEl.id === 'input-container') targetEl.classList.add('tour-highlight-parent');
        }
    }
}

function avancarTour() {
    if (coreState.currentTourStep < tourSteps.length - 1) {
        coreState.currentTourStep++; renderizarStepTour();
    } else { fecharTour(); }
}

function fecharTour() {
    document.querySelectorAll('.tour-highlight').forEach(el => el.classList.remove('tour-highlight'));
    document.querySelectorAll('.tour-highlight-parent').forEach(el => el.classList.remove('tour-highlight-parent'));
    document.getElementById('tour-overlay').style.display = 'none';
    document.getElementById('tour-card').style.display = 'none';
    localStorage.setItem('comboboy_tour', 'true');
    if(window.innerWidth <= 768) { document.getElementById('sidebar').classList.remove('open'); document.querySelector('.sidebar-backdrop').classList.remove('active');}
    if(coreState.idProjetoAtivo === null) document.getElementById('btn-colab-header').style.display = 'none';
}

let touchStartX = 0; let touchStartY = 0;
document.addEventListener('touchstart', e => { touchStartX = e.changedTouches[0].screenX; touchStartY = e.changedTouches[0].screenY; }, {passive: true});
document.addEventListener('touchend', e => {
    if (window.innerWidth > 768) return;
    const touchEndX = e.changedTouches[0].screenX; const touchEndY = e.changedTouches[0].screenY;
    if (Math.abs(touchEndY - touchStartY) > Math.abs(touchEndX - touchStartX)) return;
    if (e.target.closest('pre') || e.target.closest('code') || e.target.type === 'range') return;

    const swipeDist = touchEndX - touchStartX;
    const sidebarL = document.getElementById('sidebar'); const sidebarR = document.getElementById('sidebar-right');
    const backdrop = document.querySelector('.sidebar-backdrop');
    
    if (swipeDist > 70) { 
        if (sidebarR.classList.contains('open')) { fecharSidebarColab();
        } else { sidebarL.classList.add('open'); backdrop.classList.add('active'); }
    } else if (swipeDist < -70) { 
        if (sidebarL.classList.contains('open')) { alternarSidebar();
        } else if (coreState.idProjetoAtivo !== null) { sidebarR.classList.add('open'); renderizarChatLateral(); }
    }
}, {passive: true});

export function exportarConversaMD(indexProjTarget = null, indexConvTarget = null) {
    const pTarget = (indexProjTarget !== null && indexProjTarget !== undefined) ? indexProjTarget : (coreState.alvoMenu ? coreState.alvoMenu.indexProj : coreState.idProjetoAtivo);
    const cTarget = (indexConvTarget !== null && indexConvTarget !== undefined) ? indexConvTarget : (coreState.alvoMenu ? coreState.alvoMenu.indexConv : coreState.idConversaAtiva);

    const projIdx = parseInt(pTarget, 10);
    const convIdx = parseInt(cTarget, 10);

    if (isNaN(projIdx) || isNaN(convIdx) || !coreState.projetos[projIdx]) {
        mostrarToast("Selecione uma conversa válida para baixar.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
        return;
    }

    const proj = coreState.projetos[projIdx];
    const conv = proj.conversas ? proj.conversas[convIdx] : null;
    if (!conv) {
        mostrarToast("Conversa não encontrada.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
        return;
    }

    let mdContent = `# ${conv.titulo || 'Conversa'}\n`;
    mdContent += `*Projeto: ${proj.nome}*\n\n---\n\n`;

    if (conv.mensagens && conv.mensagens.length > 0) {
        conv.mensagens.forEach(msg => {
            const sender = msg.papel === 'aluno' ? '**Usuário**' : '**ComboBoy (IA)**';
            mdContent += `### ${sender}\n${msg.texto}\n\n`;
        });
    } else {
        mdContent += `*Nenhuma mensagem nesta conversa.*\n\n`;
    }

    if (conv.chatLateral && conv.chatLateral.length > 0) {
        mdContent += `---\n\n### Chat da Equipe\n`;
        conv.chatLateral.forEach(msg => {
            const author = formatarNomeUsuario(msg.email);
            mdContent += `- **${author}**: ${msg.texto}\n`;
        });
    }

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    salvarArquivoNativo(blob, `${(conv.titulo || 'conversa').replace(/[^a-z0-9_-]/gi, '_')}.md`);
}
window.exportarConversaMD = exportarConversaMD;

export function exportarProjetoZip(indexProjTarget = null) {
    const pTarget = (indexProjTarget !== null && indexProjTarget !== undefined) ? indexProjTarget : (coreState.alvoMenu ? coreState.alvoMenu.indexProj : coreState.idProjetoAtivo);
    const projIdx = parseInt(pTarget, 10);

    if (isNaN(projIdx) || !coreState.projetos[projIdx]) {
        mostrarToast("Selecione um projeto válido para baixar.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
        return;
    }
    const proj = coreState.projetos[projIdx];

    if (typeof JSZip !== 'undefined') {
        const zip = new JSZip();
        const folder = zip.folder(proj.nome.replace(/[^a-z0-9_-]/gi, '_'));

        (proj.conversas || []).forEach((conv, i) => {
            let mdContent = `# ${conv.titulo || `Conversa ${i+1}`}\n`;
            mdContent += `*Projeto: ${proj.nome}*\n\n---\n\n`;

            if (conv.mensagens && conv.mensagens.length > 0) {
                conv.mensagens.forEach(msg => {
                    const sender = msg.papel === 'aluno' ? '**Usuário**' : '**ComboBoy (IA)**';
                    mdContent += `### ${sender}\n${msg.texto}\n\n`;
                });
            }

            if (conv.chatLateral && conv.chatLateral.length > 0) {
                mdContent += `---\n\n### Chat da Equipe\n`;
                conv.chatLateral.forEach(msg => {
                    const author = formatarNomeUsuario(msg.email);
                    mdContent += `- **${author}**: ${msg.texto}\n`;
                });
            }

            const fileName = `${(i+1)}_${(conv.titulo || 'conversa').replace(/[^a-z0-9_-]/gi, '_')}.md`;
            folder.file(fileName, mdContent);
        });

        zip.generateAsync({ type: 'blob' }).then((content) => {
            salvarArquivoNativo(content, `${proj.nome.replace(/[^a-z0-9_-]/gi, '_')}.zip`);
            mostrarToast("Download do projeto (.zip) concluído!", "rgba(46, 160, 67, 0.9)", SVG_CHECK);
        });
    } else {
        let fullContent = `# Projeto: ${proj.nome}\n\n`;
        (proj.conversas || []).forEach((conv, i) => {
            fullContent += `## ${i+1}. ${conv.titulo || 'Conversa'}\n\n`;
            (conv.mensagens || []).forEach(msg => {
                const sender = msg.papel === 'aluno' ? '**Usuário**' : '**ComboBoy (IA)**';
                fullContent += `### ${sender}\n${msg.texto}\n\n`;
            });
            fullContent += `---\n\n`;
        });

        const blob = new Blob([fullContent], { type: 'text/markdown;charset=utf-8' });
        salvarArquivoNativo(blob, `${proj.nome.replace(/[^a-z0-9_-]/gi, '_')}_completo.md`);
        mostrarToast("Download em Markdown concluído!", "rgba(46, 160, 67, 0.9)", SVG_CHECK);
    }
}
window.exportarProjetoZip = exportarProjetoZip;