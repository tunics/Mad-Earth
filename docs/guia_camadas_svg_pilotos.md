# Mad Earth — grupos e camadas SVG dos pilotos

Guia de bancada para o Affinity. Cada tabela segue uma ordem sugerida **do topo para o fundo do painel**. Copie os nomes dos grupos. Crie somente camadas com desenho. **Obrigatório** indica o que o importador verifica em cada arquivo. Os opcionais são recomendações para aquela peça.

## Índice e arquivos por asset

| Seção | Asset | Categoria | Arquivos do estilo | Obrigatórios por arquivo |
|---|---|---|---|---|
| 1 | Cabeça | `head` | `head_base.svg` | `ink`, `base` |
| 2 | Orelha esquerda | `ears` | `ear_left.svg` | `ink`, `base` |
| 3 | Orelha direita | `ears` | `ear_right.svg` | `ink`, `base` |
| 4 | Pescoço | `neck` | `neck.svg` | `ink`, `base` |
| 5 | Tronco e uniforme | `torso` | `torso.svg` | `ink`, `base` |
| 6 | Nariz | `nose` | `nose.svg` | `ink` |
| 7 | Olhos abertos, estreitos e arregalados | `eyes` | `open.svg`, `narrow.svg`, `wide.svg` | `ink`, `sclera`, `iris`, `pupil` por lado |
| 8 | Piscada | `eyes` | `blink.svg` | `ink` por lado |
| 9 | Sobrancelhas | `brows` | `neutral.svg`, `raised.svg`, `sad.svg`, `angry.svg` | `ink` por lado |
| 10 | Boca | `mouth` | `neutral.svg`, `surprise.svg`, `sad.svg`, `angry.svg`, `happy.svg`, `insane.svg` | `ink`, `lip` |
| 11 | Cabelo frontal | `hair` | `front.svg` | `ink`, `base` |
| 12 | Cabelo traseiro | `hair` | `back.svg` | `ink`, `base` |

O pacote completo de cabeça usa a categoria `head` e reúne os cinco primeiros arquivos. Para cabelo, basta um dos planos quando o outro não existe. Guarde cada categoria em sua pasta para evitar colisões entre nomes de poses.

## 1. Cabeça

`head_base.svg`

Use só a anatomia neutra. Deixe olhos, sobrancelhas, nariz, boca, orelhas e cabelo em arquivos próprios. A base termina sob o centro do contorno.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `head_base_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `head_base_hatch` | Opcional | Hachuras com densidade ajustável |
| `head_base_rim` | Opcional | Luz colorida de recorte lateral |
| `head_base_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `head_base_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `head_base_base` | **Obrigatório** | Preenchimento com o tom de pele |

## 2. Orelha esquerda

`ear_left.svg`

Lado esquerdo da imagem. Inclua brincos na variante da orelha. O par usa dois arquivos.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `ear_left_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `ear_left_hatch` | Opcional | Hachuras com densidade ajustável |
| `ear_left_rim` | Opcional | Luz colorida de recorte lateral |
| `ear_left_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `ear_left_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `ear_left_material1` | Opcional | Argola (exemplo de material 1) |
| `ear_left_material2` | Opcional | Pedra (exemplo de material 2) |
| `ear_left_material3` | Opcional | Fecho (exemplo de material 3) |
| `ear_left_base` | **Obrigatório** | Preenchimento com o tom de pele |

## 3. Orelha direita

`ear_right.svg`

Lado direito da imagem. Inclua brincos na variante da orelha. O par usa dois arquivos.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `ear_right_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `ear_right_hatch` | Opcional | Hachuras com densidade ajustável |
| `ear_right_rim` | Opcional | Luz colorida de recorte lateral |
| `ear_right_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `ear_right_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `ear_right_material1` | Opcional | Argola (exemplo de material 1) |
| `ear_right_material2` | Opcional | Pedra (exemplo de material 2) |
| `ear_right_material3` | Opcional | Fecho (exemplo de material 3) |
| `ear_right_base` | **Obrigatório** | Preenchimento com o tom de pele |

## 4. Pescoço

`neck.svg`

Desenhe o pescoço e os tendões. Reserve os ombros e trapézios para o tronco.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `neck_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `neck_hatch` | Opcional | Hachuras com densidade ajustável |
| `neck_rim` | Opcional | Luz colorida de recorte lateral |
| `neck_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `neck_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `neck_base` | **Obrigatório** | Preenchimento com o tom de pele |

## 5. Tronco e uniforme

`torso.svg`

Inclua ombros, trapézios e clavículas. A base recebe a cor da pele. Use materiais para partes coloridas do uniforme.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `torso_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `torso_hatch` | Opcional | Hachuras com densidade ajustável |
| `torso_rim` | Opcional | Luz colorida de recorte lateral |
| `torso_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `torso_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `torso_material1` | Opcional | Tecido (exemplo de material 1) |
| `torso_material2` | Opcional | Placa (exemplo de material 2) |
| `torso_material3` | Opcional | Fivela (exemplo de material 3) |
| `torso_base` | **Obrigatório** | Preenchimento com o tom de pele |

## 6. Nariz

`nose.svg`

A pele da cabeça já aparece por baixo. Use base apenas se precisar cobrir algo.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `nose_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `nose_hatch` | Opcional | Hachuras com densidade ajustável |
| `nose_rim` | Opcional | Luz colorida de recorte lateral |
| `nose_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `nose_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `nose_material1` | Opcional | Piercing (exemplo de material 1) |
| `nose_material2` | Opcional | Pedra (exemplo de material 2) |
| `nose_material3` | Opcional | Detalhe (exemplo de material 3) |
| `nose_base` | Opcional | Preenchimento com o tom de pele |

## 7. Olhos abertos, estreitos e arregalados

`open.svg`, `narrow.svg`, `wide.svg`

Use os dois lados no mesmo SVG. O motor monta a esclera, depois o olhar móvel e por cima os demais detalhes. Exporte a íris antes da pupila na ordem de pintura. Sem clip o motor usa sclera. O brilho em shine fica fixo.

| Esquerda da imagem | Direita da imagem | Uso por lado | O que desenhar |
|---|---|---|---|
| `left_ink` | `right_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `left_lash` | `right_lash` | Opcional | Cílios |
| `left_hatch` | `right_hatch` | Opcional | Hachuras com densidade ajustável |
| `left_shine` | `right_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `left_shade` | `right_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `left_socket` | `right_socket` | Opcional | Sombra da órbita |
| `left_pupil` | `right_pupil` | **Obrigatório** | Centro preto que acompanha a íris |
| `left_iris` | `right_iris` | **Obrigatório** | Parte colorida que acompanha o olhar |
| `left_sclera` | `right_sclera` | **Obrigatório** | Branco do olho e recorte padrão |
| `left_clip` | `right_clip` | Opcional | Abertura alternativa para recortar o olhar, invisível no retrato |

## 8. Piscada

`blink.svg`

Desenhe os dois olhos fechados. O importador rejeita sclera, iris e pupil nesta pose.

| Esquerda da imagem | Direita da imagem | Uso por lado | O que desenhar |
|---|---|---|---|
| `left_ink` | `right_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `left_lash` | `right_lash` | Opcional | Cílios |
| `left_hatch` | `right_hatch` | Opcional | Hachuras com densidade ajustável |
| `left_shade` | `right_shade` | Opcional | Sombra em preto, aplicada em overlay |

## 9. Sobrancelhas

`neutral.svg`, `raised.svg`, `sad.svg`, `angry.svg`

Desenhe os dois lados em cada pose. Para sobrancelha preta use ink. Base recebe pele. Repita o piercing em todas as poses da variante.

| Esquerda da imagem | Direita da imagem | Uso por lado | O que desenhar |
|---|---|---|---|
| `left_ink` | `right_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `left_hatch` | `right_hatch` | Opcional | Hachuras com densidade ajustável |
| `left_shine` | `right_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `left_shade` | `right_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `left_material1` | `right_material1` | Opcional | Piercing (exemplo de material 1) |
| `left_material2` | `right_material2` | Opcional | Pedra (exemplo de material 2) |
| `left_material3` | `right_material3` | Opcional | Fecho (exemplo de material 3) |

## 10. Boca

`neutral.svg`, `surprise.svg`, `sad.svg`, `angry.svg`, `happy.svg`, `insane.svg`

Cada pose tem sua própria máscara lip, mesmo sem batom. Exclua dentes, língua, pele e sombra do queixo. Informe top, leftCorner e rightCorner por arquivo no manifesto ZIP.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `mouth_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `mouth_hatch` | Opcional | Hachuras com densidade ajustável |
| `mouth_tongue` | Opcional | Língua |
| `mouth_teeth` | Opcional | Dentes |
| `mouth_cavity` | Opcional | Fundo escuro da boca |
| `mouth_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `mouth_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `mouth_material1` | Opcional | Piercing (exemplo de material 1) |
| `mouth_material2` | Opcional | Dente metálico (exemplo de material 2) |
| `mouth_material3` | Opcional | Pedra (exemplo de material 3) |
| `mouth_lip` | **Obrigatório** | Máscara fechada dos dois lábios para o batom, com o interior vazado |

## 11. Cabelo frontal

`front.svg`

Franja e mechas que passam na frente do rosto ou dos ombros. Mantenha os adornos na mecha que os sustenta.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `front_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `front_hatch` | Opcional | Hachuras com densidade ajustável |
| `front_rim` | Opcional | Luz colorida de recorte lateral |
| `front_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `front_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `front_material1` | Opcional | Presilha (exemplo de material 1) |
| `front_material2` | Opcional | Armação (exemplo de material 2) |
| `front_material3` | Opcional | Lente (exemplo de material 3) |
| `front_tertiary` | Opcional | Terceira cor do cabelo |
| `front_secondary` | Opcional | Segunda cor do cabelo, como pontas ou mechas |
| `front_base` | **Obrigatório** | Cor principal do cabelo |

## 12. Cabelo traseiro

`back.svg`

Volume atrás do crânio e do tronco. Preencha as partes ocultas para as viradas. Separe pelas curvas do traço até as pontas. Preserve os vãos intencionais.

| Grupo no Affinity | Uso | O que desenhar |
|---|---|---|
| `back_ink` | **Obrigatório** | Contornos e áreas de preto sólido |
| `back_hatch` | Opcional | Hachuras com densidade ajustável |
| `back_rim` | Opcional | Luz colorida de recorte lateral |
| `back_shine` | Opcional | Brilho em branco, aplicado em overlay |
| `back_shade` | Opcional | Sombra em preto, aplicada em overlay |
| `back_material1` | Opcional | Anéis (exemplo de material 1) |
| `back_material2` | Opcional | Acabamento (exemplo de material 2) |
| `back_material3` | Opcional | Adorno (exemplo de material 3) |
| `back_tertiary` | Opcional | Terceira cor do cabelo |
| `back_secondary` | Opcional | Segunda cor do cabelo, como pontas ou mechas |
| `back_base` | **Obrigatório** | Cor principal do cabelo |

## Nomeação no Affinity

O Lab lê o último trecho após o sublinhado. O prefixo é livre, exceto pela identificação de lado em olhos e sobrancelhas. Use nomes únicos no SVG inteiro. Um grupo pode conter vários caminhos.

| Exemplo | Resultado |
|---|---|
| `base`, `neck_base`, `head_base_base` | Todos identificam o preenchimento principal |
| `neck_01_ink`, `neck_02_ink` | Dois grupos de tinta válidos |
| `ink_01` | O sufixo 01 não identifica a função |
| `left_iris`, `right_iris` | Íris de cada lado, conforme a imagem |
| `presilha_material1` | Primeiro material |
| `material_1` | Inválido como nome de camada |
| `black`, `line`, `edge` | Apelidos aceitos para ink, ink e rim, respectivamente |

## Cores e materiais

- O upload classifica os caminhos pelo nome e o jogo aplica as cores, opacidades e efeitos. Use preenchimentos sólidos para editar. Dispense classes e variáveis CSS manuais.
- Somente cabelos aceitam `secondary` e `tertiary`. Os três canais de material são opcionais em qualquer categoria. Os exemplos nas tabelas podem ser trocados livremente.
- Dentro da mesma peça, repita o canal para compartilhar acabamento entre planos ou poses. Use outro canal para variar a cor separadamente.
- Acabamentos disponíveis no Lab

| ID | Acabamento | ID | Acabamento |
|---|---|---|---|
| gold | Ouro | silver | Prata |
| bronze | Bronze | steel | Aço |
| wood | Madeira | white | Branco |
| black | Preto | beige | Bege |
| glass | Vidro translúcido | smoke | Vidro fumê |
| neon | Neon | | |

## Checklist de exportação

- [ ] Prancheta transparente de 1080 × 1440 com `viewBox="0 0 1080 1440"`. Preserve a origem comum.
- [ ] Converta formas e textos em curvas, expanda traços e feche caminhos. Remova guias e textos de referência.
- [ ] Exporte SVG sem rasterizar. Use grupos e caminhos locais. Evite imagens incorporadas, instâncias `use` e efeitos externos.
- [ ] Confira os IDs no SVG exportado. Um grupo vazio não atende ao requisito. Em olhos e sobrancelhas confira todos os grupos por lado, inclusive opcionais.
- [ ] No ZIP, liste em `layers` as funções presentes, uma vez por função. Exemplo para orelha com brinco simples — `["base","material1","ink"]`.
- [ ] Teste a peça na bancada em cores claras e escuras e durante as viradas.

## Referências do projeto

[Agente de produção](mad_earth_face_asset_agent.md) · [Categorias e poses](../game/public/labs/pilot-package.js) · [Validação](../game/public/labs/pilot-svg.js) · [Montagem](../game/public/labs/pilot-fit-render.js) · [Pintura](../game/public/portraits/engine/art-css.js) · [Materiais](../game/public/portraits/engine/materials.js)
