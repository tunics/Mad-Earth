import { wave } from './voice-wave.mjs';

const loopback = new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
export function voiceTakes(environment, request = fetch, now = Date.now) {
  let available = 0;
  let busy = false;
  return {
    name: 'mad-earth-local-voice-takes',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__voice/take', async (req,res) => {
        const fail = (code,msg) => {
          res.statusCode=code;
          res.end(msg);
        };
        res.setHeader('Cache-Control','no-store');
        const {host, origin}=req.headers;
        if (!loopback.has(req.socket.remoteAddress) ||
            !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host || '') ||
            origin !== (req.socket.encrypted?'https://':'http://')+host ||
            req.method!=='POST' || req.headers['content-type']!=='application/json' ||
            req.headers['x-voice-lab']!=='take')
          return fail(403,'Abra o Vite em localhost para gerar.');
        if (busy || now()<available) return fail(429,'Aguarde alguns segundos antes de gerar outra tomada.');
        const env=environment();
        const key=env.GEMINI_API_KEY||env.GOOGLE_API_KEY;
        if (!key) return fail(503,'Chave do Gemini ausente no servidor local.');
        busy=true;
        try {
          let raw='';
          req.setEncoding('utf8');
          for await(const chunk of req){
            raw+=chunk;
            if(raw.length>4096)return fail(413,'Pedido muito longo.');
          }
          let input;
          try { input=JSON.parse(raw); } catch { return fail(400,'JSON inválido.'); }
          const {text,style,voice}=input||{};
          if (![text,style].every(t=>typeof t==='string' && t.trim() && t.length<=800) ||
              !['Fenrir','Algenib','Puck'].includes(voice))
            return fail(400,'Revise voz, texto e direção.');
          const model=env.GEMINI_TTS_MODEL||'gemini-3.8-flash-tts';
          available=now()+11000;
          const response=await request('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
            method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
            headers:{'Content-Type':'application/json','x-goog-api-key':key},
            body:JSON.stringify({
              contents:[{role:'user',parts:[{text,speechMetadata:{style}}]}],
              generationConfig:{responseModalities:['AUDIO'],temperature:voice==='Algenib'?0.35:0.45,
                speechConfig:{languageCode:'pt-BR',voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}
            })
          });
          if(!response.ok) return fail(response.status,'Gemini HTTP '+response.status+'. Nenhuma repetição automática.');
          const data=await response.json();
          const clip=data.candidates?.[0]?.content?.parts?.find(p=>p.inlineData)?.inlineData;
          if(!clip?.data || !/wav|(?:pcm|l16).*24000/i.test(clip.mimeType)) return fail(502,'Resposta sem áudio compatível.');
          const bytes=wave(clip.data);
          res.setHeader('Content-Type','audio/wav');
          res.setHeader('X-Voice-Tokens',String(data.usageMetadata?.totalTokenCount??''));
          res.end(bytes);
        } catch {
          fail(502,'Falha na geração. Confira o uso no Google antes de repetir.');
        } finally { busy=false; }
      });
    }
  };
}
