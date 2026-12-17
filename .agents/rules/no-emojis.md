---
trigger: always_on
description: Proíbe o uso de emojis em qualquer código, interface, documentação, commits ou respostas neste projeto.
---

# Regra Obrigatória: Nunca Usar Emojis

Neste projeto (**ComboBoy Researcher / ComboDrive**), é **estritamente proibido usar emojis** em:
- Interface de usuário (HTML, CSS, textos, botões, toasts, badges, tooltips e menus)
- Código-fonte (JavaScript, Python, comentários, logs e mensagens de erro)
- Documentação e arquivos Markdown gerados pelo Second Brain
- Mensagens de commit

## O que usar no lugar
- Para ícones visuais na interface, utilize **exclusivamente SVGs vetoriais profissionais** (`stroke="currentColor"`, traço limpo estilo Lucide/Feather, 14px–20px).
- Para logs e mensagens de sistema, utilize texto limpo com prefixos claros (ex.: `[WARN]`, `[ERROR]`, `[INFO]`).
