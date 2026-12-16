---
title: ADR-001 — Atualização dos Modelos Gemini (3.7 Flash → 3.8 Flash)
tags:
  - adr
  - decision
  - gemini
  - ai
  - maintenance
date: 2026-12-16
status: proposed
---

# 📄 ADR-001: Atualização dos Modelos Gemini em `api/index.py`

← Voltar ao [[02_AI_and_Gemini_MOC|IA & Gemini MOC]] | [[00_ComboBoy_Master_MOC|Master MOC]]

## Contexto

Em `api/index.py` (linhas 35–36), o ComboBoy Researcher está configurado com:

```python
DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.7-flash")
FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.6-lite", "gemini-3.1-pro"]
```

## Diagnóstico (Auditoria em 2026-12-16)

1. **`gemini-3.7-flash` (Deprecated):** Foi oficialmente descontinuado na Gemini API e substituído pelo **`gemini-3.8-flash`**. Embora a API atualmente faça roteamento automático para o `gemini-3.8-flash`, depender de alias deprecated é frágil e sujeito a remoção futura.
2. **`gemini-3.6-lite` (Nomenclatura não padrão):** Os modelos Flash-Lite oficiais na documentação da Gemini API seguem o padrão `gemini-3.8-flash-lite` / `gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`.
3. **Bug latente no fallback:** Em `api/index.py` (linhas 175–187), apenas códigos `503` e `429` acionam o próximo modelo da lista `FALLBACK_MODELS`. Se um modelo for removido e retornar `404`, a requisição falha imediatamente sem tentar os fallbacks.

## Proposta de Atualização

- **Modelo padrão:** Atualizar `DEFAULT_MODEL` para `"gemini-3.8-flash"`.
- **Lista de fallbacks:** Atualizar `FALLBACK_MODELS` para modelos ativos oficiais (ex.: `["gemini-3.8-flash-lite", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-pro"]` — validar os IDs exatos na conta/API via `client.models.list()`).
- **Resiliência:** Tratar `e.code == 404` no loop de fallback para avançar ao próximo modelo em vez de abortar a requisição.
- **Variável na Vercel:** Verificar se `GEMINI_MODEL` está definida no painel da Vercel (pois ela sobrescreve o default do código).

## Status

- **Status:** Proposto (aguardando aprovação para aplicação em `api/index.py`).
