import os
import re
import json
import numpy as np
from PIL import Image, ImageFilter
import vtracer

BASE = r'D:\Users\81358067\.gemini\antigravity\brain\6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0'
WORK = os.path.join(BASE, 'scratch', 'pilot_pipeline')
PARTS_DIR = os.path.join(WORK, 'parts_png')
MASKS_DIR = os.path.join(WORK, 'masks_png')
OUT_ASSETS = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits\assets\brawler_hq'
os.makedirs(MASKS_DIR, exist_ok=True)
os.makedirs(OUT_ASSETS, exist_ok=True)


def trace_binary_mask(mask_bool, name, profile='shape'):
    """
    Vetoriza uma máscara binária (1080x1440) com VTracer usando curvas Bézier reais
    e retorna apenas os strings `d="..."` dos paths (descartando fundo branco).
    """
    if not np.any(mask_bool):
        return []
    # Desenha máscara preta (#000000) sobre fundo branco (#FFFFFF)
    img_arr = np.where(mask_bool[:, :, None], np.uint8(0), np.uint8(255))
    img_arr = np.repeat(img_arr, 3, axis=2)
    png_path = os.path.join(MASKS_DIR, f'{name}.png')
    svg_path = os.path.join(MASKS_DIR, f'{name}.svg')
    Image.fromarray(img_arr, 'RGB').save(png_path)

    cfg = vtracer.Config.bw()
    cfg.mode = 'spline'
    cfg.path_precision = 1
    cfg.optimize = 1
    if profile == 'base':
        cfg.filter_speckle = 12
        cfg.corner_threshold = 62
        cfg.length_threshold = 4.0
        cfg.splice_threshold = 45
    elif profile == 'ink':
        cfg.filter_speckle = 2
        cfg.corner_threshold = 42
        cfg.length_threshold = 2.2
        cfg.splice_threshold = 35
    else:  # shade / shine / rim
        cfg.filter_speckle = 5
        cfg.corner_threshold = 55
        cfg.length_threshold = 3.2
        cfg.splice_threshold = 45

    vtracer.convert_file(png_path, svg_path, config=cfg)
    with open(svg_path, 'r', encoding='utf-8') as f:
        svg_text = f.read()

    # Extrai todos os <path d="..." transform="translate(x,y)"/> ignorando fundo branco
    paths = []
    for m in re.finditer(r'<path\s+([^>]+)/?>', svg_text):
        attrs = m.group(1)
        fill_m = re.search(r'fill="([^"]+)"', attrs)
        if fill_m and fill_m.group(1).lower() in ('#fff', '#ffffff', 'white', 'rgb(255,255,255)'):
            continue
        d_m = re.search(r'd="([^"]+)"', attrs)
        if not d_m:
            continue
        d = d_m.group(1)
        if d.startswith('M0 0 L1080 0 L1080 1440 L0 1440'):
            continue
        tr_m = re.search(r'transform="([^"]+)"', attrs)
        tr = tr_m.group(1) if tr_m else ''
        paths.append((d, tr))
    return paths


def render_paths(paths, fill_val, cls_name, opacity=1, extra=''):
    out = []
    op_attr = f' opacity="{opacity}"' if opacity != 1 else ''
    for d, tr in paths:
        tr_attr = f' transform="{tr}"' if tr else ''
        out.append(f'<path d="{d}" fill="{fill_val}" class="{cls_name}"{op_attr}{tr_attr}{extra}/>')
    return ''.join(out)


def dilate(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.array(im) > 128


def erode(mask_bool, r=2):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), 'L').filter(ImageFilter.MinFilter(r * 2 + 1))
    return np.array(im) > 128


def make_right_rim_mask(alpha_mask, thickness=22, inset=10, mode='vertical_right'):
    """
    Gera uma faixa orgânica de luz dinâmica (rim light) acompanhando a borda interna direita
    da silhueta da peça (ou a borda superior do ombro direito no torso).
    """
    rim = np.zeros_like(alpha_mask)
    if mode == 'shoulder_right':
        # Acompanha a borda superior inclinada do ombro direito (x > 640) sem desenhar risco na margem da tela
        for x in range(650, 1078):
            ys = np.where(alpha_mask[:, x])[0]
            if len(ys) < 20:
                continue
            y_top = ys.min()
            t = (x - 650) / (1078 - 650)
            taper = np.sin(np.clip(t, 0.05, 0.95) * np.pi) ** 0.4
            w = max(5, int(round(thickness * taper)))
            y_a = min(1439, y_top + inset)
            y_b = min(1440, y_top + inset + w)
            if y_b > y_a:
                rim[y_a:y_b, x] = True
        return rim & alpha_mask

    ys = np.where(alpha_mask.any(axis=1))[0]
    if len(ys) < 10:
        return rim
    y0, y1 = ys.min(), ys.max()
    span = max(1, y1 - y0)
    for y in range(y0 + int(span * 0.06), y1 - int(span * 0.05)):
        xs = np.where(alpha_mask[y])[0]
        if len(xs) < 40:
            continue
        x_right = xs.max()
        if x_right >= 1074:
            continue
        t = (y - y0) / span
        taper = np.sin(np.clip(t, 0.0, 1.0) * np.pi) ** 0.55
        w = max(4, int(round(thickness * taper)))
        x_a = max(0, x_right - inset - w)
        x_b = max(0, x_right - inset)
        if x_b > x_a:
            rim[y, x_a:x_b] = True
    return rim & alpha_mask


def separate_part(name, png_path, skin_rgb, include_base=True, include_rim=True, rim_thickness=20, rim_inset=12, rim_mode='vertical_right'):
    """
    Separa uma peça PNG (1080x1440) em 5 sub-camadas:
      01_base: silhueta cheia da peça (var(--skin))
      02_shadow: pixels mais escuros que a pele base -> #000000 + mix-blend-mode: overlay
      03_highlight: pixels mais claros que a pele base -> #ffffff + mix-blend-mode: overlay
      04_rim: faixa de luz dinâmica de ambientação -> var(--rim) + mix-blend-mode: overlay
      05_ink: traços pretos + hachuras (#100b13)
    """
    im = Image.open(png_path).convert('RGBA')
    arr = np.array(im, dtype=np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    alpha = a > 128

    # Luminância perceptual
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    skin_lum = 0.299 * skin_rgb[0] + 0.587 * skin_rgb[1] + 0.114 * skin_rgb[2]

    # 1. Traço preto / hachura: pixels escuros (lum < 78)
    ink_mask = alpha & (lum < 78)

    # 2. Luz (highlight): pixels bem mais claros que a pele base (lum > skin_lum + 22) e não-branco-esclera
    hi_mask = alpha & (~ink_mask) & (lum > skin_lum + 22)

    # 3. Sombra (shadow): pixels mais escuros que a pele base (78 <= lum < skin_lum - 16)
    sh_mask = alpha & (~ink_mask) & (lum < skin_lum - 16)

    # 4. Rim light dinâmico na lateral direita (apenas onde não há traço preto grosso)
    rim_mask = make_right_rim_mask(alpha, rim_thickness, rim_inset, rim_mode) & (~ink_mask) if include_rim else np.zeros_like(alpha)

    # 5. Base cheia (alpha inteiro sem buracos)
    base_mask = alpha if include_base else np.zeros_like(alpha)

    print(
        f'[{name}] px: base={base_mask.sum()}, shadow={sh_mask.sum()}, '
        f'highlight={hi_mask.sum()}, rim={rim_mask.sum()}, ink={ink_mask.sum()}'
    )

    p_base = trace_binary_mask(base_mask, f'{name}_01_base', 'base')
    p_shade = trace_binary_mask(sh_mask, f'{name}_02_shadow', 'shape')
    p_shine = trace_binary_mask(hi_mask, f'{name}_03_highlight', 'shape')
    p_rim = trace_binary_mask(rim_mask, f'{name}_04_rim', 'shape')
    p_ink = trace_binary_mask(ink_mask, f'{name}_05_ink', 'ink')

    # Salva SVG individual inspecionável desta peça!
    svg_body = (
        f'<g id="{name}_base">{render_paths(p_base, "var(--skin)", "base")}</g>'
        f'<g id="{name}_shade" style="mix-blend-mode:overlay">{render_paths(p_shade, "#000000", "shade", 0.58)}</g>'
        f'<g id="{name}_shine" style="mix-blend-mode:overlay">{render_paths(p_shine, "#ffffff", "shine", 0.62)}</g>'
        f'<g id="{name}_rim" style="mix-blend-mode:overlay">{render_paths(p_rim, "var(--rim)", "edge", 0.85)}</g>'
        f'<g id="{name}_ink">{render_paths(p_ink, "#100b13", "black")}</g>'
    )

    standalone_svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">'
        '<style>:root{--skin:#dc925f;--rim:#ff28b6;}</style>'
        f'{svg_body}</svg>'
    )
    with open(os.path.join(OUT_ASSETS, f'{name}.svg'), 'w', encoding='utf-8') as f:
        f.write(standalone_svg)

    return {
        'base': p_base,
        'shade': p_shade,
        'shine': p_shine,
        'rim': p_rim,
        'ink': p_ink,
    }


def separate_eye(side_name, png_path, skin_rgb):
    """Separa um olho em: sclera (para #eyeclip), iris+pupil (móvel) e socket/pálpebra."""
    im = Image.open(png_path).convert('RGBA')
    arr = np.array(im, dtype=np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    alpha = a > 128
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    skin_lum = 0.299 * skin_rgb[0] + 0.587 * skin_rgb[1] + 0.114 * skin_rgb[2]

    # Esclera branca (alta luminância + baixa saturação)
    sclera_raw = alpha & (lum > 188) & (sat < 42)
    # Fecha o miolo da íris dentro da esclera (bounding horizontal por linha) para formar o #eyeclip contínuo!
    sclera_full = sclera_raw.copy()
    ys_s, xs_s = np.where(sclera_raw)
    cx, cy = 405, 626
    if len(ys_s):
        y0, y1 = ys_s.min(), ys_s.max()
        cx = float((xs_s.min() + xs_s.max()) / 2.0)
        cy = float((y0 + y1) / 2.0)
        for y in range(y0, y1 + 1):
            rx = np.where(sclera_raw[y])[0]
            if len(rx) >= 2:
                sclera_full[y, rx.min():rx.max() + 1] = True
        sclera_full = dilate(sclera_full, 2)

    # Traço preto ao redor do olho (excluindo o interior da íris/esclera)
    ink_mask = alpha & (lum < 78) & (~sclera_full)
    sh_mask = alpha & (~ink_mask) & (~sclera_full) & (lum < skin_lum - 16)
    hi_mask = alpha & (~ink_mask) & (~sclera_full) & (lum > skin_lum + 22)

    p_sclera = trace_binary_mask(sclera_full, f'{side_name}_sclera', 'base')
    p_ink = trace_binary_mask(ink_mask, f'{side_name}_ink', 'ink')
    p_shade = trace_binary_mask(sh_mask, f'{side_name}_shade', 'shape')
    p_shine = trace_binary_mask(hi_mask, f'{side_name}_shine', 'shape')

    print(f'[{side_name}] eye center=({cx:.1f},{cy:.1f}) sclera_paths={len(p_sclera)} ink_paths={len(p_ink)}')
    # Salva SVG individual
    svg_body = (
        f'<g id="{side_name}_shade" style="mix-blend-mode:overlay">{render_paths(p_shade, "#000000", "shade", 0.58)}</g>'
        f'<g id="{side_name}_shine" style="mix-blend-mode:overlay">{render_paths(p_shine, "#ffffff", "shine", 0.62)}</g>'
        f'<g id="{side_name}_sclera">{render_paths(p_sclera, "#fcf6ea", "base")}</g>'
        f'<g id="{side_name}_ink">{render_paths(p_ink, "#100b13", "black")}</g>'
    )
    with open(os.path.join(OUT_ASSETS, f'{side_name}.svg'), 'w', encoding='utf-8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate">{svg_body}</svg>')

    return {'cx': round(cx, 1), 'cy': round(cy, 1), 'sclera': p_sclera, 'shade': p_shade, 'shine': p_shine, 'ink': p_ink}


def main():
    head_im = Image.open(os.path.join(PARTS_DIR, 'head_base.png')).convert('RGBA')
    head_arr = np.array(head_im)
    skin_rgb = np.median(head_arr[260:420, 460:620, :3].reshape(-1, 3), axis=0)
    print('Reference skin RGB:', skin_rgb.round(1).tolist())

    data = {}
    data['head'] = separate_part('head_base', os.path.join(PARTS_DIR, 'head_base.png'), skin_rgb, include_base=True, include_rim=True, rim_thickness=24, rim_inset=14)
    data['neck'] = separate_part('neck', os.path.join(PARTS_DIR, 'neck.png'), skin_rgb, include_base=True, include_rim=True, rim_thickness=20, rim_inset=12)
    data['torso'] = separate_part('torso', os.path.join(PARTS_DIR, 'torso.png'), skin_rgb, include_base=True, include_rim=True, rim_thickness=22, rim_inset=16, rim_mode='shoulder_right')
    data['ear_left'] = separate_part('ear_left', os.path.join(PARTS_DIR, 'ear_left.png'), skin_rgb, include_base=True, include_rim=False)
    data['ear_right'] = separate_part('ear_right', os.path.join(PARTS_DIR, 'ear_right.png'), skin_rgb, include_base=True, include_rim=True, rim_thickness=14, rim_inset=10)
    data['brow_left'] = separate_part('brow_left', os.path.join(PARTS_DIR, 'brow_left.png'), skin_rgb, include_base=False, include_rim=False)
    data['brow_right'] = separate_part('brow_right', os.path.join(PARTS_DIR, 'brow_right.png'), skin_rgb, include_base=False, include_rim=False)
    data['nose'] = separate_part('nose', os.path.join(PARTS_DIR, 'nose.png'), skin_rgb, include_base=False, include_rim=False)
    data['mouth'] = separate_part('mouth', os.path.join(PARTS_DIR, 'mouth.png'), skin_rgb, include_base=False, include_rim=False)
    data['eye_left'] = separate_eye('eye_left', os.path.join(PARTS_DIR, 'eye_left.png'), skin_rgb)
    data['eye_right'] = separate_eye('eye_right', os.path.join(PARTS_DIR, 'eye_right.png'), skin_rgb)

    # Salva JSON / módulo ES pronto para o catálogo 2.4D
    js_path = os.path.join(OUT_ASSETS, 'partsData.js')
    with open(js_path, 'w', encoding='utf-8') as f:
        f.write('// Auto-gerado pelo pipeline VTracer (5 sub-camadas overlay por peça)\n')
        f.write('export const brawlerData = ')
        json.dump(data, f, separators=(',', ':'))
        f.write(';\n')
    print(f'ALL SVGs + partsData.js written to {OUT_ASSETS} ({os.path.getsize(js_path)//1024} KB)')


if __name__ == '__main__':
    main()
