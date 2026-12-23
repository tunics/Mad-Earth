// Um voto por peça anterior, mesmo quando há várias tags em comum.
export function affinityFactor(tags, previous) {
  if (!tags?.length) return 1;
  let factor = 1;
  for (const item of previous) {
    if (item.tags?.some(tag => tags.includes(tag)) && ++factor === 3) break;
  }
  return factor;
}

export function preferences(tags = [], frequency = 1) {
  if (!Array.isArray(tags) || tags.some(t => typeof t !== 'string'))
    throw Error('Use uma lista de tags de texto.');
  const clean = [...new Set(tags.map(t => t.trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[ _-]+/g,'-')).filter(Boolean))];
  if (clean.length > 8 || clean.some(t => !/^[a-z0-9][a-z0-9-]{0,31}$/.test(t)))
    throw Error('Use até 8 tags com letras, números ou hífen, até 32 caracteres cada.');
  if (!Number.isFinite(frequency) || frequency < 0.1 || frequency > 5)
    throw Error('O peso precisa ficar entre 0,1 e 5.');
  return { tags:clean, frequency };
}
