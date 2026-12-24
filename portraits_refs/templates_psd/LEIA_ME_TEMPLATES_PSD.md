# Mad Earth · Templates PSD (`540×720`) para Affinity Photo / Photoshop

Todos os 9 arquivos desta pasta já estão na resolução canônica do motor WebGL 2.5D (**`540×720`**), com **réguas nativas**, os **3 dummies oficiais** (`_dummy_valkyrie`, `_dummy_nara`, `_dummy_brawler`) e os **modos de mesclagem reais** (`overlay` 56%/62%/85% e `multiply` 50%) para você pintar vendo exatamente o resultado do jogo.

## Regra de ouro para o seu Macro de Exportação
1. **Oculte/ignore** a pasta **`_GUIAS_NAO_EXPORTAR`**.
2. Exporte cada camada que tiver desenho como **PNG transparente em `540×720`** (sem recortar margens!) mantendo o **nome exato da camada** como nome do arquivo (ex.: `front_base.png`, `front_secondary.png`, `front_shade.png`, `front_ink.png`, `back_base.png`, etc.).
   - Camadas vazias (ex.: um cabelo sem `tertiary` ou sem `material2`) não precisam ser exportadas.
   - **Você NÃO precisa pintar as camadas de branco:** o importador do Lab lê a **opacidade (alpha)** de cada camada como máscara.
3. No Lab WebGL (`http://localhost:5173/labs/piloto-pixel.html`), vá em **Biblioteca & Peças → `＋ Importar`**, arraste todos os PNGs exportados de uma vez e clique em **Empacotar e Salvar**.

## Lista dos 9 templates
| Arquivo | Categoria no Lab | Estrutura de camadas |
|---|---|---|
| `01_cabelo.psd` | `hair` | `front` (`front_base`..`front_ink`) · `_GUIAS_NAO_EXPORTAR` *(no meio!)* · `back` (`back_base`..`back_ink`) |
| `02_rosto.psd` | `faces` | `base`, `shade`, `shine`, `rim`, `hatch`, `ink` |
| `03_ombros.psd` | `suits` | `base`, `material1`, `material2`, `shade`, `shine`, `rim`, `hatch`, `ink` |
| `04_pescoco.psd` | `necks` | `base`, `shade`, `shine`, `rim`, `hatch`, `ink` |
| `05_orelhas.psd` | `ears` | `left` (`left_base`..`left_ink`) · `right` (`right_base`..`right_rim`..`right_ink`) |
| `06_nariz.psd` | `noses` | `shade`, `shine`, `material1` *(piercing opcional)*, `ink` |
| `07_olhos.psd` | `eyes` | `open`, `narrow`, `wide` (`sclera`, `upperShadow`, `shade`, `shine`, `ink` × `left`/`right`) + `blink` (`ink`) |
| `08_sobrancelhas.psd` | `brows` | `neutral`, `raised`, `sad`, `angry` (`left_ink`, `right_ink`) |
| `09_boca.psd` | `mouths` | `neutral`, `surprise`, `sad`, `angry`, `happy`, `insane` (`lip`, `shade`, `shine`, `cavity`, `teeth`, `tongue`, `hatch`, `ink`) |
