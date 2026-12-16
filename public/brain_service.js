// ==========================================================
// COMBOBOY SECOND BRAIN SERVICE (Arquivos .md Locais + RAG Router)
// Mantém memória persistente por projeto em Markdown (Obsidian-ready),
// salva em .comboboy_brain/ via File System Access API quando disponível
// e faz fallback automático em localStorage (funciona sem conta).
// ==========================================================

import { coreState } from './state.js';

const STORAGE_PREFIX = 'comboboy_second_brain_v1_';
const BRAIN_DIR_NAME = '.comboboy_brain';

const BRAIN_FILES = {
    index: '00_Index.md',
    decisoes: '01_Decisoes.md',
    arquitetura: '02_Arquitetura_e_Scripts.md',
    pendencias: '03_Pendencias_e_Contexto.md'
};

function normalizarChaveProjeto(proj, idx = 0) {
    if (!proj) return `projeto_${idx}`;
    const base = (proj.id || proj.nome || `projeto_${idx}`).toString().trim().toLowerCase();
    return base.replace(/[^a-z0-9_-]+/g, '_').slice(0, 64) || `projeto_${idx}`;
}

function criarEstadoVazio(proj) {
    return {
        projeto_nome: proj?.nome || 'Projeto Unity',
        projeto_genero: proj?.genero || '',
        projeto_descricao: proj?.descricao || '',
        resumo: proj?.descricao || '',
        decisoes: [],
        scripts: [],
        sistemas: [],
        pendencias: [],
        topicos_unity: [],
        atualizado_em: new Date().toISOString(),
        versao: 1
    };
}

function dedupeLista(lista, limite = 25) {
    const vistos = new Set();
    const out = [];
    for (const item of lista || []) {
        const limpo = String(item || '').trim();
        if (!limpo) continue;
        const chave = limpo.toLowerCase();
        if (!vistos.has(chave)) {
            vistos.add(chave);
            out.push(limpo);
        }
    }
    return out.slice(-limite);
}

// ================= SERIALIZAÇÃO MARKDOWN (OBSIDIAN-READY) =================
export function gerarArquivosMarkdown(brain) {
    const tags = (brain.topicos_unity || [])
        .map(t => '#' + String(t).replace(/^#+/, '').replace(/\s+/g, ''))
        .join(' ');

    const indexMd = `---
title: ${brain.projeto_nome} — Second Brain Index
updated: ${brain.atualizado_em}
tags: [comboboy-brain, unity${brain.projeto_genero ? ', ' + brain.projeto_genero.toLowerCase().replace(/\s+/g, '-') : ''}]
---

# 🧠 ${brain.projeto_nome} — Second Brain

- **Gênero:** ${brain.projeto_genero || 'Não informado'}
- **Resumo Vivo:** ${brain.resumo || brain.projeto_descricao || 'Em definição'}
- **Tópicos Unity:** ${tags || 'Nenhum registrado ainda'}

## 🗺️ Notas Conectadas
- [[01_Decisoes|📌 Decisões Técnicas & Game Design]] (${brain.decisoes.length})
- [[02_Arquitetura_e_Scripts|🧩 Arquitetura, Sistemas & Scripts]] (${brain.sistemas.length} sistemas, ${brain.scripts.length} scripts)
- [[03_Pendencias_e_Contexto|✅ Pendências & Próximos Passos]] (${brain.pendencias.length})
`;

    const decisoesMd = `---
title: Decisões — ${brain.projeto_nome}
updated: ${brain.atualizado_em}
---

# 📌 Decisões Técnicas & Game Design
← [[00_Index|Voltar ao Índice]]

${brain.decisoes.length > 0 ? brain.decisoes.map(d => `- ${d}`).join('\n') : '_Nenhuma decisão registrada ainda._'}
`;

    const arquiteturaMd = `---
title: Arquitetura e Scripts — ${brain.projeto_nome}
updated: ${brain.atualizado_em}
---

# 🧩 Arquitetura, Sistemas & Scripts
← [[00_Index|Voltar ao Índice]]

## Sistemas do Jogo
${brain.sistemas.length > 0 ? brain.sistemas.map(s => `- ${s}`).join('\n') : '_Nenhum sistema registrado ainda._'}

## Scripts & Arquivos Conhecidos
${brain.scripts.length > 0 ? brain.scripts.map(s => `- \`${s}\``).join('\n') : '_Nenhum script registrado ainda._'}
`;

    const pendenciasMd = `---
title: Pendências e Contexto — ${brain.projeto_nome}
updated: ${brain.atualizado_em}
---

# ✅ Pendências & Próximos Passos
← [[00_Index|Voltar ao Índice]]

${brain.pendencias.length > 0 ? brain.pendencias.map(p => `- [ ] ${p}`).join('\n') : '_Nenhuma pendência aberta._'}
`;

    return {
        [BRAIN_FILES.index]: indexMd,
        [BRAIN_FILES.decisoes]: decisoesMd,
        [BRAIN_FILES.arquitetura]: arquiteturaMd,
        [BRAIN_FILES.pendencias]: pendenciasMd
    };
}

// ================= PERSISTÊNCIA (LOCALSTORAGE + FILE SYSTEM ACCESS API) =================
export function carregarSecondBrain(proj, idx = 0) {
    const key = STORAGE_PREFIX + normalizarChaveProjeto(proj, idx);
    let estado = criarEstadoVazio(proj);
    try {
        const raw = localStorage.getItem(key);
        if (raw) {
            const parsed = JSON.parse(raw);
            estado = { ...estado, ...parsed };
        }
    } catch (e) {
        console.warn('[SecondBrain] Falha ao ler localStorage:', e);
    }
    if (proj?.nome) estado.projeto_nome = proj.nome;
    if (proj?.genero) estado.projeto_genero = proj.genero;
    if (proj?.descricao && !estado.resumo) estado.resumo = proj.descricao;
    return estado;
}

async function obterDiretorioBrainHandle(criar = true) {
    const rootHandle = coreState.pastaBrainHandle || coreState.pastaUnityHandle;
    if (!rootHandle || typeof rootHandle.getDirectoryHandle !== 'function') return null;
    try {
        return await rootHandle.getDirectoryHandle(BRAIN_DIR_NAME, { create: criar });
    } catch (e) {
        return null;
    }
}

export async function sincronizarBrainComDisco(proj, idx = 0, brain) {
    const dirHandle = await obterDiretorioBrainHandle(true);
    if (!dirHandle) return false;
    try {
        const arquivos = gerarArquivosMarkdown(brain);
        for (const [nomeArquivo, conteudo] of Object.entries(arquivos)) {
            const fileHandle = await dirHandle.getFileHandle(nomeArquivo, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(conteudo);
            await writable.close();
        }
        return true;
    } catch (e) {
        console.warn('[SecondBrain] Falha ao gravar .md locais:', e);
        return false;
    }
}

export async function carregarBrainDoDiscoSeExistir(proj, idx = 0) {
    const brain = carregarSecondBrain(proj, idx);
    const dirHandle = await obterDiretorioBrainHandle(false);
    if (!dirHandle) return brain;

    try {
        const lerArquivo = async (nome) => {
            try {
                const fh = await dirHandle.getFileHandle(nome);
                const f = await fh.getFile();
                return await f.text();
            } catch (_) {
                return '';
            }
        };

        const decMd = await lerArquivo(BRAIN_FILES.decisoes);
        const arqMd = await lerArquivo(BRAIN_FILES.arquitetura);
        const penMd = await lerArquivo(BRAIN_FILES.pendencias);

        const extrairBullets = (md) => (md.match(/^- (?!\[[ x]\])(.+)$/gm) || []).map(l => l.replace(/^- /, '').replace(/`/g, '').trim());
        const extrairTasks = (md) => (md.match(/^- \[ \] (.+)$/gm) || []).map(l => l.replace(/^- \[ \] /, '').trim());

        if (decMd) brain.decisoes = dedupeLista([...brain.decisoes, ...extrairBullets(decMd)]);
        if (penMd) brain.pendencias = dedupeLista([...brain.pendencias, ...extrairTasks(penMd)]);
        if (arqMd) {
            const scriptsEncontrados = (arqMd.match(/`([^`]+\.(?:cs|mat|prefab|asset|shader|uxml|uss))`/gi) || []).map(s => s.replace(/`/g, '').trim());
            brain.scripts = dedupeLista([...brain.scripts, ...scriptsEncontrados], 30);
        }

        const key = STORAGE_PREFIX + normalizarChaveProjeto(proj, idx);
        localStorage.setItem(key, JSON.stringify(brain));
    } catch (e) {
        console.warn('[SecondBrain] Falha ao hidratar do disco:', e);
    }
    return brain;
}

export async function salvarSecondBrain(proj, idx = 0, brain) {
    brain.atualizado_em = new Date().toISOString();
    const key = STORAGE_PREFIX + normalizarChaveProjeto(proj, idx);
    try {
        localStorage.setItem(key, JSON.stringify(brain));
    } catch (e) {
        console.warn('[SecondBrain] Falha ao salvar no localStorage:', e);
    }
    const salvoEmDisco = await sincronizarBrainComDisco(proj, idx, brain);
    return { brain, salvoEmDisco };
}

export async function aplicarBrainDelta(proj, idx = 0, delta) {
    if (!delta || typeof delta !== 'object') return null;
    const brain = carregarSecondBrain(proj, idx);

    let houveMudanca = false;
    if (delta.resumo && String(delta.resumo).trim()) {
        brain.resumo = String(delta.resumo).trim().slice(0, 400);
        houveMudanca = true;
    }
    if (Array.isArray(delta.decisoes) && delta.decisoes.length > 0) {
        brain.decisoes = dedupeLista([...brain.decisoes, ...delta.decisoes], 25);
        houveMudanca = true;
    }
    if (Array.isArray(delta.scripts) && delta.scripts.length > 0) {
        brain.scripts = dedupeLista([...brain.scripts, ...delta.scripts], 30);
        houveMudanca = true;
    }
    if (Array.isArray(delta.sistemas) && delta.sistemas.length > 0) {
        brain.sistemas = dedupeLista([...brain.sistemas, ...delta.sistemas], 20);
        houveMudanca = true;
    }
    if (Array.isArray(delta.pendencias) && delta.pendencias.length > 0) {
        brain.pendencias = dedupeLista([...brain.pendencias, ...delta.pendencias], 15);
        houveMudanca = true;
    }
    if (Array.isArray(delta.topicos_unity) && delta.topicos_unity.length > 0) {
        brain.topicos_unity = dedupeLista([...brain.topicos_unity, ...delta.topicos_unity], 20);
        houveMudanca = true;
    }

    if (!houveMudanca) return null;
    return await salvarSecondBrain(proj, idx, brain);
}

// ================= ROTEADOR SEMÂNTICO (SECOND BRAIN -> PROMPT + RAG) =================
export function construirContextoSecondBrain(proj, idx = 0, queryTexto = '') {
    const brain = carregarSecondBrain(proj, idx);
    const temDados = Boolean(
        brain.resumo ||
        brain.decisoes.length ||
        brain.scripts.length ||
        brain.sistemas.length ||
        brain.pendencias.length ||
        brain.topicos_unity.length
    );

    const queryLower = (queryTexto || '').toLowerCase();
    const palavrasQuery = queryLower.split(/[^a-z0-9_áéíóúâêôãõç]+/i).filter(w => w.length >= 3);

    // Pontua scripts do Second Brain que têm afinidade com a pergunta atual (ou retorna os mais recentes)
    const scriptsRanqueados = [...brain.scripts].sort((a, b) => {
        const score = (s) => {
            const sl = s.toLowerCase();
            return palavrasQuery.reduce((acc, w) => acc + (sl.includes(w) ? 2 : 0), 0);
        };
        return score(b) - score(a);
    });

    const scriptsPrioritarios = scriptsRanqueados.slice(0, 4);
    const topicosRag = dedupeLista([...brain.topicos_unity, ...brain.sistemas], 12);

    if (!temDados) {
        return {
            brain,
            promptContext: '',
            scriptsPrioritarios,
            topicosRag
        };
    }

    const blocos = [];
    if (brain.resumo) blocos.push(`Resumo: ${brain.resumo}`);
    if (brain.sistemas.length) blocos.push(`Sistemas: ${brain.sistemas.slice(-10).join(', ')}`);
    if (brain.scripts.length) blocos.push(`Scripts conhecidos: ${brain.scripts.slice(-12).join(', ')}`);
    if (brain.decisoes.length) blocos.push(`Decisões:\n${brain.decisoes.slice(-10).map(d => `- ${d}`).join('\n')}`);
    if (brain.pendencias.length) blocos.push(`Pendências abertas:\n${brain.pendencias.slice(-6).map(p => `- ${p}`).join('\n')}`);
    if (brain.topicos_unity.length) blocos.push(`Tópicos Unity: ${brain.topicos_unity.join(', ')}`);

    const promptContext = blocos.join('\n').slice(0, 2600);

    return {
        brain,
        promptContext,
        scriptsPrioritarios,
        topicosRag
    };
}

// ================= AÇÕES DE USUÁRIO (CONECTAR PASTA LOCAL / EXPORTAR .MD) =================
export async function conectarPastaSecondBrain(proj, idx = 0) {
    if (!window.showDirectoryPicker) {
        return { ok: false, motivo: 'unsupported' };
    }
    try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
        coreState.pastaBrainHandle = dirHandle;
        const brain = await carregarBrainDoDiscoSeExistir(proj, idx);
        const salvo = await sincronizarBrainComDisco(proj, idx, brain);
        return { ok: true, nomePasta: dirHandle.name, salvo, brain };
    } catch (e) {
        if (e.name === 'AbortError') return { ok: false, motivo: 'cancelled' };
        return { ok: false, motivo: e.message };
    }
}

export function exportarSecondBrainMarkdown(proj, idx = 0) {
    const brain = carregarSecondBrain(proj, idx);
    const arquivos = gerarArquivosMarkdown(brain);
    const combinado = Object.entries(arquivos)
        .map(([nome, conteudo]) => `<!-- FILE: .comboboy_brain/${nome} -->\n${conteudo}`)
        .join('\n\n---\n\n');

    const blob = new Blob([combinado], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ComboBoy_SecondBrain_${normalizarChaveProjeto(proj, idx)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return brain;
}

export function limparSecondBrain(proj, idx = 0) {
    const key = STORAGE_PREFIX + normalizarChaveProjeto(proj, idx);
    localStorage.removeItem(key);
    return criarEstadoVazio(proj);
}
