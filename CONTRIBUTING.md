# 贡献指南

感谢你考虑为本项目贡献代码、提示词模板或文档！下面是给贡献者准备的快速指引。

## 行为准则

请保持开放、尊重、建设性。不同意见请就事论事，避免人身攻击。第一次参与可以先从 `good first issue` 标签开始。

## 我能贡献什么？

- **代码**：bug 修复、性能改进、新的提示词策略、新的后端（asyncio 客户端等）。
- **提示词模板**：结构化 prompt 示例、scene pack 库、负向词分类。
- **文档**：方法论补充、使用教程、API 文档、翻译。
- **测试**：覆盖更多边界场景（参考 `tests/` 现有测试风格）。

## 开发流程

### 1. Fork & clone

```bash
git clone https://github.com/<your-fork>/imgTest.git
cd imgTest
```

### 2. 创建虚拟环境

```bash
python -m venv .venv
.venv\Scripts\activate       # Windows
# source .venv/bin/activate  # macOS / Linux
pip install -r requirements.txt
```

### 3. 分支命名

- `feat/<short-name>`：新功能
- `fix/<short-name>`：bug 修复
- `docs/<short-name>`：纯文档
- `refactor/<short-name>`：重构

### 4. 编码规范

- Python 3.10+；优先使用 `pathlib.Path`，避免 `os.path` 拼接。
- 提交前运行 `python -m unittest discover tests`，确保所有测试通过。
- 新增功能请在 `tests/` 同步加测试。
- 中文 / 英文注释可混用，但函数 / 类的 docstring 建议用英文。

### 5. Commit 信息

参考 Conventional Commits：

```
feat(hourly): add new scene pack for rainy night cafe
fix(api): handle missing prompts.json gracefully
docs(readme): clarify env var usage
```

### 6. 发起 PR

- 标题简洁描述改动。
- 正文说明：
  - 改了什么 / 为什么改
  - 关联的 Issue（`Closes #123`）
  - 截图 / 录屏（如涉及 UI）
  - 测试情况（本地跑了哪些命令、结果如何）

## 报告 Bug

使用 [Bug Report 模板](.github/ISSUE_TEMPLATE/bug_report.yml)，附上：
- 复现步骤
- 期望行为 vs 实际行为
- Python / OS / 依赖版本
- `results.jsonl` 中相关条目（脱敏 API key 后）

## 提出功能请求

使用 [Feature Request 模板](.github/ISSUE_TEMPLATE/feature_request.yml)，描述：
- 你想解决什么问题
- 你的设想（最好附 1-2 个使用场景）
- 备选方案

## 发布节奏

- 重大变更走 PR review；文档 / 内部测试可以直接 squash merge。
- 每次发版前在 `docs/CHANGELOG.md` 顶部新增一段，列出 Added / Changed / Fixed / Removed。
- 标签约定：`bug`、`enhancement`、`documentation`、`good first issue`、`help wanted`、`question`。

## 许可

贡献的代码默认采用本仓库的 [MIT License](LICENSE)。
