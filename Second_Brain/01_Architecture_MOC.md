---
title: Arquitetura Geral — ComboBoy Researcher
tags:
  - moc
  - architecture
  - comboboy
  - fullstack
---

# 🏛️ Arquitetura Geral do Sistema

← Voltar ao [[00_ComboBoy_Master_MOC|Master MOC]]

O **ComboBoy Researcher** adota uma arquitetura híbrida que combina hospedagem serverless na nuvem (Vercel + Firebase) com serviços auxiliares dedicados para comunicação em tempo real (WebRTC) e armazenamento de arquivos pesados (Mac Mini).

---

## 🧩 Diagrama de Componentes

```mermaid
graph LR
    User["👤 Navegador (public/)"]
    Vercel["☁️ Vercel API (api/index.py)"]
    Gemini["✨ Google Gemini API"]
    ImgBB["🖼️ ImgBB API"]
    Firebase["🔥 Firebase Auth & Firestore"]
    Signaling["📡 WebRTC Signaling (server/)"]
    MacMini["🖥️ MacMini Server (macmini-server/)"]

    User -->|"POST /api/chat & /api/upload"| Vercel
    Vercel --> Gemini
    Vercel --> ImgBB
    Vercel -->|"verify_id_token"| Firebase
    User -->|"Realtime Sync & Auth"| Firebase
    User -->|"SDP / ICE"| Signaling
    User -->|"Upload/Download/Preview"| MacMini
```

---

## 📁 Mapa de Diretórios

| Diretório / Arquivo | Papel na Arquitetura | Detalhes |
| :--- | :--- | :--- |
| `public/` | Frontend SPA (HTML/CSS/JS modular) | `index.html`, `app.js`, `firebase_service.js`, `webrtc_service.js`, `state.js`, `utils.js` |
| `public/ComboDrive/` | Frontend do módulo ComboDrive | `combodrive.html` + módulos em `js/` (`firebase.js`, `p2p.js`, `previews.js`, `server.js`, `state.js`, `theme.js`, `ui.js`) |
| `api/index.py` | Backend Serverless FastAPI (Python) | Rotas `/api/chat` e `/api/upload`, autenticação Firebase Admin e integração `google-genai` |
| `server/server.js` | Servidor de Sinalização WebRTC (Node.js) | HTTP health check (`/health`) + `WebSocketServer` (`ws`) para troca de SDP/ICE no Render |
| `macmini-server/` | Servidor de Armazenamento Local ComboDrive | Node.js/Express + Multer + Archiver/JSZip empacotado também como `ComboDrive Server.app` |
| `Docs/` | Base de Conhecimento Unity | 48 arquivos Markdown (`unity_conhecimento_1.md` a `48`) |
| `firestore.rules` | Regras de Segurança do Banco | Controle RBAC e isolamento multi-tenant (`combogo` e `amana`) |

---

## 🔄 Fluxos Principais

1. **Chat com IA:** O frontend envia prompt, contexto do projeto (nome, gênero, descrição), perfil do usuário e imagem opcional (base64) para `/api/chat`, com Bearer Token do Firebase e header opcional `x-google-api-key`. Ver [[02_AI_and_Gemini_MOC]].
2. **Colaboração & Concorrência:** O módulo `public/firebase_service.js` utiliza transações Firestore (`runTransaction`) com retries (`transacionarProjeto`) para evitar conflitos de edição simultânea em projetos e conversas. Ver [[04_Security_and_Auth_MOC]].
3. **Chamadas & Comunicação P2P:** `public/webrtc_service.js` coordena chamadas de áudio/vídeo e chat lateral utilizando o servidor de sinalização em `server/server.js`.
4. **Gestão de Arquivos Pesados:** O [[03_ComboDrive_MOC|ComboDrive]] armazena metadados no Firestore e os binários no servidor local em `macmini-server/`, com suporte a links públicos e conexão P2P.

---

## 🔗 Notas Relacionadas

- [[02_AI_and_Gemini_MOC]]
- [[03_ComboDrive_MOC]]
- [[04_Security_and_Auth_MOC]]
- [[06_Operations_and_Deploy_MOC]]
