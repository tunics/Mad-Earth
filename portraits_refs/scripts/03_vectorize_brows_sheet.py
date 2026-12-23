import os
import re
import json
import numpy as np
from PIL import Image, ImageDraw
import vtracer

SRC = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\.user_uploaded\media_1797944370097_75a98d13.jpg'
WORK = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\scratch\pilot_pipeline\brows_work'
OUT_DIR = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\brows_sheet'
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

STYLE_META = [
    ('hq_thick', 'Grossa Angular (HQ · 7 expr)', 'M'),
    ('cyber_razor', 'Afiada Navalha (Cyber · 7 expr)', 'F'),
    ('classic_curve', 'Curva Expressiva (Clássica · 7 expr)', 'U'),
]
POSE_NAMES = [
    'Neutra',
    'Preocupada',
    'Medo',
    'Furioso',
    'Assimétrica',
    'Surpreso',
    'Dor',
]


def find_bands(proj_bool, min_gap=10, min_len=8):
    bands = []
    in_band = False
    start = 0
    for i, v in enumerate(proj_bool):
        if v and not in_band:
            start = i
            in_band = True
        elif not v and in_band:
            if i - start >= min_len:
                if bands and start - bands[-1][1] < min_gap:
                    bands[-1] = (bands[-1][0], i)
                else:
                    bands.append((start, i))
            in_band = False
    if in_band and len(proj_bool) - start >= min_len:
        bands.append((start, len(proj_bool)))
    return bands


def trace_mask_to_paths(mask_bool, tag):
    if not np.any(mask_bool):
        return []
    arr = np.where(mask_bool[:, :, None], np.uint8(0), np.uint8(255))
    arr = np.repeat(arr, 3, axis=2)
    png_p = os.path.join(WORK, f'{tag}.png')
    svg_p = os.path.join(WORK, f'{tag}.svg')
    Image.fromarray(arr, 'RGB').save(png_p)

    cfg = vtracer.Config.bw()
    cfg.mode = 'spline'
    cfg.filter_speckle = 3
    cfg.corner_threshold = 45
    cfg.length_threshold = 2.5
    cfg.splice_threshold = 40
    cfg.path_precision = 1
    cfg.optimize = 1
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


def main():
    im = Image.open(SRC).convert('L')
    W, H = im.size
    arr = np.array(im)
    ink = arr < 140
    print(f'Brow sheet size: {W}x{H}')

    # Detecta automaticamente as 7 faixas horizontais (linhas de expressão)
    row_bands = find_bands(ink.sum(axis=1) > 15, min_gap=20, min_len=15)
    print(f'Detected {len(row_bands)} rows:', row_bands)

    # Detecta automaticamente os 3 blocos de colunas (cada coluna tem 2 sobrancelhas juntas com gap menor que o gap entre colunas)
    # Primeiro acha todos os 6 sub-blocos (L/R de cada estilo), depois agrupa em 3 pares
    sub_cols = find_bands(ink.sum(axis=0) > 15, min_gap=6, min_len=20)
    print(f'Detected {len(sub_cols)} sub-columns:', sub_cols)
    assert len(row_bands) == 7, f'Expected 7 rows, got {len(row_bands)}'
    assert len(sub_cols) == 6, f'Expected 6 sub-columns (3 pairs), got {len(sub_cols)}'

    col_pairs = [(sub_cols[0][0], sub_cols[1][1]), (sub_cols[2][0], sub_cols[3][1]), (sub_cols[4][0], sub_cols[5][1])]
    col_mids = [(sub_cols[0][1] + sub_cols[1][0]) // 2, (sub_cols[2][1] + sub_cols[3][0]) // 2, (sub_cols[4][1] + sub_cols[5][0]) // 2]
    print('Column pairs:', col_pairs, 'mids:', col_mids)

    # Na grade 1080x1440 do Brawler HQ:
    # Largura calibrada para enquadrar os olhos sem vazar para as têmporas,
    # e suavização vertical (scale_y = scale_x * 0.78) para não exagerar os ângulos da referência.
    # Cada pose é posicionada rente à pálpebra superior dos olhos `hq_expressive` sem sobrepor a esclera!
    STYLE_SPAN_X = {
        'hq_thick': 500.0,
        'cyber_razor': 478.0,
        'classic_curve': 494.0,
    }
    Y_FLATTEN = 0.78
    # Alvo da borda inferior média da sobrancelha na faixa do olho (x=340..465) por expressão:
    # 0:Neutra(lid=587), 1:Preocupada(588), 2:Medo(574), 3:Furioso(588), 4:Assimétrica(587/569), 5:Surpreso(569), 6:Dor(589)
    TARGET_MID_BOT = [590, 588, 577, 595, 594, 570, 594]
    EYES_WORK = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0\scratch\pilot_pipeline\eyes_work'
    # Mapeia cada pose de sobrancelha (0..6) para o olho mais aberto pareado com ela (para checar colisão com a esclera)
    PAIRED_EYE_POSE = [0, 2, 3, 4, 6, 6, 7]

    result = {}
    for c_idx, (style_id, label, gender) in enumerate(STYLE_META):
        x0, x1 = col_pairs[c_idx]
        x_mid = col_mids[c_idx]
        col_w = x1 - x0
        scale_x = STYLE_SPAN_X[style_id] / col_w
        scale_y = scale_x * Y_FLATTEN
        print(f'\n=== Style {c_idx+1}: {style_id} (col_w={col_w}, scale_x={scale_x:.3f}, scale_y={scale_y:.3f}) ===')

        poses = []
        for r_idx, (y0, y1) in enumerate(row_bands):
            cell_im = im.crop((x0, y0, x1, y1))

            # Separa esquerda e direita em imagens 1080x1440 usando a linha divisória x_mid - x0
            local_mid = x_mid - x0
            left_crop = cell_im.copy()
            la = np.array(left_crop)
            la[:, local_mid:] = 255
            left_crop = Image.fromarray(la, 'L')

            right_crop = cell_im.copy()
            ra = np.array(right_crop)
            ra[:, :local_mid] = 255
            right_crop = Image.fromarray(ra, 'L')

            nw = int(round(col_w * scale_x))
            nh = int(round((y1 - y0) * scale_y))
            px = int(round(540 - (local_mid * scale_x)))

            # Mede a borda inferior real da sobrancelha esquerda na faixa do olho (x=340..465) já reescalada
            up_L = left_crop.resize((nw, nh), Image.Resampling.LANCZOS)
            arr_L = np.array(up_L) < 135
            band_x0 = max(0, 340 - px)
            band_x1 = min(nw, 465 - px)
            by_L, _ = np.where(arr_L[:, band_x0:band_x1])
            local_mid_bot = int(by_L.max()) if len(by_L) else int(np.where(arr_L)[0].max())
            py = int(round(TARGET_MID_BOT[r_idx] - local_mid_bot))

            # Checa contra a esclera do olho pareado (L e R) para garantir folga mínima de >= 4px (zero sobreposição!)
            ep = PAIRED_EYE_POSE[r_idx]
            scl_L_path = os.path.join(EYES_WORK, f'hq_expressive_p{ep}_L_sclera.png')
            scl_R_path = os.path.join(EYES_WORK, f'hq_expressive_p{ep}_R_sclera.png')
            if os.path.exists(scl_L_path) and os.path.exists(scl_R_path):
                scl_L = np.array(Image.open(scl_L_path).convert('L')) < 128
                scl_R = np.array(Image.open(scl_R_path).convert('L')) < 128
                up_R = right_crop.resize((nw, nh), Image.Resampling.LANCZOS)
                for _ in range(30):
                    cL = Image.new('L', (1080, 1440), 255)
                    cL.paste(up_L, (px, py))
                    mL = np.array(cL) < 135
                    cR = Image.new('L', (1080, 1440), 255)
                    cR.paste(up_R, (px, py))
                    mR = np.array(cR) < 135
                    # Dilata verticalmente 5px para garantir folga visual limpa acima da esclera
                    hit_L = np.any(mL & np.roll(scl_L, -5, axis=0))
                    hit_R = np.any(mR & np.roll(scl_R, -5, axis=0))
                    if not (hit_L or hit_R):
                        break
                    py -= 2

            def place_and_trace(sub_im, side_tag):
                up = sub_im.resize((nw, nh), Image.Resampling.LANCZOS)
                canvas = Image.new('L', (1080, 1440), 255)
                canvas.paste(up, (px, py))
                mask = np.array(canvas) < 135
                return trace_mask_to_paths(mask, f'{style_id}_r{r_idx}_{side_tag}')

            p_left = place_and_trace(left_crop, 'L')
            p_right = place_and_trace(right_crop, 'R')
            print(f'  row {r_idx} ({POSE_NAMES[r_idx]}): py={py} L={len(p_left)} paths, R={len(p_right)} paths')
            poses.append({'name': POSE_NAMES[r_idx], 'left': p_left, 'right': p_right})

        result[style_id] = {
            'id': style_id,
            'label': label,
            'gender': gender,
            'poses': poses,
        }

        # Salva 1 SVG preview inspecionável por estilo (com todas as 7 expressões empilhadas em camadas)
        svg_layers = []
        for idx_p, pose in enumerate(poses):
            vis = '' if idx_p == 0 else ' display="none"'
            ps = ''.join(f'<path d="{d}" fill="#100b13"{f" transform=\"{tr}\"" if tr else ""}/>' for d, tr in (pose['left'] + pose['right']))
            svg_layers.append(f'<g id="pose_{idx_p}_{pose["name"]}"{vis}>{ps}</g>')
        with open(os.path.join(OUT_DIR, f'{style_id}.svg'), 'w', encoding='utf-8') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440">{"".join(svg_layers)}</svg>')

    js_path = os.path.join(OUT_DIR, 'browsData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline Expression Sheet (VTracer) — 3 estilos x 7 expressões\n')
        f.write('export const browPoseLabels = ' + json.dumps(POSE_NAMES, ensure_ascii=False) + ';\n')
        f.write('export const browSheets = ' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'\nDONE! Saved {js_path} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    main()
