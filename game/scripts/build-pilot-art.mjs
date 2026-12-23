// Fontes internas 1:1. O importador do Lab trata SVGs livres de editores.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../public/portraits/assets/', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n');

// O formato de fábrica usa somente grupos semânticos e curvas já posicionadas.
// Falhe em vez de ignorar escalas, recortes ou elementos fora desse formato.
function geometry(file) {
  const art = {};
  const source = read(file);
  const body = source.match(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 1080 1440" width="1080" height="1440">([\s\S]*)<\/svg>\s*$/)?.[1];
  const remainder = body?.replace(/<g id="[a-z_]+_([a-z]+)" fill="#[a-f\d]{6}">([\s\S]*?)<\/g>/g, (_, layer, paths) => {
    if (art[layer]) throw Error(file + ' — grupo repetido: ' + layer);
    const curves = [];
    const rest = paths.replace(/<path d="(M[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+[zZ])"\/>/g, (_, d) => {
      curves.push([d, '']);
      return '';
    });
    if (rest.trim() || !curves.length) throw Error(file + ' — confira ' + layer);
    art[layer] = curves;
    return '';
  });
  if (remainder?.trim() !== '' || !art.ink) throw Error(file + ' — SVG fora do formato de fábrica');
  return art;
}

export function buildArt(check = false) {
  const files = new Map();
  function module(file, name, data) {
    files.set(file, '// Gerado por scripts/build-pilot-art.mjs a partir dos SVGs.\nexport const ' +
      name + ' = ' + JSON.stringify(data) + ';\n');
  }
  for (const [pilot, gender] of [['brawler','M'], ['valkyrie','F'], ['nara','F']]) {
    const dir = pilot + '_hq/';
    const parts = {};
    for (const key of ['head_base','ear_left','ear_right','neck','torso']) {
      const art = geometry(dir + key + '.svg');
      if (!art.base || (key === 'head_base' && art.base.length !== 1)) throw Error(dir + key + ' — base inválida');
      parts[key === 'head_base' ? 'head' : key] = art;
    }
    module(dir + 'partsData.js', pilot + 'Data', parts);

    if (pilot === 'nara') continue;
    const female = gender === 'F';
    const id = female ? 'hq_fem_expressive' : 'hq_expressive';
    const folder = 'mouths_sheet/' + id + '/';
    const poses = JSON.parse(read(folder + 'poses.json')).map(({file, ...meta}) => {
      const art = geometry(folder + file);
      if (!art.lip) throw Error(file + ' — máscara labial ausente');
      return { ...meta, ...art };
    });
    if (poses.length !== 6) throw Error(id + ' — são necessárias seis poses');
    module(folder + 'mouthsData.js', female ? 'femMouthSheetData' : 'mouthSheetData', {
      id, gender, label: female ? 'Bocas Femininas HQ (6 expr)' : 'Bocas HQ Expressivas (6 expr)', poses,
    });
  }
  for (const [file, content] of files) {
    if (!check) writeFileSync(new URL(file, root), content);
    else if (read(file) !== content) throw Error('Regenere os dados de ' + file);
  }
}

if (pathToFileURL(resolve(process.argv[1])).href === import.meta.url) buildArt(process.argv.includes('--check'));
