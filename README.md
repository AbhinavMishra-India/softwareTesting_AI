# AI Software Testing Framework

A production-ready Node.js project skeleton for an AI-powered software testing framework built with JavaScript, Playwright, Ollama, and SQLite.

This repository contains the base framework structure, configuration, environment setup, and an initial application discovery agent.

## Tech Stack

- Node.js and JavaScript modules
- Playwright for browser automation and end-to-end execution
- Ollama for local LLM integration
- SQLite for local persistence
- dotenv for environment configuration

## Project Structure

```text
.
├── src/
│   ├── ai/              # Ollama client and prompt orchestration placeholders
│   ├── agents/          # Application discovery and automation agents
│   ├── config/          # Environment and application configuration
│   ├── database/        # SQLite connection, schema, and migration placeholders
│   ├── playwright/      # Browser/session helpers and Playwright extensions
│   ├── reports/         # Report generation placeholders
│   ├── test-planning/   # AI-assisted planning placeholders
│   ├── utils/           # Shared utilities
│   └── index.js         # Application entrypoint placeholder
├── tests/
│   ├── e2e/             # Playwright test specs
│   └── fixtures/        # Test fixtures and reusable setup
├── scripts/             # Developer and maintenance scripts
├── data/                # Local SQLite database files
├── reports/             # Generated framework reports
├── test-results/        # Playwright runtime artifacts
├── .env.example         # Environment variable template
├── playwright.config.js # Playwright configuration
└── package.json
```

## Prerequisites

- Node.js 20 or newer
- npm
- Ollama installed and running locally

Install Ollama from the official project site, then start the service:

```bash
ollama serve
```

Pull the model configured in `.env`:

```bash
ollama pull llama3.1
```

## Environment Setup

Install dependencies:

```bash
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

Install Playwright browser binaries:

```bash
npm run setup:browsers
```

Review `.env` and update values such as `BASE_URL`, `OLLAMA_MODEL`, and `SQLITE_DATABASE_PATH` for your environment.

## Available Scripts

```bash
npm run cli -- discover https://example.com
npm run cli -- plan
npm run cli -- generate
npm run cli -- execute
npm run cli -- analyze
npm start          # Run the framework entrypoint placeholder
npm run discover   # Crawl BASE_URL and store discovered metadata in SQLite
npm run discover -- https://example.com
npm run discover -- --url https://example.com --max-pages 10 --database ./data/discovery.sqlite
npm run plan:tests # Read discovered metadata and write JSON test ideas
npm run plan:tests -- --run-id 1 --output ./reports/test-plans/run-1.json
npm run generate:tests
npm run generate:tests -- --plan ./reports/test-plans/run-1.json --output-dir ./generated-tests
npm run execute:tests
npm run execute:tests -- --test-path generated-tests/specs/generated-ui.spec.js
npm run analyze:failure -- --error-file ./reports/error.txt --screenshot ./reports/generated-playwright-artifacts/failure.png
npm run analyze:failure -- --error "locator.click: Timeout 30000ms exceeded"
npm test           # Run Playwright tests
npm run test:generated
npm run test:e2e   # Run Playwright tests
npm run test:ui    # Open Playwright UI mode
npm run check      # Syntax-check project configuration files
npm run clean      # Remove generated reports and test artifacts
```

## Current Scope

Included:

- Node.js package structure
- Playwright configuration
- Environment variable loading and validation
- Application discovery agent for pages, forms, and buttons
- Test planning agent for positive, negative, and boundary UI test ideas
- Test generator agent for Playwright tests using the Page Object Model
- Execution agent for generated Playwright tests, screenshots, traces, and HTML reports
- UI failure analysis agent for probable causes, locator fixes, and test fixes
- SQLite persistence for discovery runs, pages, forms, and buttons
- Ollama configuration and client module
- Runtime output directories
- README and setup instructions

Not included yet:

- AI test generation
- Ollama request orchestration
- Test result analysis
- Report generation
- Fully executable generated form and button flows until selector metadata is included in plans

## Next Implementation Milestones

1. Add formal migration versioning for SQLite schema changes.
2. Add Ollama health checks and typed response handling.
3. Add Playwright fixture extensions for browser context management.
4. Add AI-assisted test planning from discovered metadata.
5. Add report generation from persisted execution data.
