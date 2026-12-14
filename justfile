set shell := ["bash", "-euo", "pipefail", "-c"]
export PATH := justfile_directory() / "node_modules/.bin:" + env_var("PATH")

# List tasks
default:
    @just --list

# Install the toolchain and locked development dependencies
setup:
    mise install
    npm ci --ignore-scripts --no-audit --no-fund
    PLAYWRIGHT_SKIP_BROWSER_GC=1 playwright install chromium

# Format source, tests and documentation
fmt:
    prettier --write .

# Compile a standalone static site
build:
    tsc
    cp index.html style.css dist/

# Verify formatting and lint the shipped JavaScript and tests
lint: build
    prettier --check .
    eslint dist tests *.mjs

# Exercise the game engine
test: build
    node --test tests/game.test.mjs

# Play through the compiled site and check accessibility
e2e: build
    playwright test

# Check for secrets
security:
    gitleaks dir --no-banner --redact .

# Serve the game locally
run: build
    python3 -m http.server 8000 --bind 127.0.0.1 --directory dist

# Remove generated files
clean:
    rm -rf dist test-results playwright-report

# Reproduce the GitHub Actions job
ci: setup lint test security e2e
