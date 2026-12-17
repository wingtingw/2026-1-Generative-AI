# CLAUDE.md

本專案的所有規則都寫在 AGENTS.md（給所有 AI coding agent 共用），請先完整閱讀：

@AGENTS.md

## Claude Code 補充

- 新增 Lab 時照 AGENTS.md §8 的 SOP，最後一定要執行 `python3 scripts/check_labs.py`。
- 需要預覽時在 `final/` 裡執行 `python3 -m http.server 8000`。
- 只修改 `final/` 裡的檔案。
- 不要修改 `legacy/`。
