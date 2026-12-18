import { wave } from './voice-wave.mjs';
import { piecesFor } from '../src/audio/fragments.ts';
import { approvedCatalog } from './cabin-lines.mjs';
// From game: node --env-file=.env scripts/generate-race-voices.mjs [id ...]
// PT-BR pilot only. Existing recordings and imported audio are never overwritten.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../public/audio/voice/pt-BR/', import.meta.url));
const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

const model = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
const args = process.argv.slice(2);
const batch = args[0] === '--batch';
if (batch && (!args[1] || args.slice(2).some(a => a !== '--generate' && a !== '--pilot'))) throw Error('--batch arquivo.json [--pilot] [--generate]');
if (!batch && args.some(a => a.startsWith('--') && !['--dark-test','--whisper-test'].includes(a))) throw Error('Opção inválida');
const book = JSON.parse(fs.readFileSync(batch ? args[1] : new URL('../src/audio/cabin.json',import.meta.url),'utf8'));
const catalog = batch ? approvedCatalog(book) : JSON.parse(fs.readFileSync(path.join(dir,'broadcast.json'),'utf8'));
const pilot = batch && args.includes('--pilot');
if (pilot) {
  for (const cue of Object.keys(catalog)) {
    const hosts = catalog[cue].filter(l=>['br01_finish_1_n','br01_kill_3_n'].includes(l.id) && l.variant);
    // Keep only matching names and their approved narrator calls.
    catalog[cue] = hosts.filter(l=>{
      l.variant.entries = l.variant.entries.filter(e=>e.key===(cue==='finish'?'bls':'Ceifador'));
      delete l.responses;
      return l.variant.entries.length;
    });
    if (!catalog[cue].length) delete catalog[cue];
  }
}
const whisper = args.includes('--whisper-test');
const trial = whisper || args.includes('--dark-test');
const ids = trial ? ['weapons_4'] : batch ? [] : args;
let requests = 0;
// Lower the trial by 1.5 semitones and add gentle saturation. Keep 24 kHz WAV.
function darkTake(wav) {
  const rate = 2 ** (-1.5 / 12);
  const n = (wav.length - 44) / 2;
  const out = Buffer.alloc(44 + 2 * Math.floor((n - 1) / rate));
  wav.copy(out, 0, 0, 44);
  let bass = 0;
  for (let i = 0; i < (out.length - 44) / 2; i++) {
    const j = Math.floor(i * rate),
      frac = i * rate - j;
    const x = (wav.readInt16LE(44 + 2 * j) * (1 - frac) + wav.readInt16LE(46 + 2 * j) * frac) / 32768;
    bass += 0.047 * (x - bass);
    out.writeInt16LE(Math.round(28400 * Math.tanh(1.22 * (x + 0.32 * bass))), 44 + 2 * i);
  }
  out.writeUInt32LE(out.length - 8, 4);
  out.writeUInt32LE(out.length - 44, 40);
  return out;
}
const queue = Object.values(catalog).flat();
const parts = new Map();
for (const line of queue) {
  if (!line.variant || (ids.length && !ids.includes(line.id))) continue;
  for (const p of piecesFor(line.variant))
    parts.set(p.audio,{speaker:'narrator',audio:p.audio,text:p.speech,id:line.id});
}
if (batch) {
  const pending = [...queue,...parts.values()].filter(l=>!fs.existsSync(path.join(dir,l.speaker,l.audio)));
  console.error('Falas integrais',queue.length,'· Fragmentos',parts.size,'· Arquivos ausentes',pending.length);
  if (!args.includes('--generate')) {
    console.log(JSON.stringify(catalog,null,2));
    process.exit(0);
  }
}
if (!key) throw Error('Missing Gemini key');
for (const line of [...queue,...parts.values()]) {
  if (ids.length && !ids.includes(line.id)) continue;
  const host = line.speaker === 'narrator';
  if (!host && line.speaker !== 'commentator') continue;
  for (const [file, voiceName] of [
    [whisper ? 'weapons_4_whisper.wav' : trial ? 'weapons_4_dark.wav' : line.audio, book[line.speaker].voice],
    [batch || trial || !host ? undefined : line.alternate, 'Puck'],
  ]) {
    if (!file || !/^[a-z0-9_-]+\.wav$/i.test(file)) continue;
    const out = path.join(dir, line.speaker, file);
    if (fs.existsSync(out)) continue;
    const style = trial && !whisper
      ? 'Português brasileiro. Sintético de voz grave e rouca, triste, ritmo lento e cansado. Sem música.'
      : book[line.speaker].style + (pilot && parts.has(file) ? ' Fale somente o trecho escrito. Ele integra uma chamada esportiva contínua. Mantenha a mesma energia e velocidade, sem alongar vogais. ' + (line.text.endsWith('!') ? 'Finalize com entusiasmo.' : 'Deixe a entonação aberta para a continuação da frase.') : '');
    const body = {
      contents: [{ role: 'user', parts: [{ text: line.text, speechMetadata: { style } }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        temperature: host ? 0.45 : 0.35,
        speechConfig: { languageCode: 'pt-BR', voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    };
    const request = () =>
      fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) +
          ':generateContent',
        {
          method: 'POST',
          headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60000),
        },
      );
    if (pilot && ++requests > 9) throw Error('Limite do piloto');
    if (trial && requests++) throw Error('Limite do teste');
    let res = await request();
    for (let i = 0; !trial && !pilot && res.status === 429 && i < 2; i++) {
      const wait = Math.max(35, Number(res.headers.get('retry-after')) || 0);
      if (wait > 120) break;
      console.log('Limite de geração. Próxima tentativa em ' + wait + ' s.');
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      res = await request();
    }
    if (!res.ok) {
      const err = (await res.json()).error;
      console.log(
        err?.status,
        err?.details?.flatMap((d) => d.violations?.map((v) => v.quotaId) ?? []),
      );
    }
    if (!res.ok) throw Error('Gemini HTTP ' + res.status + ' for ' + file);
    const json = await res.json();
    if (pilot) console.log('tokens',json.usageMetadata?.totalTokenCount);
    if (trial) console.log(model, res.status, json.usageMetadata);
    const clip = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (
      !clip ||
      !(/wav/i.test(clip.mimeType) || (/pcm|L16/i.test(clip.mimeType) && clip.mimeType.includes('24000')))
    )
      throw Error('Expected PCM 24 kHz');
    const audio = trial && !whisper ? darkTake(wave(clip.data)) : wave(clip.data);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, audio, { flag: 'wx' });
    console.log(file, voiceName, ((audio.length - 44) / 48000).toFixed(2));
  }
}
