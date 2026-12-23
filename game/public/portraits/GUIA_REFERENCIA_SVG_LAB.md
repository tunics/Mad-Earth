# Guia Completo de Referência — Assets SVG & Pacotes do Laboratório de Pilotos (2.5D)

> Documento gerado exclusivamente a partir da análise do código atual do Laboratório (`game/public/labs/*` e `game/public/portraits/*`). Nenhuma alteração de código foi aplicada.

---

## 1. Regras Universais para TODO Arquivo `.svg`

Todo SVG importado na aba **Biblioteca → ＋ Importar** (seja arquivo avulso `.svg` ou dentro de um `.zip`) passa pelo validador [pilot-svg.js](../labs/pilot-svg.js). Para ser aceito sem erro:

| Requisito | Regra exata exigida pelo Lab |
|---|---|
| **Codificação** | UTF-8 (`TextDecoder('utf-8', { fatal: true })`). |
| **Tamanho máximo** | **2 MB** por `.svg` (e **10 MB** por `.zip`, com até 24 MB descompactados e 100 entradas). |
| **Prancha (`viewBox`)** | Obrigatório `viewBox="0 0 1080 1440"` (proporção `3:4`). |
| **Tags permitidas** | Somente `<svg>`, `<g>`, `<path>`, `<title>`, `<desc>`, `<style>` (e `<defs>` **vazio**, `<metadata>`, `sodipodi:namedview` são ignorados). |
| **Tags proibidas** | `<circle>`, `<rect>`, `<ellipse>`, `<polygon>`, `<polyline>`, `<line>`, `<image>`, `<text>`, `<use>`, `<clipPath>`, `<mask>`, `<filter>`, `<linearGradient>`, `<radialGradient>`, `<svg>` aninhado. **Converta todas as formas e traços em curvas fechadas (`<path>`).** |
| **Caminhos (`d`)** | Todo `<path>` deve começar com `M` ou `m`, conter números e **terminar obrigatoriamente com `Z` ou `z`** (caminhos fechados). |
| **Traço (`stroke`)** | **Não permitido** (`stroke` só é aceito se for `none`). Contornos precisam ser expandidos em preenchimento (`Expand / Convert to Curves`). |
| **Atributos proibidos** | `filter`, `mask`, `clip-path`, `display`, `visibility`, `marker-start`, `marker-mid`, `marker-end`, qualquer `on*`, `href`, `xml:base`. |
| **Complexidade máxima** | Até **6.000 nós** no SVG e profundidade máxima de **32 níveis** de grupos aninhados. |
| **IDs** | Não pode haver `id` repetido no mesmo arquivo. Caracteres aceitos em `id`/`class`: `[\w .-]+`. |
| **Guia proibida** | O grupo `id="99_GUIAS_NAO_EXPORTAR"` bloqueia a importação (remova ou delete antes de exportar). |
| **Cores no arquivo** | Aceita `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb(r,g,b)` (Affinity), `black`, `white`, `none`, `var(--nome)`. **Obs.:** ao importar, o Lab **remove** `fill`, `opacity`, `mix-blend-mode` e `style` dos caminhos e aplica as cores/efeitos automaticamente pela camada via [art-css.js](./engine/art-css.js)! |
| **Estilos `<style>`** | Se existir `<style>`, só aceita `:root{--nome:#rrggbb;...}` (sem CSS arbitrário nem `<?xml-stylesheet?>`). |
| **Exportação Affinity / Inkscape** | A DTD padrão SVG 1.1 do Affinity é limpa automaticamente. Atributos `affinity:id`, `serif:id` e `inkscape:label` são lidos como fallback se o grupo não tiver `id`, **desde que** o rótulo seja `left`, `right`, ou termine em um nome de camada válido. |

---

## 2. Dicionário Oficial de Camadas Aceitas no SVG

### Como o Lab descobre a camada de cada `<path>`
Em `inspectSvg()` ([pilot-svg.js:132-146](../labs/pilot-svg.js#L132-L146)), o validador sobe do `<path>` até a raiz `<svg>` procurando:
1. O **último token após `_`** do `id` em minúsculas — ex.: `head_base_shade` → `shade`, `mouth_ink` → `ink`, `brows_left_ink` → `ink`, `01_base` → `base`.
2. Se não achar no `id`, procura o mesmo padrão em `class` do elemento ou dos grupos pais.
3. **Todo `<path>` precisa pertencer a uma camada válida** — caso contrário falha com `"Caminho sem camada"`.

### Tabela das 16 camadas válidas (+ 3 aliases)

| Nome da camada (token final) | Aliases aceitos | Cor aplicada pelo motor (`art-css.js`) | Blend / Opacidade | Controle no Lab (Inspeção) | Uso principal |
|---|---|---|---|---|---|
| **`base`** | — | Depende da categoria:<br>• `hair` → `var(--hair)`<br>• `head`/`neck`/`torso`/`ears` → `var(--skin)`<br>• *(ver Inconsistência #1)* | `normal` / `1` | Visibilidade: **Cor base** | Silhueta sólida de fundo da peça (cabeça, pescoço, tronco, orelhas, cabelo). |
| **`ink`** | `black`, `line` | `var(--ink, #100b13)` | `normal` / `1` | Visibilidade: **Preto sólido** | Contornos principais, delineado, traços de nanquim. |
| **`shade`** | — | `#000000` | `overlay` / `0.56 × --contrast` | Slider **Sombras** + Visib. **Sombras** | Planos de sombra sobre pele, cabelo ou lábios. |
| **`shine`** | — | `#ffffff` | `overlay` / `0.62 × --gloss` | Slider **Brilho** + Visib. **Brilhos** | Brilhos especulares (testa, nariz, lábio, cabelo, olho). |
| **`rim`** | `edge` | `var(--rim, #ff28b6)` | `overlay` / `0.85 × --power` | Slider **Intensidade da luz** + Presets de pista + Visib. **Luz lateral** | Luz de recorte lateral (ambientação). |
| **`hatch`** | — | `var(--ink, #100b13)` | `normal` / `var(--density, 1)` | Slider **Hachuras** + Visib. **Hachuras** | Hachuras de quadrinho separadas do contorno sólido. |
| **`lip`** | — | `var(--lip, #b85c4a)` | `multiply` / `0.36` (natural) ou `0.72` (com Batom) | Checkbox/Cor **Batom** + Visib. **Cor base** | Área dos lábios na boca (sem pele ao redor). |
| **`cavity`** | — | `#421625` | `normal` / `1` | Visibilidade: **Cor base** | Interior escuro da boca aberta. |
| **`teeth`** | — | `#fff2d6` | `normal` / `1` | Visibilidade: **Cor base** | Dentes da boca. |
| **`tongue`** | — | `#b5483d` | `normal` / `1` | Visibilidade: **Cor base** | Língua da boca aberta. |
| **`sclera`** | — | `#fcf6ea` | `normal` / `1` | Visibilidade: **Cor base** | Branco do olho (também usado como máscara de recorte da íris se não houver `clip`). |
| **`iris`** | — | `var(--iris, #7a4522)` | `normal` / `1` | Cor **Íris** + Visib. **Cor base** | Íris colorida móvel (recebe movimento do olhar). |
| **`pupil`** | — | `var(--ink, #100b13)` | `normal` / `1` | Visibilidade: **Preto sólido** | Pupila preta móvel (acompanha a íris no olhar). |
| **`clip`** | — | *(ver Inconsistência #4)* | Recorte `<clipPath>` da abertura do olho | — | Opcional em olhos: define a janela de recorte exata da íris/pupila (substitui `sclera` no `<clipPath>`). |
| **`socket`** | — | `#000000` | `overlay` / `0.56 × --contrast` | Slider **Sombras** + Visib. **Sombras** | Sombra orbital / pálpebra dos olhos. |
| **`lash`** | — | `var(--ink, #100b13)` | `normal` / `1` | Visibilidade: **Preto sólido** | Cílios / delineado dos olhos. |

### Como funcionam os grupos `left` e `right` (obrigatórios em `eyes` e `brows`)
Em [pilot-svg.js:138-140](../labs/pilot-svg.js#L138-L140), o lado do caminho é detectado **pelo `id`** de qualquer elemento na cadeia (o próprio `<path>` ou um `<g>` pai):
- Regex exata: `/(?:^|_)(left|right)(?:_|$)/` (**minúsculas exatas**: `left` ou `right`).
- Formatos válidos:
  - Grupo pai `<g id="left">` contendo `<g id="left_ink">` (ou `<g id="brows_left_ink">`), e `<g id="right">` contendo `<g id="right_ink">`.
  - Ou grupos planos diretamente com lado + camada no `id`: `<g id="left_ink">`, `<g id="right_ink">`, `<g id="eyes_left_sclera">`, `<g id="eyes_right_iris">`.
- **Proibido:** um mesmo caminho ter um ancestral `left` e outro `right` (`"Um caminho pertence aos dois lados"`).
- **Atenção no Affinity / Inkscape:** se usar um grupo pai só para o lado sem `id` explícito, nomeie exatamente `left` e `right` (não `brows_left`), pois o fallback de rótulo em [pilot-svg.js:90](../labs/pilot-svg.js#L90) só promove `affinity:id`/`serif:id`/`inkscape:label` se o rótulo for exatamente `left`/`right` ou terminar em nome de camada válida!

---

## 3. Guia por Tipo de Asset (Todas as 9 Categorias do Lab)

Resumo rápido das categorias definidas em [pilot-package.js:3-13](../labs/pilot-package.js#L3-L13) e [pilot-svg.js:187-203](../labs/pilot-svg.js#L187-L203):

| Categoria (`manifest.category`) | Slot no Rig | Roles / Poses aceitas | Exige `left` e `right`? | Camadas obrigatórias | Camadas opcionais comuns |
|---|---|---|---|---|---|
| **`head`** *(pacote completo)* | `face` + `headgear` + `neck` + `suit` | `head_base`, `ear_left`, `ear_right`, `neck`, `torso` | Não *(orelhas são arquivos separados)* | `base`, `ink` *(em cada arquivo)* | `shade`, `shine`, `hatch`, `rim` |
| **`ears`** | `headgear` | `ear_left`, `ear_right` | Não *(1 arquivo por orelha)* | `base`, `ink` | `shade`, `shine`, `hatch`, `rim` *(em `ear_right`)* |
| **`neck`** | `neck` | `neck` | Não | `base`, `ink` | `shade`, `shine`, `hatch`, `rim` |
| **`torso`** | `suit` | `torso` | Não | `base`, `ink` | `shade`, `shine`, `hatch`, `rim` |
| **`hair`** | `hair` | `back`, `front` | Não | `base`, `ink` | `shade`, `shine`, `hatch`, `rim` |
| **`nose`** | `nose` | `nose` | Não | `ink` | `shade`, `shine`, `hatch`, `rim` *(sem `base`!)* |
| **`brows`** | `brows` | `neutral`, `raised`, `sad`, `angry` | **SIM** (`left` e `right` no mesmo SVG) | `ink` *(em `left` e `right`)* | `shade`, `shine`, `hatch` |
| **`eyes`** | `eyes` | `open`, `narrow`, `wide`, `blink` | **SIM** (`left` e `right` no mesmo SVG) | • `open`/`narrow`/`wide`: `ink`, `sclera`, `iris`, `pupil` *(em `left` e `right`)*<br>• `blink`: **somente** `ink` *(proíbe `sclera`/`iris`/`pupil`!)* | `socket`, `shade`, `shine`, `lash`, `hatch`, `clip` |
| **`mouth`** | `mouth` | `neutral`, `surprise`, `sad`, `angry`, `happy`, `insane` | Não | `ink`, `lip` | `shade`, `shine`, `cavity`, `teeth`, `tongue`, `hatch` |

---

### 3.1. Cabeça / Pacote Corporal (`category: "head"`)
Agrupa o corpo base completo em um único `.zip` (como o exemplo [valkyrie_hq.zip](../labs/valkyrie_hq.zip)). Ao publicar na Biblioteca, `splitModel()` separa automaticamente os arquivos nos 4 slots (`face`, `headgear`, `neck`, `suit`).
- **Arquivos/roles aceitos:** `head_base.svg`, `ear_left.svg`, `ear_right.svg`, `neck.svg`, `torso.svg`.
- **Âncoras padrão:** `head_base: [540, 626]`, `ear_left: [246, 660]`, `ear_right: [834, 660]`, `neck: [540, 1000]`, `torso: [540, 1240]`.
- **Como `head_base` é montado no rig (`pilot-fit-render.js:66-81`):**
  - `base` + `ink` formam o `#mask` (recorte do rosto).
  - `base` entra em `faceOutline` (cor `--skin`).
  - `shade`, `shine`, `hatch`, `ink` entram em `faceShading`.
  - `rim` entra em `edgeface` (e espelha ao trocar Luz de recorte Direita ↔ Esquerda).

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="head_base_base"><path d="M...Z"/></g>
  <g id="head_base_shade"><path d="M...Z"/></g>
  <g id="head_base_shine"><path d="M...Z"/></g>
  <g id="head_base_hatch"><path d="M...Z"/></g>
  <g id="head_base_ink"><path d="M...Z"/></g>
  <g id="head_base_rim"><path d="M...Z"/></g>
</svg>
```

---

### 3.2. Orelhas (`category: "ears"`, slot `headgear`)
- **Roles (2 arquivos obrigatórios para publicar):** `ear_left` (`[246, 660]`) e `ear_right` (`[834, 660]`).
- **Camadas obrigatórias:** `base` (cor `--skin`) e `ink`.
- **Camadas opcionais:** `shade`, `shine`, `hatch`, `rim` (tipicamente na `ear_right`).
- **Regra anatômica:** estender `~15–18px` para dentro da lateral da cabeça (ficam atrás do rosto no Z-order) para nunca abrir fresta no giro 2.5D.

```xml
<!-- svg/ear_right.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="ear_right_base"><path d="M...Z"/></g>
  <g id="ear_right_shade"><path d="M...Z"/></g>
  <g id="ear_right_shine"><path d="M...Z"/></g>
  <g id="ear_right_ink"><path d="M...Z"/></g>
  <g id="ear_right_rim"><path d="M...Z"/></g>
</svg>
```

---

### 3.3. Pescoço (`category: "neck"`, slot `neck`)
- **Role única:** `neck` (`anchor: [540, 1000]`).
- **Camadas obrigatórias:** `base` (`--skin`) e `ink`.
- **Camadas opcionais:** `shade`, `shine`, `hatch`, `rim`.
- **Regra anatômica:** apenas o cilindro vertical + tendões esternocleidomastóideos, subindo até `y ≈ 800..820` por trás da mandíbula e fechando em U suave na fúrcula esternal — **sem pegar ombros nem clavículas**.
- **Pivô de rotação/inclinação no rig (`rig.js:464`):** `(540, 1240)`.

```xml
<!-- svg/neck.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="neck_base"><path d="M...Z"/></g>
  <g id="neck_shade"><path d="M...Z"/></g>
  <g id="neck_shine"><path d="M...Z"/></g>
  <g id="neck_hatch"><path d="M...Z"/></g>
  <g id="neck_ink"><path d="M...Z"/></g>
  <g id="neck_rim"><path d="M...Z"/></g>
</svg>
```

---

### 3.4. Tronco e Uniforme (`category: "torso"`, slot `suit`)
- **Role única:** `torso` (`anchor: [540, 1240]`).
- **Camadas obrigatórias:** `base` e `ink`.
- **Camadas opcionais:** `shade`, `shine`, `hatch`, `rim`.
- **Regra anatômica:** dono exclusivo dos ombros, trapézios contínuos (sem corte reto atrás do pescoço) e clavículas (*ossinhos do ombro*), mantendo a área central atrás do pescoço limpa (sem hachura duplicada).
- **Atenção:** hoje o importador pinta `base` de `torso` com `--skin` *(ver Inconsistência #1 na Seção 6)*.

---

### 3.5. Cabelo (`category: "hair"`, slot `hair`)
- **Roles (2 camadas de profundidade):**
  - `back` (`anchor: [540, 560]`) → entra em `backHair` (**atrás de tudo**: atrás de tronco, pescoço e cabeça).
  - `front` (`anchor: [540, 349]`) → entra em `crown` (**na frente** da testa/crânio).
- **Camadas obrigatórias:** `base` (recebe automaticamente `var(--hair)`) e `ink`.
- **Camadas opcionais:** `shade`, `shine`, `hatch`, `rim`.
- **Atenção:** o validador de ZIP aceita cabelo parcial (só `front`), mas a publicação na Biblioteca hoje exige ambos os roles *(ver Inconsistência #6 na Seção 6)*.

```xml
<!-- svg/front.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="front_base"><path d="M...Z"/></g>
  <g id="front_shade"><path d="M...Z"/></g>
  <g id="front_shine"><path d="M...Z"/></g>
  <g id="front_ink"><path d="M...Z"/></g>
  <g id="front_rim"><path d="M...Z"/></g>
</svg>
```

---

### 3.6. Nariz (`category: "nose"`, slot `nose`)
- **Role única:** `nose` (`anchor: [540, 642]`, pivô de projeção no rig em `(540, 642)`).
- **Camadas obrigatórias:** `ink`.
- **Camadas opcionais:** `shade`, `shine`, `hatch`, `rim`.
- **Regra importante:** **NÃO** incluir `base` de pele (a pele vem da cabeça por baixo, garantindo transição invisível em qualquer tom de pele).

```xml
<!-- svg/nose.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="nose_shade"><path d="M...Z"/></g>
  <g id="nose_shine"><path d="M...Z"/></g>
  <g id="nose_hatch"><path d="M...Z"/></g>
  <g id="nose_ink"><path d="M...Z"/></g>
</svg>
```

---

### 3.7. Sobrancelhas (`category: "brows"`, slot `brows`)
- **Roles / Poses (4 arquivos):**
  - `neutral` (Padrão / Feliz)
  - `raised` (Surpreso + lado esquerdo de Insano)
  - `sad` (Triste)
  - `angry` (Furioso + lado direito de Insano)
- **Âncora padrão:** `[540, 565]` *(pivôs individuais no rig em `(395, 574)` e `(685, 574)`)*.
- **Obrigatório ter grupos `left` e `right` no mesmo SVG**, cada um contendo pelo menos `ink`!
- **Camadas opcionais:** `shade`, `shine`, `hatch`.

```xml
<!-- svg/neutral.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="left">
    <g id="left_ink"><path d="M...Z"/></g>
  </g>
  <g id="right">
    <g id="right_ink"><path d="M...Z"/></g>
  </g>
</svg>
```
*(Também funciona sem aninhamento duplo usando diretamente `<g id="brows_left_ink">` e `<g id="brows_right_ink">`.)*

---

### 3.8. Olhos (`category: "eyes"`, slot `eyes`)
- **Roles / Poses (4 arquivos):**
  - `open` (Padrão)
  - `narrow` (Semicerrados — usado em Triste, Furioso, Feliz)
  - `wide` (Arregalados — usado em Surpreso, Insano)
  - `blink` (Piscada — olho fechado)
- **Âncora padrão:** `[540, 626]` *(centros típicos das pupilas em `(405, 626)` e `(675, 626)`)*.
- **Obrigatório ter grupos `left` e `right` no mesmo SVG!**
- **Camadas obrigatórias em `open`, `narrow`, `wide` (em AMBOS `left` e `right`):**
  1. `sclera` — branco do olho (também vira `<clipPath>` automático da íris se não existir `clip`).
  2. `iris` — íris colorida (`var(--iris)`), que se move no olhar.
  3. `pupil` — pupila preta, que se move junto com `iris` dentro do recorte.
  4. `ink` — contornos / pálpebra.
- **Camadas opcionais em `open`, `narrow`, `wide`:**
  - `clip` — recorte explícito da abertura ocular (se presente, substitui `sclera` como `<clipPath>`).
  - `socket` ou `shade` — sombra orbital / pálpebra em `overlay`.
  - `shine` — brilho em `overlay` (ex.: reflexo ou iluminação da pálpebra).
  - `lash` — cílios / delineado.
  - `hatch` — hachuras orbitais.
- **Regra especial para `blink` (Piscada):**
  - Obrigatório: `ink` (em `left` e `right`).
  - **PROIBIDO:** não pode conter `sclera`, `iris` nem `pupil` (`"A piscada deve conter somente o olho fechado"`).
  - Opcionais permitidos: `lash`, `shade`, `socket`, `shine`, `hatch`.

```xml
<!-- svg/open.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="left">
    <g id="left_sclera"><path d="M...Z"/></g>
    <g id="left_iris"><path d="M...Z"/></g>
    <g id="left_pupil"><path d="M...Z"/></g>
    <g id="left_socket"><path d="M...Z"/></g>
    <g id="left_shine"><path d="M...Z"/></g>
    <g id="left_lash"><path d="M...Z"/></g>
    <g id="left_ink"><path d="M...Z"/></g>
  </g>
  <g id="right">
    <g id="right_sclera"><path d="M...Z"/></g>
    <g id="right_iris"><path d="M...Z"/></g>
    <g id="right_pupil"><path d="M...Z"/></g>
    <g id="right_socket"><path d="M...Z"/></g>
    <g id="right_shine"><path d="M...Z"/></g>
    <g id="right_lash"><path d="M...Z"/></g>
    <g id="right_ink"><path d="M...Z"/></g>
  </g>
</svg>
```

---

### 3.9. Boca (`category: "mouth"`, slot `mouth`)
- **Roles / Poses (6 arquivos):**
  - `neutral` (Padrão)
  - `surprise` (Surpreso)
  - `sad` (Triste)
  - `angry` (Furioso)
  - `happy` (Feliz)
  - `insane` (Insano)
- **Âncora padrão:** `[540, 876]`.
- **Camadas obrigatórias:** `lip` (área labial que recebe tom natural ou Batom) e `ink`.
- **Camadas opcionais (na ordem visual recomendada de trás → frente):**
  1. `lip` (lábios, `multiply`)
  2. `shade` (sombras em `overlay`)
  3. `shine` (brilho labial em `overlay`)
  4. `cavity` (fundo escuro da boca aberta, `#421625`)
  5. `teeth` (dentes, `#fff2d6`)
  6. `tongue` (língua, `#b5483d`)
  7. `hatch` (hachuras sob o lábio inferior)
  8. `ink` (contorno preto final)
- **Campos extras obrigatórios no `manifest.json` para `mouth`:**
  - `top`: número entre `0` e `1440` (altura Y do lábio superior).
  - `leftCorner`: `[x, y]` do canto esquerdo da boca.
  - `rightCorner`: `[x, y]` do canto direito da boca (com `leftCorner[0] < rightCorner[0]`).

```xml
<!-- svg/happy.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440">
  <g id="mouth_lip"><path d="M...Z"/></g>
  <g id="mouth_shade"><path d="M...Z"/></g>
  <g id="mouth_shine"><path d="M...Z"/></g>
  <g id="mouth_cavity"><path d="M...Z"/></g>
  <g id="mouth_teeth"><path d="M...Z"/></g>
  <g id="mouth_tongue"><path d="M...Z"/></g>
  <g id="mouth_hatch"><path d="M...Z"/></g>
  <g id="mouth_ink"><path d="M...Z"/></g>
</svg>
```

---

## 4. Formato do Pacote `.zip` e `manifest.json`

Regras exatas de [pilot-package.js](../labs/pilot-package.js):
- Deve existir **exatamente 1 `manifest.json`** no ZIP (na raiz ou dentro de uma subpasta única).
- Todos os SVGs do pacote devem estar dentro de `svg/*.svg` e **todos os `.svg` do ZIP precisam estar listados em `files`** (sem arquivos soltos fora do manifesto e sem poses repetidas).
- `id`: apenas `[a-z0-9_]`, de 1 a 64 caracteres (sem acentos, espaços ou maiúsculas).
- `version`: obrigatoriamente `1`.
- `viewBox`: obrigatoriamente `[0, 0, 1080, 1440]`.
- `category`: uma das 9 chaves (`head`, `mouth`, `eyes`, `brows`, `nose`, `hair`, `ears`, `neck`, `torso`).
- Cada item em `files`:
  - `path`: `"svg/<nome>.svg"`
  - `pose`: um dos roles da categoria (para `head`, `neck`, `ears`, `torso`, `nose`, `hair`, se o nome do arquivo já for o role, ex.: `svg/neck.svg`, o stem tem prioridade).
  - `anchor`: `[x, y]` dentro de `[0..1080, 0..1440]`.
  - `layers`: lista **exata** (sem duplicatas) das camadas presentes no SVG — **não pode sobrar camada no SVG fora do manifesto nem faltar camada do manifesto no SVG** ([pilot-svg.js:204-209](../labs/pilot-svg.js#L204-L209)).
  - `qa`: `"aprovado"`, `"revisar"` ou `"regenerar"`.
  - `notes` *(opcional)*: string livre.
  - Em `category: "mouth"`, também são obrigatórios `top`, `leftCorner` e `rightCorner`.

### Exemplo de `manifest.json` (para `category: "mouth"`)
```json
{
  "version": 1,
  "id": "boca_exemplo_hq",
  "category": "mouth",
  "viewBox": [0, 0, 1080, 1440],
  "files": [
    {
      "path": "svg/neutral.svg",
      "pose": "neutral",
      "anchor": [540, 876],
      "top": 864,
      "leftCorner": [426, 899],
      "rightCorner": [655, 899],
      "layers": ["lip", "shade", "shine", "ink"],
      "qa": "aprovado"
    }
  ]
}
```

### Sugestão automática no upload de `.svg` avulso (`pilot-import.js:46-55`)
Ao arrastar um único `.svg`, o Lab tenta adivinhar `category` e `pose` pelo nome do arquivo:
- `eyes_open.svg` → categoria `eyes`, pose `open`
- `brows_angry.svg` → categoria `brows`, pose `angry`
- `mouth_happy.svg` → categoria `mouth`, pose `happy`
- `head_base.svg` → categoria `head`, pose `head_base`
- `ear_left.svg` / `ear_right.svg` → categoria `ears`
- `neck.svg` → categoria `neck` | `torso.svg` → categoria `torso` | `nose.svg` → categoria `nose`
- `hair_front.svg` / `hair_back.svg` → categoria `hair`

---

## 5. Regras da Biblioteca & Publicação Local (`pilot-catalog.js` / `pilot-admin.js`)

- **Conjunto completo obrigatório para publicar:** todos os `roles` do slot precisam estar presentes no rascunho antes de liberar o botão **Publicar no catálogo** (ex.: 4 arquivos em `eyes`, 4 em `brows`, 6 em `mouth`, 2 em `ears`, 2 em `hair`).
- **Mínimo garantido no catálogo:** para todo slot (exceto `hair`), o catálogo local obriga manter **ao menos 1 modelo `M` e 1 modelo `F` publicados** ([pilot-catalog.js:39-45](../labs/pilot-catalog.js#L39-L45)).
- **ID reservado:** `bald` no slot `hair` é reservado à opção "Sem cabelo".
- **Exportação editável (`Baixar SVG`):** converte qualquer modelo (nativo ou publicado) para um SVG plano com cores sólidas computadas e grupos `<g id="<prefix>_<side>_<layer>">` prontos para abrir no Affinity/Inkscape sem efeitos que rasterizem.

---

## 6. Diagnóstico: Inconsistências Encontradas & Sugestões de Ajuste

> **Nenhuma alteração foi feita.** Abaixo estão todas as inconsistências reais detectadas na auditoria do código atual, ordenadas por impacto, para você decidir o que quer padronizar.

### Prioridade Alta (afetam importação ou renderização visual)

1. **`torso` não suporta cor de uniforme (`--suit`) nem camada frontal (`torsoFront`)**
   - **Onde:** [pilot-svg.js:156-162](../labs/pilot-svg.js#L156-L162), [art-css.js:2-6](./engine/art-css.js#L2-L6), [pilot-package.js:12](../labs/pilot-package.js#L12) e [pilot-fit-render.js:88-91](../labs/pilot-fit-render.js#L88-L91).
   - **Problema:** `paletteKey()` sempre mapeia `base` de `torso` para `skin` (`var(--skin)`). Não existe camada de tecido/macacão (`suit`) nem papel `torso_front` para golas/lapelas que passam na frente do pescoço (além disso, `paletteKey()` referencia `category === 'accessories'`, que não existe em `categories`).
   - **Sugestão:** adicionar a camada `suit` (ou `cloth`) em `pilot-svg.js` + `.me-art.suit{fill:var(--suit)}` em `art-css.js`, remover/registrar `accessories` de forma coerente e, opcionalmente, aceitar `torso_back` + `torso_front` em `torso`.

2. **Luz de recorte (`rim`) em `ear_right`, `neck` e `torso` importados não espelha ao mudar para "Esquerda"**
   - **Onde:** [pilot-fit-render.js:83-91](../labs/pilot-fit-render.js#L83-L91) vs [rig.js:360-364](./engine/rig.js#L360-L364) e [rig.js:525](./engine/rig.js#L525).
   - **Problema:** `head_base` separa `rim` em `edgeface` (que espelha quando `Luz de recorte = Esquerda`), mas `ear_right`, `neck` e `torso` jogam `rim` dentro de `cup1`, `neck` e `torsoBack` e limpam `cuplight` — fazendo a luz lateral ficar travada na direita nessas 3 peças.
   - **Sugestão:** em `mountDraft()`, separar `layer === 'rim'` de `ear_right`, `neck` e `torso` para `cuplight`, `neckrim` e `torsorim` (igual já é feito com `edgeface` em `head_base`).

3. **Cabelo curto (só `front.svg`) não pode ser publicado na Biblioteca**
   - **Onde:** [pilot-package.js:102](../labs/pilot-package.js#L102) e [pilot-import.js:112](../labs/pilot-import.js#L112) vs [pilot-catalog.js:8-11](../labs/pilot-catalog.js#L8-L11) e [pilot-admin.js:43-45](../labs/pilot-admin.js#L43-L45).
   - **Problema:** o importador libera `hair` parcial sem aviso (pensando em cortes curtos sem cabelo atrás), mas `missing('hair', entries)` exige **ambos** `back` e `front` para habilitar **Publicar no catálogo**.
   - **Sugestão:** em `pilot-catalog.js`, considerar `hair` completo quando tiver pelo menos 1 entre `back` ou `front` (e limpar o grupo ausente em `mountDraft()`).

4. **Camada `clip` dos olhos fica preta em miniaturas e no SVG editável**
   - **Onde:** [pilot-svg.js:6](../labs/pilot-svg.js#L6), [pilot-fit-render.js:121-125](../labs/pilot-fit-render.js#L121-L125) e [art-css.js](./engine/art-css.js).
   - **Problema:** `art-css.js` não define regra para `.me-art.clip`. Ao abrir a prévia de importação (`draftImage`), um path na camada `clip` é pintado com o `fill` padrão preto do SVG sobre o olho.
   - **Sugestão:** adicionar `.me-art.clip{fill:none}` em `art-css.js` (e dar uma cor guia semitransparente opcional apenas no `editableSvg`).

5. **Contração/dilatação da pupila (`pupilRadius`) não funciona em olhos importados**
   - **Onde:** [pilot-fit-render.js:131](../labs/pilot-fit-render.js#L131) vs [rig.js:296](./engine/rig.js#L296).
   - **Problema:** em olhos nativos, a pupila é `<circle class="core">`, então `Surpreso` (`r=6`) e `Insano` (`r=19`) redimensionam a pupila. Em olhos importados, a pupila é `<path class="me-art pupil">`, que ignora `pupilRadius`.
   - **Sugestão:** aplicar `scale(pupilRadius / 14)` ao redor do centro do bbox da camada `pupil` (ou separar `pupil` em subgrupo dedicado no `mountDraft`).

---

### Prioridade Média (atrito no fluxo de criação/edição no Affinity ou Inkscape)

6. **Fallback de rótulo do Affinity/Inkscape falha em grupos de lado com prefixo**
   - **Onde:** [pilot-svg.js:88-91](../labs/pilot-svg.js#L88-L91) vs [pilot-svg.js:138](../labs/pilot-svg.js#L138).
   - **Problema:** se um grupo pai no Affinity/Inkscape não tiver `id` e tiver rótulo `brows_left`, a linha 90 ignora o rótulo (porque `'left'` não está em `layers` e `'brows_left'` não bate com `/^(left|right)$/`), mesmo que a linha 138 aceite `brows_left`.
   - **Sugestão:** alinhar a linha 90 com a mesma regex da linha 138 (`/(?:^|_)(left|right)(?:_|$)/.test(label)`), e opcionalmente tornar a detecção de `left`/`right` case-insensitive (`i`) igual `layerName()`.

7. **Checkbox "Contorno" (`line`) no painel Inspeção não oculta `ink`**
   - **Onde:** [expressions.js:18](./engine/expressions.js#L18) e [rig.js:318](./engine/rig.js#L318) vs [pilot-svg.js:7](../labs/pilot-svg.js#L7).
   - **Problema:** na importação, `line` vira `ink` (`.me-art.ink`). No `rig.js:318`, `ink` está ligado a `black` (**Preto sólido**), enquanto `line` (**Contorno**) não tem nenhum alias — desmarcar "Contorno" não tem efeito visível nos modelos HQ/importados.
   - **Sugestão:** unificar `Contorno` e `Preto sólido` ou remover o checkbox redundante da UI se toda arte usar `.ink`/`.black`.

8. **Miniaturas da Biblioteca para `hair` (e `draftImage`) não têm recorte em `pilot-import.js` e passam `item.slot` em vez de `item.type`**
   - **Onde:** [pilot-import.js:6-10](../labs/pilot-import.js#L6-L10) e [pilot-library.js:22-23](../labs/pilot-library.js#L22-L23).
   - **Problema:** `crops` em `pilot-import.js` não tem entradas para `hair`, `front`, `back` nem `blink` (mostrando o frame inteiro `1080×1440` na miniatura). E `pilot-library.js:23` passa `item.slot` (`headgear`/`suit`) para `draftImage` em vez de `types[item.slot]` (`ears`/`torso`).
   - **Sugestão:** adicionar `hair`, `front`, `back` e `blink` em `crops` de `pilot-import.js` e passar `types[item.slot]` em `pilot-library.js:23`.

9. **SVGs de fábrica em `game/public/portraits/assets/` usam convenções diferentes entre si**
   - **Onde:** `assets/brows_sheet/*.svg`, `assets/eyes_sheet/*/*.svg`, `assets/noses_sheet/*.svg`, `assets/brawler_hq/*.svg`, `assets/valkyrie_hq/*.svg`, `assets/mouths_sheet/*/*.svg`.
   - **Problema:**
     - `brawler_hq`, `valkyrie_hq` e `mouths_sheet` já usam `<g id="<parte>_<camada>">` (compatíveis com o importador).
     - `brows_sheet/*.svg` empilha 7 poses num único arquivo com `display="none"` (rejeitado pelo importador) e sem grupos `left`/`right`.
     - `eyes_sheet/*/*.svg` não separa grupos `left`/`right` nem inclui `iris`/`pupil` (que vêm de `<circle>` em JS).
     - `noses_sheet/*.svg` usa `style="mix-blend-mode:overlay"` e `style="isolation:isolate"`, diferente do estilo limpo sem efeitos dos novos SVGs.
   - **Sugestão:** padronizar todos os scripts geradores (e `portraits_refs/`) para exportar sempre no mesmo formato limpo do importador (`1 arquivo por pose`, grupos `<g id="<prefix>_<side>_<layer>">` com cores sólidas), igual ao gerado por `editableSvg()`.

---

### Prioridade Baixa (documentação e alinhamento de coordenadas)

10. **`TEMPLATE_PILOTO_24D.svg` e `COMO_CRIAR_ASSETS.md` estão defasados em relação ao Lab 2.5D atual**
    - **Onde:** [TEMPLATE_PILOTO_24D.svg](./templates/TEMPLATE_PILOTO_24D.svg) e [COMO_CRIAR_ASSETS.md](./COMO_CRIAR_ASSETS.md).
    - **Divergências encontradas:**
      - Os nomes de grupos `01_back`..`16_headgear_front` do template não correspondem aos nomes de camada do importador (somente `12_mouth` já tem os subgrupos `lip`, `shade`, `shine`, `cavity`, `teeth`, `tongue`, `hatch`, `ink`).
      - Pivô de sobrancelha no template/docs está `y=565`, enquanto no `rig.js:518` já foi ajustado para `y=574`.
      - Os controles de **Nutrição**, **Marcas/Cicatrizes**, **Bigode/Barba** e os antigos **13 presets** foram simplificados no Lab 2.5D atual para **6 presets** (`Padrão`, `Surpreso`, `Triste`, `Furioso`, `Feliz`, `Insano`) e **4 efeitos** (`Suor`, `Veia pulsando`, `Tremor`, `Fuligem`), mas ainda existem parcialmente no código de `rig.js`/`marks.js`/`facialHair.js`.
    - **Sugestão:** criar um template por categoria (ou atualizar o template mestre) com a hierarquia exata aceita pelo `pilot-svg.js`, e decidir se `facialHair`/`marks` voltarão à UI ou serão arquivados.
