# A3c · Efeitos de pista e mixagem

Em **Sandbox & Lab → Corrida Avulsa 3D**, abra o ícone de ajustes ao lado do volume.
Os 28 controles vão de 0 a 150% do ganho de referência de cada camada. O valor
de 100% preserva o envelope definido para o efeito. Os níveis são salvos por
navegador e origem em `mad-earth-sfx-a3c-v1` e valem também na carreira.

- **▶** toca uma prévia, inclusive em pausa. Use a câmera de um piloto para ouvir o motor daquele modelo. As prévias dos rivais e do pelotão são representativas. Para regular esses dois níveis com os sons reais, use **S** durante a corrida.
- **S** isola o efeito e reduz a música a zero. **M** silencia o efeito. Fechar o painel limpa esses estados temporários.
- **Restaurar padrões** repõe os ganhos de `game/src/audio/audioMixConfig.ts`. **Exportar JSON** baixa os multiplicadores para revisão.

## Referências de volume

| Efeito | Ganho do painel | Tratamento |
| --- | --- | --- |
| Sirene da volta 2 | 29% | Canal de ambiente a 70%, filtro em 1.950 Hz e uma reflexão de 125 ms a 12%. O sinal direto cai cerca de 13,8 dB em relação ao canal de replay anterior. |
| Lançamento | 74% | Redução de 2,6 dB por disparo. A criação do míssil aciona o som uma vez. Esquiva e impacto têm eventos próprios. |

Em câmera próxima, o vento e a rodagem usam a velocidade física. Derrapagens
respondem ao ângulo, ao óleo e à rodada. O motor avariado entra abaixo de 24%
de vida. A câmera geral usa o pelotão e o fundo urbano. A raspagem no muro
compartilha o contato de 180 ms com as faíscas. A massa reduzida e a velocidade
normal do contato determinam a intensidade da batida entre carros.

O cliente ao vivo consome os eventos da física a cada quadro. Há até 12 efeitos
transitórios procedurais simultâneos, com intervalos mínimos por tipo. Armas,
explosões e motores mantêm seus próprios caminhos. Os sons novos usam síntese
local e o ataque metálico da mina já presente no projeto.

## Verificação

Na pasta `game`, rode `node scripts/test-sfx.cjs` para verificar o roteamento com
uma implementação simulada da Web Audio API, os buffers e uma corrida de 24 carros.
Rode `node scripts/test-motors.cjs` para a regressão dos motores e da garagem.
No navegador, compare as prévias em pausa com a câmera de piloto e a câmera geral.
Confira o aviso na volta 2, as esquivas no combate e a limpeza de solo ao fechar o painel.
