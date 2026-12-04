#!/usr/bin/env python3
"""Create a numbered Before or After screenshot with Pillow 10.1 or later."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


WIDTH, HEIGHT = 820, 1430
SCREEN = (20, 20, 800, 1200)
COLORS = {"Before": "#cf222e", "After": "#0969da"}


def rectangle(value):
    """Parse x,y,width,height without accepting empty rectangles."""
    try:
        x, y, width, height = map(int, value.split(","))
    except ValueError as error:
        raise argparse.ArgumentTypeError("use x,y,width,height integers") from error
    if x < 0 or y < 0 or width <= 0 or height <= 0:
        raise argparse.ArgumentTypeError("x and y must be nonnegative; width and height must be positive")
    return x, y, x + width, y + height


def inside(box, width, height):
    return box[2] <= width and box[3] <= height


def wrap_note(text, font, max_width):
    words = text.split()
    if not words:
        raise ValueError("notes must not be empty")
    lines = []
    current = ""
    for word in words:
        if font.getlength(word) > max_width:
            raise ValueError("a note contains a word too wide for the legend")
        candidate = f"{current} {word}".strip()
        if font.getlength(candidate) > max_width:
            lines.append(current)
            current = word
        else:
            current = candidate
    lines.append(current)
    return lines


def badge(draw, center, number, color, font):
    x, y = center
    draw.ellipse((x - 18, y - 18, x + 18, y + 18), fill=color, outline="white", width=3)
    draw.text((x, y), str(number), font=font, fill="white", anchor="mm")


def annotate(args):
    if not 1 <= len(args.note) <= 3 or len(args.box) != len(args.note):
        raise ValueError("provide one to three boxes, each with a matching note")
    if args.input.resolve() == args.output.resolve():
        raise ValueError("output must not overwrite the input")
    if args.output.suffix.lower() != ".png":
        raise ValueError("output must have a .png extension")

    note_font = ImageFont.load_default(size=26)
    badge_font = ImageFont.load_default(size=25)
    title_font = ImageFont.load_default(size=36)
    notes = [wrap_note(note, note_font, 710) for note in args.note]
    note_heights = [max(36, len(lines) * 32) for lines in notes]
    if sum(note_heights) + 12 * (len(notes) - 1) > 152:
        raise ValueError("notes do not fit the legend; shorten the text")

    with Image.open(args.input) as original:
        source = ImageOps.exif_transpose(original).convert("RGB")
    crop = args.crop or (0, 0, *source.size)
    if not inside(crop, *source.size):
        raise ValueError("crop extends outside the input image")
    source = source.crop(crop)
    if any(not inside(box, *source.size) for box in args.box):
        raise ValueError("a box extends outside the selected crop")

    screen_width = SCREEN[2] - SCREEN[0]
    screen_height = SCREEN[3] - SCREEN[1]
    resized = ImageOps.contain(source, (screen_width, screen_height), Image.Resampling.LANCZOS)
    offset_x = SCREEN[0] + (screen_width - resized.width) // 2
    offset_y = SCREEN[1] + (screen_height - resized.height) // 2

    output = Image.new("RGB", (WIDTH, HEIGHT), "white")
    draw = ImageDraw.Draw(output)
    draw.rounded_rectangle((0, 0, WIDTH - 1, 1250), radius=52, fill="#1f2328")
    screen = Image.new("RGB", (screen_width, screen_height), "#f6f8fa")
    screen.paste(resized, (offset_x - SCREEN[0], offset_y - SCREEN[1]))
    mask = Image.new("L", screen.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, screen_width - 1, screen_height + 52), radius=32, fill=255
    )
    output.paste(screen, SCREEN[:2], mask)
    color = COLORS[args.label]
    for number, box in enumerate(args.box, 1):
        left, top, right, bottom = (
            round(box[0] * resized.width / source.width) + offset_x,
            round(box[1] * resized.height / source.height) + offset_y,
            round(box[2] * resized.width / source.width) + offset_x - 1,
            round(box[3] * resized.height / source.height) + offset_y - 1,
        )
        if right - left < 4 or bottom - top < 4:
            raise ValueError("a box is too small to display at the output size")
        draw.rounded_rectangle((left, top, right, bottom), radius=8, outline=color, width=4)
        badge(draw, (max(40, min(right, 780)), max(40, min(top, 1180))), number, color, badge_font)

    draw.rectangle((0, 1200, WIDTH, HEIGHT), fill="white")
    draw.text((28, 1216), args.label, font=title_font, fill="#1f2328")
    y = 1270
    for number, (lines, height) in enumerate(zip(notes, note_heights), 1):
        badge(draw, (48, y + 18), number, color, badge_font)
        for line_index, line in enumerate(lines):
            draw.text((78, y + line_index * 32), line, font=note_font, fill="#1f2328")
        y += height + 12
    output.save(args.output, format="PNG")
    print(f"{args.output}: {WIDTH}x{HEIGHT}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="source screenshot")
    parser.add_argument("--output", type=Path, required=True, help="output PNG outside the repository")
    parser.add_argument("--label", choices=COLORS, required=True)
    parser.add_argument("--crop", type=rectangle, help="source x,y,width,height; defaults to the whole image")
    parser.add_argument("--box", type=rectangle, action="append", required=True, help="crop-relative x,y,width,height; repeat in note order")
    parser.add_argument("--note", action="append", required=True, help="legend text; repeat in box order")
    args = parser.parse_args()
    try:
        annotate(args)
    except (OSError, ValueError, Image.DecompressionBombError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
