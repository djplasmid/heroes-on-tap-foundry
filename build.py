"""Build the explicitly allowlisted Foundry release assets, with no dependencies."""
import json
import pathlib
import re
import zipfile

root = pathlib.Path(__file__).resolve().parent
module = root / 'heroes-on-tap'
manifest_bytes = (module / 'module.json').read_bytes()
manifest = json.loads(manifest_bytes)
version = manifest['version']
assert re.fullmatch(r'\d+\.\d+\.\d+', version), 'Use a three-part release version'
base = 'https://github.com/djplasmid/heroes-on-tap-foundry'
assert manifest['id'] == 'heroes-on-tap'
assert manifest['manifest'] == base + '/releases/latest/download/module.json'
assert manifest['download'] == base + f'/releases/download/v{version}/heroes-on-tap.zip'
assert manifest['esmodules'] == ['module.js']
assert json.loads((root / 'package.json').read_text())['version'] == version
output = root / 'dist'
output.mkdir(exist_ok=True)
(output / 'module.json').write_bytes(manifest_bytes)
with zipfile.ZipFile(output / 'heroes-on-tap.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    # Root-level manifest is the layout expected by Foundry's package installer.
    for name in ('module.json', 'module.js', 'sync.js'):
        archive.write(module / name, name)
    for icon in sorted((module / 'icons').glob('*.svg')):
        archive.write(icon, f'icons/{icon.name}')
    archive.write(module / 'icons' / 'CREDITS.md', 'icons/CREDITS.md')
    for name in ('README.md', 'CHANGELOG.md'):
        archive.write(root / name, name)
with zipfile.ZipFile(output / 'heroes-on-tap.zip') as archive:
    assert archive.testzip() is None
    assert archive.read('module.json') == manifest_bytes
print(f'Built v{version}: {output / "heroes-on-tap.zip"}')
