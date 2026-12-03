---
name: cota
description: >-
  Mostra de forma rápida e visual a cota de uso atual do Antigravity (limites de 5 horas e semanal para Gemini, Claude e GPT, com barras de progresso, horário de reset e projeção de duração semanal).
  Use sempre que o usuário pedir para ver a cota, uso, limite, quota, ou executar /cota.
---

# Ver Cota de Uso (`quota-viewer`)

Execute o script `scripts/quota.js` deste plugin (ou passe `--cache` para leitura instantânea do cache local):

- **Windows (PowerShell):**
  ```powershell
  node "$env:USERPROFILE\.gemini\config\plugins\quota-viewer\scripts\quota.js"
  ```
- **macOS / Linux:**
  ```bash
  node "$HOME/.gemini/config/plugins/quota-viewer/scripts/quota.js"
  ```

*(Se o plugin estiver instalado em outra pasta, como `antigravity-quota-viewer`, execute o `scripts/quota.js` relativo ao diretório deste plugin.)*

Apresente o resultado diretamente ao usuário de forma limpa e objetiva, sem adicionar explicações desnecessárias.
