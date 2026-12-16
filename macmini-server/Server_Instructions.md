On terminal
bash
cd /Users/rennan/Documents/Websites_Work/chatbot-unity/macmini-server
./iniciar.sh


cd /Users/rennan/Documents/Websites_Work/chatbot-unity/macmini-server
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node server.js


Inicialização Automática ao Ligar o Mac Mini:
Para não precisar abrir o terminal toda vez, você pode colocar o ./iniciar.sh nos Itens de Início do macOS (Ajustes do Sistema > Geral > Itens de Início), fazendo o servidor iniciar automaticamente em segundo plano sempre que o Mac Mini ligar!

Gerenciador de Conexão do Servidor:

Ao clicar no botão SERVER ONLINE / SERVER OFFLINE no topo da tela, uma janela de configuração permite testar a conexão e inserir endereços de túnel HTTPS (ex: https://xxxx.loca.lt) ou o IP da rede local do Mac Mini.