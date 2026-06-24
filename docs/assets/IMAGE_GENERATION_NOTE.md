# 演示图说明

`docs/assets/preview-*.png` 是为 README / 社交预览生成的占位截图，使用 Python + PIL 合成，**不展示真实功能**，只是给读者"看到产品形态"。

发布到 GitHub 之前，建议用以下工具替换为真实截图：

- **桌面端**：用 Windows Snipping Tool / macOS Screenshot，按下面的步骤录：
  1. 启动 `./run.ps1`（或 `python api.py`）
  2. 浏览器打开 http://127.0.0.1:8030
  3. 触发一次 1 张的小批量出图（用 `prompts.silk-stockings.v1.json` + `--limit 1`）
  4. 等待画廊里出现 1 张图
  5. 截图 1440x900，保存覆盖 `docs/assets/preview-desktop.png`
- **移动端**：用 Chrome DevTools（设备模拟 → iPhone 12 Pro），按上面同样流程，截图 375x812
- **演示 GIF**（可选）：用 [ScreenToGif](https://www.screentogif.com/) 录 5–10 秒"启动 → 出图 → 画廊"流程，保存为 `docs/assets/demo.gif` 并在 README 引用
- **Social preview**：`docs/assets/social-preview.png`（1280x640）用 Python 脚本 `scripts/generate_social_preview.py` 生成；如需调整配色，编辑脚本里的 `BG` / `ACCENT` / `MUTED` / `TEXT` 变量即可

替换完后，README 顶部的图片引用会自动更新。
