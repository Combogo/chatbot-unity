---
title: Segurança, Autenticação & Firestore Rules
tags:
  - moc
  - security
  - firebase
  - firestore
  - rbac
---

# 🔐 Segurança, Autenticação & Firestore Rules

← Voltar ao [[00_ComboBoy_Master_MOC|Master MOC]] | Ver [[01_Architecture_MOC|Arquitetura Geral]]

A segurança do ComboBoy Researcher é garantida em duas camadas: validação de tokens Firebase no backend FastAPI (`api/index.py`) e controle granular baseado em papéis (RBAC) + multi-tenancy em `firestore.rules`.

---

## 🛡️ Autenticação

- **Frontend (`public/firebase_service.js`):** Firebase Auth v10.8.0 (Email/Senha e Google Sign-In via `signInWithPopup`).
- **Backend (`api/index.py`):** Dependência `verificar_token` valida o header `Authorization: Bearer <ID_TOKEN>` com `firebase_admin.auth.verify_id_token`.

---

## 👥 Matriz de Papéis (RBAC em `firestore.rules`)

| Role | Escopo & Permissões |
| :--- | :--- |
| `host` | Conta do Mac Mini; acesso total de leitura/escrita no ComboDrive, gestão de usuários e heartbeat em `sistema/combodrive_host`. |
| `adm` | Administrador do tenant **Combogó**; gerencia usuários, espaços, arquivos e projetos. |
| `admAmana` | Administrador do tenant **Amana**; gerencia usuários e recursos do tenant `amana`. |
| `combogo` | Membro do laboratório Combogó; acesso ao ComboDrive (`tenant == 'combogo'`) e projetos. |
| `amana` | Membro do tenant Amana; acesso ao ComboDrive (`tenant == 'amana'`) e projetos. |
| `aluno` | Role padrão atribuída no cadastro; acesso ao chat ComboBoy e projetos em que é membro, **sem** acesso ao ComboDrive. |

---

## 🔒 Proteções Críticas Implementadas

- **Anti-escalonamento de privilégios:** Na coleção `usuarios/{userId}`, usuários comuns nunca podem criar contas com roles privilegiadas nem alterar os campos `role` ou `roles` do próprio documento.
- **Isolamento de Projetos:** Apenas e-mails listados em `resource.data.membros` (ou admins) podem ler/atualizar documentos em `projetos/{projetoId}`. A exclusão exige ser o criador (`membros[0]`) ou admin.
- **Compartilhamento Seguro no ComboDrive:** Documentos em `combodrive_arquivos` só permitem leitura pública quando `resource.data.sharedFlag == true`.
- **Segredos no Servidor:** Chaves sensíveis (`GOOGLE_API_KEY`, `IMGBB_API_KEY`, `FIREBASE_CREDENTIALS`) ficam exclusivamente nas variáveis de ambiente do backend (ver [[06_Operations_and_Deploy_MOC]]).

---

## 🔗 Notas Relacionadas

- [[03_ComboDrive_MOC]]
- [[02_AI_and_Gemini_MOC]]
- [[06_Operations_and_Deploy_MOC]]
