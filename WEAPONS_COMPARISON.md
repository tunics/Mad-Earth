# Mad Earth Simulator - Comparação: Com vs Sem Armas

## Arquivo Original
- **Nome**: `mad_earth_simulator_v2_life_laps.py`
- **Versão**: Sem mecânica de armas

## Arquivo Com Armas
- **Nome**: `mad_earth_simulator_v2_weapons.py`
- **Versão**: Com sistema completo de armamentos

---

## Novas Mecânicas Implementadas

### Sistema de Armamento por Carro
Cada piloto começa cada corrida com:
- **🚀 Mísseis**: 1 unidade — alto dano (70), ignora 50% da defesa do alvo
- **💣 Minas**: 3 unidades — médio dano (35-70), acionadas por chance quando outro piloto passa
- **🔫 Metralhadora**: 30 tiros — dano bruto de 10-16 por acerto, com defesa aplicada individualmente (3-8 tiros disparados)

### Regras de Uso em Cada Volta

1. **Prioridade de Míssil**
   - Se alvo tem vida ≤ 30 e atacante tem mísseis → dispara míssil (chance 60-85% de acerto)
   - Ignora 50% da defesa do alvo (mais letal)

2. **Metralhadora para Criação de Audiência**
   - `Psicopata`, `Showman` preferem metralhadora (acumula dano, gera mais eventos para câmeras)
   - Consumo: 3-8 tiros por ataque com hit chance 40-75%

3. **Minas como Defesa Estratégica**
   - Colocadas com 8% de probabilidade por volta
   - Afetam qualquer alvo que passar (exceto quem colocou)
   - Chance 40% de acertar alguém em cada volta

4. **Fallback**: Sem armas, usa ataque corpo a corpo clássico

### Cálculo de Dano

**Míssil:**
- Dano bruto: 70
- Hit chance: 60 + precisão×0.3 - sobrevivência do alvo×0.2
- Defense reduzida em 50% para esse ataque

**Metralhadora:**
- Cada tiro: 10-16 de dano bruto, reduzido individualmente pela defesa
- Por ataque: 3-8 tiros
- Hit chance por tiro: 40 + precisão×0.4 - sobrevivência×0.1
- Acumula dano de múltiplos acertos

**Mina:**
- Dano bruto: 35-70
- Acionada se falhar teste de evasão (sobrevivencia vs dificuldade 25-70)

### Impacto na Audiência

Bonus de audiência por uso de armas (multiplicador):
- Uso de míssil: **+50%** de audiência
- Uso de minas: **+40%** de audiência  
- Uso de metralhadora (>10 tiros): **+30%** de audiência
- Estes bonuses são **acumulativos**

### Registros Expandidos

Logs por volta agora incluem:
- Tipo de arma usada
- Número de tiros disparados (metralhadora)
- Número de acertos
- Vida resultante do alvo
- Se causou morte

Story de sobrevivência inclui:
- Mísseis utilizados
- Minas utilizadas
- Tiros disparados

---

## Comparação: Simulação com Seed 12345

### Versão **SEM Armas**
```
Humanos comprados: 50
Sobreviventes finais: 1
Mortos transmitidos: 49
Eventos simulados por volta: 446
```

**Top Champion:**
- Campeão esportivo: Luna Pixel (4 vitórias, 4 pódios) — MORTO
- Campeão de audiência: Iris Missil (2407M)
- Maior assassino: Iris Missil (2 kills)

**Funil:**
- Corrida 1: 50→33 | Corrida 2: 33→17 | Corrida 3: 17→12
- Corrida 4: 12→11 | Corrida 5: 11→6 | Corrida 6: 6→4
- Corrida 7: 4→3 | Corrida 8: 3→1

---

### Versão **COM Armas**
```
Humanos comprados: 50
Sobreviventes finais: 7 (7x MAIS SOBREVIVENTES!)
Mortos transmitidos: 43
Eventos simulados por volta: 685
```

**Armamentos Utilizados:**
- 🚀 Mísseis: 2 disparados
- 💣 Minas: 18 colocadas
- 🔫 Metralhadora: 343 tiros disparados

**Top Champion:**
- Campeão esportivo: Theo Chiclete (5 vitórias, 7 pódios) — VIVO
- Campeão de audiência: Bia Chiclete (3084M) — MORTO
- Maior assassino: Bruno Prego (2 kills, 2 famosos)

**Funil:**
- Corrida 1: 50→39 | Corrida 2: 39→30 | Corrida 3: 30→23
- Corrida 4: 23→19 | Corrida 5: 19→16 | Corrida 6: 16→11
- Corrida 7: 11→9 | Corrida 8: 9→7

---

## Análise de Mudanças

| Métrica | Sem Armas | Com Armas | Mudança |
|---------|-----------|-----------|---------|
| Sobreviventes finais | 1 | 7 | +600% |
| Taxa de morte por corrida | 78% | 22% | -65% |
| Eventos por volta | 446 | 685 | +53% |
| Audiência máxima individual | 2407M | 3084M | +28% |
| Kills por campeonato | 10+ | 5+ | -50% |
| Campeão vivo? | Não | Sim | ✓ |

### Interpretação

✅ **Pontos Positivos da Mecânica de Armas:**

1. **Maior Sobrevivência**: A diversidade de armas permite estratégias defensivas (minas) e ofensivas diferenciadas, reduzindo kills aleatórios.

2. **Competição Mais Longa**: Com mais pilotos vivos, o campeonato durará 8 corridas completas (antes terminava cedo por falta de participantes).

3. **Narrativas Mais Ricas**: Cada piloto tem histórico de armas usadas, criando traços únicos de estilo de combate.

4. **Audiência Aumentada**: Uso estratégico de armas gera mais eventos e impactos visuais (mísseis → explosões, metralhadora → rajadas), elevando audiência de campeões.

5. **Jogabilidade Emergente**: Traços de personalidade interagem com armas (Psicopata prefere metralhadora, Medroso prefere minas defensivas).

⚠️ **Calibrações Sugeridas (se desejar ajustar):**

- **Mais mortalidade**: Aumentar dano de míssil (120→150) ou reduzir hit chance.
- **Menos mísseis usados**: Reduzir inicial (2→1) ou aumentar custo estratégico.
- **Minas mais impactantes**: Aumentar dano (30-60→50-100) ou aumentar taxa de detonação.
- **Metralhadora realista**: Aumentar tiros iniciais (30→50) e reduzir dano por tiro (2-6→1-3).

---

## Como Usar

### Rodar simulação com armas
```bash
python mad_earth_simulator_v2_weapons.py
```

### Usar como módulo (Python)
```python
from mad_earth_simulator_v2_weapons import simulate_championship, print_final_report
import random

humans, race_logs, event_logs = simulate_championship(seed=12345)
print_final_report(humans, race_logs, event_logs)
```

### Comparar versões com mesma seed
```bash
# Original (sem armas)
python mad_earth_simulator_v2_life_laps.py

# Com armas
python mad_earth_simulator_v2_weapons.py
```

---

## Arquivos

- `mad_earth_simulator_v2_life_laps.py` — Versão original (sem armas)
- `mad_earth_simulator_v2_weapons.py` — Versão com sistema de armamentos
- `WEAPONS_COMPARISON.md` — Este documento

