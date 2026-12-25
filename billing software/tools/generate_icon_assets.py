import os
import base64
import sys
from pathlib import Path
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
DEST_DIR = ROOT_DIR / 'assets'


def generate_icons(source_image: Path) -> None:
    if not source_image.exists():
        raise FileNotFoundError(f'Source icon not found: {source_image}')

    DEST_DIR.mkdir(parents=True, exist_ok=True)
    img = Image.open(source_image).convert('RGBA')

    png_path = DEST_DIR / 'murali-traders-icon.png'
    img.save(png_path, format='PNG')
    print(f'PNG saved: {png_path} ({os.path.getsize(png_path)} bytes)')

    ico_path = DEST_DIR / 'murali-traders-icon.ico'
    sizes = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    img.save(ico_path, format='ICO', sizes=sizes)
    print(f'ICO saved: {ico_path} ({os.path.getsize(ico_path)} bytes)')

    svg_path = DEST_DIR / 'murali-traders-icon.svg'
    with open(png_path, 'rb') as f:
        b64_str = base64.b64encode(f.read()).decode('utf-8')

    svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%">
  <image width="1024" height="1024" href="data:image/png;base64,{b64_str}"/>
</svg>'''

    with open(svg_path, 'w', encoding='utf-8') as f:
        f.write(svg_content)
    print(f'SVG saved: {svg_path} ({os.path.getsize(svg_path)} bytes)')


if __name__ == '__main__':
    default_src = DEST_DIR / 'murali-traders-icon.png'
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else default_src
    generate_icons(src)
