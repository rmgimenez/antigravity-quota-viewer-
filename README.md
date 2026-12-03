# Antigravity Quota Viewer

Plugin leve e sem dependências externas (apenas Node.js) para visualizar a cota de uso do **Antigravity** (`Gemini`, `Claude` e `GPT`) de forma rápida e clara.

## Recursos

- **Skill `/cota`:** consulta ao vivo (`agy usage --json`, com fallback para `quota_cache.json`) exibindo barras de progresso, porcentagem restante, horário local de reset e projeção semanal.
- **`statusLine` ao vivo no `agy` (CLI):** lê o JSON de cota enviado pelo `agy` via `stdin` (sem chamadas extras de rede) e atualiza o cache local automaticamente.
- **Contagem regressiva de reset:** mostra quanto tempo falta para o reset das janelas de `5h` e `7d`.
- **Projeção de duração semanal:** estima quanto tempo a cota da semana ainda dura no ritmo atual de consumo.
- **Zero dependências:** escrito em Node.js puro.

## Exemplos de saída

### Na `statusLine` do `agy` (terminal)

```text
Gemini 5h: 81,00% (reset 2h 21m) · Sem: 58,00% (reset 4d 17h · dura ~3d 2h) | 3p: 100,00%/100,00%
```

### Via `/cota` ou CLI

```text
=== Cota de Uso do Antigravity ===

Gemini Models
  Semanal  [███████░░░░░]  58,00% restante  | reset: em 4d 17h (08/12, 08:40)
  Ritmo    ~3d 2h no ritmo atual (acaba antes do reset)
  5 horas  [██████████░░]  80,00% restante  | reset: em 2h 21m (03/12, 17:38)

Claude and GPT models
  Semanal  [████████████] 100,00% restante  | reset: sem uso ativo
  5 horas  [████████████] 100,00% restante  | reset: sem uso ativo
```

## Instalação em outras máquinas

### 1. Instalar o plugin

Via `agy`:

```bash
agy plugin install https://github.com/rmgimenez/antigravity-quota-viewer-
```

Ou clonando diretamente na pasta global de plugins:

- **Windows (PowerShell):**
  ```powershell
  git clone https://github.com/rmgimenez/antigravity-quota-viewer- "$env:USERPROFILE\.gemini\config\plugins\quota-viewer"
  ```
- **macOS / Linux:**
  ```bash
  git clone https://github.com/rmgimenez/antigravity-quota-viewer- "$HOME/.gemini/config/plugins/quota-viewer"
  ```

### 2. Ativar a `statusLine` no `agy` (opcional)

Execute uma vez para configurar `~/.gemini/antigravity-cli/settings.json` automaticamente:

- **Windows (PowerShell):**
  ```powershell
  node "$env:USERPROFILE\.gemini\config\plugins\quota-viewer\scripts\quota.js" --setup-statusline
  ```
- **macOS / Linux:**
  ```bash
  node "$HOME/.gemini/config/plugins/quota-viewer/scripts/quota.js" --setup-statusline
  ```

## Uso

- **No chat do Antigravity:** digite `/cota` ou pergunte *"qual minha cota?"*.
- **No terminal:**
  - `node .../scripts/quota.js` — consulta ao vivo (e atualiza `quota_cache.json`)
  - `node .../scripts/quota.js --cache` — leitura instantânea do cache local
  - `node .../scripts/quota.js --statusline` — saída em uma linha para a `statusLine`
