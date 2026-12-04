"""EA2c, the AI trial's input (docs/environment-art/AI_TRIAL.md section 4 step 2): the great tree cut out of a concept
picture by a hand-drawn polygon mask, its background made transparent (the TRELLIS.2 port needs an alpha channel), padded
to a square. Pillow only.

    python3 tools/ea2c_aicrop.py <out dir>

The polygons are picture pixels (1672 x 941), drawn by eye on the concept pictures. The mask is rough at the crown's
edge: background trees touch the great tree's crown in picture 03, which the trial records as a limit of the input.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

REF = 'docs/reference/range-concept'
CROPS = {
    # concept 03: the great tree from above the basin, its trunk, buttresses and most of its crown
    '03-great-tree': ('03-basin-from-above.jpg', [
        (185, 60), (230, 22), (300, 4), (900, 4), (960, 40), (975, 80), (900, 112), (760, 122), (705, 150), (708, 228),
        (765, 252), (872, 300), (884, 332), (700, 334), (560, 304), (480, 304), (300, 334), (228, 344), (240, 302),
        (330, 252), (452, 240), (482, 150), (420, 122), (300, 112), (198, 102),
    ]),
    # concept 02: the trunk, its buttresses and the den's mouth, the crown cut by the picture's top edge
    '02-great-tree': ('02-root-den-and-pool.jpg', [
        (0, 0), (520, 0), (470, 120), (420, 240), (470, 300), (620, 360), (760, 430), (700, 470), (560, 470),
        (470, 520), (320, 540), (180, 560), (0, 560),
    ]),
}


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name, (pic, poly) in CROPS.items():
        img = Image.open(os.path.join(REF, pic)).convert('RGBA')
        mask = Image.new('L', img.size, 0)
        ImageDraw.Draw(mask).polygon(poly, fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(1.2))
        img.putalpha(mask)
        box = mask.getbbox()
        piece = img.crop(box)
        side = max(piece.size) + 40
        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        sq.paste(piece, ((side - piece.size[0]) // 2, (side - piece.size[1]) // 2))
        sq = sq.resize((1024, 1024), Image.LANCZOS)
        path = os.path.join(out, name + '.png')
        sq.save(path)
        print(path, box)


if __name__ == '__main__':
    main()
