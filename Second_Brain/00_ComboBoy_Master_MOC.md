---
title: ComboBoy Researcher — Master MOC
tags:
  - moc
  - index
  - second-brain
  - comboboy
  - unity
  - combodrive
aliases:
  - ComboBoy Master MOC
  - Index
---

# 🧠 ComboBoy Researcher — Master Knowledge MOC

Bem-vindo ao **Segundo Cérebro Oficial do ComboBoy Researcher** (repositório `chatbot-unity`).

O **ComboBoy Researcher** é uma plataforma colaborativa voltada para equipes de desenvolvimento de jogos (Combogó UNICAP & Amana), combinando um **assistente de IA especialista em Unity 6.5 / C#** (alimentado pela Gemini API), **gestão de projetos e chamadas WebRTC** em tempo real e o **ComboDrive** (armazenamento híbrido P2P + servidor local em Mac Mini).

---

## 🧭 Mapa Estrutural do Cofre

```mermaid
graph TD
    Master["🧠 00_ComboBoy_Master_MOC"]
    Arch["🏛️ 01_Architecture_MOC"]
    AI["🤖 02_AI_and_Gemini_MOC"]
    Drive["💾 03_ComboDrive_MOC"]
    Sec["🔐 04_Security_and_Auth_MOC"]
    Unity["🎮 05_Knowledge_Base_and_Unity_MOC"]
    Ops["🚀 06_Operations_and_Deploy_MOC"]
    ADR1["📄 ADR_001_Gemini_Model_Upgrade"]

    Master --> Arch
    Master --> AI
    Master --> Drive
    Master --> Sec
    Master --> Unity
    Master --> Ops

    AI --> ADR1
    AI -. "System Prompt Unity 6.5" .-> Unity
    Drive -. "Multi-tenant & Regras" .-> Sec
    Arch -. "Infraestrutura" .-> Ops
    Drive -. "Servidor MacMini" .-> Ops
```

---

## 🗺️ Hubs de Conhecimento (MOCs)

1. [[01_Architecture_MOC|🏛️ Arquitetura Geral do Sistema]] — Visão completa de Frontend (`public/`), API Serverless (`api/`), Sinalização WebRTC (`server/`) e Servidor Local (`macmini-server/`).
2. [[02_AI_and_Gemini_MOC|🤖 IA & Integração Gemini API]] — Configuração de modelos em `api/index.py`, estratégia de fallback/retry, BYOK (chave própria do usuário) e prompt de sistema.
3. [[03_ComboDrive_MOC|💾 ComboDrive (Storage Híbrido & P2P)]] — Módulo de arquivos multi-tenant (`combogo` e `amana`), servidor local no Mac Mini, previews 3D e links públicos.
4. [[04_Security_and_Auth_MOC|🔐 Segurança, Auth & Firestore Rules]] — Firebase Authentication, RBAC (`host`, `adm`, `combogo`, `admAmana`, `amana`, `aluno`) e isolamento de tenants.
5. [[05_Knowledge_Base_and_Unity_MOC|🎮 Base de Conhecimento Unity 6.5]] — Os 48 documentos em `Docs/` e as skills de Unity em `.agents/skills/`.
6. [[06_Operations_and_Deploy_MOC|🚀 Operações, Deploy & Variáveis de Ambiente]] — Vercel, Firebase (`comboboy-researcher`), Render e inicialização automática no Mac Mini.

---

## 📌 Decisões Arquiteturais (ADRs)

- [[Decisions/ADR_001_Gemini_Model_Upgrade|ADR-001: Atualização dos Modelos Gemini (3.7 Flash → 3.8 Flash)]] — Auditoria de depreciação dos modelos configurados em `api/index.py`.

---

## 🔗 Identificação do Projeto

- **Nome do Produto:** ComboBoy Researcher & ComboDrive
- **Repositório Git:** `https://github.com/rennan101/chatbot-unity.git`
- **Projeto Firebase:** `comboboy-researcher` (`.firebaserc`)
- **Hospedagem Principal:** Vercel (`vercel.json` redirecionando `/api/*` para `/api/index.py`)
