---
title: IA & Integração Gemini API — ComboBoy Researcher
tags:
  - moc
  - ai
  - gemini
  - backend
  - fastapi
---

# 🤖 IA & Integração Gemini API

← Voltar ao [[00_ComboBoy_Master_MOC|Master MOC]] | Ver [[01_Architecture_MOC|Arquitetura Geral]]

Toda a camada de inteligência artificial do ComboBoy Researcher está centralizada em `api/index.py` (FastAPI + SDK oficial `google-genai`).

---

## ⚙️ Configuração Atual de Modelos (`api/index.py`)

```python
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.7-flash")
FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.6-lite", "gemini-3.1-pro"]
```

- **SDK:** `google-genai` (`from google import genai`)
- **Limite de saída:** `max_output_tokens=8192`
- **Multimodalidade:** Aceita imagens em `base64` convertidas via `types.Part.from_bytes(data=image_bytes, mime_type=msg.mime_type)`.
- **Telemetria de Uso:** Retorna `usage_metadata` (`prompt_tokens`, `candidates_tokens`, `total_tokens`) junto com a resposta.

> [!WARNING]
> **Status dos Modelos (Dezembro/2026):** `gemini-3.7-flash` foi oficialmente **descontinuado (deprecated)** pelo Google e substituído por `gemini-3.8-flash` (chamadas ainda são roteadas automaticamente). Além disso, `gemini-3.6-lite` não segue o padrão oficial de nomenclatura Flash-Lite (`gemini-3.5-flash-lite` / `gemini-3.8-flash-lite`). Consulte [[Decisions/ADR_001_Gemini_Model_Upgrade|ADR-001]].

---

## 🔁 Estratégia de Resiliência (Retry & Fallback)

Em `/api/chat`:
1. Monta a fila ordenada: `[DEFAULT_MODEL] + [m for m in FALLBACK_MODELS if m != DEFAULT_MODEL]`.
2. Para cada modelo, executa até **3 tentativas** (`max_retries_per_model = 2`) com **backoff exponencial** (`1s`, `2s`) quando recebe códigos transitórios `503` (sobrecarga) ou `429` (rate limit).
3. Erros definitivos (como `400` para API key inválida) interrompem o loop imediatamente e retornam mensagem amigável ao usuário.
4. **Atenção:** erros `404` (modelo inexistente/removido) caem no `else: raise e` e **não acionam o fallback** — outro motivo crítico para manter a lista de modelos atualizada.

---

## 🔑 Modelo de Chave (Global vs. BYOK)

- **Servidor Global:** Usa `os.environ.get("GOOGLE_API_KEY")`.
- **BYOK (Bring Your Own Key):** O usuário pode configurar sua própria chave do Google AI Studio no modal `#modal-apikey` em `public/index.html`, enviada no header `x-google-api-key` para evitar filas e ter cota dedicada.

---

## 🧠 Prompt de Sistema & Personalização Dinâmica

O `SYSTEM_INSTRUCTION` fixa a persona de **pesquisador sênior especialista em Unity Engine 6.5, C# e arquitetura de jogos** (ver [[05_Knowledge_Base_and_Unity_MOC]]), enriquecido dinamicamente por requisição com:
- Contexto do projeto (`projeto_nome`, `projeto_genero`, `projeto_descricao`)
- Perfil do usuário (`profissao`, `tags` de especialidade)
- Flags de estilo (`codigo_comentado`, `detalhado`)

---

## 🔗 Notas Relacionadas

- [[Decisions/ADR_001_Gemini_Model_Upgrade]]
- [[05_Knowledge_Base_and_Unity_MOC]]
- [[06_Operations_and_Deploy_MOC]]
