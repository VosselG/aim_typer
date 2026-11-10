# aim_typer agent instructions

Before changing this project, read `docs/project_rules.txt` and follow it as the source of truth for project behavior, visual direction, interaction rules, and development constraints.

Do not implement extra ideas, refactors, dependencies, or features that were not explicitly requested.

## Versioning

- After every implemented code or behavior change, update the `version` in `info.txt` before considering the work complete. Do not wait for a separate version request.
- Use semantic versioning: new features or behavior changes bump the minor version; fixes-only changes bump the patch version. Do not bump the major version without an explicit request.
- Documentation-only changes (rules, plans, notes) do not require a version bump.
- Mention the new version in the completion summary.

## Testing and browsers

- Test only in the built-in (internal) browser pane of the Claude app: the `mcp__Claude_Browser__*` tools (`preview_start`, `navigate`, `read_page`, `javascript_tool`, and so on). Never launch, start or open Firefox, Chrome, Edge or any other external browser, for any reason, including headless or with a temporary profile. A browser window opening on the user's screen, or closing a browser the user has open, is a serious failure.
- Never stop, kill or close any browser process or window, not even one you think you started. Only close the built-in browser tabs you opened.
- `tools/measure/run.ps1` launches Firefox, so it must not be used. A web server with no browser (for example `tools/measure/ffserver.py`, which only serves files and saves the posted result) may be started, then the page is opened in the built-in browser. Stop that server when you are done and confirm nothing is left listening.
- Every plan written for this project must follow this rule: its test steps may name only the built-in browser, and must never tell the implementer to start an external browser or to use `run.ps1`.
- Results measured in the built-in browser may differ from Firefox (the user plays in Firefox at 240 Hz). Report that difference instead of hiding it, and never record or re-record golden files from a different engine without the user's say-so.
