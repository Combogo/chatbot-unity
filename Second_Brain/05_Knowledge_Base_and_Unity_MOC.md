---
title: Base de Conhecimento & Padrões Unity 6.5
tags:
  - moc
  - unity
  - gamedev
  - docs
  - skills
---

# 🎮 Base de Conhecimento & Padrões Unity 6.5

← Voltar ao [[00_ComboBoy_Master_MOC|Master MOC]] | Ver [[02_AI_and_Gemini_MOC|IA & Gemini]]

O propósito pedagógico central do ComboBoy Researcher é atuar como tutor e pesquisador focado exclusivamente em **Unity Engine 6.5**, C# moderno e boas práticas de arquitetura de jogos.

---

## 📚 Documentação Interna (`Docs/`)

O repositório contém **48 documentos Markdown** (`Docs/unity_conhecimento_1.md` até `unity_conhecimento_48.md`) reunindo material técnico de referência sobre Unity.

---

## 🧩 Skills Locais de Agentes (`.agents/skills/`)

O projeto define duas skills especializadas para desenvolvimento Unity 6.5:
1. **`unity-architecture-patterns`** (`.agents/skills/unity-architecture-patterns/SKILL.md`) — ScriptableObject Event Channels, Service Locator, Finite State Machines (FSM) e Object Pooling.
2. **`unity-asset-organization`** (`.agents/skills/unity-asset-organization/SKILL.md`) — Estrutura de pastas de assets, convenções de nomenclatura e organização de prefabs.

---

## 📋 Diretrizes Pedagógicas do ComboBoy (`SYSTEM_INSTRUCTION`)

Definidas em `api/index.py`:
- Explicações diretas, didáticas e acessíveis para iniciantes.
- Código C# limpo e funcional apenas quando solicitado (com opção de comentário linha a linha em português).
- Passo a passo explícito na interface do Unity Editor.
- Prioridade absoluta para sistemas e APIs atuais do **Unity 6.5**.
- Análise contextual de capturas de tela e scripts `.cs` enviados pelo usuário.

---

## 🔗 Notas Relacionadas

- [[02_AI_and_Gemini_MOC]]
- [[01_Architecture_MOC]]
