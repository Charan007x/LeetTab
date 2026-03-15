# Icon Conversion Instructions

The extension requires PNG icons. The SVG files in this directory are placeholders.

## Converting SVG to PNG

You can convert the SVG icons to PNG using one of these methods:

### Method 1: Online Converter
1. Visit https://cloudconvert.com/svg-to-png
2. Upload each SVG file
3. Download the PNG versions

### Method 2: Using Inkscape (Free)
```bash
inkscape icon-16.svg --export-filename=icon-16.png --export-width=16
inkscape icon-48.svg --export-filename=icon-48.png --export-width=48
inkscape icon-128.svg --export-filename=icon-128.png --export-width=128
```

### Method 3: Using ImageMagick
```bash
convert -background none icon-16.svg icon-16.png
convert -background none icon-48.svg icon-48.png
convert -background none icon-128.svg icon-128.png
```

### Method 4: Using Node.js (sharp)
```bash
npm install sharp-cli -g
sharp -i icon-16.svg -o icon-16.png
sharp -i icon-48.svg -o icon-48.png
sharp -i icon-128.svg -o icon-128.png
```

After conversion, you should have:
- icon-16.png
- icon-48.png
- icon-128.png

The manifest.json already references the .png versions.
