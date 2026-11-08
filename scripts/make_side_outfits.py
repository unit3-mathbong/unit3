"""Draw pixel-grid outfits over the unchanged side-pose artwork."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'front/shared'
base = Image.open(OUT / 'danpung-side.png').convert('RGBA')
INK = '#352735'


def outfit(kind):
    layer = Image.new('RGBA', (84, 60))
    d = ImageDraw.Draw(layer)
    if kind in ('baseball', 'basketball'):
        # Follow the back, belly and shoulder; leave the face and all paws intact.
        d.polygon([(34,18),(40,16),(49,16),(53,18),(56,22),(57,29),
                   (57,37),(54,40),(47,43),(37,44),(35,40),(33,33),(31,28)], fill=INK)
        fill = '#29466c' if kind == 'baseball' else '#334b92'
        d.polygon([(35,19),(41,17),(48,17),(52,19),(54,23),(55,29),
                   (55,36),(52,39),(46,41),(38,42),(37,38),(35,32),(33,28)], fill=fill)
        d.polygon([(49,18),(52,20),(54,24),(54,36),(51,39),(46,41),(39,42),
                   (38,40),(46,39),(51,36),(52,25)], fill='#233856')
        trim = '#fffdf4' if kind == 'baseball' else '#ef813b'
        d.line([(34,20),(33,26),(35,31),(37,35),(37,40)], fill=trim, width=2)
        d.line([(38,41),(46,40),(52,37)], fill=trim, width=1)
        if kind == 'baseball':
            d.polygon([(39,22),(48,22),(50,25),(50,34),(47,37),(41,38),(39,34)], fill='#fffdf4')
            d.rectangle((42,25,47,26), fill=INK)
            d.rectangle((46,27,47,29), fill=INK)
            d.rectangle((44,30,45,32), fill=INK)
            d.rectangle((43,33,44,35), fill=INK)
        else:
            d.rectangle((42,26,47,35), fill='#ffc16e')
            d.rectangle((44,28,45,33), fill=fill)
            d.line([(40,22),(48,22)], fill='#ffc16e', width=1)
            d.rectangle((39,24,40,25), fill='#ef813b')
    clothing = layer
    layer = Image.new('RGBA', (84, 60))
    d = ImageDraw.Draw(layer)
    if kind == 'bowling':
        d.polygon([(15,14),(16,12),(17,10),(26,10),(27,12),(29,14),
                   (32,14),(32,16),(35,16),(35,18),(8,18),(8,16),(12,16),(12,14)], fill=INK)
        d.polygon([(17,13),(18,11),(25,11),(27,14),(29,15),(31,15),(31,17),
                   (10,17),(13,16),(16,16),(16,13)], fill='#ffd83e')
        d.rectangle((18,12,24,14), fill='#ffe969')
        d.rectangle((15,15,29,15), fill='#dca12a')
        d.rectangle((9,17,33,17), fill='#ffdf4d')
        d.line([(22,9),(22,7),(24,7),(24,6)], fill=INK, width=2)
        d.line([(22,9),(22,8),(24,8),(24,6)], fill='#cf483a', width=1)
    elif kind == 'baseball':
        # Rounded crown and a forward-only visor distinguish a baseball cap.
        d.polygon([(15,15),(15,12),(17,10),(20,9),(25,9),(28,11),
                   (30,14),(30,17),(16,17),(14,18),(7,18),(6,17),(8,15)], fill=INK)
        d.polygon([(16,15),(16,12),(18,11),(20,10),(24,10),(27,12),
                   (29,14),(29,16),(16,16)], fill='#29466c')
        d.line([(25,11),(27,13),(28,15)], fill='#3e5c80', width=1)
        d.rectangle((21,8,23,9), fill=INK)
        d.polygon([(8,16),(17,16),(16,17),(8,17)], fill='#fffdf4')
        d.line([(23,12),(20,12),(20,14),(23,14)], fill='#fffdf4', width=1)
    else:
        d.polygon([(10,13),(15,13),(15,12),(27,12),(27,13),(32,13),
                   (32,16),(27,16),(27,15),(15,15),(15,16),(10,16)], fill='#286799')
        d.line([(11,14),(16,14),(16,13),(26,13),(26,14),(31,14)], fill='#f2f9ed', width=1)
    # Center the cap crown between the ears; keep the visor pointing forward.
    offset = {'bowling': (0, -4), 'baseball': (-1, -4), 'basketball': (0, -2)}[kind]
    raised = Image.new('RGBA', layer.size)
    raised.paste(layer, offset)
    layer = raised
    layer = Image.alpha_composite(clothing, layer)
    return Image.alpha_composite(base, layer.resize(base.size, Image.Resampling.NEAREST))


if __name__ == '__main__':
    variants = [outfit(kind) for kind in ('bowling', 'baseball', 'basketball')]
    for kind, image in zip(('bowling', 'baseball', 'basketball'), variants):
        image.save(OUT / f'danpung-side-{kind}.png')
    sheet = Image.new('RGB', (1260, 340), '#e6ece4')
    draw = ImageDraw.Draw(sheet)
    for i, (label, image) in enumerate(zip(('BOWLING', 'BASEBALL', 'BASKETBALL'), variants)):
        draw.text((i * 420 + 20, 15), label, fill=INK)
        thumb = image.resize((420, 300), Image.Resampling.NEAREST)
        sheet.paste(thumb, (i * 420, 35), thumb)
    sheet.save(OUT / 'danpung-side-outfits-preview.png')
