# Mad Earth • Agente de produção de retratos 2.5D

## Missão

A **Rota Pixel (WebGL 2.5D · 540×720 · Channel Packing RGB lossless)** é a rota oficial de produção de retratos e cabelos do Mad Earth. A **Rota SVG** fica preservada apenas para manutenção ou quando o autor pedir vetorização explicitamente.

Para cabelo (e novas peças em pixel), siga as ações independentes abaixo:
- **Ação 1 (padrão):** gerar ou ajustar em pixels e entregar os 4 PNGs de revisão + montagem com dummy. **Pare aqui.**
- **Ação 2 (somente sob pedido “preparar pacote Pixel”):** separar máscaras PNG/WebP por função, montar o `*.pixel.zip` (com `manifest.json` e `motion.json` opcional) e validar no empacotador/Lab WebGL.
- **Rota SVG (somente sob pedido explícito “vetorizar”):** gerar SVGs editáveis por camada e ZIP vetorial.

O autor decide o que importar, ajustar e publicar pelo Lab (`game/public/labs/piloto-pixel.html`). Não altere o jogo (`game/src/`), o catálogo oficial, os presets ou o DNA sem pedido explícito. Nenhuma aprovação visual dispara conversão, empacotamento ou publicação automática.

Este arquivo orienta um agente com geração de imagem e ferramentas de processamento. Se alguma etapa estiver indisponível, identifique a etapa e entregue somente o que conseguiu produzir. Uma prancha raster sozinha fica em revisão.

## Como pedir

> Rode o agente de cabeça com a referência anexada. ID piloto_03. Entregue só a base para revisão.

> Rode o agente de boca usando o modelo 2 da prancha. ID boca_02. Quero as seis expressões com camada de batom.

Use a peça e a referência indicadas. Se houver várias anatomias e o pedido não identificar qual usar, peça a escolha. Com apenas uma, prossiga. Derive um ID estável em minúsculas, números e sublinhados se faltar o nome. Qualquer estilo pode ser usado em qualquer rosto. Gênero é no máximo uma etiqueta opcional de catálogo. Nunca use gênero para mudar encaixe, maquiagem ou conteúdo do pacote.

## Escolha uma entrega por pedido

| Pedido | Arquivos em svg/ | Escopo |
|---|---|---|
| Cabeça | head_base.svg, ear_left.svg, ear_right.svg, neck.svg, torso.svg | Uma anatomia neutra. Remova olhos, sobrancelhas, nariz, boca, cabelo, barba, marcas e adereços. Reconstrua a pele sob as peças removidas. |
| Boca | neutral.svg, surprise.svg, sad.svg, angry.svg, happy.svg, insane.svg | Seis poses do mesmo desenho. Cada pose tem sua própria máscara labial. |
| Olhos | open.svg, narrow.svg, wide.svg, blink.svg | Par por arquivo, com grupos left e right. O estado fechado substitui o aberto por cerca de 100 ms, sem íris ou pupilas visíveis. |
| Sobrancelhas | neutral.svg, raised.svg, sad.svg, angry.svg | Dois lados independentes por arquivo. Combine os lados para o insano. |
| Nariz | nose.svg | Uma base estática, com sombra e brilho próprios. |
| Cabelo | back.svg e/ou front.svg | Só as massas que existem no penteado. Preencha atrás do crânio para o giro. |

O pedido explícito de uma única peça ou pose vale sobre a tabela. Para uma cabeça já desenhada, use a imagem enviada. Não invente outros formatos. Reserve marcas e acessórios para pedidos futuros. Não desenhe disco, cenário, fome, suor, fuligem ou efeitos de corrida.

## Produção

Para cabelo, vá diretamente à seção “Cabelos e acessórios integrados”. Não avance automaticamente da preparação das imagens para a etapa 5.

1. Estude a referência neutra e marque o eixo, as âncoras e as áreas móveis antes do recorte. Preserve a assimetria, o desenho dos lábios e a espessura do traço. Se precisar de pesquisa visual, registre as fontes e use somente observações anatômicas.
2. Se faltar a arte da pose, gere a imagem usando a referência como guia. Para bocas, monte uma prancha de três colunas por duas linhas na ordem abaixo. Use frontal ortográfica, células iguais, margens livres, sem rótulos dentro da arte. Regere apenas as células inconsistentes.
3. Mantenha o estilo HQ adulto do Mad Earth. Use preto de peso variável, pontas finas, planos angulares, hachura direcional e luz superior à esquerda de quem olha. Separe a luz lateral recolorível. Evite degradês fotográficos.
4. Separe a imagem em máscaras. Remova apenas o fundo exterior. Preserve o branco dos dentes e da esclera. Feche a pele atrás das peças móveis. Evite desenhar a mesma hachura em duas partes. Se a seleção automática misturar regiões, corrija manualmente.
5. Vetorize cada máscara separadamente, com VTracer, Potrace ou desenho manual. Expanda os traços, simplifique sem perder os cantos e aplique as transformações às coordenadas. Monte os vetores em camadas e renderize novamente a partir dos SVGs finais para a inspeção.
6. Compare a montagem com a referência e faça os testes abaixo. Corrija vazamentos antes da entrega. Nunca declare validado o que não foi testado.

## Atuação e ordem das bocas

| Índice | Arquivo | Boca | Olhos e sobrancelhas na prévia |
|---|---|---|---|
| 0 | neutral | Repouso, sem sorriso forçado | Abertos, sobrancelhas neutras |
| 1 | surprise | O vertical relaxado | Arregalados, ambas elevadas |
| 2 | sad | Cantos para baixo | Semicerrados, miolo das sobrancelhas alto |
| 3 | angry | Dentes cerrados | Estreitos, miolo baixo e contraído |
| 4 | happy | Sorriso com cantos altos | Pálpebra inferior elevada, testa relaxada |
| 5 | insane | Sorriso amplo, assimétrico e tenso | Olhos abertos, uma sobrancelha elevada e outra contraída |

Desenhe o insano como pose própria. Não amplie mecanicamente o sorriso. Use a mesma âncora para todas as poses. O topo e os cantos podem se mover. Nunca recentre cada expressão pela caixa delimitadora.

## Contrato vetorial

- Canvas transparente com `viewBox="0 0 1080 1440"`. Use os mesmos eixos em todos os arquivos. Left e right significam esquerda e direita **da imagem**. Use grupos com IDs únicos e caminhos fechados. Para pares, use prefixos como left_ink e right_ink.
- Somente SVG local e estático. Sem bitmap incorporado, scripts, eventos, recursos remotos, texto, guias ou dependências de fontes. A peça precisa abrir sozinha no navegador e no editor. Aplique preenchimentos de prévia que possam ser substituídos.
- Camadas por função, apenas quando houver desenho. Use `base` para pele ou cabelo, `shade` para sombra, `shine` para brilho, `rim` para recorte lateral, `hatch` para hachuras e `ink` para o preto sólido. A pele termina sob o centro do traço, sem ultrapassar a borda. Não engrosse a tinta para esconder vazamentos.
- Olhos abertos têm esclera, contorno e abertura de recorte separados. Mantenha íris e pupila independentes. Sobrancelhas ficam fora do olho. A piscada contém só os traços fechados e cílios do estilo.
- Na boca, empilhe `lip`, `shade`, `shine`, `cavity`, `teeth`, `tongue`, `hatch` e `ink`. O grupo `lip` reúne os contornos fechados dos dois lábios daquela pose. Recorte o interior. Não pinte dentes, língua, gengiva, pele, sombra sob o queixo ou espaços entre dentes. Não use uma elipse comum. Batom é uma cor opcional aplicada à máscara pelo Lab. Não gere outra boca para cada cor. Se faltar máscara, marque a pose para revisão.
- Use como referência o guia `game/public/portraits/COMO_CRIAR_ASSETS.md` e o gabarito `game/public/portraits/templates/TEMPLATE_PILOTO_24D.svg`. O nome 24D foi preservado por compatibilidade. Remova fundo e guias ao exportar.

| Região | Coordenadas de referência em unidades SVG |
|---|---|
| Eixo, topo, queixo | x 540, y 180, y 1045 a 1110 |
| Sobrancelhas | (395,565) e (685,565) |
| Pupilas | (405,626) e (675,626) |
| Nariz | x 454 a 626, y 600 a 836 |
| Boca | âncora (540,876), zona x 348 a 732 e y 836 a 1030 |
| Orelhas | x 135 a 250 e 830 a 945, y 540 a 850 |
| Pescoço | subir até y 800 a 820 atrás da mandíbula e descer atrás do tronco até y 1310 |

Preserve a anatomia aprovada dentro do gabarito. No pescoço mantenha apenas o cilindro e os tendões. O torso carrega ombros, trapézios e clavículas e continua atrás do pescoço. Confira a sobreposição com o crânio inclinado e o tronco parado.

## Pacote para revisão

Entregue uma pasta ou ZIP com o ID do modelo, contendo `svg/`, `preview.png` e `manifest.json`. Mantenha os intermediários fora de svg/. Renderize a prévia a partir dos arquivos entregues. Na prancha de bocas, mostre cada pose em cor natural e com batom vivo lado a lado.

O importador da Biblioteca usa o manifesto v1. Tamanho máximo de 2 MB por SVG ou manifesto, 10 MB por ZIP, 100 entradas e 24 MB descompactados. Use UTF-8 e IDs de até 64 caracteres. O Lab gera as miniaturas dos próprios vetores e salva o conjunto como rascunho local. Para importar um SVG avulso, escolha a categoria e a pose no Lab.

| category | pose por arquivo |
|---|---|
| head | head_base, ear_left, ear_right, neck, torso |
| mouth | neutral, surprise, sad, angry, happy, insane |
| eyes | open, narrow, wide, blink |
| brows | neutral, raised, sad, angry |
| nose | nose |
| hair | front, back |
| ears, neck ou torso | ear_left e ear_right para ears, neck ou torso para as demais |

Em cada arquivo use caminhos fechados em grupos nomeados. Converta formas em caminhos e remova metadados do editor e estilos externos. Liste em layers só as funções presentes, sem repetir o nome por lado. Toda peça tem ink. Cabeça, orelhas, pescoço, tronco e cabelo também têm base. Use lip em todas as bocas. Para olhos e sobrancelhas use grupos left e right ou prefixos left_ e right_. Nos olhos abertos inclua sclera, iris e pupil de cada lado. Na piscada remova essas três camadas. Revise o alinhamento em cada pose.

 Este exemplo mostra um pedido de uma única pose. Substitua as medidas pelas coordenadas lidas no desenho. Repita uma entrada por arquivo. Registre top e os dois cantos somente para bocas.

```json
{
  "version": 1,
  "id": "boca_02",
  "category": "mouth",
  "viewBox": [0, 0, 1080, 1440],
  "preview": "preview.png",
  "files": [
    {
      "path": "svg/neutral.svg",
      "pose": "neutral",
      "anchor": [540, 876],
      "top": 866,
      "leftCorner": [408, 917],
      "rightCorner": [671, 914],
      "layers": ["lip", "shade", "shine", "ink"],
      "qa": "revisar",
      "notes": "Aguardando revisão visual do autor."
    }
  ]
}
```

## Aceite

- Abra cada SVG. Confira fundo transparente sobre branco e preto, silhueta ampliada, ausência de rebarbas e leitura em 64, 96 e 128 px de largura.
- Compare frente, laterais e diagonais em montagem, sem buracos, saltos ou duplicação de traço. Teste pelo menos dois tons de pele. Em peças intercambiáveis, confira Brawler e Valkyrie quando disponíveis.
- Nas bocas, alterne todas as poses com batom desligado, claro e escuro. A área recolorida deve acompanhar os lábios sem atravessar a abertura. Confira especialmente dentes cerrados e sorriso aberto. A cor deve acompanhar o desenho em movimento.
- Confirme que todos os caminhos e as camadas do manifesto existem. Classifique cada arquivo como `aprovado`, `revisar` ou `regenerar`. A aprovação técnica não autoriza publicação. Liste qualquer teste pendente e aguarde a revisão do autor.

## Cabelos e acessórios integrados

### Ação 1 — gerar ou ajustar cabelo em pixels

1. Identifique a linha e a coluna da referência, contando da esquerda para a direita. Isole apenas o corte escolhido. Preserve orientação, assimetria, proporções, divisão de cores e acessórios presos ao cabelo. Exclua elementos vizinhos, brincos, piercings de orelha e roupa.
2. Use o dummy semitransparente da cabeça oficial compatível como guia temporário, em vista frontal na prancha de 1080 × 1440. Alinhe topo, têmporas, franja e nuca. Mantenha espaço para coques, tranças e pontas. Redesenhe em alta resolução sem esticar o recorte para preencher a tela.
3. Aplique a linguagem dos apresentadores do Mad Earth. Priorize silhueta legível em miniatura, massas de cor chapada, contorno preto de peso variável, pontas finas, sombras angulares e brilhos recortados. Concentre hachuras direcionais nas sombras. Evite fios em excesso, ruído, textura de papel e degradês.
4. Oculte o guia. Remova pele, contorno da cabeça, traços faciais, orelhas, pescoço e fundo, inclusive entre as mechas. Em áreas raspadas, deixe a pele do piloto aparecer pela transparência. Confira sobre fundo claro e escuro.
5. Após o upscale, gere a prévia do cabelo isolado e faça a divisão em pixels descrita abaixo. Preserve a transparência e o alinhamento com o gabarito.

#### Separação obrigatória na prévia

- Separe por mechas inteiras seguindo as curvas da tinta e das sombras até as pontas. Evite cortes transversais e fragmentos soltos. Reconstrua a continuação oculta das mechas de trás sob a franja. Mostre frente, traseira e montagem na mesma escala antes da vetorização.
- Derive frente e traseira da mesma prévia em alta resolução. Preserve posição e escala. Coloque na frente as mechas que cobrem rosto ou ombros e atrás o volume que passa por trás do crânio e do tronco. Mantenha cada acessório junto da mecha que o sustenta.
- Reconstrua a massa traseira inteira onde existir cabelo, inclusive sob a cabeça e o pescoço. Feche a base com sobreposição suficiente para o giro. Evite recortes em forma de rosto e linhas pretas no limite oculto. Preserve os espaços intencionais entre tranças e fios soltos. Não invente nuca em cortes exclusivamente frontais.

Sempre mostre e entregue nesta ordem, inclusive após ajustes feitos pela IA

1. `preview.png` com o cabelo isolado após o upscale.
2. `front.png` com a frente isolada.
3. `back.png` com a traseira isolada e o preenchimento oculto.
4. `recortes.png` como única montagem da prévia, sempre com o dummy semitransparente da anatomia escolhida. Não gere montagem adicional com o rosto opaco. Use o PNG pronto em `portraits_refs/dummies/` (valkyrie.png, nara.png ou brawler.png). Monte de baixo para cima com back.png, molde e front.png em 1080 × 1440, sem redimensionar. O molde já tem preenchimento a 38% e contorno ciano. Mantenha os dois planos de cabelo em opacidade normal. Confira a continuidade de mechas atrás das orelhas, da nuca e dos ombros. Nunca incorpore o molde nos arquivos de cabelo ou no ZIP.

Mostre os planos lado a lado na mesma escala e disponibilize cada PNG separadamente para edição. Use 1080 × 1440, fundo transparente e a mesma origem nos três arquivos de arte. Não recorte as margens, não recentralize e não grave guias, textos ou anatomia nos planos. Se um plano não existir, identifique-o como ausente na comparação e entregue seu PNG transparente vazio. Em ajustes parciais, preserve o outro plano e atualize as prévias.

**Pare aqui.** Não gere SVGs intermediários ou finais nem ZIP vetorial. Aprovação, elogio, envio de arquivos, pedido de ajuste ou pedido genérico de produção completa não autorizam vetorização. Aguarde um pedido explícito separado, como “vetoriza esse cabelo”.

### Ação 2 — preparar pacote Pixel (padrão oficial WebGL 2.5D)

Execute **somente** quando o autor pedir explicitamente (ex.: “preparar pacote Pixel” ou “empacotar esse cabelo”). Aceite diretamente PNGs ou WebPs editados pelo autor no Affinity/editor externo ou por outra IA, sem exigir nova geração.

1. **Preservação fiel:** use a revisão mais recente de cada plano (se o autor reenviar só `back.png`, preserve o último `front.png`). Não refaça upscale, não redesenhe, não recentralize e mantenha o mesmo ID ao substituir uma versão.
2. **Base canônica `540×720`:** o catálogo, `rect`, pivôs 2.5D, `fit` e guias de `motion.json` operam em **`540×720`**. Se o artista entregar PNG/WebP em `1080×1440`, o importador do Lab reduz automaticamente para `540×720` com suavização de alta qualidade.

| Região (referência `540×720`) | Coordenadas |
|---|---|
| Eixo, topo, queixo | `x 270`, `y 90`, `y 522..555` |
| Sobrancelhas | `(198, 283)` e `(342, 283)` |
| Pupilas | `(202, 313)` e `(338, 313)` |
| Nariz | `x 227..313`, `y 300..418` |
| Boca | âncora `(270, 438)`, zona `x 174..366`, `y 418..515` |
| Orelhas | `x 68..125` e `415..472`, `y 270..425` |
| Pescoço | `y 400..655` (atrás da mandíbula até atrás do tronco) |

3. **Cor vs Movimento (regra de separação):**
   - **Só muda de cor ou acabamento** (ex.: mecha `secondary`, presilha `material1`, armação `material2`, vidro `material3`) → basta separar uma nova **máscara** na mesma peça. Não criar nova malha.
   - **Precisa balançar separado e revelar o que estava atrás** (ex.: tranças soltas, pontas longas independentes) → separar em **peças distintas** em `pieces[]` (`plane: "front" | "back"`, ordenadas por `order`) e pintar a área oculta na peça de trás.
   - **Cortes curtos/rígidos** (ex.: moicano, raspado) → manter `motion: null` (quad rígido de custo zero).
4. **Máscaras transparentes por função:** entregue um PNG (ou WebP) por função usando **a opacidade (alpha) como cobertura** (branco opaco = 100%, transparente = 0%, bordas anti-aliased preservadas; nunca fundo preto opaco). Para materiais sem referência inequívoca, mostre a sobreposição de regiões antes de fechar o pacote.
5. **Empacotamento oficial RGB lossless (`Alpha = 255`):**
   - Use exclusivamente o empacotador oficial do projeto (`game/public/portraits-pixel/engine/packer.js`, pelo Importador do Lab em `game/public/labs/piloto-pixel.html` ou pelo script em lote `portraits_refs/scripts/build_pixel_catalog_v2.mjs`). Não improvise conversores paralelos.
   - O empacotador calcula a caixa delimitadora comum (`rect`) da peça (+2 px), agrupa as camadas presentes de 3 em 3 nos canais **R, G, B** com **`Alpha = 255`** fixo (zero nos canais livres) em **WebP lossless** e valida ida-e-volta bit-a-bit (`maxDiff === 0`).
   - Ordem canônica das camadas: `base`, `secondary`, `tertiary` → `material1`, `material2`, `material3` → `shade`, `shine`, `rim` → `ink`, `hatch`.
   - Para bocas: `lip`, `cavity`, `teeth`, `tongue`, `shade`, `shine`, `ink`, `hatch`. Para olhos: `sclera`, `upperShadow`, `shade`, `shine`, `ink`.

#### Estrutura do pacote `*.pixel.zip`

```text
longo_trancas_01.pixel.zip
  manifest.json
  preview.png
  motion.json            # opcional — somente para cabelos com partes flexíveis
  source/
    front/franja/        base.png  shade.png  shine.png  ink.png
    back/massa/          base.png  shade.png  ink.png
    back/tranca_a/       base.png  material1.png  material2.png  shade.png  shine.png  ink.png
```

Para cabelos simples de plano único, também é aceito `source/front/{layer}.png` e `source/back/{layer}.png` (ou subir os PNG/WebP soltos diretamente no modal **Importar** do Lab, nomeados como `front_base.png`, `front_secondary.png`, `front_ink.png`, `back_base.png`, etc.). Nunca inclua o dummy nem `recortes.png` no ZIP.

```json
{
  "format": "mad-earth.pixel",
  "version": 1,
  "id": "longo_trancas_01",
  "name": "Longo com Tranças Laterais",
  "category": "hair",
  "gender": "F",
  "canvas": [540, 720],
  "maskSource": "alpha",
  "preview": "preview.png",
  "motion": "motion.json",
  "tags": ["punk"],
  "frequency": 1,
  "allowed": {
    "material1": ["gold", "bronze", "silver"],
    "material2": ["silver", "steel", "gold"]
  },
  "pieces": [
    {"id":"massa","plane":"back","order":0,"layers":["base","shade","ink"]},
    {"id":"tranca_a","plane":"back","order":1,"layers":["base","material1","material2","shade","shine","ink"]},
    {"id":"franja","plane":"front","order":0,"layers":["base","shade","shine","ink"]}
  ]
}
```

Exemplo de `motion.json` em coordenadas `540×720` (`type: "grid"` para massas longas; `type: "strand"` para tranças/dreads preservando comprimento dos segmentos; primeiro ponto de `guide` = raiz fixa):

```json
{
  "version": 1,
  "space": "540x720",
  "rigs": [
    {"id":"massa","piece":"massa","type":"grid","guide":[[176,181],[122,420],[160,678]],"pin":0.28,"reach":14,"frequencyHz":2.1,"dampingRatio":0.88},
    {"id":"tranca_a","piece":"tranca_a","type":"strand","guide":[[398,245],[408,425],[412,600]],"pin":0.16,"reach":18,"frequencyHz":2.9,"dampingRatio":0.72}
  ]
}
```

#### Validação e publicação no Lab WebGL (`piloto-pixel.html`)

- Importe o ZIP (ou PNG/WebP soltos) na aba **Biblioteca & Peças → ＋ Importar**.
- Confira nas **4 vistas (`Completo`, `Front`, `Back`, `Dummy`)** e sobre fundo claro, escuro e quadriculado.
- Use o **Inspetor de Canal RGB** e troque um canal por vez por uma cor gritante (`Neon` / ciano / magenta) para garantir zero vazamento entre cabelo, mecha e materiais.
- Teste giro automático a 125%, inversão brusca, repouso e "Só os olhos" (olhar isolado não deve puxar o cabelo; raiz não pode descolar).
- Ajuste **Nome**, **Reposicionamento (`Offset X / Y / Escala`)** ou **Guias de Malha** diretamente no editor (peças já publicadas continuam sempre editáveis sem quebrar o ID).
- A gravação definitiva em `game/public/portraits-pixel/` ocorre somente quando o autor clica em **`💾 Salvar no Projeto`** (rodando o Vite local `npm run dev`).

### Ação 3 — vetorizar cabelo existente (Rota SVG, somente sob pedido explícito)

- Execute somente quando o autor pedir explicitamente a vetorização. Aceite esta ação diretamente com PNGs editados pelo autor ou por outra IA, sem exigir uma nova geração ou aprovação.
- Use a versão mais recente de cada plano indicada pelo autor. Se ele reenviar só um, mantenha a última versão correspondente do outro. Se faltar um plano necessário ou houver dúvida sobre a versão ou o encaixe, peça apenas o que falta. Não deduza a separação a partir de uma montagem achatada.
- Preserve desenho, divisão, escala, posição, transparência e alterações manuais. Não refaça o upscale, não redesenhe nem redistribua mechas. Omita planos vazios do SVG e do manifesto. Mantenha o ID do corte ao substituir uma versão.
- Siga o contrato vetorial, valide o movimento e entregue o pacote para revisão. Compare o resultado com os PNGs usados. Corrija diferenças de conversão. Se a correção exigir alterar o desenho original, sinalize para revisão em pixels.
- Revise a traseira isolada e depois a montagem. Em cada plano, separe base, mechas, materiais, sombra, luz, hachuras e tinta conforme o contrato vetorial. Para dois coques com presilhas, use base no cabelo principal, secondary nas pontas e material1 nas presilhas. Use shade e shine para o volume sem fixar a cor do cabelo.
- Teste no Lab sobre as cabeças compatíveis, no centro, nos quatro extremos a 125% e durante inversões com respiração e tremor. Confira raiz, frestas na nuca, pontas cortadas, acessórios deslocados e leitura em miniatura. Alterne cores claras e escuras e troque o material. Corrija falhas antes do ZIP. Se não puder testar no motor, marque revisar e informe a pendência.

### Arquivos e manifesto

Para category `hair`, entregue svg/front.svg para a franja e o volume dianteiro e svg/back.svg para a parte atrás da cabeça. Omita a parte ausente. Use o mesmo ID de estilo e a mesma prancha, sem recentralizar. Confira testa, orelhas e nuca no movimento 2.5D. Use grupos planos com id base e ink em cada SVG. Reserve secondary e tertiary para mechas opcionais. O jogo controla as cores.

Desenhe brincos, piercings e presilhas na própria variante da peça. Preserve o original e dê outro ID à variante. Separe as superfícies em material1, material2 e material3 conforme necessário. Repita o canal para compartilhar acabamento. Em allowed, limite apenas canais presentes. Opções disponíveis incluem gold, silver, bronze, steel, wood, white, black, beige e glass. O vidro já recebe transparência no jogo.

Tags e peso são opcionais no manifest.json. Use até oito tags de até 32 caracteres e frequency de 0.1 a 5 (padrão 1). Combine a mesma tag nas peças relacionadas, por exemplo piercing no nariz e na orelha. Cada peça anterior com alguma tag comum acrescenta um voto, até 3× o peso. Confira as camadas reais contra a lista e ajuste a âncora ao desenho. Exemplo de manifesto para um cabelo curto com presilha

```json
{"version":1,"id":"moicano_01","category":"hair","viewBox":[0,0,1080,1440],
 "tags":["punk"],"frequency":0.8,"allowed":{"material1":["gold","silver"]},
 "files":[{"path":"svg/front.svg","anchor":[540,320],"layers":["base","secondary","material1","ink"],"qa":"revisar"}]}
```
