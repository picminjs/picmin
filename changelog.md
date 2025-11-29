# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2025-11-29

### 🎉 Initial Release

**picmin** is a fast, modern image compression CLI and library for Node.js.

### Features

- **Multiple Format Support** - JPEG, PNG, WebP, AVIF, GIF, SVG, TIFF
- **Smart Compression** - Lossy, lossless, and advanced compression modes
- **Presets** - web, mobile, print, email, thumbnail presets
- **Watch Mode** - Auto-compress images on file changes (\`picmin watch\`)
- **Dry-Run Mode** - Preview compression results without processing (\`picmin dry-run\`)
- **Parallel Processing** - Worker pool for batch operations (\`--parallel\`)
- **Config Files** - \`.picminrc\`, \`.picminrc.json\`, \`picmin.config.js\`
- **Plugin System** - Extend functionality with custom plugins
- **Network Speed Estimates** - Realistic load time estimates (2g, 3g, 4g, 5g, etc.)

### Technical

- Built on Sharp for blazing fast processing
- Only 4 production dependencies
- Full TypeScript definitions included
- 87 comprehensive tests

### Installation

\`\`\`bash
npm install -g picmin
\`\`\`

### Usage

\`\`\`bash
# Basic compression
picmin compress image.jpg output/ -c webp

# Watch mode
picmin watch ./images ./optimized -c webp

# Dry-run preview
picmin dry-run ./images ./output -c webp

# Parallel processing
picmin compress-batch "./images/**/*.{jpg,png}" ./output -c webp --parallel --workers 4
\`\`\`
