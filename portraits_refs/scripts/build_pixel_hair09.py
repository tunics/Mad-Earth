"""
Extrai camadas WebP recortadas (540x720 padrão) diretamente dos PNGs puros em pixels
do cabelo `hair_09_wolfcut_dual` (ZERO vetorização!) preservando 100% do traço HQ
e separando a mecha de 2ª cor (`secondary`) em máscara branca recolorível independente.
"""
import os
import sys
import json
import numpy as np
from PIL import Image, ImageFilter

SCALE = float(sys.argv[1]) if len(sys.argv) > 1 else 0.5
W_OUT = int(round(1080 * SCALE))
H_OUT = int(round(1440 * SCALE))

SRC_DIR = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\portraits_refs\hair_09_wolfcut_dual'
OUT_DIR = r'd:\Users\81358067\Desktop\Mad Earth\Mad-Earth\game\public\portraits-pixel\assets\hair\hair_09_wolfcut_dual'
os.makedirs(OUT_DIR, exist_ok=True)


def save_cropped_webp(rgba_arr, rel_path, out_full):
    """Recorta no bounding box dos pixels visíveis (+2px) e salva WebP retornando coords lógicas 1080x1440."""
    alpha = rgba_arr[:, :, 3]
    ys, xs = np.where(alpha > 4)
    if not len(xs):
        return None
    H, W = alpha.shape
    x0 = max(0, int(xs.min()) - 2)
    y0 = max(0, int(ys.min()) - 2)
    x1 = min(W, int(xs.max()) + 3)
    y1 = min(H, int(ys.max()) + 3)
    crop = rgba_arr[y0:y1, x0:x1]
    os.makedirs(os.path.dirname(out_full), exist_ok=True)
    Image.fromarray(crop, 'RGBA').save(out_full, 'WEBP', quality=84, alpha_quality=88, method=6)
    size_bytes = os.path.getsize(out_full)
    return {
        'f': rel_path,
        'x': round(x0 / SCALE, 1),
        'y': round(y0 / SCALE, 1),
        'w': round((x1 - x0) / SCALE, 1),
        'h': round((y1 - y0) / SCALE, 1),
        'pw': x1 - x0,
        'ph': y1 - y0,
        'bytes': size_bytes,
    }


def make_right_rim_alpha(alpha_u8, thickness=10, inset=5):
    fg = alpha_u8 > 128
    H, W = fg.shape
    rim = np.zeros((H, W), dtype=np.uint8)
    ys = np.where(fg.any(axis=1))[0]
    if len(ys) < 10:
        return rim
    y0, y1 = int(ys.min()), int(ys.max())
    span = max(1, y1 - y0)
    for y in range(y0 + int(span * 0.06), y1 - int(span * 0.06)):
        xs = np.where(fg[y])[0]
        if len(xs) < 20:
            continue
        xr = int(xs.max())
        if xr >= W - 4:
            continue
        t = (y - y0) / span
        w = max(2, int(round(thickness * (np.sin(np.clip(t, 0, 1) * np.pi) ** 0.55))))
        xa = max(0, xr - inset - w)
        xb = max(0, xr - inset)
        if xb > xa:
            rim[y, xa:xb] = 255
    rim = np.array(Image.fromarray(rim, 'L').filter(ImageFilter.GaussianBlur(radius=0.8)))
    return np.minimum(rim, alpha_u8)


def process_plane(role):
    src_path = os.path.join(SRC_DIR, f'{role}.png')
    im = Image.open(src_path).convert('RGBA').resize((W_OUT, H_OUT), Image.Resampling.LANCZOS)
    arr = np.array(im, dtype=np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    fg = a > 20

    # 1. Traço preto / hachura (ink): preserva 100% do anti-aliasing natural dos pixels originais!
    # Quanto mais escuro que lum=78, maior a opacidade do traço preto (#100b13)
    ink_strength = np.clip((76.0 - lum) / 36.0, 0.0, 1.0)
    ink_alpha = np.where(fg, ink_strength * a, 0.0)

    # 2. Mecha loira/creme (secondary): alta luminância + tom creme quente (r > 185, g > 155, b > 105)
    is_blonde = fg & (lum > 158) & (r > 185) & (g > 150) & (b > 100) & (ink_strength < 0.6)
    # Dilata levemente (1px) sob o contorno preto para zero fresta entre a mecha e o traço!
    sec_u8 = (is_blonde.astype(np.uint8) * 255)
    sec_dil = np.array(Image.fromarray(sec_u8, 'L').filter(ImageFilter.MaxFilter(3)))
    sec_alpha = np.minimum(sec_dil.astype(np.float32), a)

    # 3. Base principal (base): silhueta inteira (erodida 1px para não vazar além do ink), cobrindo o cabelo primário
    fg_u8 = (a > 128).astype(np.uint8) * 255
    fg_er = np.array(Image.fromarray(fg_u8, 'L').filter(ImageFilter.MinFilter(3))).astype(np.float32)
    base_alpha = np.clip(fg_er - sec_alpha * 0.85, 0.0, 255.0)
    # Mantém base cheia sob o traço para garantir zero fresta
    base_alpha = np.maximum(base_alpha, np.where(fg_er > 128, np.where(sec_alpha < 128, fg_er, 0.0), 0.0))

    # 4. Sombra (shade, overlay preto) e Brilho (shine, overlay branco) sobre o cabelo principal
    brown_pix = fg & (~is_blonde) & (lum >= 62) & (lum < 155)
    mid_lum = float(np.median(lum[brown_pix])) if np.any(brown_pix) else 94.0

    # Sombra suave proporcional à escuridão abaixo do tom médio (excluindo o preto sólido já capturado em ink)
    shade_raw = np.clip((mid_lum - 10.0 - lum) / 28.0, 0.0, 1.0)
    shade_alpha = np.where(fg & (~is_blonde) & (fg_er > 64), shade_raw * (1.0 - ink_strength * 0.85) * 255.0, 0.0)

    # Brilho suave acima do tom médio (na parte castanha) e brilho bem claro dentro da mecha loira
    shine_brown = np.clip((lum - (mid_lum + 14.0)) / 26.0, 0.0, 1.0) * (~is_blonde)
    shine_blonde = np.clip((lum - 218.0) / 22.0, 0.0, 1.0) * is_blonde
    shine_alpha = np.where(fg & (fg_er > 64), np.maximum(shine_brown, shine_blonde) * (1.0 - ink_strength) * 255.0, 0.0)

    # 5. Luz lateral dinâmica (rim) branca pura
    rim_alpha = make_right_rim_alpha(fg_er.astype(np.uint8), thickness=max(4, int(round(18 * SCALE))), inset=max(2, int(round(9 * SCALE))))
    rim_alpha = np.where(ink_strength > 0.65, 0.0, rim_alpha.astype(np.float32))

    def pack_solid(rgb_tuple, alpha_f, quant_step=1):
        out = np.zeros((H_OUT, W_OUT, 4), dtype=np.uint8)
        a_u8 = np.clip(alpha_f, 0, 255).astype(np.uint8)
        a_u8[a_u8 < 18] = 0
        if quant_step > 1:
            # Quantização suave limpa micro-ruído de compressão AI sem perder o degradê visual
            a_u8 = (np.round(a_u8.astype(np.float32) / quant_step) * quant_step).clip(0, 255).astype(np.uint8)
        out[:, :, 0] = rgb_tuple[0]
        out[:, :, 1] = rgb_tuple[1]
        out[:, :, 2] = rgb_tuple[2]
        out[:, :, 3] = a_u8
        return out

    layer_defs = [
        ('base', (255, 255, 255), base_alpha, 16),
        ('secondary', (255, 255, 255), sec_alpha, 16),
        ('shade', (0, 0, 0), shade_alpha, 32),
        ('shine', (255, 255, 255), shine_alpha, 32),
        ('rim', (255, 255, 255), rim_alpha, 16),
        ('ink', (16, 11, 19), ink_alpha, 32),
    ]

    layers_meta = {}
    total_b = 0
    for lname, col, alf, qstep in layer_defs:
        rel = f'assets/hair/hair_09_wolfcut_dual/{role}_{lname}.webp'
        out_p = os.path.join(OUT_DIR, f'{role}_{lname}.webp')
        info = save_cropped_webp(pack_solid(col, alf, qstep), rel, out_p)
        if info:
            layers_meta[lname] = info
            total_b += info['bytes']
    print(f'[hair_09_wolfcut_dual/{role}] mid_lum={mid_lum:.1f} -> {len(layers_meta)} layers, total={total_b/1024:.1f} KB')
    return layers_meta


def main():
    meta = {
        'id': 'hair_09_wolfcut_dual',
        'label': 'Desfiado Duas Cores (Pixels Puros!)',
        'gender': 'F',
        'source': 'pixel_native',
        'svgRefBytes': 0,
        'planes': {
            'front': process_plane('front'),
            'back': process_plane('back'),
        },
    }
    meta_path = os.path.join(OUT_DIR, '_meta.json')
    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print('Saved:', meta_path)


if __name__ == '__main__':
    main()
