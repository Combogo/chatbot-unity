import { SVG_WARN, SVG_SETTINGS, SVG_CHECK, mostrarToast, formatarNomeUsuario, formatarDataHora, tocarSomChamada } from './utils.js';
import { coreState } from './state.js';
import { modificarProjeto } from './firebase_service.js';

let meuPeer = null;
let streamLocalAudio = null;
let streamLocalVideo = null;
let streamLocalCam = null;
let chamadasAtivas = {};
let peerConfigurado = false;

let chatScope = 'local';
let selectedAudioInput = '';
let selectedAudioOutput = '';
let selectedCamera = localStorage.getItem('unity_selected_camera') || '';
let cameraQuality = localStorage.getItem('unity_camera_quality') || '720p_30';
let cameraPreviewStream = null;

let audioMixerContext = null;
let audioMixerDest = null;
let micNode = null;
let gainNode = null;
let sysNode = null;

const configAudio = {
    noiseSupp: localStorage.getItem('unity_noise_supp') !== 'false', 
    autoGain: localStorage.getItem('unity_auto_gain') !== 'false',   
    screenAudio: localStorage.getItem('unity_screen_audio') !== 'false', 
    echoCancel: localStorage.getItem('unity_echo_cancel') !== 'false',
    voiceBoostGain: parseFloat(localStorage.getItem('unity_voice_boost_gain') || '1.5'),
    videoQuality: localStorage.getItem('unity_video_quality') || '1080p',
    statsNerds: localStorage.getItem('unity_stats_nerds') === 'true'
};

function obterConstraintsCamera(deviceId, qualityStr) {
    const quality = qualityStr || cameraQuality || '720p_30';
    const is1080p = quality.startsWith('1080p');
    const is60fps = quality.endsWith('60');
    
    const constraints = {
        width: is1080p ? { ideal: 1920, max: 1920 } : { ideal: 1280, max: 1280 },
        height: is1080p ? { ideal: 1080, max: 1080 } : { ideal: 720, max: 720 },
        frameRate: is60fps ? { ideal: 60, max: 60 } : { ideal: 30, max: 30 }
    };

    if (deviceId) {
        constraints.deviceId = { exact: deviceId };
    }
    return constraints;
}

export async function atualizarLivePreviewCamera(deviceId, qualityStr) {
    pararLivePreviewCamera();
    const videoEl = document.getElementById('camera-preview-video');
    const placeholder = document.getElementById('camera-preview-placeholder');
    if (!videoEl) return;

    try {
        const constraints = obterConstraintsCamera(deviceId, qualityStr);
        cameraPreviewStream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
        videoEl.srcObject = cameraPreviewStream;
        if (placeholder) placeholder.style.display = 'none';
    } catch(e) {
        if (placeholder) placeholder.style.display = 'block';
    }
}

export function pararLivePreviewCamera() {
    if (cameraPreviewStream) {
        cameraPreviewStream.getTracks().forEach(t => t.stop());
        cameraPreviewStream = null;
    }
    const videoEl = document.getElementById('camera-preview-video');
    if (videoEl) videoEl.srcObject = null;
    const placeholder = document.getElementById('camera-preview-placeholder');
    if (placeholder) placeholder.style.display = 'block';
}

export function toggleSidebarColab() {
    const sidebarR = document.getElementById('sidebar-right');
    const btnColab = document.getElementById('btn-colab-header');
    if (!sidebarR) return;
    if (sidebarR.classList.contains('open')) {
        sidebarR.classList.remove('open');
        sidebarR.style.width = '';
        if (btnColab) btnColab.classList.remove('active');
    } else {
        sidebarR.classList.add('open');
        if (btnColab) btnColab.classList.add('active');
        renderizarChatLateral();
        renderizarUsuariosNaChamada();
    }
}

export function fecharSidebarColab() { 
    const sidebarR = document.getElementById('sidebar-right');
    const btnColab = document.getElementById('btn-colab-header');
    if (sidebarR) {
        sidebarR.classList.remove('open'); 
        sidebarR.style.width = '';
        if (btnColab) btnColab.classList.remove('active');
    }
}

export function toggleChatScope() {
    const btn = document.getElementById('btn-chat-scope');
    if(chatScope === 'local') {
        chatScope = 'global';
        btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-color, #F58220)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
        btn.title = "Enviando para: Todas as Salas";
        mostrarToast("Modo Global Ativado", "rgba(var(--brand-rgb, 245, 130, 32), 0.9)", "");
    } else {
        chatScope = 'local';
        btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8b949e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
        btn.title = "Enviando para: Sala Atual";
        mostrarToast("Modo Sala Atual", "rgba(245, 130, 32, 0.9)", "");
    }
}

export function apagarMensagemLateral(idx) {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    modificarProjeto(coreState.idProjetoAtivo, (proj) => {
        const conv = proj.conversas[coreState.idConversaAtiva];
        if (conv && conv.chatLateral && conv.chatLateral[idx]) {
            conv.chatLateral.splice(idx, 1);
            return { conversas: proj.conversas };
        }
        return null;
    });
    renderizarChatLateral();
    mostrarToast("Mensagem apagada.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
}

export function editarMensagemLateral(idx) {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const conv = coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva];
    if (!conv || !conv.chatLateral || !conv.chatLateral[idx]) return;
    
    const msgAtual = conv.chatLateral[idx];
    const novoTexto = prompt("Editar mensagem da equipe:", msgAtual.texto);
    if (novoTexto === null) return;
    const textoTrim = novoTexto.trim();
    if (!textoTrim) return;

    modificarProjeto(coreState.idProjetoAtivo, (proj) => {
        const convLocal = proj.conversas[coreState.idConversaAtiva];
        if (convLocal && convLocal.chatLateral && convLocal.chatLateral[idx]) {
            convLocal.chatLateral[idx].texto = textoTrim;
            convLocal.chatLateral[idx].editedAt = Date.now();
            return { conversas: proj.conversas };
        }
        return null;
    });
    renderizarChatLateral();
    mostrarToast("Mensagem editada.", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
}

window.apagarMensagemLateral = apagarMensagemLateral;
window.editarMensagemLateral = editarMensagemLateral;

export function formatarTextoChatEquipe(texto) {
    if (!texto) return '';

    let html = texto.replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // 1. Extrai blocos de código (multilinha e inline) para não formatar o conteúdo interno
    const codeBlocks = [];

    // Multilinha ```lang \n code \n ```
    html = html.replace(/```(?:[a-zA-Z0-9_\-]+)?\n?([\s\S]+?)\n?```/g, (match, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`<pre class="discord-code-block"><code>${code}</code></pre>`);
        return `___DISCORD_CODEBLOCK_${idx}___`;
    });

    // Inline `code`
    html = html.replace(/`([^`\n]+)`/g, (match, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`<code class="discord-inline-code">${code}</code>`);
        return `___DISCORD_CODEBLOCK_${idx}___`;
    });

    // 2. Spoilers: ||texto||
    html = html.replace(/\|\|([\s\S]+?)\|\|/g, '<span class="discord-spoiler" title="Clique para revelar" onclick="this.classList.toggle(\'revelado\')">$1</span>');

    // 3. Auto-detecção de URLs
    const urlRegex = /(https?:\/\/[^\s<]+)/gi;
    html = html.replace(urlRegex, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');

    // 4. Cabeçalhos (Headers: #, ##, ###, -#) no início da linha
    html = html.replace(/^###\s+(.+)$/gm, '<h3 class="discord-h3">$1</h3>');
    html = html.replace(/^##\s+(.+)$/gm, '<h2 class="discord-h2">$1</h2>');
    html = html.replace(/^#\s+(.+)$/gm, '<h1 class="discord-h1">$1</h1>');
    html = html.replace(/^-\#\s+(.+)$/gm, '<small class="discord-subtext">$1</small>');

    // 5. Citações Multilinha (>>>) e Bloco (> )
    html = html.replace(/^&gt;&gt;&gt;\s+([\s\S]+)$/gm, '<blockquote class="discord-quote">$1</blockquote>');
    html = html.replace(/^&gt;\s+(.+)$/gm, '<blockquote class="discord-quote">$1</blockquote>');

    // 6. Linha horizontal: --- ou *** sozinhos na linha
    html = html.replace(/^(?:---|[*]{3})$/gm, '<hr class="discord-hr">');

    // 7. Listas não ordenadas: - item ou * item no início da linha
    html = html.replace(/^(?:-|\*)\s+(.+)$/gm, '<div class="discord-list-item"><span class="discord-bullet">•</span>$1</div>');

    // 8. Formatações de Texto Discord (Combinadas & Individuais)
    // Sublinhado Negrito Itálico: __***texto***__
    html = html.replace(/__\*\*\*(.+?)\*\*\*__/g, '<u><b><i>$1</i></b></u>');
    // Negrito Itálico: ***texto***
    html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>');
    // Sublinhado Negrito: __**texto**__
    html = html.replace(/__\*\*(.+?)\*\*__/g, '<u><b>$1</b></u>');
    // Sublinhado Itálico: __*texto*__ ou ___texto___
    html = html.replace(/__\*(.+?)\*__/g, '<u><i>$1</i></u>');
    html = html.replace(/___(.+?)___/g, '<u><i>$1</i></u>');
    // Sublinhado: __texto__
    html = html.replace(/__(.+?)__/g, '<u>$1</u>');
    // Negrito: **texto**
    html = html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    // Riscado: ~~texto~~
    html = html.replace(/~~(.+?)~~/g, '<s>$1</s>');
    // Itálico: *texto* ou _texto_
    html = html.replace(/\*(.+?)\*/g, '<i>$1</i>');
    html = html.replace(/_([^_\n]+)_/g, '<i>$1</i>');

    // 9. Quebras de linha
    html = html.replace(/\n/g, "<br>");

    // 10. Restaura blocos de código salvos
    codeBlocks.forEach((blockHtml, idx) => {
        html = html.replace(`___DISCORD_CODEBLOCK_${idx}___`, blockHtml);
    });

    return html;
}

export function renderizarChatLateral() {
    if (coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null || !coreState.projetos[coreState.idProjetoAtivo]) return;
    const container = document.getElementById('chat-lateral-msgs');
    const conv = coreState.projetos[coreState.idProjetoAtivo].conversas[coreState.idConversaAtiva];
    if (!conv.chatLateral) conv.chatLateral = [];
    
    container.innerHTML = '';
    if(conv.chatLateral.length === 0) {
        container.innerHTML = `<div style="text-align:center; color:#8b949e; font-size:0.8rem; margin-top: 20px;">Nenhuma mensagem na equipe.</div>`;
        return;
    }

    conv.chatLateral.forEach((msg, idx) => {
        const souEu = coreState.usuarioAtual && msg.email === coreState.usuarioAtual.email;
        const msgTexto = msg.texto || '';

        const badgeGlobal = msg.isGlobal ? `<span class="badge-global" style="font-size:0.55rem; background:var(--brand-tag-color, var(--brand-color, #F58220)); color:white; padding:2px 5px; border-radius:4px; margin-left:4px; font-weight:600;">GLOBAL</span>` : '';
        const timeStr = msg.timestamp ? `<span style="font-size:0.6rem; color:#6e7681; margin-left:6px; font-weight: normal;">${formatarDataHora(msg.timestamp)}</span>` : '';
        const editStr = msg.editedAt ? `<span style="font-size:0.55rem; color:#8b949e; margin-left:4px; font-style:italic;">(Editado em ${formatarDataHora(msg.editedAt)})</span>` : '';
        
        const textoFormatado = formatarTextoChatEquipe(msgTexto);
        
        let acoesHTML = '';
        if (souEu) {
            acoesHTML = `
                <div style="display:flex; gap:8px; margin-top:2px; padding: 0 4px;">
                    <button onclick="window.editarMensagemLateral(${idx})" title="Editar Mensagem" style="background:none; border:none; color:#8b949e; cursor:pointer; font-size:0.65rem; padding:0; text-decoration:underline;">Editar</button>
                    <button onclick="window.apagarMensagemLateral(${idx})" title="Apagar Mensagem" style="background:none; border:none; color:#da3633; cursor:pointer; font-size:0.65rem; padding:0; text-decoration:underline;">Apagar</button>
                </div>`;
        }

        container.innerHTML += `
            <div style="display:flex; flex-direction:column; gap:2px; ${souEu ? 'align-items:flex-end;' : 'align-items:flex-start;'}">
                <span style="font-size:0.65rem; color:#8b949e; padding: 0 4px; display:flex; align-items:center;">
                    ${formatarNomeUsuario(msg.email)} ${badgeGlobal} ${timeStr} ${editStr}
                </span>
                <div class="balao-lateral ${souEu ? 'eu' : 'outro'}">${textoFormatado}</div>
                ${acoesHTML}
            </div>`;
    });
    container.scrollTop = container.scrollHeight;
}

export function enviarMensagemLateral() {
    if (!coreState.usuarioAtual || coreState.idProjetoAtivo === null || coreState.idConversaAtiva === null) return;
    const input = document.getElementById('input-lateral');
    if (!input) return;
    
    const texto = (input.innerText || input.textContent || '').trim();
    if (!texto) return;

    modificarProjeto(coreState.idProjetoAtivo, (proj) => {
        if(chatScope === 'global') {
            proj.conversas.forEach(c => {
                if (!c.chatLateral) c.chatLateral = [];
                c.chatLateral.push({ email: coreState.usuarioAtual.email, texto: texto, timestamp: Date.now(), isGlobal: true });
            });
        } else {
            if (!proj.conversas || !proj.conversas[coreState.idConversaAtiva]) return null;
            if (!proj.conversas[coreState.idConversaAtiva].chatLateral) proj.conversas[coreState.idConversaAtiva].chatLateral = [];
            proj.conversas[coreState.idConversaAtiva].chatLateral.push({ email: coreState.usuarioAtual.email, texto: texto, timestamp: Date.now() });
        }
        return { conversas: proj.conversas };
    });
    
    input.innerHTML = '';
    renderizarChatLateral();
}

// CORREÇÃO: Monitora a chamada de voz na raiz do PROJETO, e não na conversa.
export function renderizarUsuariosNaChamada() {
    const container = document.getElementById('active-call-users');
    const btnHeader = document.getElementById('btn-colab-header');
    const svgBase = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`;

    if (coreState.idProjetoAtivo === null || !coreState.projetos[coreState.idProjetoAtivo]) {
        if(container) container.style.display = 'none';
        if(btnHeader) btnHeader.innerHTML = svgBase;
        return;
    }
    
    const proj = coreState.projetos[coreState.idProjetoAtivo];
    const chamadaAtiva = proj ? (proj.chamada || {}) : {};
    const camerasMap = proj ? (proj.cameras || {}) : {};
    const telaHostEmail = proj ? (proj.tela || null) : null;
    const emailsNaChamada = Object.keys(chamadaAtiva);

    if(btnHeader) {
        if(emailsNaChamada.length > 0) {
            btnHeader.innerHTML = `${svgBase}<span class="pulse-verde" style="position: absolute; top: -2px; right: -2px; width: 10px; height: 10px; background: #2ea043; border-radius: 50%; border: 2px solid #161b22;"></span>`;
            btnHeader.title = `${emailsNaChamada.length} usuário(s) em call no projeto!`;
        } else {
            btnHeader.innerHTML = svgBase;
            btnHeader.title = "Chat Lateral e Chamada P2P";
        }
    }

    if (emailsNaChamada.length > 0) {
        if(container) {
            container.style.display = 'flex';
            container.innerHTML = '';
            emailsNaChamada.forEach(email => {
                const nome = formatarNomeUsuario(email);
                const avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(nome)}&background=21262d&color=c9d1d9&rounded=true`;

                const temCam = camerasMap[email] === true;
                const temTela = telaHostEmail === email;

                let badgesHtml = '';
                if (temCam && temTela) {
                    badgesHtml = `
                        <div style="position: absolute; bottom: -3px; right: -6px; display: flex; gap: 2px; background: #0d1117; border: 1px solid rgba(var(--brand-rgb, 245, 130, 32), 0.6); border-radius: 10px; padding: 2px 4px; box-shadow: 0 0 8px var(--brand-glow, rgba(245, 130, 32, 0.4)); z-index: 5;">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--brand-color, #F58220)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" title="Câmera Ativa"><path d="M23 7l-7 5 7 5V7z"></path><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#2ea043" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" title="Compartilhamento de Tela Ativo"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                        </div>`;
                } else if (temTela) {
                    badgesHtml = `
                        <div style="position: absolute; bottom: -3px; right: -4px; background: #0d1117; border: 1px solid rgba(46, 160, 67, 0.6); border-radius: 50%; padding: 3px; box-shadow: 0 0 8px rgba(46, 160, 67, 0.4); display: flex; align-items: center; justify-content: center; z-index: 5;" title="Compartilhando Tela">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#2ea043" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                        </div>`;
                } else if (temCam) {
                    badgesHtml = `
                        <div style="position: absolute; bottom: -3px; right: -4px; background: #0d1117; border: 1px solid rgba(var(--brand-rgb, 245, 130, 32), 0.6); border-radius: 50%; padding: 3px; box-shadow: 0 0 8px var(--brand-glow, rgba(245, 130, 32, 0.4)); display: flex; align-items: center; justify-content: center; z-index: 5;" title="Câmera Ligada">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--brand-color, #F58220)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7z"></path><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
                        </div>`;
                }

                container.innerHTML += `
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 4px; position: relative;" title="${nome}">
                        <div style="position: relative; display: inline-block;">
                            <img src="${avatar}" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid #2ea043; object-fit: cover; box-shadow: 0 0 5px rgba(46,160,67,0.5);">
                            ${badgesHtml}
                        </div>
                        <span style="font-size: 0.65rem; color: #c9d1d9; max-width: 50px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${nome}</span>
                    </div>`;
            });
        }
    } else { 
        if(container) container.style.display = 'none'; 
    }
}

let previewStream = null;
let previewAudioContext = null;
let previewAnalyser = null;
let previewAnimFrame = null;

async function obterStreamMicrofone(deviceId, noiseSupp, echoCancel, autoGain) {
    const audioObj = {};
    if (deviceId) {
        audioObj.deviceId = { ideal: deviceId };
    }
    if (typeof noiseSupp === 'boolean') audioObj.noiseSuppression = noiseSupp;
    if (typeof echoCancel === 'boolean') audioObj.echoCancellation = echoCancel;
    if (typeof autoGain === 'boolean') audioObj.autoGainControl = autoGain;

    const constraints = { audio: Object.keys(audioObj).length > 0 ? audioObj : true };

    try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        const track = stream.getAudioTracks()[0];
        if (track && track.applyConstraints) {
            track.applyConstraints({
                noiseSuppression: noiseSupp,
                echoCancellation: echoCancel,
                autoGainControl: autoGain
            }).catch(e => console.warn("Aviso ao aplicar restrições no Safari:", e));
        }
        return stream;
    } catch(err) {
        console.warn("Falha no getUserMedia avançado, tentando modo de compatibilidade Safari:", err);
        try {
            const fallbackConstraints = {
                audio: deviceId ? { deviceId: { ideal: deviceId } } : true
            };
            const stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
            const track = stream.getAudioTracks()[0];
            if (track && track.applyConstraints) {
                track.applyConstraints({
                    noiseSuppression: noiseSupp,
                    echoCancellation: echoCancel,
                    autoGainControl: autoGain
                }).catch(e => console.warn(e));
            }
            return stream;
        } catch(err2) {
            return await navigator.mediaDevices.getUserMedia({ audio: true });
        }
    }
}

export async function iniciarMedidorMicrofone(deviceId) {
    pararMedidorMicrofone();
    
    const bar = document.getElementById('mic-meter-bar');
    const valText = document.getElementById('mic-level-value');
    if (!bar || !valText) return;

    try {
        previewStream = await obterStreamMicrofone(deviceId, configAudio.noiseSupp, configAudio.echoCancel, configAudio.autoGain);
        
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        previewAudioContext = new AudioCtx();
        if (previewAudioContext.state === 'suspended') {
            await previewAudioContext.resume().catch(e => console.warn(e));
        }
        previewAnalyser = previewAudioContext.createAnalyser();
        previewAnalyser.fftSize = 256;
        previewAnalyser.smoothingTimeConstant = 0.5;

        const source = previewAudioContext.createMediaStreamSource(previewStream);
        source.connect(previewAnalyser);

        const dataArray = new Uint8Array(previewAnalyser.frequencyBinCount);

        const atualizar = () => {
            if (!previewAnalyser) return;
            previewAnalyser.getByteFrequencyData(dataArray);

            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
                sum += dataArray[i];
            }
            const average = sum / dataArray.length;
            const percent = Math.min(100, Math.round((average / 100) * 100));

            if (bar) bar.style.width = percent + '%';
            if (valText) valText.innerText = percent + '%';

            previewAnimFrame = requestAnimationFrame(atualizar);
        };

        atualizar();
    } catch(err) {
        if (bar) bar.style.width = '0%';
        if (valText) valText.innerText = '0%';
    }
}

export function pararMedidorMicrofone() {
    if (previewAnimFrame) {
        cancelAnimationFrame(previewAnimFrame);
        previewAnimFrame = null;
    }
    if (previewStream) {
        previewStream.getTracks().forEach(t => t.stop());
        previewStream = null;
    }
    if (previewAudioContext) {
        try { previewAudioContext.close(); } catch(e){}
        previewAudioContext = null;
    }
    previewAnalyser = null;

    const bar = document.getElementById('mic-meter-bar');
    const valText = document.getElementById('mic-level-value');
    if (bar) bar.style.width = '0%';
    if (valText) valText.innerText = '0%';
}

export function fecharModalDevices() {
    pararMedidorMicrofone();
    pararLivePreviewCamera();
    const modal = document.getElementById('modal-devices');
    if (modal) modal.style.display = 'none';
}

export async function abrirModalDevices() {
    try {
        await obterStreamMicrofone(null, true, true, true);
        const devices = await navigator.mediaDevices.enumerateDevices();
        const selInput = document.getElementById('select-mic');
        const selOutput = document.getElementById('select-speaker');
        const selCam = document.getElementById('select-camera');
        const selCamQual = document.getElementById('select-camera-quality');

        selInput.innerHTML = ''; selOutput.innerHTML = '';
        if (selCam) selCam.innerHTML = '';
        
        devices.forEach(d => {
            if(d.kind === 'audioinput') {
                const opt = document.createElement('option');
                opt.value = d.deviceId; opt.text = d.label || `Microfone ${selInput.length + 1}`;
                if(d.deviceId === selectedAudioInput) opt.selected = true;
                selInput.appendChild(opt);
            } else if(d.kind === 'audiooutput') {
                const opt = document.createElement('option');
                opt.value = d.deviceId; opt.text = d.label || `Alto-falante ${selOutput.length + 1}`;
                if(d.deviceId === selectedAudioOutput) opt.selected = true;
                selOutput.appendChild(opt);
            } else if(d.kind === 'videoinput') {
                if (selCam) {
                    const opt = document.createElement('option');
                    opt.value = d.deviceId; opt.text = d.label || `Câmera ${selCam.length + 1}`;
                    if(d.deviceId === selectedCamera) opt.selected = true;
                    selCam.appendChild(opt);
                }
            }
        });

        selInput.onchange = (e) => {
            iniciarMedidorMicrofone(e.target.value);
        };
        
        if (selCam) {
            selCam.onchange = (e) => {
                atualizarLivePreviewCamera(e.target.value, selCamQual ? selCamQual.value : cameraQuality);
            };
        }
        if (selCamQual) {
            selCamQual.value = cameraQuality;
            selCamQual.onchange = (e) => {
                atualizarLivePreviewCamera(selCam ? selCam.value : selectedCamera, e.target.value);
            };
        }
        
        const chkGain = document.getElementById('check-auto-gain');
        const wrapGain = document.getElementById('wrapper-voice-boost');
        const sldGain = document.getElementById('slider-voice-boost');
        const txtGain = document.getElementById('voice-boost-val');

        document.getElementById('check-noise-supp').checked = configAudio.noiseSupp;
        chkGain.checked = configAudio.autoGain;
        document.getElementById('check-screen-audio').checked = configAudio.screenAudio;
        document.getElementById('check-echo-cancel').checked = configAudio.echoCancel;
        const chkStats = document.getElementById('check-stats-nerds');
        if (chkStats) chkStats.checked = configAudio.statsNerds;
        
        const selQuality = document.getElementById('select-video-quality');
        if (selQuality) selQuality.value = configAudio.videoQuality;
        
        if (sldGain && txtGain && wrapGain) {
            sldGain.value = configAudio.voiceBoostGain;
            txtGain.innerText = configAudio.voiceBoostGain.toFixed(1) + 'x';
            wrapGain.style.display = configAudio.autoGain ? 'block' : 'none';

            chkGain.onchange = (e) => {
                wrapGain.style.display = e.target.checked ? 'block' : 'none';
            };
            sldGain.oninput = (e) => {
                txtGain.innerText = parseFloat(e.target.value).toFixed(1) + 'x';
            };
        }
        
        document.getElementById('modal-devices').style.display = 'flex';
        
        if (selInput.value) {
            iniciarMedidorMicrofone(selInput.value);
        }
        
        atualizarLivePreviewCamera(selCam && selCam.value ? selCam.value : selectedCamera, selCamQual ? selCamQual.value : cameraQuality);
    } catch(e) {
        mostrarToast("Permita o uso do microfone e câmera primeiro.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
    }
}

export async function salvarDevices() {
    pararMedidorMicrofone();
    pararLivePreviewCamera();
    
    selectedAudioInput = document.getElementById('select-mic').value;
    selectedAudioOutput = document.getElementById('select-speaker').value;

    const selCam = document.getElementById('select-camera');
    if (selCam && selCam.value) {
        selectedCamera = selCam.value;
        localStorage.setItem('unity_selected_camera', selectedCamera);
    }
    const selCamQual = document.getElementById('select-camera-quality');
    if (selCamQual && selCamQual.value) {
        cameraQuality = selCamQual.value;
        localStorage.setItem('unity_camera_quality', cameraQuality);
    }
    
    configAudio.noiseSupp = document.getElementById('check-noise-supp').checked;
    configAudio.autoGain = document.getElementById('check-auto-gain').checked;
    configAudio.screenAudio = document.getElementById('check-screen-audio').checked;
    configAudio.echoCancel = document.getElementById('check-echo-cancel').checked;
    const chkStats = document.getElementById('check-stats-nerds');
    if (chkStats) {
        configAudio.statsNerds = chkStats.checked;
        localStorage.setItem('unity_stats_nerds', configAudio.statsNerds);
    }
    
    const selQuality = document.getElementById('select-video-quality');
    if (selQuality) {
        configAudio.videoQuality = selQuality.value;
        localStorage.setItem('unity_video_quality', configAudio.videoQuality);
    }

    const sldGain = document.getElementById('slider-voice-boost');
    if (sldGain) {
        configAudio.voiceBoostGain = parseFloat(sldGain.value) || 1.5;
        localStorage.setItem('unity_voice_boost_gain', configAudio.voiceBoostGain);
    }
    
    localStorage.setItem('unity_noise_supp', configAudio.noiseSupp);
    localStorage.setItem('unity_auto_gain', configAudio.autoGain);
    localStorage.setItem('unity_screen_audio', configAudio.screenAudio);
    localStorage.setItem('unity_echo_cancel', configAudio.echoCancel); 
    
    const audios = document.querySelectorAll('audio');
    audios.forEach(async a => {
        if(a.setSinkId && selectedAudioOutput) {
            try { await a.setSinkId(selectedAudioOutput); } catch(e){}
        }
    });
    
    if(streamLocalAudio) {
        const wasEnabled = document.getElementById('btn-call-mic').classList.contains('active');
        streamLocalAudio.getTracks().forEach(t => t.stop());
        try {
            streamLocalAudio = await obterStreamMicrofone(selectedAudioInput, configAudio.noiseSupp, configAudio.echoCancel, configAudio.autoGain);
            streamLocalAudio.getAudioTracks()[0].enabled = wasEnabled;
            atualizarMixerAudio(); 
        } catch(e){}
    } else {
        atualizarMixerAudio();
    }

    if (streamLocalCam) {
        streamLocalCam.getTracks().forEach(t => t.stop());
        streamLocalCam = null;
        toggleCamera();
    }
    
    document.getElementById('modal-devices').style.display = 'none';
    mostrarToast("Dispositivos e Filtros atualizados", "rgba(46, 204, 113, 0.9)", SVG_SETTINGS);
}

function inicializarMixer() {
    if (!audioMixerContext) {
        audioMixerContext = new (window.AudioContext || window.webkitAudioContext)();
        audioMixerDest = audioMixerContext.createMediaStreamDestination();
    }
    if (audioMixerContext && audioMixerContext.state === 'suspended') {
        audioMixerContext.resume().catch(e => console.warn(e));
    }
}

function atualizarMixerAudio() {
    inicializarMixer();
    
    if (micNode) { try { micNode.disconnect(); } catch(e){} micNode = null; }
    if (gainNode) { try { gainNode.disconnect(); } catch(e){} gainNode = null; }

    if (streamLocalAudio && streamLocalAudio.getAudioTracks().length > 0) {
        const audioTrack = streamLocalAudio.getAudioTracks()[0];
        const isEnabled = audioTrack ? audioTrack.enabled : false;

        micNode = audioMixerContext.createMediaStreamSource(streamLocalAudio);
        gainNode = audioMixerContext.createGain();
        gainNode.gain.value = isEnabled ? (configAudio.autoGain ? configAudio.voiceBoostGain : 1.0) : 0;
        micNode.connect(gainNode);
        gainNode.connect(audioMixerDest);
    }

    if (sysNode) { try { sysNode.disconnect(); } catch(e){} sysNode = null; }
    if (streamLocalVideo && streamLocalVideo.getAudioTracks().length > 0 && configAudio.screenAudio) {
        sysNode = audioMixerContext.createMediaStreamSource(streamLocalVideo);
        sysNode.connect(audioMixerDest);
    }
}

function obterTransmissaoFinal() {
    inicializarMixer();
    let combined = new MediaStream();
    
    // Trilha do microfone (voz)
    const mixedAudioTracks = audioMixerDest.stream.getAudioTracks();
    if (mixedAudioTracks.length > 0) combined.addTrack(mixedAudioTracks[0]);
    
    // Trilha nativa de vídeo e áudio do sistema (caso a tela esteja compartilhada)
    if (streamLocalVideo) {
        const sysAudioTracks = streamLocalVideo.getAudioTracks();
        sysAudioTracks.forEach(t => {
            if (t.readyState === 'live') combined.addTrack(t);
        });

        const videoTracks = streamLocalVideo.getVideoTracks();
        if (videoTracks.length > 0 && videoTracks[0].readyState === 'live') {
            combined.addTrack(videoTracks[0]);
        } else if (videoTracks.length > 0 && videoTracks[0].readyState === 'ended') {
            streamLocalVideo = null;
        }
    }

    // Trilha de vídeo da Câmera (caso a webcam esteja ligada)
    if (streamLocalCam) {
        const camVideoTracks = streamLocalCam.getVideoTracks();
        if (camVideoTracks.length > 0 && camVideoTracks[0].readyState === 'live') {
            combined.addTrack(camVideoTracks[0]);
        } else if (camVideoTracks.length > 0 && camVideoTracks[0].readyState === 'ended') {
            streamLocalCam = null;
        }
    }
    
    return combined;
}

export function atualizarBotoesChamada() {
    if (coreState.idProjetoAtivo === null || !coreState.projetos[coreState.idProjetoAtivo]) return;
    const proj = coreState.projetos[coreState.idProjetoAtivo];
    const telaAtual = proj.tela;
    const btnScreen = document.getElementById('btn-call-screen');
    const btnCam = document.getElementById('btn-call-cam');
    
    const estaNaChamada = streamLocalAudio !== null && peerConfigurado;

    if (btnScreen) {
        btnScreen.disabled = !estaNaChamada;
        btnScreen.style.opacity = estaNaChamada ? '1' : '0.4';
    }

    if (btnCam) {
        btnCam.disabled = !estaNaChamada;
        btnCam.style.opacity = estaNaChamada ? '1' : '0.4';
        if (streamLocalCam) {
            btnCam.classList.add('active-cam');
            btnCam.title = "Desligar Câmera";
        } else {
            btnCam.classList.remove('active-cam');
            btnCam.title = "Ligar Câmera";
        }
    }

    // Se não estiver na chamada, encerra a câmera se estiver aberta
    if (!estaNaChamada && streamLocalCam) {
        streamLocalCam.getTracks().forEach(t => t.stop());
        streamLocalCam = null;
        if (btnCam) btnCam.classList.remove('active-cam');
    }

    // Se outro usuário assumiu o compartilhamento de tela, parar a transmissão local graciosamente
    if (telaAtual && telaAtual !== coreState.usuarioAtual.email && streamLocalVideo) {
        streamLocalVideo.getTracks().forEach(t => t.stop());
        streamLocalVideo = null;
        if (btnScreen) btnScreen.classList.remove('active');
        limparMediaRemota(meuPeer.id, true);
        atualizarMixerAudio();
    }

    if (telaAtual) {
        if (telaAtual === coreState.usuarioAtual.email) {
            if (btnScreen) {
                btnScreen.title = "Parar Compartilhamento de Tela";
                btnScreen.classList.add('active');
            }
        } else if (btnScreen) {
            btnScreen.title = `Transmitindo por ${formatarNomeUsuario(telaAtual)} (Clique para assumir o palco)`;
            btnScreen.classList.remove('active');
        }
    } else if (btnScreen) {
        btnScreen.title = "Compartilhar Tela";
        btnScreen.classList.remove('active');
    }
}

export async function toggleCamera() {
    if (!streamLocalAudio || !peerConfigurado || !meuPeer) {
        mostrarToast("Entre na chamada de voz para ativar sua câmera", "rgba(245, 130, 32, 0.9)", SVG_WARN);
        return;
    }

    const btnCam = document.getElementById('btn-call-cam');
    const userEmail = coreState.usuarioAtual ? coreState.usuarioAtual.email : null;
    
    try {
        if (!streamLocalCam) {
            const constraints = obterConstraintsCamera(selectedCamera, cameraQuality);
            streamLocalCam = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });

            if (btnCam) {
                btnCam.classList.add('active-cam');
                btnCam.title = "Desligar Câmera";
            }

            streamLocalCam.getVideoTracks()[0].onended = () => {
                if (streamLocalCam) toggleCamera();
            };

            if (coreState.idProjetoAtivo !== null && userEmail) {
                modificarProjeto(coreState.idProjetoAtivo, (p) => {
                    p.cameras = p.cameras || {};
                    p.cameras[userEmail] = true;
                    return { cameras: p.cameras };
                });
            }

            atualizarStreamsP2P();
            mostrarToast("Câmera ligada!", "rgba(46, 204, 113, 0.9)", SVG_CHECK);
        } else {
            streamLocalCam.getTracks().forEach(t => t.stop());
            streamLocalCam = null;

            if (btnCam) {
                btnCam.classList.remove('active-cam');
                btnCam.title = "Ligar Câmera";
            }

            if (coreState.idProjetoAtivo !== null && userEmail) {
                modificarProjeto(coreState.idProjetoAtivo, (p) => {
                    if (p.cameras && p.cameras[userEmail]) {
                        delete p.cameras[userEmail];
                        return { cameras: p.cameras };
                    }
                    return null;
                });
            }

            limparMediaRemota(meuPeer.id, true);
            atualizarStreamsP2P();
            mostrarToast("Câmera desligada", "rgba(245, 130, 32, 0.9)", SVG_WARN);
        }
    } catch(e) {
        mostrarToast("Erro ao acessar a câmera: " + (e.message || e), "rgba(218, 54, 51, 0.9)", SVG_WARN);
    }
}

export async function compartilharTela() {
    if (!peerConfigurado || !meuPeer) return;
    
    // TRAVA DE COMPARTILHAMENTO ÚNICO: Se outro usuário já está apresentando, proibir
    if (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) {
        const proj = coreState.projetos[coreState.idProjetoAtivo];
        if (proj.tela && proj.tela !== coreState.usuarioAtual.email && !streamLocalVideo) {
            mostrarToast(`A transmissão de tela já está sendo realizada por ${formatarNomeUsuario(proj.tela)}.`, "rgba(245, 130, 32, 0.9)", SVG_WARN);
            return;
        }
    }

    try {
        if (!streamLocalVideo) {
            const is720p = configAudio.videoQuality === '720p';
            const videoConstraints = is720p ? 
                { width: { ideal: 1280, max: 1280 }, height: { ideal: 720, max: 720 }, frameRate: { max: 30 } } :
                { width: { ideal: 1920, max: 1920 }, height: { ideal: 1080, max: 1080 }, frameRate: { max: 60 } };

            streamLocalVideo = await navigator.mediaDevices.getDisplayMedia({ 
                video: videoConstraints,
                audio: configAudio.screenAudio
            });
            
            document.getElementById('btn-call-screen').classList.add('active');
            
            modificarProjeto(coreState.idProjetoAtivo, (projLocal) => {
                projLocal.tela = coreState.usuarioAtual.email;
                return { tela: projLocal.tela };
            });

            streamLocalVideo.getVideoTracks()[0].onended = () => {
                if (streamLocalVideo) compartilharTela();
            };

            atualizarMixerAudio();
            atualizarStreamsP2P();
        } else {
            streamLocalVideo.getTracks().forEach(t => t.stop());
            streamLocalVideo = null;
            document.getElementById('btn-call-screen').classList.remove('active');
            
            modificarProjeto(coreState.idProjetoAtivo, (projLocal) => {
                if (projLocal.tela === coreState.usuarioAtual.email) {
                    projLocal.tela = null;
                    return { tela: projLocal.tela };
                }
                return null;
            });

            limparMediaRemota(meuPeer.id, true);
            atualizarMixerAudio();
            atualizarStreamsP2P();
        }
    } catch(e) {
        if (e.name === 'NotAllowedError' || e.name === 'AbortError') {
            mostrarToast("Compartilhamento de tela cancelado.", "rgba(245, 130, 32, 0.9)", SVG_WARN);
        } else {
            console.warn("Erro no compartilhamento de tela:", e);
        }
    }
}

function atualizarStreamsP2P() {
    const streamFinal = obterTransmissaoFinal();
    
    if (streamLocalVideo || streamLocalCam) {
        gerenciarMediaRemota(streamFinal, meuPeer ? meuPeer.id : 'local', true);
    } else if (meuPeer) {
        limparMediaRemota(meuPeer.id, true);
    }

    if (!peerConfigurado || !meuPeer || coreState.idProjetoAtivo === null) return;
    const proj = coreState.projetos[coreState.idProjetoAtivo];
    const chamadaAtiva = proj ? (proj.chamada || {}) : {};

    Object.entries(chamadaAtiva).forEach(([email, peerIdRemoto]) => {
        if (email !== coreState.usuarioAtual.email && peerIdRemoto) {
            const oldCall = chamadasAtivas[peerIdRemoto];
            const pc = oldCall ? oldCall.peerConnection : null;

            // RENEGOCIAÇÃO DINÂMICA DE TRILHAS (replaceTrack / addTrack / Call Refresh)
            if (oldCall && pc && (pc.connectionState === 'connected' || pc.iceConnectionState === 'connected')) {
                try {
                    const senders = pc.getSenders();
                    const newAudioTrack = streamFinal.getAudioTracks()[0] || null;
                    const newVideoTracks = streamFinal.getVideoTracks();

                    const audioSender = senders.find(s => s.track && s.track.kind === 'audio');
                    if (audioSender && newAudioTrack && audioSender.track !== newAudioTrack) {
                        audioSender.replaceTrack(newAudioTrack).catch(() => {});
                    }

                    const existingVideoSenders = senders.filter(s => s.kind === 'video' || (s.track && s.track.kind === 'video'));

                    // Se a quantidade de trilhas de vídeo bate com os senders existentes, substitui inline
                    if (existingVideoSenders.length === newVideoTracks.length) {
                        newVideoTracks.forEach((vTrack, idx) => {
                            if (existingVideoSenders[idx] && existingVideoSenders[idx].track !== vTrack) {
                                existingVideoSenders[idx].replaceTrack(vTrack).catch(() => {});
                            }
                        });
                        return; // Atualizado com sucesso sem reconectar!
                    }
                } catch(e) {
                    console.warn("[WebRTC Track Replace Fallback]", e);
                }
            }

            if (oldCall) {
                try { oldCall.close(); } catch(e){}
                delete chamadasAtivas[peerIdRemoto];
            }

            console.log(`[WebRTC] Disparando chamada P2P para ${peerIdRemoto}...`);
            const call = meuPeer.call(peerIdRemoto, streamFinal);
            if (call) {
                chamadasAtivas[peerIdRemoto] = call;
                call.on('stream', (streamRemoto) => gerenciarMediaRemota(streamRemoto, peerIdRemoto));
                call.on('close', () => {
                    if (chamadasAtivas[peerIdRemoto] === call) {
                        delete chamadasAtivas[peerIdRemoto];
                        const p = (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) ? coreState.projetos[coreState.idProjetoAtivo] : null;
                        const aindaEstaNaCall = p && p.chamada && Object.values(p.chamada).includes(peerIdRemoto);
                        limparMediaRemota(peerIdRemoto, aindaEstaNaCall);
                    }
                });
            }
        }
    });
}

export function preInicializarPeer() {
    if (meuPeer || !coreState.usuarioAtual) return;

    const peerConfig = {
        config: {
            iceServers: [
                // NÍVEL A: STUN Público Gratuito (Para conexões diretas em mesma rede LAN ou NAT flexível)
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' },

                // NÍVEL B: TURN UDP Metered.ca (Para redes com NAT Simétrico)
                {
                    urls: 'turn:global.metered.ca:80?transport=udp',
                    username: '0834c9c1b3f6c8d76e28c74a',
                    credential: 'meteredPassword123'
                },
                {
                    urls: 'turn:global.metered.ca:3478?transport=udp',
                    username: '0834c9c1b3f6c8d76e28c74a',
                    credential: 'meteredPassword123'
                },

                // NÍVEL C: TURN TCP/TLS 443 Fallback (Para redes universitárias com bloqueio estrito de UDP)
                {
                    urls: 'turn:global.metered.ca:443?transport=tcp',
                    username: '0834c9c1b3f6c8d76e28c74a',
                    credential: 'meteredPassword123'
                },
                {
                    urls: 'turns:global.metered.ca:443?transport=tcp',
                    username: '0834c9c1b3f6c8d76e28c74a',
                    credential: 'meteredPassword123'
                }
            ],
            iceTransportPolicy: 'all',
            bundlePolicy: 'max-bundle',
            rtcpMuxPolicy: 'require'
        }
    };

    meuPeer = new Peer(peerConfig);
    
    meuPeer.on('open', (id) => {
        peerConfigurado = true;
        document.getElementById('btn-call-mic').disabled = false;
        atualizarBotoesChamada();
    });

    meuPeer.on('call', (call) => {
        if (chamadasAtivas[call.peer] && chamadasAtivas[call.peer] !== call) {
            try { chamadasAtivas[call.peer].close(); } catch(e){}
        }
        chamadasAtivas[call.peer] = call;
        call.answer(obterTransmissaoFinal()); 
        call.on('stream', (streamRemoto) => { gerenciarMediaRemota(streamRemoto, call.peer); });
        call.on('close', () => {
            if (chamadasAtivas[call.peer] === call) {
                delete chamadasAtivas[call.peer];
                const p = (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) ? coreState.projetos[coreState.idProjetoAtivo] : null;
                const aindaEstaNaCall = p && p.chamada && Object.values(p.chamada).includes(call.peer);
                limparMediaRemota(call.peer, aindaEstaNaCall);
            }
        });
    });
}

function inicializarPeer() {
    if (!meuPeer) {
        preInicializarPeer();
    }
    
    if (meuPeer && meuPeer.id) {
        peerConfigurado = true;
        document.getElementById('btn-call-mic').disabled = false;
        document.getElementById('btn-call-join').classList.add('danger');
        document.getElementById('btn-call-join').innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path><line x1="23" y1="1" x2="1" y2="23"></line></svg>`;
        
        atualizarBotoesChamada();

        if (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) {
            modificarProjeto(coreState.idProjetoAtivo, (proj) => {
                proj.chamada = proj.chamada || {};
                proj.chamada[coreState.usuarioAtual.email] = meuPeer.id;
                return { chamada: proj.chamada };
            });
        }
        verificarNovosPeers();
    }
}

export async function toggleChamada() {
    if (!coreState.usuarioAtual) return;
    if (peerConfigurado && document.getElementById('btn-call-join').classList.contains('danger')) {
        tocarSomChamada('leave');
        sairDaChamada(false);
    } else {
        // LIMITE MÁXIMO DE 10 PARTICIPANTES
        if (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) {
            const proj = coreState.projetos[coreState.idProjetoAtivo];
            const chamadaAtiva = proj.chamada || {};
            const emailsNaChamada = Object.keys(chamadaAtiva);
            if (emailsNaChamada.length >= 10 && !emailsNaChamada.includes(coreState.usuarioAtual.email)) {
                mostrarToast("A sala atingiu o limite máximo de 10 participantes simultâneos.", "rgba(218, 54, 51, 0.9)", SVG_WARN);
                return;
            }
        }

        // UI Otimista em 0ms
        tocarSomChamada('join');
        document.getElementById('btn-call-join').classList.add('danger');
        document.getElementById('btn-call-join').innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path><line x1="23" y1="1" x2="1" y2="23"></line></svg>`;
        mostrarToast("Você entrou na chamada de voz", "rgba(46, 204, 113, 0.9)", SVG_CHECK);

        try {
            streamLocalAudio = await obterStreamMicrofone(selectedAudioInput, configAudio.noiseSupp, configAudio.echoCancel, configAudio.autoGain);
            atualizarMixerAudio();
            document.getElementById('btn-call-mic').classList.add('active');
            inicializarPeer();
        } catch(e) { 
            mostrarToast("Permissão de microfone negada.", 'rgba(218, 54, 51, 0.9)', SVG_WARN);
            document.getElementById('btn-call-join').classList.remove('danger');
            document.getElementById('btn-call-join').innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`;
        }
    }
}

export function sairDaChamada(force = false) {
    if (micNode) { micNode.disconnect(); micNode = null; }
    if (sysNode) { sysNode.disconnect(); sysNode = null; }
    
    if (streamLocalAudio) { streamLocalAudio.getTracks().forEach(t => t.stop()); streamLocalAudio = null; }
    if (streamLocalVideo) { streamLocalVideo.getTracks().forEach(t => t.stop()); streamLocalVideo = null; }
    if (streamLocalCam) { streamLocalCam.getTracks().forEach(t => t.stop()); streamLocalCam = null; }
    
    Object.values(chamadasAtivas).forEach(call => call.close());
    chamadasAtivas = {};
    
    if(meuPeer) meuPeer.destroy();
    meuPeer = null; peerConfigurado = false;
    document.getElementById('stage-container').style.display = 'none';
    document.getElementById('stage-container').innerHTML = '';
    
    const btnMic = document.getElementById('btn-call-mic');
    const btnCam = document.getElementById('btn-call-cam');
    const btnScreen = document.getElementById('btn-call-screen');

    if (btnMic) { btnMic.disabled = true; btnMic.classList.remove('active'); }
    if (btnCam) { btnCam.disabled = true; btnCam.classList.remove('active-cam'); }
    if (btnScreen) { btnScreen.disabled = true; btnScreen.classList.remove('active'); }

    document.getElementById('btn-call-join').classList.remove('danger');
    document.getElementById('btn-call-join').innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`;

    if (!force && coreState.idProjetoAtivo !== null) {
        modificarProjeto(coreState.idProjetoAtivo, (proj) => {
            let updates = {};
            if (proj.tela === coreState.usuarioAtual.email) {
                proj.tela = null;
                updates.tela = null;
            }
            if (proj.cameras && proj.cameras[coreState.usuarioAtual.email]) {
                delete proj.cameras[coreState.usuarioAtual.email];
                updates.cameras = proj.cameras;
            }
            if (proj.chamada && proj.chamada[coreState.usuarioAtual.email]) {
                delete proj.chamada[coreState.usuarioAtual.email];
                updates.chamada = proj.chamada;
            }
            return Object.keys(updates).length > 0 ? updates : null;
        });
        atualizarBotoesChamada();
    }
}

export function toggleAudio() {
    if (!streamLocalAudio) return;
    const audioTrack = streamLocalAudio.getAudioTracks()[0];
    if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        const isEnabled = audioTrack.enabled;
        if (gainNode) {
            gainNode.gain.value = isEnabled ? (configAudio.autoGain ? configAudio.voiceBoostGain : 1.0) : 0;
        }
        const btn = document.getElementById('btn-call-mic');
        if (isEnabled) {
            btn.classList.add('active'); btn.classList.remove('danger');
            btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>`;
        } else {
            btn.classList.remove('active'); btn.classList.add('danger');
            btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"></line><path d="M9 9v3a3 3 0 0 0 5.12 1.67M15 9.34V4a3 3 0 0 0-5.94-.6"></path><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>`;
        }
    }
}

export function verificarNovosPeers() {
    if (!peerConfigurado || !meuPeer || coreState.idProjetoAtivo === null) return;
    const proj = coreState.projetos[coreState.idProjetoAtivo];
    if (!proj) return;

    const chamadaAtiva = proj.chamada || {};
    const telaHostEmail = proj.tela || null;
    const camerasMap = proj.cameras || {};
    const meuEmail = coreState.usuarioAtual ? coreState.usuarioAtual.email : null;

    const euTenhoCamera = meuEmail && camerasMap[meuEmail] === true;
    const euTenhoTela = meuEmail && telaHostEmail === meuEmail;
    const euSouTransmissor = euTenhoCamera || euTenhoTela;

    // 1. HIGIENIZADOR SANITIZADOR DO STAGE:
    // Remove imediatamente do Stage qualquer card de vídeo de peer que saiu da chamada ou desligou a câmera no Firestore!
    const stage = document.getElementById('stage-container');
    if (stage) {
        const videoElements = Array.from(stage.querySelectorAll('.video-wrapper'));
        videoElements.forEach((videoEl) => {
            const id = videoEl.id; // formato: "video-PEER_ID"
            if (id && id.startsWith('video-')) {
                const peerIdInStage = id.replace(/^video-(screen-|cam-)?/, '');
                
                // Proteção do Vídeo Local: Nunca limpa o vídeo local por conta de eventos remotos
                const ehVideoLocal = (meuPeer && peerIdInStage === meuPeer.id) || videoEl.classList.contains('minha-cam');
                if (ehVideoLocal) {
                    if (!streamLocalVideo && !streamLocalCam) {
                        limparMediaRemota(meuPeer ? meuPeer.id : 'local', true);
                    }
                    return;
                }

                // Para vídeos remotos
                const peerIdsEmChamada = Object.values(chamadaAtiva);
                const aindaNaChamada = peerIdsEmChamada.includes(peerIdInStage);
                const emailDoPeer = Object.keys(chamadaAtiva).find(e => chamadaAtiva[e] === peerIdInStage);
                const temMidiaAtiva = emailDoPeer && (camerasMap[emailDoPeer] === true || telaHostEmail === emailDoPeer);

                if (!aindaNaChamada || !temMidiaAtiva) {
                    console.log(`[Stage Sanitizer] Limpando vídeo desativado ou desatualizado do peer ${peerIdInStage}`);
                    limparMediaRemota(peerIdInStage, aindaNaChamada);
                }
            }
        });
    }

    // 2. CONEXÃO BIDIRECIONAL E TRANSMISSÃO INSTANTÂNEA:
    Object.entries(chamadaAtiva).forEach(([emailRemoto, peerIdRemoto]) => {
        if (emailRemoto !== meuEmail && peerIdRemoto) {
            const callExistente = chamadasAtivas[peerIdRemoto];

            // Apenas o participante com menor Peer ID dispara a chamada inicial (prevenindo colisões no WebRTC)
            const devoDispararOferta = meuPeer.id < peerIdRemoto;

            if (!callExistente && devoDispararOferta) {
                console.log(`[WebRTC Broadcaster Sync] Disparando oferta P2P com mídia para ${peerIdRemoto}...`);
                const call = meuPeer.call(peerIdRemoto, obterTransmissaoFinal());
                if (call) {
                    chamadasAtivas[peerIdRemoto] = call;
                    call.on('stream', (streamRemoto) => gerenciarMediaRemota(streamRemoto, peerIdRemoto));
                    call.on('close', () => {
                        if (chamadasAtivas[peerIdRemoto] === call) {
                            delete chamadasAtivas[peerIdRemoto];
                            const p = (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) ? coreState.projetos[coreState.idProjetoAtivo] : null;
                            const aindaEstaNaCall = p && p.chamada && Object.values(p.chamada).includes(peerIdRemoto);
                            limparMediaRemota(peerIdRemoto, aindaEstaNaCall);
                        }
                    });
                }
            }
        }
    });

    // 3. WATCHDOG REATIVO DE RE-SINCRONIZAÇÃO PARA RECEPTORES E NOVOS ENTRANTES:
    Object.entries(chamadaAtiva).forEach(([emailRemoto, peerIdRemoto]) => {
        if (emailRemoto !== meuEmail && peerIdRemoto) {
            const temTelaHost = telaHostEmail && emailRemoto === telaHostEmail;
            const temCamHost = camerasMap[emailRemoto] === true;
            const precisaTela = temTelaHost && !document.getElementById(`video-screen-${peerIdRemoto}`);
            const precisaCam = temCamHost && !document.getElementById(`video-cam-${peerIdRemoto}`);

            if (precisaTela || precisaCam) {
                const timerKey = `_syncTimer_${peerIdRemoto}`;
                if (!window[timerKey]) {
                    window[timerKey] = setTimeout(() => {
                        window[timerKey] = null;
                        const stillNeedsTela = temTelaHost && !document.getElementById(`video-screen-${peerIdRemoto}`);
                        const stillNeedsCam = temCamHost && !document.getElementById(`video-cam-${peerIdRemoto}`);
                        if ((stillNeedsTela || stillNeedsCam) && meuPeer) {
                            console.log(`[Watchdog Reativo] Solicitando transmissão de vídeo atualizada para ${peerIdRemoto}...`);
                            if (chamadasAtivas[peerIdRemoto]) {
                                try { chamadasAtivas[peerIdRemoto].close(); } catch(e){}
                                delete chamadasAtivas[peerIdRemoto];
                            }
                            const newCall = meuPeer.call(peerIdRemoto, obterTransmissaoFinal());
                            if (newCall) {
                                chamadasAtivas[peerIdRemoto] = newCall;
                                newCall.on('stream', (sRem) => gerenciarMediaRemota(sRem, peerIdRemoto));
                            }
                        }
                    }, 1000);
                }
            }
        }
    });
}

let fpsAnimFrames = {};

function iniciarMedidorFps(peerId, videoEl, badgeEl) {
    if (fpsAnimFrames[peerId]) cancelAnimationFrame(fpsAnimFrames[peerId]);
    
    let lastTime = performance.now();
    let frameCount = 0;
    
    function tick() {
        const now = performance.now();
        frameCount++;
        
        if (now - lastTime >= 1000) {
            const fps = Math.round((frameCount * 1000) / (now - lastTime));
            const height = videoEl.videoHeight || 0;
            const qualityLabel = height >= 1000 ? 'FHD' : 'HD';
            
            badgeEl.innerText = `${qualityLabel} | ${fps} FPS`;
            
            frameCount = 0;
            lastTime = now;
        }
        
        if (document.body.contains(videoEl)) {
            fpsAnimFrames[peerId] = requestAnimationFrame(tick);
        }
    }
    
    fpsAnimFrames[peerId] = requestAnimationFrame(tick);
}

function iniciarWatchdogReconexaoAdaptativa(peerId, videoEl, stream, badgeFps) {
    if (!videoEl || !stream) return;

    let nivel = 0;
    const removerShimmer = () => {
        const wrapper = document.getElementById(peerId);
        const loader = wrapper ? wrapper.querySelector('.stage-shimmer-loader') : null;
        if (loader) loader.remove();
    };

    const verificarImagemEValidez = () => {
        const temLarguraValida = videoEl.videoWidth > 0 && videoEl.videoHeight > 0;
        const estaTocando = !videoEl.paused && videoEl.currentTime > 0;
        return temLarguraValida && estaTocando;
    };

    const executarPassoAdaptativo = () => {
        if (verificarImagemEValidez()) {
            removerShimmer();
            if (badgeFps) iniciarMedidorFps(peerId, videoEl, badgeFps);
            return;
        }

        nivel++;
        console.log(`[WebRTC Engine] Tentativa Adaptativa Nível ${nivel} para ${peerId}...`);

        if (nivel === 1) {
            try {
                stream.getVideoTracks().forEach(t => { t.enabled = true; });
                videoEl.srcObject = stream;
                videoEl.play().then(() => {
                    if (verificarImagemEValidez()) removerShimmer();
                }).catch(() => {});
            } catch(e){}
            setTimeout(executarPassoAdaptativo, 600);

        } else if (nivel === 2) {
            try {
                const call = chamadasAtivas[peerId];
                if (call && call.peerConnection) {
                    const senders = call.peerConnection.getSenders();
                    const vSender = senders.find(s => s.track && s.track.kind === 'video');
                    if (vSender) {
                        const trackAtual = vSender.track;
                        vSender.replaceTrack(null).then(() => {
                            vSender.replaceTrack(trackAtual).catch(() => {});
                        }).catch(() => {});
                    }
                }
            } catch(e){}
            videoEl.play().catch(() => {});
            setTimeout(executarPassoAdaptativo, 1000);

        } else if (nivel === 3) {
            try {
                if (chamadasAtivas[peerId]) {
                    try { chamadasAtivas[peerId].close(); } catch(e){}
                    delete chamadasAtivas[peerId];
                }
                if (meuPeer) {
                    const newCall = meuPeer.call(peerId, obterTransmissaoFinal());
                    if (newCall) {
                        chamadasAtivas[peerId] = newCall;
                        newCall.on('stream', (sRem) => gerenciarMediaRemota(sRem, peerId));
                    }
                }
            } catch(e){}
            setTimeout(executarPassoAdaptativo, 1200);

        } else {
            removerShimmer();
            if (videoEl.paused) videoEl.play().catch(() => {});
        }
    };

    videoEl.onloadedmetadata = () => {
        videoEl.play().catch(() => {});
        if (badgeFps) iniciarMedidorFps(peerId, videoEl, badgeFps);
        removerShimmer();
    };
    videoEl.onplaying = removerShimmer;
    videoEl.oncanplay = removerShimmer;
    videoEl.onresize = removerShimmer;

    if (verificarImagemEValidez()) {
        removerShimmer();
        if (badgeFps) iniciarMedidorFps(peerId, videoEl, badgeFps);
    } else {
        setTimeout(executarPassoAdaptativo, 400);
    }
}

async function aplicarPerfilQualidadeDinamica() {
    if (coreState.idProjetoAtivo === null || !coreState.projetos[coreState.idProjetoAtivo]) return;
    const proj = coreState.projetos[coreState.idProjetoAtivo];
    const chamadaAtiva = proj.chamada || {};
    const peerCount = Object.keys(chamadaAtiva).length;
    const temTelaAtiva = proj.tela !== null && proj.tela !== undefined;

    let targetWidth = 1280;
    let targetHeight = 720;
    let targetFps = 30;
    let maxBitrateKbps = 1500;

    if (peerCount <= 2) {
        // Modo 1-on-1 (2 Participantes): 1080p @ 60fps
        targetWidth = 1920;
        targetHeight = 1080;
        targetFps = 60;
        maxBitrateKbps = 3000;
    } else if (peerCount <= 4) {
        // Modo Pequeno Grupo (3-4 Participantes):
        targetWidth = 1920;
        targetHeight = 1080;
        targetFps = temTelaAtiva ? 30 : 60;
        maxBitrateKbps = 2000;
    } else {
        // Modo Grande Grupo (5-10 Participantes): 360p @ 30fps (~300kbps)
        targetWidth = 640;
        targetHeight = 360;
        targetFps = 30;
        maxBitrateKbps = 300;
    }

    if (streamLocalCam) {
        const camTrack = streamLocalCam.getVideoTracks()[0];
        if (camTrack && camTrack.applyConstraints) {
            camTrack.applyConstraints({
                width: { ideal: targetWidth },
                height: { ideal: targetHeight },
                frameRate: { ideal: targetFps, max: targetFps }
            }).catch(() => {});
        }
    }

    Object.values(chamadasAtivas).forEach(call => {
        if (call && call.peerConnection) {
            try {
                const senders = call.peerConnection.getSenders();
                senders.forEach(sender => {
                    if (sender.track && sender.track.kind === 'video') {
                        const params = sender.getParameters();
                        if (!params.encodings || params.encodings.length === 0) {
                            params.encodings = [{}];
                        }
                        params.encodings[0].maxBitrate = maxBitrateKbps * 1000;
                        sender.setParameters(params).catch(() => {});
                    }
                });
            } catch(e){}
        }
    });
}

export function atualizarOrganizacaoStage() {
    const stage = document.getElementById('stage-container');
    if (!stage) return;

    const todosVideos = Array.from(stage.querySelectorAll('.video-wrapper'));
    if (todosVideos.length === 0) {
        stage.classList.remove('grid-mode', 'spotlight-mode');
        stage.style.display = 'none';
        return;
    }

    stage.style.display = 'flex';
    stage.style.height = 'auto';

    // Destaque Automático de Apresentação: Tela assume o Destaque Principal automaticamente
    let videoSpotlight = todosVideos.find(v => v.classList.contains('spotlight-active'));
    if (!videoSpotlight) {
        videoSpotlight = todosVideos.find(v => v.classList.contains('is-screen-share'));
        if (videoSpotlight) {
            videoSpotlight.classList.add('spotlight-active');
        }
    }

    let stripContainer = stage.querySelector('.spotlight-strip');
    
    if (videoSpotlight) {
        stage.classList.remove('grid-mode');
        stage.classList.add('spotlight-mode');

        if (!stripContainer) {
            stripContainer = document.createElement('div');
            stripContainer.className = 'spotlight-strip';
            stage.appendChild(stripContainer);
        }

        stage.insertBefore(videoSpotlight, stripContainer);

        todosVideos.forEach(v => {
            if (v !== videoSpotlight) {
                stripContainer.appendChild(v);
            }
        });
    } else {
        stage.classList.remove('spotlight-mode');
        stage.classList.add('grid-mode');
        if (stripContainer) {
            Array.from(stripContainer.querySelectorAll('.video-wrapper')).forEach(v => stage.appendChild(v));
            stripContainer.remove();
        }
    }

    aplicarPerfilQualidadeDinamica();
}

function criarOuAtualizarVideoTile(stage, elementId, trackStream, labelText, isLocal, isScreenShare, audioEl) {
    let resizer = document.getElementById('stage-resizer');
    if (!resizer) {
        resizer = document.createElement('div');
        resizer.id = 'stage-resizer';
        resizer.className = 'stage-resizer';
        resizer.title = 'Arraste para redimensionar a altura do Stage';
        stage.appendChild(resizer);
    }

    let videoWrapper = document.getElementById(elementId);
    if (!videoWrapper) {
        videoWrapper = document.createElement('div');
        videoWrapper.className = 'video-wrapper camera-card';
        videoWrapper.id = elementId;

        if (isScreenShare) {
            videoWrapper.classList.add('is-screen-share');
        }

        if (isLocal && !isScreenShare) {
            videoWrapper.classList.add('minha-cam');
        }

        videoWrapper.onclick = (e) => {
            if (e.target.closest('.video-controls')) return;
            const jaTemSpotlight = videoWrapper.classList.contains('spotlight-active');
            stage.querySelectorAll('.video-wrapper').forEach(w => w.classList.remove('spotlight-active'));
            if (!jaTemSpotlight) {
                videoWrapper.classList.add('spotlight-active');
            }
            atualizarOrganizacaoStage();
        };

        const badgeFps = document.createElement('div');
        badgeFps.className = 'stage-stats-badge';
        badgeFps.id = `stats-${elementId}`;
        badgeFps.innerText = 'HD | -- FPS';

        const shimmer = document.createElement('div');
        shimmer.className = 'stage-shimmer-loader';
        shimmer.innerHTML = `
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F58220" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="animation: spin 1s linear infinite;"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>
            <span>Sincronizando transmissão HD...</span>`;

        const videoEl = document.createElement('video');
        videoEl.autoplay = true; 
        videoEl.playsInline = true; 
        videoEl.muted = true; 
        
        const tag = document.createElement('div');
        tag.className = 'video-tag'; 
        tag.innerText = labelText;
        
        const controls = document.createElement('div');
        controls.className = 'video-controls';
        let htmlControles = '';
        
        if (!isLocal && audioEl) {
            htmlControles += `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:white; margin-left:8px;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                <input type="range" class="vol-slider" min="0" max="1" step="0.05" value="1" title="Volume da Chamada">`;
        }

        htmlControles += `
            <button class="ctrl-btn pip-btn" title="Picture-in-Picture (Janela Flutuante)" style="background:none; border:none; color:white; cursor:pointer; padding:2px 4px; display:flex; align-items:center;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><rect x="11" y="9" width="9" height="7" rx="1" ry="1"></rect></svg>
            </button>
            <button class="ctrl-btn max-btn" title="Expandir/Maximizar Stage" style="background:none; border:none; color:white; cursor:pointer; padding:2px 4px; display:flex; align-items:center;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"></path></svg>
            </button>
            <button class="ctrl-btn fs-btn" title="Tela Cheia" style="background:none; border:none; color:white; cursor:pointer; padding:2px 4px; display:flex; align-items:center;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
            </button>`;
        controls.innerHTML = htmlControles;
        
        if (!isLocal && audioEl && controls.querySelector('.vol-slider')) {
            controls.querySelector('.vol-slider').addEventListener('input', (e) => { audioEl.volume = e.target.value; });
        }

        controls.querySelector('.pip-btn').addEventListener('click', () => {
            const vEl = videoWrapper.querySelector('video');
            if (document.pictureInPictureElement) {
                document.exitPictureInPicture().catch(() => {});
            } else if (vEl && vEl.requestPictureInPicture) {
                vEl.requestPictureInPicture().catch(() => {});
            }
        });

        controls.querySelector('.max-btn').addEventListener('click', () => {
            stage.classList.toggle('maximized');
        });

        controls.querySelector('.fs-btn').addEventListener('click', () => {
            if (!document.fullscreenElement) stage.requestFullscreen().catch(() => {});
            else document.exitFullscreen();
        });
        
        videoWrapper.appendChild(badgeFps);
        videoWrapper.appendChild(shimmer);
        videoWrapper.appendChild(videoEl); 
        videoWrapper.appendChild(tag); 
        videoWrapper.appendChild(controls);
        stage.appendChild(videoWrapper);
    }

    const vEl = videoWrapper.querySelector('video');
    const badgeFps = videoWrapper.querySelector('.stage-stats-badge');
    const tagEl = videoWrapper.querySelector('.video-tag');

    if (tagEl) tagEl.innerText = labelText;

    if (badgeFps) {
        if (isScreenShare && configAudio.statsNerds) {
            badgeFps.style.display = 'flex';
        } else {
            badgeFps.style.display = 'none';
        }
    }

    const removerShimmerLocal = () => {
        const loader = videoWrapper.querySelector('.stage-shimmer-loader');
        if (loader) loader.remove();
    };

    vEl.onloadedmetadata = () => {
        vEl.play().catch(() => {});
        removerShimmerLocal();
    };
    vEl.onplaying = removerShimmerLocal;
    vEl.oncanplay = removerShimmerLocal;

    if (vEl.srcObject !== trackStream) {
        vEl.srcObject = trackStream;
        vEl.play().catch(() => {});
    }

    if (vEl.videoWidth > 0 && !vEl.paused) {
        removerShimmerLocal();
    }

    iniciarWatchdogReconexaoAdaptativa(elementId, vEl, trackStream, badgeFps);
}

function gerenciarMediaRemota(stream, peerId, isLocal = false) {
    const proj = (coreState.idProjetoAtivo !== null && coreState.projetos[coreState.idProjetoAtivo]) ? coreState.projetos[coreState.idProjetoAtivo] : null;
    const telaHostEmail = proj ? proj.tela : null;
    const camerasMap = proj ? (proj.cameras || {}) : {};

    let audioEl = document.getElementById(`audio-${peerId}`);
    if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.id = `audio-${peerId}`;
        audioEl.autoplay = true;
        audioEl.playsInline = true;
        if (isLocal) audioEl.muted = true;
        if (selectedAudioOutput && audioEl.setSinkId) audioEl.setSinkId(selectedAudioOutput).catch(e=>{});
        document.body.appendChild(audioEl);
    }
    if (stream && audioEl.srcObject !== stream) audioEl.srcObject = stream;
    if (!isLocal && audioEl) audioEl.play().catch(e => console.warn("Erro ao reproduzir áudio remoto:", e));

    const stage = document.getElementById('stage-container');
    if (!stage) return;

    if (isLocal) {
        if (streamLocalVideo) {
            criarOuAtualizarVideoTile(stage, `video-screen-${peerId}`, streamLocalVideo, "Você (Tela)", true, true, audioEl);
        } else {
            const oldScreen = document.getElementById(`video-screen-${peerId}`);
            if (oldScreen) oldScreen.remove();
        }

        if (streamLocalCam) {
            criarOuAtualizarVideoTile(stage, `video-cam-${peerId}`, streamLocalCam, "Você", true, false, audioEl);
        } else {
            const oldCam = document.getElementById(`video-cam-${peerId}`);
            if (oldCam) oldCam.remove();
        }
    } else {
        const emailDoPeer = (proj && proj.chamada) ? Object.keys(proj.chamada).find(e => proj.chamada[e] === peerId) : null;
        const nomeHost = emailDoPeer ? formatarNomeUsuario(emailDoPeer) : "Colaborador";

        const vTracks = stream ? stream.getVideoTracks() : [];

        if (vTracks.length > 0) {
            const ehTelaHost = telaHostEmail && emailDoPeer === telaHostEmail;

            // Identificação Robusta e Independente da Trilha de Tela vs Câmera
            const screenTrack = vTracks.find(t => {
                const lbl = (t.label || '').toLowerCase();
                return lbl.includes('screen') || lbl.includes('window') || lbl.includes('display') || lbl.includes('monitor') || lbl.includes('desktop') || (ehTelaHost && vTracks.length === 1);
            });

            const camTrack = vTracks.find(t => t !== screenTrack);

            if (screenTrack) {
                const screenStream = new MediaStream([screenTrack]);
                criarOuAtualizarVideoTile(stage, `video-screen-${peerId}`, screenStream, `${nomeHost} (Tela)`, false, true, audioEl);
            } else {
                const oldScreen = document.getElementById(`video-screen-${peerId}`);
                if (oldScreen) oldScreen.remove();
            }

            if (camTrack) {
                const camStream = new MediaStream([camTrack]);
                criarOuAtualizarVideoTile(stage, `video-cam-${peerId}`, camStream, nomeHost, false, false, audioEl);
            } else {
                const oldCam = document.getElementById(`video-cam-${peerId}`);
                if (oldCam) oldCam.remove();
            }
        } else {
            const oldScreen = document.getElementById(`video-screen-${peerId}`);
            if (oldScreen) oldScreen.remove();
            const oldCam = document.getElementById(`video-cam-${peerId}`);
            if (oldCam) oldCam.remove();
        }
    }

    atualizarOrganizacaoStage();
    if (stream) {
        stream.onaddtrack = () => gerenciarMediaRemota(stream, peerId, isLocal);
        stream.onremovetrack = () => gerenciarMediaRemota(stream, peerId, isLocal);
    }
}

function limparMediaRemota(peerId, keepAudio = false) {
    if (fpsAnimFrames[peerId]) {
        cancelAnimationFrame(fpsAnimFrames[peerId]);
        delete fpsAnimFrames[peerId];
    }
    
    [`video-${peerId}`, `video-screen-${peerId}`, `video-cam-${peerId}`].forEach(id => {
        const elVid = document.getElementById(id);
        if (elVid) elVid.remove();
    });
    
    if(!keepAudio) {
        const elAud = document.getElementById(`audio-${peerId}`);
        if(elAud) elAud.remove();
    }

    atualizarOrganizacaoStage();
}

export function inicializarRedimensionadores() {
    // Redimensionamento Vertical do Stage por Delegação Dinâmica
    let isResizing = false;
    let startY = 0;
    let startH = 0;

    document.addEventListener('mousedown', (e) => {
        const resizer = e.target.closest('#stage-resizer');
        if (!resizer) return;

        const stageContainer = document.getElementById('stage-container');
        if (!stageContainer) return;

        isResizing = true;
        startY = e.clientY;
        startH = stageContainer.offsetHeight || 350;
        resizer.classList.add('resizing');
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        const stageContainer = document.getElementById('stage-container');
        if (!stageContainer) return;

        const dy = e.clientY - startY;
        const newMaxH = Math.max(180, Math.min(window.innerHeight * 0.8, startH + dy));
        stageContainer.style.maxHeight = newMaxH + 'px';
        stageContainer.style.height = 'auto';
    });

    window.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            const resizer = document.getElementById('stage-resizer');
            if (resizer) resizer.classList.remove('resizing');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        }
    });
}

function getCaretCharacterOffsetWithin(element) {
    let caretOffset = 0;
    const doc = element.ownerDocument || document;
    const win = doc.defaultView || window;
    const sel = win.getSelection();

    if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (element.contains(range.endContainer)) {
            const preCaretRange = range.cloneRange();
            preCaretRange.selectNodeContents(element);
            preCaretRange.setEnd(range.endContainer, range.endOffset);
            caretOffset = preCaretRange.toString().length;
        } else {
            caretOffset = (element.innerText || element.textContent || '').length;
        }
    } else {
        caretOffset = (element.innerText || element.textContent || '').length;
    }
    return caretOffset;
}

export function inicializarAutocompletarMencao() {
    const input = document.getElementById('input-lateral');
    if (!input) return;

    function obterOpcoesMencao() {
        let list = [
            { key: '/all (Notificar todos no chat)', value: '/all', avatar: '📢' },
            { key: '@Equipe (Equipe do projeto)', value: '@Equipe', avatar: '👥' }
        ];
        
        const emailsProcessados = new Set();

        if (coreState.idProjetoAtivo !== null && coreState.projetos && coreState.projetos[coreState.idProjetoAtivo]) {
            const proj = coreState.projetos[coreState.idProjetoAtivo];
            const membros = proj.membros || [];
            membros.forEach(email => {
                if (!email) return;
                const emailLower = email.toLowerCase();
                emailsProcessados.add(emailLower);
                const nome = formatarNomeUsuario(email);
                list.push({ 
                    key: `${nome} (${email})`, 
                    value: `@${nome}`,
                    avatar: `<img src="https://ui-avatars.com/api/?name=${encodeURIComponent(nome)}&background=21262d&color=c9d1d9&rounded=true" style="width:20px;height:20px;border-radius:50%;object-fit:cover;">`
                });
            });
        }

        if (coreState.usuarioAtual && coreState.usuarioAtual.email) {
            const myEmail = coreState.usuarioAtual.email.toLowerCase();
            if (!emailsProcessados.has(myEmail)) {
                emailsProcessados.add(myEmail);
                const nome = coreState.usuarioAtual.displayName || formatarNomeUsuario(myEmail);
                list.push({
                    key: `${nome} (Você)`,
                    value: `@${nome}`,
                    avatar: `<img src="https://ui-avatars.com/api/?name=${encodeURIComponent(nome)}&background=F58220&color=ffffff&rounded=true" style="width:20px;height:20px;border-radius:50%;object-fit:cover;">`
                });
            }
        }

        if (coreState.mapUsuarios) {
            Object.entries(coreState.mapUsuarios).forEach(([email, nome]) => {
                if (!email) return;
                const emailLower = email.toLowerCase();
                if (!emailsProcessados.has(emailLower)) {
                    emailsProcessados.add(emailLower);
                    list.push({ 
                        key: `${nome} (${email})`, 
                        value: `@${nome}`,
                        avatar: `<img src="https://ui-avatars.com/api/?name=${encodeURIComponent(nome)}&background=21262d&color=c9d1d9&rounded=true" style="width:20px;height:20px;border-radius:50%;object-fit:cover;">`
                    });
                }
            });
        }
        return list;
    }

    if (input && input.dataset.enterBound !== 'true') {
        input.dataset.enterBound = 'true';
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                enviarMensagemLateral();
            }
        });
    }
}

export function inicializarRedimensionadorSidebarDireita() {
    let isResizing = false;
    let startX = 0;
    let startW = 0;

    document.addEventListener('mousedown', (e) => {
        const resizer = e.target.closest('#sidebar-right-resizer');
        if (!resizer) return;

        const sidebarR = document.getElementById('sidebar-right');
        if (!sidebarR) return;

        isResizing = true;
        startX = e.clientX;
        startW = sidebarR.offsetWidth || 320;
        resizer.classList.add('resizing');
        document.body.style.cursor = 'ew-resize';
        document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        const sidebarR = document.getElementById('sidebar-right');
        if (!sidebarR) return;

        const dx = startX - e.clientX;
        const maxW = Math.min(window.innerWidth * 0.65, 600);
        const newW = Math.max(320, Math.min(maxW, startW + dx));
        sidebarR.style.width = newW + 'px';
    });

    window.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            const resizer = document.getElementById('sidebar-right-resizer');
            if (resizer) resizer.classList.remove('resizing');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        }
    });
}