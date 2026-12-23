import os
import re
import sys
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
import vtracer

DEFAULT_SRC = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\.user_uploaded\media_1797947981918_cfc43b11.jpg'
WORK = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\scratch\pilot_pipeline\mouths_work'
OUT_ROOT = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\mouths_sheet'

SHEET_NAMES = [
    'Fechada',
    'Sorriso_aberto',
    'Tristeza',
    'Medo',
    'Dentes_cerrados',
    'Debochado',
    'Insanidade',
    'Surpresa',
]


def find_bands(proj_bool, min_gap=20, min_len=25):
    bands = []
    in_b = False
    st = 0
    for i, v in enumerate(proj_bool):
        if v and not in_b:
            st = i
            in_b = True
        elif not v and in_b:
            if i - st >= min_len:
                if bands and st - bands[-1][1] < min_gap:
                    bands[-1] = (bands[-1][0], i)
                else:
                    bands.append((st, i))
            in_b = False
    if in_b and len(proj_bool) - st >= min_len:
        bands.append((st, len(proj_bool)))
    return bands


def flood_fill_exterior(white_mask):
    H, W = white_mask.shape
    ext = np.zeros((H, W), dtype=bool)
    q = deque()
    for x in range(W):
        if white_mask[0, x]:
            ext[0, x] = True
            q.append((0, x))
        if white_mask[H - 1, x]:
            ext[H - 1, x] = True
            q.append((H - 1, x))
    for y in range(H):
        if white_mask[y, 0] and not ext[y, 0]:
            ext[y, 0] = True
            q.append((y, 0))
        if white_mask[y, W - 1] and not ext[y, W - 1]:
            ext[y, W - 1] = True
            q.append((y, W - 1))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and white_mask[ny, nx] and not ext[ny, nx]:
                ext[ny, nx] = True
                q.append((ny, nx))
    return ext


def erode(mask_bool, r=3):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MinFilter(r * 2 + 1))
    return np.array(im) > 128


def dilate(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.array(im) > 128


def trace_mask(mask_bool, tag, profile='shape'):
    if not np.any(mask_bool):
        return []
    arr = np.where(mask_bool[:, :, None], np.uint8(0), np.uint8(255))
    arr = np.repeat(arr, 3, axis=2)
    png_p = os.path.join(WORK, f'{tag}.png')
    svg_p = os.path.join(WORK, f'{tag}.svg')
    Image.fromarray(arr, 'RGB').save(png_p)

    cfg = vtracer.Config.bw()
    cfg.mode = 'spline'
    cfg.path_precision = 1
    cfg.optimize = 1
    if profile == 'ink':
        cfg.filter_speckle = 2
        cfg.corner_threshold = 42
        cfg.length_threshold = 2.2
        cfg.splice_threshold = 35
    else:
        cfg.filter_speckle = 5
        cfg.corner_threshold = 55
        cfg.length_threshold = 3.0
        cfg.splice_threshold = 45

    vtracer.convert_file(png_p, svg_p, config=cfg)
    with open(svg_p, 'r', encoding='utf-8') as f:
        txt = f.read()

    paths = []
    for m in re.finditer(r'<path\s+([^>]+)/?>', txt):
        attrs = m.group(1)
        fm = re.search(r'fill="([^"]+)"', attrs)
        if fm and fm.group(1).lower() in ('#fff', '#ffffff', 'white', 'rgb(255,255,255)'):
            continue
        dm = re.search(r'd="([^"]+)"', attrs)
        if not dm:
            continue
        d = dm.group(1)
        if d.startswith('M0 0 L1080 0 L1080 1440 L0 1440'):
            continue
        tm = re.search(r'transform="([^"]+)"', attrs)
        paths.append((d, tm.group(1) if tm else ''))
    return paths


def run(src_path, model_id='hq_expressive', label='Bocas HQ Expressivas (8 expr)', gender='M'):
    out_dir = os.path.join(OUT_ROOT, model_id)
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)

    im = Image.open(src_path).convert('RGB')
    W, H = im.size
    arr = np.array(im, dtype=np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    non_white = ~((r > 235) & (g > 235) & (b > 235))
    rows = find_bands(non_white.sum(axis=1) > 30, min_gap=30, min_len=30)
    cols = find_bands(non_white.sum(axis=0) > 30, min_gap=15, min_len=40)
    print(f'[{model_id}] Image {W}x{H} -> {len(rows)} rows x {len(cols)} cols')
    assert len(rows) == 2 and len(cols) == 4, f'Expected 2x4 grid, got {len(rows)}x{len(cols)}'

    # Calibra escala global pela largura da linha preta da boca 0 (Fechada):
    # No Brawler HQ, a boca fechada vai de x≈412..668 (largura = 256px), linha labial em y≈892!
    y0_0, y1_0 = rows[0]
    x0_0, x1_0 = cols[0]
    p0 = arr[y0_0:y1_0, x0_0:x1_0]
    p0_lum = 0.299 * p0[:, :, 0] + 0.587 * p0[:, :, 1] + 0.114 * p0[:, :, 2]
    # Linha principal da boca (metade superior da célula)
    p0_dark = p0_lum[: (y1_0 - y0_0) // 2 + 15, :] < 75
    _, p0_xs = np.where(p0_dark)
    mouth0_w = p0_xs.max() - p0_xs.min()
    scale = 264.0 / mouth0_w
    print(f'Calibration from Fechada: dark mouth width={mouth0_w}px -> global scale={scale:.4f}')

    poses = []
    idx = 0
    for ri, (y0, y1) in enumerate(rows):
        for ci, (x0, x1) in enumerate(cols):
            name = SHEET_NAMES[idx]
            pad = 10
            ya, yb = max(0, y0 - pad), min(H, y1 + pad)
            xa, xb = max(0, x0 - pad), min(W, x1 + pad)
            crop = im.crop((xa, ya, xb, yb))
            cw, ch = crop.size
            nw, nh = int(round(cw * scale)), int(round(ch * scale))
            up = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            u = np.array(up, dtype=np.int16)
            ur, ug, ub = u[:, :, 0], u[:, :, 1], u[:, :, 2]
            ulum = 0.299 * ur + 0.587 * ug + 0.114 * ub
            usat = np.maximum(np.maximum(ur, ug), ub) - np.minimum(np.minimum(ur, ug), ub)

            is_bg_white = (ur > 234) & (ug > 230) & (ub > 226) & (usat < 18)
            ext_bg = flood_fill_exterior(is_bg_white)
            fg = ~ext_bg

            # Alinha horizontalmente pelo centro da massa da boca em x=540 e verticalmente pelo lábio superior em y=876!
            ys_f, xs_f = np.where(fg)
            cx_local = (xs_f.min() + xs_f.max()) / 2.0
            # Encontra o y da linha preta superior da boca (primeiro pico de pixels escuros na coluna central)
            mid_strip = ulum[:, int(cx_local - 24):int(cx_local + 24)] < 80
            dark_rows = np.where(mid_strip.any(axis=1))[0]
            y_lip_top = dark_rows[0] if len(dark_rows) else (ys_f.min() + (ys_f.max() - ys_f.min()) * 0.35)
            # Posição mais próxima do nariz (ponta em y=848, filtro labial enxuto como no Brawler original em y≈853..866)
            y_target_top = [866, 858, 864, 862, 860, 862, 858, 860][idx]

            px = int(round(540 - cx_local))
            py = int(round(y_target_top - y_lip_top))

            def to_canvas(mask_local):
                c = np.zeros((1440, 1080), dtype=bool)
                yd0, yd1 = max(0, py), min(1440, py + nh)
                xd0, xd1 = max(0, px), min(1080, px + nw)
                c[yd0:yd1, xd0:xd1] = mask_local[yd0 - py:yd1 - py, xd0 - px:xd1 - px]
                return c

            fg_inner = to_canvas(erode(fg, 7))

            # Tom médio de pele na célula
            skin_pix = fg & (ulum > 105) & (ulum < 215) & ((ur - ub) > 35) & ((ur - ug) < 85)
            skin_lum = float(np.median(ulum[skin_pix])) if np.any(skin_pix) else 166.0

            # 1. Traços / cavidade preta / hachuras (ink)
            ink_local = fg & (ulum < 82)
            ink_c = to_canvas(ink_local)

            # 2. Dentes (creme muito claro e com B alto >= 175, diferente do brilho pêssego onde B < 170!)
            # Só existe nas bocas com dentes à mostra (1: Sorriso aberto, 3: Medo, 4: Dentes cerrados, 6: Insanidade)
            has_teeth = idx in (1, 3, 4, 6)
            if has_teeth:
                teeth_local = fg & (~ink_local) & (ur > 218) & (ug > 205) & (ub > 172) & ((ur - ub) < 62)
                # Garante que os dentes estão cercados pela zona escura da boca (evita pegar brilho na pele)
                teeth_c = to_canvas(teeth_local) & fg_inner
            else:
                teeth_c = np.zeros((1440, 1080), dtype=bool)

            # 3. Língua (vermelho/terracota escuro dentro da boca aberta — apenas nas poses 1 e 7!)
            has_tongue = idx in (1, 7)
            if has_tongue:
                tongue_local = fg & (~ink_local) & (ur > 118) & ((ur - ug) > 58) & (ug < 105) & (ub < 95)
                tongue_c = to_canvas(tongue_local) & fg_inner
            else:
                tongue_c = np.zeros((1440, 1080), dtype=bool)

            # 4. Sombra (overlay #000) e 5. Luz (overlay #fff) — erodidas 7px da borda externa, sem pele base!
            non_special = fg_inner & (~ink_c) & (~teeth_c) & (~tongue_c)
            shade_c = to_canvas(fg & (ulum >= 82) & (ulum < skin_lum - 14)) & non_special
            shine_c = to_canvas(fg & (ulum > skin_lum + 24)) & non_special

            # Detecta cantos reais da boca (para articulação do bigode caso o usuário ative bigode!)
            ink_ys, ink_xs = np.where(ink_c & (np.arange(1440)[:, None] < y_target_top + 95))
            if len(ink_xs):
                lx_c = int(ink_xs.min())
                rx_c = int(ink_xs.max())
                ly_c = int(np.median(ink_ys[ink_xs <= lx_c + 8]))
                ry_c = int(np.median(ink_ys[ink_xs >= rx_c - 8]))
            else:
                lx_c, ly_c, rx_c, ry_c = 410, 895, 670, 895

            tag = f'{model_id}_m{idx}'
            p_teeth = trace_mask(teeth_c, f'{tag}_teeth', 'shape')
            p_tongue = trace_mask(tongue_c, f'{tag}_tongue', 'shape')
            p_shade = trace_mask(shade_c, f'{tag}_shade', 'shape')
            p_shine = trace_mask(shine_c, f'{tag}_shine', 'shape')
            p_ink = trace_mask(ink_c, f'{tag}_ink', 'ink')

            print(
                f'  mouth {idx} ({name}): topY={y_target_top} corners=({lx_c},{ly_c})/({rx_c},{ry_c}) | '
                f'teeth={len(p_teeth)} tongue={len(p_tongue)} shade={len(p_shade)} shine={len(p_shine)} ink={len(p_ink)}'
            )

            poses.append({
                'name': name,
                'top': y_target_top,
                'leftCorner': [lx_c, ly_c],
                'rightCorner': [rx_c, ry_c],
                'teeth': p_teeth,
                'tongue': p_tongue,
                'shade': p_shade,
                'shine': p_shine,
                'ink': p_ink,
            })

            def rp(ps, fill, cls, op=1, blend=''):
                st = f' style="mix-blend-mode:{blend}"' if blend else ''
                oa = f' opacity="{op}"' if op != 1 else ''
                return ''.join(f'<path d="{d}" fill="{fill}" class="{cls}"{oa}{st}{f" transform=\"{tr}\"" if tr else ""}/>' for d, tr in ps)

            svg_body = (
                rp(p_shade, '#000000', 'shade', 0.56, 'overlay') +
                rp(p_shine, '#ffffff', 'shine', 0.62, 'overlay') +
                rp(p_ink, '#100b13', 'black') +
                rp(p_teeth, '#fff2d6', 'base') +
                rp(p_tongue, '#b5483d', 'base')
            )
            with open(os.path.join(out_dir, f'mouth_{idx}_{name.lower()}.svg'), 'w', encoding='utf-8') as f:
                f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')

            idx += 1

    payload = {
        'id': model_id,
        'label': label,
        'gender': gender,
        'poses': poses,
    }
    js_path = os.path.join(out_dir, 'mouthsData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write(f'// Auto-gerado pelo pipeline Mouth Expression Sheet (VTracer) — {model_id} (8 expressões)\n')
        f.write('export const mouthSheetData = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'DONE! Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    mid = sys.argv[2] if len(sys.argv) > 2 else 'hq_expressive'
    lbl = sys.argv[3] if len(sys.argv) > 3 else 'Bocas HQ Expressivas (8 expr)'
    gnd = sys.argv[4] if len(sys.argv) > 4 else 'M'
    run(src, mid, lbl, gnd)
