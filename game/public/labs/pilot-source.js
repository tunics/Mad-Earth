import { createPortrait, presets, characterPresets } from '../portraits/driver.js';
import { roles, types } from './pilot-catalog.js';
import { poseFor } from './pilot-fit.js';
import { inspectSvg } from './pilot-svg.js';

const groups = {
  head_base:['faceOutline','faceShading','edgeface'], ear_left:['cup0'], ear_right:['cup1','cuplight'],
  neck:['neck'], torso:['torsoBack','torsoFront'], nose:['nose'], back:['backHair'], front:['crown'],
  mouth:['lips'], eyes:['orb0','socket0','orb1','socket1'], blink:['closed0','closed1'], brows:['brow0','brow1'],
};

function geometry(node) {
  if (node.localName === 'path') return node.getAttribute('d').trim().replace(/([^zZ])$/, '$1Z');
  const [x,y,r] = ['cx','cy','r'].map(k => +node.getAttribute(k));
  return 'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z';
}

// As peças de fábrica são funções do rig. Exporte a geometria local sem o movimento.
export function sources(item) {
  if (item.entries) return item.entries;
  const type = types[item.slot];
  const dna = structuredClone((characterPresets.find(p => p.dna.gender === item.gender) || characterPresets[0]).dna);
  dna.parts[item.slot] = item.id;
  dna.colors.lip = '#b85c4a';
  const rig = createPortrait(document.createElement('div'), { dna, nativeOnly:true, blink:false, idle:false });
  const entries = roles(item.slot).map(pose => {
    const expression = Object.values(presets).find(p => poseFor(type,p,[{pose}],null) === pose);
    rig.configure(expression || presets.Padrão);
    const doc = document.implementation.createDocument('http://www.w3.org/2000/svg','svg');
    const svg = doc.documentElement;
    svg.setAttribute('viewBox','0 0 1080 1440');
    for (const key of groups[pose] || groups[type]) {
      const group = rig.svg.querySelector('[data-part="'+key+'"]');
      for (const node of group.querySelectorAll('path,circle')) {
        if (node.closest('defs')) continue;
        const transforms = [];
        let hidden = false;
        for (let p=node;p!==group;p=p.parentElement) {
          if (p.style.display === 'none') hidden = true;
          if (p.getAttribute('transform')?.trim() && !p.dataset.part?.startsWith('pupil')) transforms.unshift(p.getAttribute('transform'));
        }
        if (hidden) continue;
        const shape = doc.createElementNS(svg.namespaceURI,'path');
        let layer = ['lip','shade','shine','hatch','edge','base'].find(c => node.classList.contains(c)) || 'ink';
        if (key.startsWith('orb') && layer === 'base') layer = 'sclera';
        if (node.localName === 'circle') layer = node.classList.contains('core') ? 'pupil' : node.getAttribute('fill') === 'var(--iris)' ? 'iris' : 'shine';
        if (key === 'lips' && layer === 'base') {
          layer = ({ '#421625':'cavity', '#fff2d6':'teeth', '#b5483d':'tongue' })[node.getAttribute('fill')] || layer;
        }
        if (key === 'faceOutline') layer = 'base';
        if (type === 'eyes' || type === 'brows') shape.id = (key.endsWith('0') ? 'left_' : 'right_') + svg.childElementCount;
        shape.setAttribute('class',layer);
        shape.setAttribute('d',geometry(node));
        if (transforms.length) shape.setAttribute('transform',transforms.join(' '));
        for (const attr of ['fill','fill-rule','opacity']) {
          let value = node.getAttribute(attr);
          if (value?.startsWith('var(')) value = dna.colors[value.slice(6,-1)] || '#100b13';
          if (value?.startsWith('url(')) value = '#100b13';
          if (value) shape.setAttribute(attr,value);
        }
        if (node.style.mixBlendMode) shape.setAttribute('mix-blend-mode',node.style.mixBlendMode);
        svg.append(shape);
      }
    }
    const text = new XMLSerializer().serializeToString(svg);
    return { pose, path:pose+'.svg', svg:text, layers:inspectSvg(text).layers, qa:'revisar', native:true };
  });
  rig.destroy();
  return entries;
}
