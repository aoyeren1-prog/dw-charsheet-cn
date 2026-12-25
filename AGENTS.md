# AGENTS.md

## Project Overview
A lightweight, UI-first, generic PbtA (Powered by the Apocalypse) character sheet template engine. 
- **Core separation**: Code (`src/`) ONLY handles structure and UI rendering. All game rules, text, and mechanics live strictly in external JSON files.
- **Legacy warning**: The codebase contains historical *Dungeon World*-specific features (e.g., conditions penalizing stat modifiers). **Treat these as legacy exceptions, NOT patterns to generalize or expand upon.**

## Architecture & Design Rules
1. **Strictly Data-Driven**: NEVER hardcode game rules, content, or game-specific behavior in the codebase. Everything rendered to the user must originate from the rule JSON.
2. **Keep JSON Schema Minimal**: Do not add config switches, flags, or field variants for edge cases. Keep fields minimal and self-explanatory so users can edit JSON via simple keyword searches without reading documentation.
3. **No Over-Engineering for Niche Mechanics**: PbtA requires no heavy computation or probability simulation. If a quirky game mechanic does not fit the existing model, **encode it as a standard Move** in JSON rather than building a bespoke code subsystem.
4. **UI First, Logic Second**: Prioritize web UI look, feel, and responsiveness over complex data computation.

## Workflow & Build System
- **Build & Validation Command**: Run `python src/build.py` after modifying anything in `src/`, or prompt the user to run it when lacking permissions or not allowed.
  - This script assembles the single-file HTML, enforces JS dependency layering, and runs `node --check`.
- **Adding JS Files**: Any new file created under `src/js/` MUST be registered in the `JS_FILES` list inside `src/build.py`, otherwise the build will fail.
- **Testing & Anti-Grinding Policy**: 
  - There is NO test suite. **Do not create tests or add testing frameworks.**
  - If verification is needed, run `python src/build.py` or a one-off CLI check.
  - **Stop Condition**: If a command or check fails repeatedly and quick fixes do not converge, **STOP immediately** and explain the blocker to the user. Do not loop endlessly trying to brute-force a fix.

## Reference Map (Sources of Truth)
- **JSON Rule Schema**: `document/rules-format.md`
- **Blank Rule Template**: `document/rule-empty-template.json`
- **Build Script & Dependency Order**: `src/build.py`
- **Commit Conventions & User Docs**: `README.md`
