---
title: Operações, Deploy & Infraestrutura
tags:
  - moc
  - devops
  - vercel
  - firebase
  - macmini
  - render
---

# 🚀 Operações, Deploy & Infraestrutura

← Voltar ao [[00_ComboBoy_Master_MOC|Master MOC]] | Ver [[01_Architecture_MOC|Arquitetura Geral]]

O ComboBoy opera com quatro pontos de infraestrutura complementares.

---

## ☁️ 1. Vercel (Frontend + API Python)

- **Configuração:** `vercel.json` redireciona `/api/(.*)` para `/api/index.py`; arquivos estáticos são servidos de `public/`.
- **Dependências Python (`requirements.txt`):** `fastapi`, `uvicorn`, `google-genai`, `firebase-admin`, `pydantic`, `requests==2.31.0`.
- **Variáveis de Ambiente:**
  - `GOOGLE_API_KEY` — Chave global da Gemini API.
  - `GEMINI_MODEL` — (Opcional) Sobrescreve o modelo padrão em `api/index.py`.
  - `FIREBASE_CREDENTIALS` — JSON da Service Account do Firebase Admin.
  - `IMGBB_API_KEY` — Chave da ponte de upload de imagens (`/api/upload`).

---

## 🔥 2. Firebase (`comboboy-researcher`)

- **Arquivos:** `.firebaserc`, `firebase.json` e `firestore.rules`.
- **Serviços usados:** Firebase Authentication, Cloud Firestore e Firebase Storage (configurado no SDK web).
- **Deploy de regras:** `firebase deploy --only firestore:rules`.

---

## 📡 3. Render (Sinalização WebRTC)

- **Diretório:** `server/` (`server.js`, `package.json`).
- **Porta:** `process.env.PORT || 10000`.
- **Keep-alive:** Endpoint HTTP GET retornando `200 OK` para pings do Cron-job.org e Health Checks do Render, acoplado ao `WebSocketServer`.

---

## 🖥️ 4. Mac Mini (Servidor Local ComboDrive)

- **Diretório:** `macmini-server/`.
- **Execução manual:** `./iniciar.sh` ou `node server.js`.
- **App macOS:** `ComboDrive Server.app` (compilado via `./build_app.sh`).
- **Inicialização automática:** Adicionar `./iniciar.sh` em *Ajustes do Sistema > Geral > Itens de Início* do macOS.
- **Conexão remota:** Configurável na UI do ComboDrive pelo botão `SERVER ONLINE / OFFLINE` (IP local ou túnel HTTPS como `*.loca.lt`).

---

## 🔗 Notas Relacionadas

- [[01_Architecture_MOC]]
- [[02_AI_and_Gemini_MOC]]
- [[03_ComboDrive_MOC]]
- [[04_Security_and_Auth_MOC]]
