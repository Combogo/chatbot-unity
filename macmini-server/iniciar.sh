#!/bin/bash
# ============================================================
#  ComboDrive MacMini Cloud Server — Inicializador Oficial
# ============================================================

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

# 1. Carrega os caminhos padrões do Node.js e gerenciadores no macOS
export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

# Carrega NVM se presente
if [ -d "$HOME/.nvm" ]; then
    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
fi

# Carrega Volta / FNM / ASDF se presentes
[ -d "$HOME/.volta/bin" ] && export PATH="$HOME/.volta/bin:$PATH"
[ -d "$HOME/.fnm/current/bin" ] && export PATH="$HOME/.fnm/current/bin:$PATH"
[ -d "$HOME/.asdf/shims" ] && export PATH="$HOME/.asdf/shims:$PATH"

echo "=========================================================="
echo "    🚀 Iniciando ComboDrive Cloud Server no MacMini"
echo "=========================================================="

# 2. Valida se o Node.js está instalado e acessível
if ! command -v node >/dev/null 2>&1; then
    echo ""
    echo "❌ [Erro] O comando 'node' não foi encontrado no PATH."
    echo "   Certifique-se de que o Node.js está instalado no MacMini."
    echo "   Você pode instalá-lo via Homebrew: brew install node"
    echo "   Ou baixar o instalador oficial em: https://nodejs.org"
    echo "=========================================================="
    exit 1
fi

NODE_VERSION=$(node -v)
echo "✅ Node.js detectado: $NODE_VERSION ($(which node))"

# 3. Instala dependências se necessário
if [ ! -d "node_modules" ]; then
    echo "Instalando dependências necessárias (npm install)..."
    npm install
fi

# 4. Impede que o macOS entre em repouso (sleep/hibernação) enquanto o servidor estiver ativo 24/7
if command -v caffeinate >/dev/null 2>&1; then
    caffeinate -dism &
    CAFFEINATE_PID=$!
    echo "🛡️  Proteção Ativa: Modo 24/7 sem suspensão de energia (caffeinate ativado)."
fi

# 5. Função de execução com auto-recuperação
run_server() {
    while true; do
        echo "Iniciando servidor Node.js (server.js)..."
        node server.js
        EXIT_CODE=$?
        if [ $EXIT_CODE -ne 0 ]; then
            echo "⚠️  [MacMini Server 24/7] Servidor encerrou com código $EXIT_CODE. Reiniciando em 3 segundos..."
        else
            echo "ℹ️  [MacMini Server] Servidor finalizado normalmente. Reiniciando..."
        fi
        sleep 3
    done
}

run_server &
SERVER_PID=$!

echo ""
echo "Deseja abrir um Túnel HTTPS seguro para uso na Rede da Universidade / Internet? (s/N)"
read -t 5 -n 1 RESPOSTA || RESPOSTA="n"
echo ""

if [[ "$RESPOSTA" =~ ^[Ss]$ ]]; then
    echo "Iniciando Túnel HTTPS seguro com Localtunnel (com auto-recuperação 24/7)..."
    run_tunnel() {
        while true; do
            npx -y localtunnel --port 5050
            echo "⚠️  [Túnel 24/7] Reconectando túnel HTTPS em 3 segundos..."
            sleep 3
        done
    }
    run_tunnel &
    TUNNEL_PID=$!
    
    trap "kill $SERVER_PID $TUNNEL_PID $CAFFEINATE_PID 2>/dev/null; exit" SIGINT SIGTERM
    wait $SERVER_PID $TUNNEL_PID
else
    trap "kill $SERVER_PID $CAFFEINATE_PID 2>/dev/null; exit" SIGINT SIGTERM
    wait $SERVER_PID
fi
