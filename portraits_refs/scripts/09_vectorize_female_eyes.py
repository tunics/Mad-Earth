import os
import re
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
import vtracer

ART = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0'
SRC = os.path.join(ART, 'fem_eyes_clean_4x2_1797950682715.jpg')
WORK = os.path.join(ART, r'scratch\pilot_pipeline\fem_eyes_work')
OUT_DIR = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\eyes_sheet\hq_fem_expressive'
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

POSE_NAMES = ['Neutro', 'Alegria', 'Tristeza', 'Medo', 'Raiva', 'Deboche', 'Surpresa', 'Nojo']


def find_bands(proj_bool, min_gap=12, min_len=15):
    bands, in_b, st = [], False, 0
    for i, v in enumerate(proj_bool):
        if v and not in_b:
            st, in_b = i, True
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


def flood_fill_exterior(passable):
    H, W = passable.shape
    ext = np.zeros((H, W), dtype=bool)
    q = deque()
    for x in range(W):
        if passable[0, x]:
            ext[0, x] = True
            q.append((0, x))
        if passable[H - 1, x]:
            ext[H - 1, x] = True
            q.append((H - 1, x))
    for y in range(H):
        if passable[y, 0] and not ext[y, 0]:
            ext[y, 0] = True
            q.append((y, 0))
        if passable[y, W - 1] and not ext[y, W - 1]:
            ext[y, W - 1] = True
            q.append((y, W - 1))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and passable[ny, nx] and not ext[ny, nx]:
                ext[ny, nx] = True
                q.append((ny, nx))
    return ext


def dilate(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.array(im) > 128


def erode(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MinFilter(r * 2 + 1))
    return np.array(im) > 128


def largest_cc(mask_bool):
    H, W = mask_bool.shape
    vis = np.zeros((H, W), dtype=bool)
    best = []
    ys, xs = np.where(mask_bool)
    for sy, sx in zip(ys, xs):
        if vis[sy, sx]:
            continue
        q = deque([(sy, sx)])
        vis[sy, sx] = True
        comp = [(sy, sx)]
        while q:
            y, x = q.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < H and 0 <= nx < W and mask_bool[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    q.append((ny, nx))
                    comp.append((ny, nx))
        if len(comp) > len(best):
            best = comp
    out = np.zeros((H, W), dtype=bool)
    for y, x in best:
        out[y, x] = True
    return out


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
        cfg.length_threshold = 2.0
        cfg.splice_threshold = 35
    else:
        cfg.filter_speckle = 4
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


def rp(ps, fill, cls, op=1, blend=''):
    st = f' style="mix-blend-mode:{blend}"' if blend else ''
    oa = f' opacity="{op}"' if op != 1 else ''
    return ''.join(
        f'<path d="{d}" fill="{fill}" class="{cls}"{oa}{st}{f" transform=\"{tr}\"" if tr else ""}/>'
        for d, tr in ps
    )


def main():
    im = Image.open(SRC).convert('RGB')
    W, H = im.size
    arr = np.array(im, dtype=np.int16)
    non_w = ~((arr[:, :, 0] > 240) & (arr[:, :, 1] > 240) & (arr[:, :, 2] > 240))
    rows = find_bands(non_w.sum(axis=1) > 15, min_gap=20, min_len=20)
    raw_cols = find_bands(non_w.sum(axis=0) > 15, min_gap=20, min_len=40)
    if len(raw_cols) == 4:
        cols = [(raw_cols[0][0], raw_cols[1][1]), (raw_cols[2][0], raw_cols[3][1])]
    else:
        cols = raw_cols
    print(f'[Fem Eyes] {W}x{H} -> {len(rows)} rows x {len(cols)} pair-cols (raw={len(raw_cols)})')
    assert len(rows) == 4 and len(cols) == 2

    # Calibra escala pela largura do par Neutro (row 0, col 0):
    # No rosto 1080x1440, par feminino vai de x≈296..784 (span = 488px), centrado em x=540, y=626!
    x0_0, x1_0 = cols[0]
    y0_0, y1_0 = rows[0]
    p0_nw = non_w[y0_0:y1_0, x0_0:x1_0]
    _, p0_xs = np.where(p0_nw)
    pair0_w = p0_xs.max() - p0_xs.min()
    scale = 484.0 / pair0_w
    print(f'Neutro raw pair_w={pair0_w}px -> global scale={scale:.4f}')

    poses = []
    idx = 0
    for ri, (y0, y1) in enumerate(rows):
        for ci, (x0, x1) in enumerate(cols):
            name = POSE_NAMES[idx]
            pad = 12
            ya, yb = max(0, y0 - pad), min(H, y1 + pad)
            xa, xb = max(0, x0 - pad), min(W, x1 + pad)
            crop = im.crop((xa, ya, xb, yb))
            nw, nh = int(round(crop.width * scale)), int(round(crop.height * scale))
            up = crop.resize((nw, nh), Image.Resampling.LANCZOS)
            u = np.array(up, dtype=np.int16)
            ur, ug, ub = u[:, :, 0], u[:, :, 1], u[:, :, 2]
            ulum = 0.299 * ur + 0.587 * ug + 0.114 * ub
            usat = np.maximum(np.maximum(ur, ug), ub) - np.minimum(np.minimum(ur, ug), ub)

            # Fundo branco externo
            is_white = (ur > 238) & (ug > 236) & (ub > 232) & (usat < 16)
            ink_loc = (ulum < 92)
            # Fecha pequenas brechas na borda do olho antes de separar interior vs exterior
            barrier = dilate(ink_loc | ((ur - ub > 22) & (ulum < 218)), 2)
            ext_bg = flood_fill_exterior(~barrier)
            fg_all = ~flood_fill_exterior(is_white)

            # Centro horizontal do par e vertical
            fys, fxs = np.where(fg_all)
            cx_pair = (fxs.min() + fxs.max()) / 2.0
            cy_pair = (fys.min() + fys.max()) / 2.0
            px = int(round(540 - cx_pair))
            py = int(round(626 - cy_pair))

            def to_c(m):
                c = np.zeros((1440, 1080), dtype=bool)
                yd0, yd1 = max(0, py), min(1440, py + nh)
                xd0, xd1 = max(0, px), min(1080, px + nw)
                c[yd0:yd1, xd0:xd1] = m[yd0 - py:yd1 - py, xd0 - px:xd1 - px]
                return c

            is_closed = (idx == 1)  # Alegria = olhos fechados sorrindo!
            if is_closed:
                sclera_c = np.zeros((1440, 1080), dtype=bool)
            else:
                # Esclera = interior (~ext_bg) que NÃO é contorno preto nem pele escura
                scl_loc = (~ext_bg) & (~ink_loc) & (ulum > 185) & ((ur - ub) < 48)
                sclera_c = to_c(scl_loc)

            ink_c = to_c(ink_loc)
            # Sombreamento da pálpebra (pele pêssego acima do delineado) vira sombra overlay suave (sem sticker de cor!)
            lid_zone = to_c(fg_all & (~ink_loc)) & (~sclera_c)
            lid_eroded = erode(lid_zone | ink_c | sclera_c, 3) & lid_zone
            shade_c = to_c(fg_all & (~ink_loc) & (ulum < 196)) & lid_eroded
            shine_c = np.zeros((1440, 1080), dtype=bool)

            side_data = {}
            for side, x_lo, x_hi, def_cx in (('left', 0, 540, 408), ('right', 540, 1080, 672)):
                sm = np.zeros((1440, 1080), dtype=bool)
                sm[:, x_lo:x_hi] = True

                s_ink = ink_c & sm
                s_shade = shade_c & sm
                s_shine = shine_c & sm
                if is_closed:
                    s_scl = np.zeros((1440, 1080), dtype=bool)
                    s_up = np.zeros((1440, 1080), dtype=bool)
                    cx, cy = def_cx, 626
                else:
                    s_scl_raw = sclera_c & sm
                    s_scl = largest_cc(s_scl_raw)
                    # Expande 2px para entrar sob o delineado preto (zero fresta branca/pele)
                    s_scl = dilate(s_scl, 2)
                    sy, sx = np.where(s_scl)
                    if len(sx):
                        cx = int(round((sx.min() + sx.max()) / 2.0))
                        cy = int(round((sy.min() + sy.max()) / 2.0))
                        # Sombra projetada da pálpebra superior sobre o topo do globo ocular
                        s_up = s_scl & (np.roll(s_ink, 11, axis=0) | np.roll(s_ink, 6, axis=0))
                    else:
                        cx, cy = def_cx, 626
                        s_up = np.zeros((1440, 1080), dtype=bool)

                tag = f'hq_fem_p{idx}_{"L" if side == "left" else "R"}'
                side_data[side] = {
                    'cx': cx,
                    'cy': cy,
                    'sclera': trace_mask(s_scl, f'{tag}_sclera', 'shape'),
                    'upperShadow': trace_mask(s_up, f'{tag}_upshad', 'shape'),
                    'shade': trace_mask(s_shade, f'{tag}_shade', 'shape'),
                    'shine': trace_mask(s_shine, f'{tag}_shine', 'shape'),
                    'ink': trace_mask(s_ink, f'{tag}_ink', 'ink'),
                }

            print(
                f'  pose {idx} ({name:9s}): L=({side_data["left"]["cx"]},{side_data["left"]["cy"]}) scl={len(side_data["left"]["sclera"])} ink={len(side_data["left"]["ink"])} | '
                f'R=({side_data["right"]["cx"]},{side_data["right"]["cy"]}) scl={len(side_data["right"]["sclera"])} ink={len(side_data["right"]["ink"])}'
            )
            poses.append({'name': name, 'left': side_data['left'], 'right': side_data['right']})

            # Salva SVG individual inspecionável por pose
            svg_body = ''
            for side in ('left', 'right'):
                sd = side_data[side]
                svg_body += (
                    rp(sd['sclera'], '#fcf6ea', 'base') +
                    rp(sd['upperShadow'], '#100b13', 'shade', 0.28) +
                    rp(sd['shade'], '#000000', 'shade', 0.45, 'overlay') +
                    rp(sd['ink'], '#100b13', 'black')
                )
            with open(os.path.join(OUT_DIR, f'eye_{idx}_{name.lower()}.svg'), 'w', encoding='utf-8') as f:
                f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')
            idx += 1

    payload = {
        'id': 'hq_fem_expressive',
        'label': 'Olhos Femininos HQ (8 expr)',
        'gender': 'F',
        'irisRadius': 19,
        'poses': poses,
    }
    js_path = os.path.join(OUT_DIR, 'eyesData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline Eye Expression Sheet Feminino (VTracer) — 8 expressões\n')
        f.write('export const femEyeSheetData = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'DONE! Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    main()
