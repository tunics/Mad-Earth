# Mad Earth - Cálculos e Calibração do Simulador

Este documento registra as fórmulas atuais de `mad_earth_simulator_v2_weapons.py` e as principais variações testadas durante o balanceamento.

## Configuração Padrão

- Humanos iniciais: 50
- Corridas: 8
- Voltas por corrida: 8
- Vida inicial por corrida: 100
- Armamento renovado por corrida:
  - 1 míssil
  - 3 minas
  - 30 balas

## Atributos Iniciais

| Atributo | Intervalo |
|---|---:|
| Velocidade | 5-65 |
| Curvas | 5-65 |
| Precisão | 5-65 |
| Estamina | 5-65 |
| Ataque | 5-65 |
| Sobrevivência | 5-65 |
| Sorte | 0-55 |
| Carisma | 0-70 |
| Fama | 0-15 |

O atributo efetivo combina o valor base com os bônus e penalidades do perfil permanente e do perfil temporário:

```text
atributo efetivo =
    atributo base
    + modificadores do perfil permanente
    + modificadores do perfil temporário
```

O resultado é limitado entre 0 e 100.

## Fadiga

```text
progresso = (volta atual - 1) / (total de voltas - 1)

perda máxima = 0,32 - (estamina efetiva / 100 × 0,27)

multiplicador de fadiga =
    máximo entre 0,55 e (1 - progresso × perda máxima)
```

- Estamina 0: até 32% de perda no final.
- Estamina 100: até 5% de perda no final.
- Na primeira volta, o multiplicador é 1.

## Desempenho de Pilotagem

```text
pontuação de pilotagem =
    (
        velocidade × 0,34
        + curvas × 0,34
        + precisão × 0,22
        + estamina × 0,10
    )
    × fadiga
    + variação aleatória normal(0, 10)
```

A vida restante também afeta o resultado da volta:

```text
fator de vida = 0,60 + (vida atual / 100 × 0,40)

resultado da volta = pontuação de pilotagem × fator de vida
```

Assim, um piloto com 1 de vida ainda conserva aproximadamente 60% do desempenho.

## Evasão

```text
valor defensivo =
    (
        sobrevivência × 0,55
        + precisão × 0,25
        + sorte × 0,15
    )
    × fadiga

chance de evasão = 42 + valor defensivo × 0,62 - dificuldade
```

- Dificuldade normal: 25-70.
- Chance final limitada entre 8% e 92%.

## Defesa e Dano

```text
defesa =
    defesa base do carro
    + precisão × 0,08
    + estamina × 0,05

dano real = máximo entre 1 e arredondar(dano bruto - defesa)
```

- Defesa base atual: 6.
- Contra míssil, somente a defesa base do carro é reduzida pela metade: 6 vira 3.
- Precisão e estamina continuam contribuindo normalmente.

## Salvamento por Sorte

Quando a vida chegaria a zero:

```text
chance de salvamento = 4 + sorte efetiva × 0,42
```

- Chance mínima: 4%.
- Chance máxima: 48%.
- Em caso de sucesso, o piloto permanece com 1 de vida.

## Perigos da Pista

Chance-base por piloto em cada volta:

```text
20%
```

Modificadores:

| Estado | Alteração |
|---|---:|
| Destemido | +4 pontos percentuais |
| Medroso | -4 pontos percentuais |

Quando o perigo ocorre:

1. A dificuldade é sorteada entre 25 e 70.
2. O piloto faz o teste de evasão.
3. Em caso de falha, recebe 16-44 de dano bruto.

## Decisão de Ataque

```text
desejo de ataque = ataque efetivo × 0,0062
```

Modificadores:

| Perfil ativo | Alteração |
|---|---:|
| Psicopata | +0,19 |
| Vingativo | +0,14 |
| Showman | +0,11 |
| Medroso | -0,08 |

A chance final de atacar é limitada entre 4% e 68% por volta.

## Míssil

- Dano bruto: 70.
- Quantidade: 1 por corrida.

```text
chance de acerto =
    60
    + precisão do atacante × 0,30
    - sobrevivência do alvo × 0,20
```

Chance limitada entre 15% e 85%.

### Preferência de Uso

| Perfil | Chance |
|---|---:|
| Psicopata | 80% |
| Vingativo | 75% |
| Showman | 75% |
| Ambicioso | 65% |
| Oportunista | 60% |
| Destemido | 60% |
| Calculista | 55% |
| Veterano | 55% |
| Sortudo | 50% |
| Humilde | 35% |
| Medroso | 25% |

Quando há perfil permanente e temporário, vale a maior preferência.

## Mina

- Quantidade: 3 por corrida.
- Chance de colocação: 8% por volta.
- Chance inicial de alguém passar pela mina: 40%.
- Dano bruto: 35-70.

Depois da ativação, o alvo ainda faz um teste de evasão com dificuldade de 25-70.

## Metralhadora

- Quantidade: 30 balas por corrida.
- Rajada: 3-8 balas.
- Dano bruto por acerto: 10-16.

Cada bala possui teste de acerto e aplicação de defesa independentes:

```text
chance de acerto por bala =
    40
    + precisão do atacante × 0,40
    - sobrevivência do alvo × 0,10
```

Chance limitada entre 15% e 75%.

A rajada termina imediatamente quando o alvo morre.

## Ataque sem Munição

```text
chance de acerto =
    35
    + precisão × 0,36
    + ataque × 0,18
    - sobrevivência do alvo × 0,18
```

Chance limitada entre 10% e 90%.

```text
dano bruto =
    aleatório entre 18 e 42
    + ataque efetivo × 0,48
```

## Pontos de Evolução

| Evento | Pontos |
|---|---:|
| 1º lugar | 5 |
| 2º lugar | 3 |
| 3º lugar | 2 |
| Sobreviver | 1 |
| Sobreviver com até 15 de vida | 2 adicionais |
| Kill | 1 |
| Kill famoso | 1 adicional |

O total por corrida é limitado a 10. Esses pontos melhoram atributos e não definem o campeão da temporada.

## Pontos do Campeonato

| Evento | Pontos |
|---|---:|
| 1º lugar | 10 |
| 2º lugar | 6 |
| 3º lugar | 4 |
| Sobreviver | 2 |
| Kill | 1 |
| Kill famoso | 2 adicionais |

O campeão do campeonato é o sobrevivente com mais pontos.

Desempates:

1. Vitórias.
2. Pódios.
3. Kills.
4. Audiência.

O campeão recebe +200 de audiência ao final da temporada.

## Cálculo de Audiência

```text
audiência base =
    carisma efetivo × 1,7
    + fama base × 2,2
    + kills da corrida × 60
    + kills famosos × 130
    + dano total acumulado × 0,12
    + bônus narrativos
    + aleatório entre 0 e 95
```

Bônus narrativos:

| Evento | Bônus |
|---|---:|
| Sobreviveu com até 15 de vida | +100 |
| Foi salvo pela sorte na corrida | +150 |
| Venceu e sobreviveu | +130 |
| Morreu | +85 |

Multiplicadores por uso de armas:

| Uso na corrida | Acréscimo |
|---|---:|
| Usou míssil | +50% |
| Usou mina | +40% |
| Disparou mais de 10 balas | +30% |

Os acréscimos são somados:

```text
audiência final = audiência base × (1 + bônus das armas)
```

Exemplo: usar as três categorias gera multiplicador de 2,2.

## Perfis Temporários

Duram no máximo duas corridas.

| Perfil | Gatilho |
|---|---|
| Showman | Kill famoso ou pelo menos 900 de audiência |
| Medroso | Terminou com até 15 de vida ou foi salvo pela sorte |
| Destemido | Venceu a corrida |

Se vários gatilhos ocorrerem juntos, a prioridade é:

1. Showman.
2. Medroso.
3. Destemido.

## Variações de Calibração Testadas

### Perigos da Pista

| Configuração | Chance | Dano | Sobreviventes médios | Mortalidade | Participação nas mortes |
|---|---:|---:|---:|---:|---:|
| Inicial | 28% | 22-58 | 2,09 | 95,81% | 55,46% |
| Dano reduzido | 28% | 16-44 | 6,86 | 86,29% | 40,66% |
| Atual antes do aumento das armas | 20% | 16-44 | 10,85 | 78,30% | 30,47% |

Reduzir somente o dano aumentou bastante a sobrevivência. Reduzir também a frequência transferiu o protagonismo das mortes para as armas.

### Danos das Armas

Com perigo da pista em 20% e dano de 16-44:

| Configuração | Míssil | Mina | Bala | Sobreviventes médios |
|---|---:|---:|---:|---:|
| Anterior | 60 | 30-60 | 8-14 | 10,85 |
| Teste A | 66 | 34-66 | 9-15 | 7,97 |
| Teste B - escolhido | 70 | 35-70 | 10-16 | 6,13 |
| Teste C | 72 | 38-72 | 10-17 | 5,14 |

## Resultado da Calibração Atual

Resultado de 1.000 campeonatos:

| Métrica | Resultado |
|---|---:|
| Sobreviventes médios | 6,04 |
| Mediana de sobreviventes | 6 |
| Mortalidade média | 87,93% |
| Campeonatos com até 1 sobrevivente | 2,90% |

Distribuição das mortes:

| Causa | Participação |
|---|---:|
| Míssil | 35,62% |
| Perigo da pista | 28,77% |
| Metralhadora | 22,45% |
| Mina | 12,94% |
| Corpo a corpo | 0,22% |

## Parâmetros Recomendados para Ajustes Futuros

Para alterar a mortalidade sem mudar todo o sistema:

| Objetivo | Parâmetro principal |
|---|---|
| Mais ou menos mortes do cenário | Chance e dano dos perigos da pista |
| Mais mortes explosivas | Dano do míssil e da mina |
| Mais mortes graduais | Dano por bala |
| Mais combate por volta | Multiplicador do desejo de ataque |
| Mais diferenciação defensiva | Pesos de sobrevivência, precisão e sorte na evasão |
| Mais sobreviventes inesperados | Fórmula de salvamento por sorte |

Recomenda-se alterar um grupo por vez e testar pelo menos 1.000 campeonatos antes de consolidar novos valores.
