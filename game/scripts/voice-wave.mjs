export function wave(bytes) {
  let pcm = Buffer.from(bytes, 'base64');
  if (pcm.toString('ascii', 0, 4) === 'RIFF') {
    const i = pcm.indexOf('data');
    if (i < 36 || pcm.readUInt32LE(24) !== 24000 || pcm.readUInt16LE(22) !== 1 || pcm.readUInt16LE(34) !== 16)
      throw Error('Expected mono WAV 24 kHz');
    pcm = pcm.subarray(i + 8, i + 8 + pcm.readUInt32LE(i + 4));
  }
  if (pcm.length % 2 || pcm.length < 4800) throw Error('Invalid PCM');
  let a = 0,
    b = pcm.length,
    peak = 0;
  for (let i = 0; i < b; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)));
  if (peak < 300) throw Error('Empty take');
  while (a < b && Math.abs(pcm.readInt16LE(a)) < 100) a += 2;
  while (b > a && Math.abs(pcm.readInt16LE(b - 2)) < 100) b -= 2;
  const data = pcm.subarray(Math.max(0, a - 1440), b + 4800);
  for (let i = 0; i < data.length; i += 2)
    data.writeInt16LE(Math.round(data.readInt16LE(i) * Math.min(3, 26000 / peak)), i);
  const h = Buffer.from(
    '524946460000000057415645666d74201000000001000100c05d000080bb0000020010006461746100000000',
    'hex',
  );
  h.writeUInt32LE(36 + data.length, 4);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
