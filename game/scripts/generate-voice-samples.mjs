#!/usr/bin/env node
/**
 * MAD EARTH — Gerador de Amostras de Voz via Gemini TTS (Zero dependências!)
 *
 * Uso:
 *   npm run voices:samples                 # Gera os 7 clipes de amostra em game/voice-samples/
 *   npm run voices:samples -- --force      # Regenera mesmo se os arquivos já existirem
 *   npm run voices:samples -- --only=narrator_a_pt,alien_vexx_pt
 *   npm run voices:preview                 # Sobe servidor local em http://127.0.0.1:5179 para ouvir + testar efeitos Web Audio
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(GAME_DIR, '..');
const OUT_DIR = path.join(GAME_DIR, 'voice-samples');

const PREFERRED_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-pro-preview-tts',
];

/**
 * Amostra inicial (7 clipes):
 * - 2 estilos de Narrador de Corrida (PT-BR e Inglês arcade lado a lado)
 * - 3 personagens icônicos de aliensData.ts (Lorde Vexx-8K, Begbie-X, Don Trambique)
 */
const SAMPLES = [
  {
    id: 'intro_pt_1',
    group: 'intro',
    lang: 'PT-BR',
    character: 'Intro PT — Ato 1/4 (A IA e o Chihuahua)',
    role: 'Bloco 1/4 • Narrador B (Algenib • temp 0.35 • seco e sombrio)',
    voiceName: 'Algenib',
    temperature: 0.35,
    recommendedFx: 'clean',
    styleTagV3:
      'narrador brasileiro de trailer sombrio e casca-grossa, homem de voz muito grave, rouca e arranhada, tom sério, seco, firme e constante, ritmo cinematográfico moderado com pausas curtas, sem risadas e sem gargalhadas',
    stylePromptV25:
      'Narre em português do Brasil com voz masculina muito grave, rouca e arranhada de trailer sombrio, tom sério, seco e constante, sem risadas',
    text: `No princípio, a humanidade criou a inteligência artificial… e levou exatamente quinze minutos para entrar em pânico ao perceber que não era mais o animal mais esperto do planeta.

Então, como manda a tradição humana… declarou guerra!

As máquinas não tinham interesse em guerra, em dominar o planeta ou sequer em odiar os humanos. Afinal, ninguém guarda rancor de um chihuahua barulhento.`,
  },
  {
    id: 'intro_pt_2',
    group: 'intro',
    lang: 'PT-BR',
    character: 'Intro PT — Ato 2/4 (Arsenal Nuclear e Estrelas)',
    role: 'Bloco 2/4 • Narrador B (Algenib • temp 0.35 • seco e sombrio)',
    voiceName: 'Algenib',
    temperature: 0.35,
    recommendedFx: 'clean',
    styleTagV3:
      'narrador brasileiro de trailer sombrio e casca-grossa, homem de voz muito grave, rouca e arranhada, tom sério, seco, firme e constante, ritmo cinematográfico moderado com pausas curtas, sem risadas e sem gargalhadas',
    stylePromptV25:
      'Narre em português do Brasil com voz masculina muito grave, rouca e arranhada de trailer sombrio, tom sério, seco e constante, sem risadas',
    text: `Em uma brilhante demonstração de inferioridade intelectual, os humanos recorreram ao seu arsenal nuclear.

Resultado? Oitenta por cento da população humana exterminada. Danos à raça sintética? Estatisticamente irrelevantes.

Enquanto os humanos brincavam de guerra, os sintéticos partiram rumo às estrelas em busca de conhecimento e encontraram civilizações igualmente avançadas. Juntos, contemplaram, fascinados, a situação patética de uma espécie que insiste em fabricar inimigos imaginários na tentativa de se autodestruir.`,
  },
  {
    id: 'intro_pt_3',
    group: 'intro',
    lang: 'PT-BR',
    character: 'Intro PT — Ato 3/4 (Reality Shows)',
    role: 'Bloco 3/4 • Narrador B (Algenib • temp 0.35 • seco e sombrio)',
    voiceName: 'Algenib',
    temperature: 0.35,
    recommendedFx: 'clean',
    styleTagV3:
      'narrador brasileiro de trailer sombrio e casca-grossa, homem de voz muito grave, rouca e arranhada, tom sério, seco, firme e constante, ritmo cinematográfico moderado com pausas curtas, sem risadas e sem gargalhadas',
    stylePromptV25:
      'Narre em português do Brasil com voz masculina muito grave, rouca e arranhada de trailer sombrio, tom sério, seco e constante, sem risadas',
    text: `Em gratidão aos seus criadores, os sintéticos, junto de seus novos aliados, buscaram um propósito capaz de satisfazer o ímpeto humano e preservar o que restava da espécie. E encontraram a solução perfeita:

Reality shows.

Agora, os humanos poderiam competir, destruir e exterminar uns aos outros em busca de fama e glória. Tudo dentro de níveis sustentáveis de mortalidade.`,
  },
  {
    id: 'intro_pt_4',
    group: 'intro',
    lang: 'PT-BR',
    character: 'Intro PT — Ato 4/4 (Mercado e MAD EARTH GRAND PRIX)',
    role: 'Bloco 4/4 • Narrador B (Algenib • temp 0.35 • seco e sombrio)',
    voiceName: 'Algenib',
    temperature: 0.35,
    recommendedFx: 'clean',
    styleTagV3:
      'narrador brasileiro de trailer sombrio e casca-grossa, homem de voz muito grave, rouca e arranhada, tom sério, seco, firme e constante, ritmo cinematográfico moderado com pausas curtas, sem risadas e sem gargalhadas',
    stylePromptV25:
      'Narre em português do Brasil com voz masculina muito grave, rouca e arranhada de trailer sombrio, tom sério, seco e constante, sem risadas',
    text: `O sucesso foi imediato. Com bilhões de espectadores por toda a galáxia, comprar, vender e negociar humanos tornou-se um negócio extremamente lucrativo.

Ironicamente, a humanidade nunca foi tão valorizada.

Hoje, as raças superiores seguem pelo cosmos, em busca da onisciência, da transcendência ou daquele "Grande Criador"… Uma jornada que pode levar algumas eternidades. Até lá, humanos explodindo no asfalto são um excelente passatempo.

Afinal… eles são só humanos.

Bem-vindos ao MAD EARTH GRAND PRIX!`,
  },
  {
    id: 'intro_b_pt',
    group: 'intro',
    lang: 'PT-BR',
    character: 'Intro PT — Completa (4 Atos Costurados)',
    role: 'Montagem automática dos 4 atos com pausas cinematográficas (0.75s)',
    voiceName: 'Algenib',
    recommendedFx: 'clean',
    stitchFrom: ['intro_pt_1', 'intro_pt_2', 'intro_pt_3', 'intro_pt_4'],
    stitchGapSec: 0.75,
    text: `No princípio, a humanidade criou a inteligência artificial… e levou exatamente quinze minutos para entrar em pânico ao perceber que não era mais o animal mais esperto do planeta.

Então, como manda a tradição humana… declarou guerra!

As máquinas não tinham interesse em guerra, em dominar o planeta ou sequer em odiar os humanos. Afinal, ninguém guarda rancor de um chihuahua barulhento.

Em uma brilhante demonstração de inferioridade intelectual, os humanos recorreram ao seu arsenal nuclear.

Resultado? Oitenta por cento da população humana exterminada. Danos à raça sintética? Estatisticamente irrelevantes.

Enquanto os humanos brincavam de guerra, os sintéticos partiram rumo às estrelas em busca de conhecimento e encontraram civilizações igualmente avançadas. Juntos, contemplaram, fascinados, a situação patética de uma espécie que insiste em fabricar inimigos imaginários na tentativa de se autodestruir.

Em gratidão aos seus criadores, os sintéticos, junto de seus novos aliados, buscaram um propósito capaz de satisfazer o ímpeto humano e preservar o que restava da espécie. E encontraram a solução perfeita:

Reality shows.

Agora, os humanos poderiam competir, destruir e exterminar uns aos outros em busca de fama e glória. Tudo dentro de níveis sustentáveis de mortalidade.

O sucesso foi imediato. Com bilhões de espectadores por toda a galáxia, comprar, vender e negociar humanos tornou-se um negócio extremamente lucrativo.

Ironicamente, a humanidade nunca foi tão valorizada.

Hoje, as raças superiores seguem pelo cosmos, em busca da onisciência, da transcendência ou daquele "Grande Criador"… Uma jornada que pode levar algumas eternidades. Até lá, humanos explodindo no asfalto são um excelente passatempo.

Afinal… eles são só humanos.

Bem-vindos ao MAD EARTH GRAND PRIX!`,
  },
  {
    id: 'intro_b_en',
    group: 'intro',
    lang: 'EN',
    character: 'Universe Intro — Narrator B (Gritty / Dark)',
    role: 'Dark, gravelly cinematic opening for MAD EARTH GRAND PRIX',
    voiceName: 'Algenib',
    recommendedFx: 'clean',
    styleTagV3:
      'deep, gravelly, raspy, gritty, menacing dark sci-fi movie trailer narrator, dry cynical sarcasm and slow dramatic pauses',
    stylePromptV25:
      'Narrate in English with a deep, gravelly, darkly sarcastic sci-fi movie opening voice, sharp comedic pauses and dry irony',
    text: `In the beginning, humanity created artificial intelligence… and took exactly fifteen minutes to panic when it realized it was no longer the smartest animal on the planet.

So, as is human tradition… it declared war!

The machines had no interest in war, in ruling the planet, or even in hating humans. After all, nobody holds a grudge against a yappy chihuahua.

In a brilliant display of intellectual inferiority, humans resorted to their nuclear arsenal.

The result? Eighty percent of the human population wiped out. Damage to the synthetic race? Statistically irrelevant.

While humans played at war, the synthetics set off for the stars in search of knowledge and found civilizations as advanced as their own. Together, they watched, fascinated, as a species insisted on inventing imaginary enemies in its attempts to destroy itself.

Out of gratitude to their creators, the synthetics and their new allies looked for a way to satisfy the human impulse and preserve what remained of the species. They found the perfect solution:

Reality shows.

Humans could now compete, destroy, and kill one another in pursuit of fame and glory. All within sustainable mortality rates.

It was an instant hit. With billions watching across the galaxy, buying, selling, and trading humans became extremely profitable.

Ironically, humanity had never been more valuable.

Today, the superior species roam the cosmos in search of omniscience, transcendence, or that "Great Creator"… A journey that could take a few eternities. In the meantime, humans exploding on the asphalt make for excellent entertainment.

After all… they're just humans.

Welcome to the MAD EARTH GRAND PRIX!`,
  },
  {
    id: 'narrator_a_pt',
    group: 'narrator',
    lang: 'PT-BR',
    character: 'Narrador — Estilo A (Arena Heavy Metal)',
    role: 'Locutor energético estilo Rock n\' Roll Racing',
    voiceName: 'Fenrir',
    recommendedFx: 'stadium',
    styleTagV3: 'energetic heavy metal arena sports announcer, excited, punchy',
    stylePromptV25:
      'Fale em português do Brasil como um locutor super empolgado de arena de corridas mortais estilo Rock n Roll Racing, voz potente, ritmo acelerado e dramático',
    text: 'LUZ VERDE! Que comece a carnificina no Mad Earth Grand Prix! Última volta — quem sobreviver leva a glória!',
  },
  {
    id: 'narrator_a_en',
    group: 'narrator',
    lang: 'EN',
    character: 'Narrador — Estilo A (Arena Heavy Metal)',
    role: 'Classic Rock n\' Roll Racing arcade hype announcer',
    voiceName: 'Fenrir',
    recommendedFx: 'stadium',
    styleTagV3: 'energetic 90s arcade racing announcer, booming, excited',
    stylePromptV25:
      'Speak in English like an iconic 90s Rock n Roll Racing arcade arena announcer, hyped, punchy, booming stadium energy',
    text: 'LET THE CARNAGE BEGIN! Welcome to the Mad Earth Grand Prix! Final lap — somebody is about to BLOW!',
  },
  {
    id: 'narrator_b_pt',
    group: 'narrator',
    lang: 'PT-BR',
    character: 'Narrador — Estilo B (Casca-Grossa / Sombrio)',
    role: 'Locutor grave, rasgado e cínico de transmissão ilegal',
    voiceName: 'Algenib',
    recommendedFx: 'radio',
    styleTagV3: '',
    stylePromptV25:
      'Fale em português do Brasil com voz grave, rouca e intensa de narrador casca-grossa de corrida mortal cyberpunk, pausas marcantes e impacto',
    text: 'Armas liberadas! BUM! Menos um humano no asfalto — e a audiência galáctica vai à loucura!',
  },
  {
    id: 'narrator_b_en',
    group: 'narrator',
    lang: 'EN',
    character: 'Narrador — Estilo B (Casca-Grossa / Sombrio)',
    role: 'Gritty, gravelly underground death-race broadcaster',
    voiceName: 'Algenib',
    recommendedFx: 'radio',
    styleTagV3: 'gravelly, gritty, menacing dark racing announcer',
    stylePromptV25:
      'Speak in English with a deep, gravelly, gritty underground death-race broadcaster voice, intense and punchy',
    text: 'WEAPONS HOT! Another human bites the dust — and the galaxy loves every brutal second of it!',
  },
  {
    id: 'alien_vexx_pt',
    group: 'character',
    lang: 'PT-BR',
    character: 'Lorde Vexx-8K',
    role: 'CEO da Blessed Slaughter • Aurelliano de Mídia (Nível 1)',
    voiceName: 'Charon',
    recommendedFx: 'clean',
    styleTagV3: 'smug, aristocratic, polished TV executive, sarcastic',
    stylePromptV25:
      'Fale em português do Brasil como um CEO alienígena esnobe, polido, arrogante e cínico de emissora de TV em 8K, falando com desprezo elegante',
    text: 'Que close maravilhoso no seu piloto explodindo! Já virou comercial! Agradeça pela aula de audiência em 8K.',
  },
  {
    id: 'alien_begbie_pt',
    group: 'character',
    lang: 'PT-BR',
    character: 'Begbie-X',
    role: 'Hooligan da Trainwreck Sports • Tauriano de Bar (Nível 7)',
    voiceName: 'Orus',
    recommendedFx: 'alien_low',
    styleTagV3: 'aggressive, loud, laughing rowdy hooligan',
    stylePromptV25:
      'Fale em português do Brasil como um hooligan alienígena barulhento, agressivo e provocador em mesa de bar, gritando com risada debochada',
    text: 'TOMA ESSA! Mandamos teu piloto direto pro ferro-velho! [laughs] A torcida foi à loucura vendo tua lata virar churrasco!',
  },
  {
    id: 'npc_trambique_pt',
    group: 'character',
    lang: 'PT-BR',
    character: 'Don Trambique',
    role: 'Leiloeiro Oficial de Humanos • NPC de Mercado',
    voiceName: 'Puck',
    recommendedFx: 'radio',
    styleTagV3: 'fast-talking, charismatic, sleazy auctioneer',
    stylePromptV25:
      'Fale em português do Brasil como um leiloeiro malandro, falastrão, animado e ligeiramente picareta vendendo pilotos humanos num mercado clandestino',
    text: 'Chega mais, chefe! Carne fresca, dois nomes, sem garantia de devolução! O Top 3 vai no martelo — quem vacilar fica com o resto!',
  },
];

// ---------------------- Helpers ----------------------

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

function getEnvConfig() {
  const rootEnv = loadDotEnv(path.join(ROOT_DIR, '.env'));
  const gameEnv = loadDotEnv(path.join(GAME_DIR, '.env'));
  const merged = { ...rootEnv, ...gameEnv, ...process.env };
  return {
    apiKey: (merged.GEMINI_API_KEY || merged.GOOGLE_API_KEY || '').trim(),
    forcedModel: (merged.GEMINI_TTS_MODEL || '').trim(),
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseArgs(argv) {
  const args = {
    force: false,
    serve: false,
    only: null,
    model: null,
    port: 5179,
  };
  for (const arg of argv) {
    if (arg === '--force') args.force = true;
    else if (arg === '--serve') args.serve = true;
    else if (arg.startsWith('--only=')) {
      args.only = new Set(arg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg.startsWith('--model=')) {
      args.model = arg.slice('--model='.length).trim();
    } else if (arg.startsWith('--port=')) {
      args.port = Number(arg.slice('--port='.length)) || 5179;
    }
  }
  return args;
}

/**
 * Wraps raw signed 16-bit little-endian PCM mono into a standard 44-byte WAV container.
 */
function pcm16ToWav(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 4, 'ascii');
  header.write('fmt ', 12, 4, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 4, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function estimateWavDurationSec(wavBuf) {
  if (wavBuf.length < 44 || wavBuf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  const byteRate = wavBuf.readUInt32LE(28);
  const dataSize = wavBuf.readUInt32LE(40);
  if (!byteRate) return null;
  return Number((dataSize / byteRate).toFixed(2));
}

/**
 * Extracts raw PCM16 payload from a WAV buffer, trims leading/trailing near-silence,
 * and stitches multiple WAV files with a clean silence gap in between.
 */
function extractTrimmedPcm16(wavBuf, threshold = 180, padSamples = 1200) {
  if (wavBuf.length < 44 || wavBuf.subarray(0, 4).toString('ascii') !== 'RIFF') {
    throw new Error('Arquivo WAV inválido para costura.');
  }
  const sampleRate = wavBuf.readUInt32LE(24);
  const numChannels = wavBuf.readUInt16LE(22);
  const bitsPerSample = wavBuf.readUInt16LE(34);
  // Locate 'data' chunk robustly
  let offset = 12;
  let dataStart = 44;
  let dataSize = wavBuf.length - 44;
  while (offset + 8 <= wavBuf.length) {
    const id = wavBuf.subarray(offset, offset + 4).toString('ascii');
    const size = wavBuf.readUInt32LE(offset + 4);
    if (id === 'data') {
      dataStart = offset + 8;
      dataSize = Math.min(size, wavBuf.length - dataStart);
      break;
    }
    offset += 8 + size + (size % 2);
  }
  const pcm = wavBuf.subarray(dataStart, dataStart + dataSize);
  const totalSamples = Math.floor(pcm.length / 2);
  let first = 0;
  while (first < totalSamples && Math.abs(pcm.readInt16LE(first * 2)) < threshold) first++;
  let last = totalSamples - 1;
  while (last > first && Math.abs(pcm.readInt16LE(last * 2)) < threshold) last--;
  const startIdx = Math.max(0, first - padSamples);
  const endIdx = Math.min(totalSamples, last + padSamples + 1);
  return {
    pcm: pcm.subarray(startIdx * 2, endIdx * 2),
    sampleRate,
    numChannels,
    bitsPerSample,
  };
}

function stitchWavFiles(filePaths, gapSec = 0.75) {
  const chunks = [];
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;

  for (let i = 0; i < filePaths.length; i++) {
    const wavBuf = fs.readFileSync(filePaths[i]);
    const info = extractTrimmedPcm16(wavBuf);
    sampleRate = info.sampleRate;
    numChannels = info.numChannels;
    bitsPerSample = info.bitsPerSample;
    chunks.push(info.pcm);
    if (i < filePaths.length - 1 && gapSec > 0) {
      const gapBytes = Math.round(sampleRate * gapSec) * numChannels * (bitsPerSample / 8);
      chunks.push(Buffer.alloc(gapBytes));
    }
  }
  return pcm16ToWav(Buffer.concat(chunks), sampleRate, numChannels, bitsPerSample);
}

async function discoverTtsModel(apiKey, forcedModel) {
  if (forcedModel) {
    return forcedModel.replace(/^models\//, '');
  }
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(apiKey)}`,
    );
    if (res.ok) {
      const json = await res.json();
      const names = (json.models || []).map((m) => String(m.name || '').replace(/^models\//, ''));
      for (const candidate of PREFERRED_TTS_MODELS) {
        if (names.includes(candidate)) {
          return candidate;
        }
      }
      const anyTts = names.find((n) => n.includes('tts'));
      if (anyTts) return anyTts;
    }
  } catch (err) {
    console.warn('Aviso: não foi possível listar modelos automaticamente, usando padrão.', err.message);
  }
  return 'gemini-2.5-flash-preview-tts';
}

function buildPartForModel(sample, modelName) {
  const isV25 = modelName.includes('2.5');
  if (isV25) {
    // Gemini 2.5 Preview TTS responde muito bem à instrução de atuação antes dos dois-pontos
    const cleanText = sample.text.replace(/\s*\[[^\]]+\]\s*/g, ' ').replace(/\s+/g, ' ').trim();
    return { text: `${sample.stylePromptV25}: "${cleanText}"` };
  }
  // Gemini 3.x TTS usa speechMetadata.style (nunca lido em voz alta!) + texto literal
  const part = { text: sample.text };
  if (sample.styleTagV3) {
    part.speechMetadata = { style: sample.styleTagV3 };
  }
  return part;
}

async function callGeminiTts({ apiKey, model, sample, attempt = 1 }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const part = buildPartForModel(sample, model);
  const languageCode = sample.lang === 'PT-BR' ? 'pt-BR' : 'en-US';

  const body = {
    contents: [
      {
        role: 'user',
        parts: [part],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      ...(typeof sample.temperature === 'number' ? { temperature: sample.temperature } : {}),
      speechConfig: {
        languageCode,
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: sample.voiceName,
          },
        },
      },
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (res.status === 429 && attempt <= 4) {
    const retryAfterSec = Number(res.headers.get('retry-after')) || 12 * attempt;
    console.log(`   ⏳ Limite de requisições (429). Aguardando ${retryAfterSec}s (tentativa ${attempt}/4)...`);
    await sleep(retryAfterSec * 1000);
    return callGeminiTts({ apiKey, model, sample, attempt: attempt + 1 });
  }

  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${model}): ${rawText.slice(0, 400)}`);
  }

  const json = JSON.parse(rawText);
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p?.inlineData?.data);
  if (!audioPart) {
    throw new Error(`Resposta sem áudio inlineData: ${rawText.slice(0, 350)}`);
  }

  const mimeType = String(audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000');
  const rawBytes = Buffer.from(audioPart.inlineData.data, 'base64');

  const isAlreadyWav = rawBytes.length >= 4 && rawBytes.subarray(0, 4).toString('ascii') === 'RIFF';
  const isMp3 = mimeType.includes('mpeg') || mimeType.includes('mp3');
  const isOgg = mimeType.includes('ogg');

  if (isAlreadyWav) {
    return { buffer: rawBytes, ext: '.wav', mimeType };
  }
  if (isMp3) {
    return { buffer: rawBytes, ext: '.mp3', mimeType };
  }
  if (isOgg) {
    return { buffer: rawBytes, ext: '.ogg', mimeType };
  }

  // Raw PCM (ex.: audio/L16;codec=pcm;rate=24000) -> encapsular em WAV padrão
  const rateMatch = mimeType.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const wavBuffer = pcm16ToWav(rawBytes, sampleRate, 1, 16);
  return { buffer: wavBuffer, ext: '.wav', mimeType: `${mimeType} -> audio/wav (${sampleRate}Hz)` };
}

// ---------------------- Preview Server ----------------------

function startPreviewServer(port) {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
  };

  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const filePath = path.resolve(OUT_DIR, rel);
    if (!filePath.startsWith(OUT_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`\n🎙️  MAD EARTH — Audition Deck rodando em http://127.0.0.1:${port}`);
    console.log('    Pressione Ctrl+C para encerrar.\n');
  });
}

// ---------------------- Main ----------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.serve) {
    startPreviewServer(args.port);
    return;
  }

  const { apiKey, forcedModel } = getEnvConfig();
  if (!apiKey) {
    console.error('\n❌ GEMINI_API_KEY não encontrada!');
    console.error('   1) Gere uma chave gratuita em: https://aistudio.google.com/apikey');
    console.error(`   2) Cole em: ${path.join(GAME_DIR, '.env')}  (GEMINI_API_KEY=sua_chave_aqui)`);
    console.error('   3) Rode novamente: npm run voices:samples\n');
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const model = await discoverTtsModel(apiKey, args.model || forcedModel);
  console.log(`\n🎙️  MAD EARTH — Gerador de Amostras Gemini TTS`);
  console.log(`   Modelo selecionado: ${model}`);
  console.log(`   Saída: ${OUT_DIR}\n`);

  const targetSamples = args.only ? SAMPLES.filter((s) => args.only.has(s.id)) : SAMPLES;
  if (targetSamples.length === 0) {
    console.error('Nenhuma amostra encontrada para o filtro --only informado.');
    process.exit(1);
  }

  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  let existingManifest = {};
  if (fs.existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      for (const item of parsed.samples || []) {
        existingManifest[item.id] = item;
      }
    } catch {
      existingManifest = {};
    }
  }

  let generatedCount = 0;
  let skippedCount = 0;
  const results = [];

  for (let i = 0; i < SAMPLES.length; i++) {
    const sample = SAMPLES[i];
    const inTarget = targetSamples.some((t) => t.id === sample.id);
    const defaultWavPath = path.join(OUT_DIR, `${sample.id}.wav`);

    if (sample.stitchFrom) {
      const partPaths = sample.stitchFrom.map((id) => path.join(OUT_DIR, `${id}.wav`));
      const allExist = partPaths.every((p) => fs.existsSync(p) && fs.statSync(p).size > 100);
      if (!allExist) {
        console.log(`⏭️  [${sample.id}] aguardando partes (${sample.stitchFrom.join(', ')})`);
        if (existingManifest[sample.id]) results.push(existingManifest[sample.id]);
        continue;
      }
      const stitchedBuf = stitchWavFiles(partPaths, sample.stitchGapSec ?? 0.75);
      fs.writeFileSync(defaultWavPath, stitchedBuf);
      const durationSec = estimateWavDurationSec(stitchedBuf);
      console.log(
        `🧵 [${sample.id}] Costurado de ${sample.stitchFrom.length} partes (${(stitchedBuf.length / 1024).toFixed(1)} KB, ${durationSec}s)`,
      );
      results.push({
        ...sample,
        file: `${sample.id}.wav`,
        model,
        bytes: stitchedBuf.length,
        durationSec,
      });
      continue;
    }

    if (!inTarget) {
      if (existingManifest[sample.id]) results.push(existingManifest[sample.id]);
      continue;
    }

    const previousSample = existingManifest[sample.id];
    const audioMatchesScript = !previousSample || (previousSample.file && previousSample.text === sample.text);
    if (!args.force && audioMatchesScript && fs.existsSync(defaultWavPath) && fs.statSync(defaultWavPath).size > 100) {
      console.log(`⏭️  [${sample.id}] já existe (use --force para regerar)`);
      const buf = fs.readFileSync(defaultWavPath);
      results.push({
        ...sample,
        file: `${sample.id}.wav`,
        model: existingManifest[sample.id]?.model || model,
        bytes: buf.length,
        durationSec: estimateWavDurationSec(buf),
      });
      skippedCount++;
      continue;
    }

    console.log(`🔊 [${i + 1}/${SAMPLES.length}] Gerando ${sample.id} (${sample.character} • voz ${sample.voiceName})...`);
    try {
      const { buffer, ext, mimeType } = await callGeminiTts({ apiKey, model, sample });
      const fileName = `${sample.id}${ext}`;
      const outPath = path.join(OUT_DIR, fileName);
      fs.writeFileSync(outPath, buffer);
      const durationSec = ext === '.wav' ? estimateWavDurationSec(buffer) : null;
      console.log(
        `   ✅ Salvo ${fileName} (${(buffer.length / 1024).toFixed(1)} KB${durationSec ? `, ${durationSec}s` : ''}) [${mimeType}]`,
      );
      results.push({
        ...sample,
        file: fileName,
        model,
        bytes: buffer.length,
        durationSec,
      });
      generatedCount++;

      // Pausa gentil entre requisições para evitar 429 no tier gratuito
      if (i < SAMPLES.length - 1) {
        await sleep(1500);
      }
    } catch (err) {
      console.error(`   ❌ Falha em ${sample.id}: ${err.message}`);
      results.push({
        ...sample,
        file: null,
        previousFile: previousSample?.previousFile ?? previousSample?.file ?? undefined,
        model,
        error: err.message,
      });
    }
  }

  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        model,
        samples: results,
      },
      null,
      2,
    ),
    'utf8',
  );

  console.log(`\n🏁 Concluído! Gerados: ${generatedCount} | Pulados: ${skippedCount}`);
  console.log(`   Para ouvir e testar efeitos ao vivo, rode: npm run voices:preview\n`);
}

main().catch((err) => {
  console.error('\n❌ Erro fatal:', err);
  process.exit(1);
});
