// Módulo de Estado Global da Aplicação (Isolado para evitar dependências circulares de módulo)
export const coreState = {
    projetos: [],  
    alvoMenu: { tipo: null, indexProj: null, indexConv: null },
    idConversaAtiva: null, 
    idProjetoAtivo: null,
    statusConversas: {},
    cacheConvites: [],
    cacheNotifs: [],
    prefDetalhado: localStorage.getItem('unity_pref_detalhado') !== 'false',
    prefComentado: localStorage.getItem('unity_pref_comentado') === 'true',
    prefGerarCodigoPlanejamento: localStorage.getItem('unity_pref_codigo_planejamento') === 'true',
    prefExibirTokens: localStorage.getItem('unity_pref_exibir_tokens') !== 'false',
    prefChatFs: parseFloat(localStorage.getItem('unity_pref_chat_fs')) || 0.95,
    prefCodeFs: parseFloat(localStorage.getItem('unity_pref_code_fs')) || 1.05,
    prefTemaIndex: parseInt(localStorage.getItem('unity_pref_tema_index') || '0', 10),
    anexoImagemBase64: null,
    anexoImagemMimeType: null,
    anexoTextoConteudo: null,
    anexoTextoNome: null,
    userApiKey: '',
    usuarioAtual: null,
    mensagemRespondidaTexto: null,
    perfilGlobalData: { profissao: "", tags: [], nivel: "six_seven" },
    tagsSelecionadas: [],
    mapUsuarios: {},
    modoIA: localStorage.getItem('unity_modo_ia') || 'research',
    modeloModo: localStorage.getItem('unity_modelo_modo') || 'smart',
    pastaUnityHandle: null,
    pastaBrainHandle: null,
    pastaUnityNome: '',
    pastaUnityArquivosMemoria: {},
    docsCache: {}
};

if (typeof window !== 'undefined') {
    window.coreState = coreState;
}
