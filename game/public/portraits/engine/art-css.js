// Compartilhado pelo retrato, bancada e miniaturas isoladas.
export const artCSS = `
.me-art.secondary{fill:var(--secondary,#dce3ea)}
.me-art.tertiary{fill:var(--tertiary,#b52142)}
.me-art.material1{fill:var(--material1,#edb747);fill-opacity:var(--material1-alpha,1)}
.me-art.material2{fill:var(--material2,#d4dbe1);fill-opacity:var(--material2-alpha,1)}
.me-art.material3{fill:var(--material3,#697780);fill-opacity:var(--material3-alpha,1)}
.me-art.skin{fill:var(--skin,#dc925f)}
.me-art.hair{fill:var(--hair,#653928)}
.me-art.gear{fill:var(--gear,#ffbc14)}
.me-art.iris{fill:var(--iris,#7a4522)}
.me-art.ink,.me-art.pupil,.me-art.lash,.me-art.hatch{fill:var(--ink,#100b13)}
.me-art.hatch{opacity:var(--density,1)}
.me-art.shade,.me-art.socket,.me-art.shine,.me-art.rim{mix-blend-mode:overlay}
.me-art.shade,.me-art.socket{fill:black;opacity:calc(.56 * var(--contrast,1))}
.me-art.shine{fill:white;opacity:calc(.62 * var(--gloss,1))}
.me-art.rim{fill:var(--rim,#ff28b6);opacity:calc(.85 * var(--power,1))}
.me-art.sclera{fill:#fcf6ea}
.me-art.lip{fill:var(--lip,#b85c4a);opacity:var(--lip-opacity,.36);mix-blend-mode:multiply}
.me-art.cavity{fill:#421625}
.me-art.teeth{fill:#fff2d6}
.me-art.tongue{fill:#b5483d}
`;
