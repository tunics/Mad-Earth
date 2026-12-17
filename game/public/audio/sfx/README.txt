Drop-in de arquivos SFX reais (.ogg ou .mp3).
Enquanto algum arquivo não existir aqui, o jogo usa o sintetizador Web Audio automaticamente.
Basta jogar o arquivo com o nome abaixo e dar F5!

Motores A3b
O veículo acompanhado usa a síntese de src/audio/motor.worklet.js no canal engines.
Os loops individuais abaixo são opcionais para vizinhos e para navegadores sem AudioWorklet.
Em câmera geral, zoom distante ou replay, entra o som coletivo.
O Mira X9 e o SP Sem Piedade pertencem ao arquétipo Showcar.

engines/
  engine_standard_loop.mp3       (Devil Berlinda / Padrão - loop contínuo)
  engine_interceptor_loop.mp3    (Shark Cheveras - loop contínuo)
  engine_tank_loop.mp3           (Muricoca / Tanque diesel - loop contínuo)
  engine_showcar_loop.mp3        (SP Sem Piedade / Mira X9 - loop contínuo)
  engine_pack_bed.mp3            (Leito de vários carros no Zoom Out - loop 8-12s)

weapons/
  gun_shot_pack.mp3              (ATIVO: pack com 3 tiros únicos completos + eco natural encadeados por bala)
  gun_shot_01.mp3                (opcional: até gun_shot_03.mp3 se quiser substituir por tiros individuais)
  missile_launch.mp3             (disparo de míssil)
  mine_drop.mp3                  (soltar mina)

explosions/
  explosion_small.mp3            (mina / impacto de míssil)
  explosion_car_big_01.mp3       (até explosion_car_big_03.mp3 - carro explodindo)

ambience/
  crowd_passby.mp3               (torcida na linha de largada - só câmera follow)
  weapons_unlocked_siren.mp3     (sirene de liberação de armas na Volta 2)

Mixagem A3c
O mixer fica ao lado do volume na corrida do Sandbox. Os ganhos iniciais ficam
em src/audio/audioMixConfig.ts. O arquivo original da sirene continua intacto.
Pneus, vento, rodagem, cidade, passagens e impactos usam src/audio/trackFx.ts.
As batidas fortes e em carcaças também aproveitam o início de mine_drop.
