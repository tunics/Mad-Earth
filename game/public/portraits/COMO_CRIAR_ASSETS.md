# Como Criar e Plugar Novos Assets 2.4D no Laboratório

Todos os retratos usam uma **grade anatômica única `1080 × 1440`** (proporção 3:4). Seguindo esses marcos, qualquer peça nova (cabelo, rosto, olho, nariz, uniforme, marca) encaixa automaticamente nas **9 bocas**, **13 expressões**, **deformação de nutrição** e **parallax 2.4D**.

---

## 1. Grade Anatômica Padrão (`viewBox="0 0 1080 1440"`)

| Marco | Coordenada | Observação |
|---|---|---|
| **Eixo central (espelhamento)** | `x = 540` | Use `h.both(...)` para desenhar só a metade esquerda (`x <= 540`) e espelhar automaticamente |
| **Topo da testa / linha do cabelo** | `y = 260 .. 340` | Deixe a testa livre acima de `y = 520` para `#brow0/1` subir sem atravessar o cabelo |
| **Sobrancelhas (`#brow0/1`)** | `x = 280 .. 510`, `y = 530 .. 605` | Desenhe apenas a esquerda; o motor espelha a direita |
| **Olhos (`#orb0/1` / `#socket0/1`)** | Centro esquerdo `(405, 626)` | Desenhe apenas o olho esquerdo + `eyeClipPath` correspondente |
| **Nariz (`#nose`)** | `x = 450 .. 630`, `y = 565 .. 835` | Ponte centrada em `x = 540` |
| **Boca (`#lips`) e Bigode (`#whiskers0/1`)** | Lábio superior em `y = 876`, cantos `x = 410 .. 670` | Compartilhada por todos os pilotos |
| **Queixo** | `y = 1110` | Separado do pescoço/gola para o parallax entre `#skull` e `#body` |
| **Orelhas / Headset (`#cup0/1`)** | `x = 150 .. 250`, `y = 510 .. 860` | Desenhe apenas o lado esquerdo; o motor espelha o direito |
| **Gola e Ombros (`#body`)** | `y = 930 .. 1460` | Desenhe com `h.both(...)` para simetria limpa |

---

## 2. Helpers SVG Isolados (`h`)

Toda função `build*(h)` recebe o objeto `h` (criado por instância com `uid` único). **Nunca use `id="..."` fixo nem `url(#cuts)` hardcoded** — use sempre os helpers abaixo:

- `h.fill(d, 'var(--hair)', 11)` — preenchimento base (`.base`) + contorno (`.line`)
- `h.sh(d, 0.35)` — sombra translúcida (`.shade`)
- `h.bk(d)` — massa de preto sólido (`.black`)
- `h.hi(d, 0.4)` — brilho creme (`.shine`)
- `h.ha(d, 0.85)` — hachura de padrão (`.hatch`) já isolada com `url(#pN_cuts)`
- `h.rim(d)` — luz lateral de recorte (`.edge`, usa `var(--rim)`)
- `h.marks(...)` — hachura reta clássica
- `h.organicMarks(x, y, dx, dy, n, sx, sy, bend, w)` — **hachura orgânica em cunha curva afinada nas pontas** (ideal para novos assets estilizados!)
- `h.both(svgStr)` — espelha automaticamente em `x = 540`

Variáveis de cor disponíveis: `var(--skin)`, `var(--hair)`, `var(--iris)`, `var(--suit)`, `var(--gear)`, `var(--rim)`, `var(--bg)`, `var(--sun)`.

---

## 3. Como Adicionar uma Peça Nova (Exemplo: Novo Cabelo)

1. Gere a referência no **Nano Banana** (3:4, frontal estrito, testa livre, sem gradientes).
2. Abra [parts/hair.js](./parts/hair.js) e adicione um objeto ao array `hair`:

```js
{
  id: 'meu_cabelo_novo',
  label: 'Meu Cabelo Novo (F)',
  gender: 'F',       // 'M' | 'F' | 'U' (unissex)
  weight: 2.0,       // peso no sorteio por seed
  buildBack(h) {     // opcional: camada atrás do crânio/pescoço (para cabelos longos)
    return h.fill('M...', 'var(--hair)', 11);
  },
  buildFront(h) {    // camada na frente do crânio (#crown)
    return h.fill('M...', 'var(--hair)', 11) + h.organicMarks(320, 220, 16, -2, 12, 30, -44, 10, 3);
  },
  buildRimRight(h) { // recorte de luz lateral direita
    return h.rim('M...');
  },
  buildRimLeft(h) {  // recorte de luz lateral esquerda (quando inverte o lado da luz)
    return h.rim('M...');
  },
}
```

3. Salve e recarregue `game/public/labs/piloto.html` — a nova peça aparece automaticamente no **Montador**, entra no **Sorteio por Seed** e já funciona na **Grade 4×**!
