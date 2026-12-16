---
title: ComboDrive — Armazenamento Híbrido & P2P
tags:
  - moc
  - combodrive
  - storage
  - macmini
  - p2p
---

# 💾 ComboDrive (Storage Híbrido & P2P)

← Voltar ao [[00_ComboBoy_Master_MOC|Master MOC]] | Ver [[01_Architecture_MOC|Arquitetura Geral]]

O **ComboDrive** é o sistema de gerenciamento e compartilhamento de arquivos integrado ao ComboBoy, projetado para armazenar assets pesados de jogos (incluindo modelos 3D, projetos Unity e mídias) sem os custos elevados de cloud storage tradicional.

---

## 🏗️ Arquitetura Híbrida

1. **Frontend (`public/ComboDrive/`):**
   - `combodrive.html` — Interface dedicada do gerenciador de arquivos.
   - `js/firebase.js` — Sincronização de metadados, pastas/espaços, logs e status do Host no Firestore.
   - `js/server.js` — Comunicação HTTP com o servidor do Mac Mini (via IP local ou túnel HTTPS configurável).
   - `js/p2p.js` — Transferências Peer-to-Peer e acesso a links públicos via PeerID do Host.
   - `js/previews.js` — Visualização inline de arquivos, incluindo **modelos 3D**.
   - `js/theme.js` — Sincronização automática do tema visual escolhido no ComboBoy (`localStorage`).
   - `js/state.js` & `js/ui.js` — Estado da aplicação e renderização da interface.

2. **Backend Local (`macmini-server/`):**
   - Servidor Node.js (`server.js`) usando `express`, `multer`, `cors`, `archiver`, `jszip` e `mime-types`.
   - Armazenamento físico em `macmini-server/arquivos_combodrive/`.
   - Empacotado como aplicativo macOS (`ComboDrive Server.app`) via `build_app.sh` e script de inicialização `iniciar.sh`.

---

## 🏢 Multi-Tenancy e Coleções no Firestore

O ComboDrive suporta múltiplos tenants isolados por regras de segurança (ver [[04_Security_and_Auth_MOC]]):
- **Tenants:** `combogo` (padrão) e `amana`.
- **Coleções Firestore:**
  - `combodrive_arquivos/{arquivoId}` — Metadados dos arquivos, lixeira, favoritos e flag `sharedFlag` para links públicos.
  - `combodrive_espacos/{espacoId}` — Espaços/pastas compartilhadas por tenant.
  - `combodrive_logs/{logId}` — Auditoria de ações (leitura restrita a admins e Host).
  - `sistema/combodrive_host` — Heartbeat e `PeerID` do servidor Mac Mini (leitura pública para viabilizar links compartilhados).

---

## 🔗 Notas Relacionadas

- [[04_Security_and_Auth_MOC]]
- [[06_Operations_and_Deploy_MOC]]
- [[01_Architecture_MOC]]
