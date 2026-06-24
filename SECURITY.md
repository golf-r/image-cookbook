# 安全策略

## 支持的版本

下表列出了当前获得安全更新的版本：

| 版本 | 支持状态 |
| --- | --- |
| `main` 分支 | ✅ 积极维护 |
| 旧 release | ❌ 不再维护 |

## 报告漏洞

请**不要**在公开 Issue 中报告安全问题。通过以下方式私下通知维护者：

- 开启一个 [私有 Security Advisory](../../security/advisories/new)（推荐）
- 或在 Discussion 区 ping 维护者

请在报告中包含：

- 漏洞类型与影响范围
- 复现步骤 / PoC
- 受影响版本 / commit
- 你的修复建议（可选）

我们会在 72 小时内确认收到，并在评估后与你就披露时间达成一致。

## 已知风险

- **API 密钥泄露**：仓库 `.gitignore` 排除了 `.env`，但请勿在 logs / issue / 截图里粘贴 `IMAGE_API_KEY`。
- **CORS**：`api.py` 默认 `allow_origins=["*"]`，只适合本地运行。公网部署前请收窄。
- **文件路径**：所有用户可控路径都通过 `validate_safe_name` 检查；新增输入面时请保持这个约束。
