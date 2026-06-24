# 模板预览图

把 12 张样片放到这个目录，文件名严格按 `templates.json` 里的 `id`：

| 文件名 | 模板标题 |
|--------|----------|
| `portrait-softlight.jpg` | 柔光人像 |
| `portrait-cyber.jpg` | 赛博人像 |
| `scene-city-rain.jpg` | 雨夜街景 |
| `scene-mountains.jpg` | 雪山日出 |
| `scene-cafe.jpg` | 咖啡馆一角 |
| `product-skincare.jpg` | 护肤品极简 |
| `product-sneaker.jpg` | 球鞋悬浮 |
| `style-oilpaint.jpg` | 油画肖像 |
| `style-anime.jpg` | 日系动画 |
| `style-3d-render.jpg` | 皮克斯 3D |
| `abstract-fluid.jpg` | 流体色彩 |
| `abstract-architecture.jpg` | 极简建筑 |

## 建议规格
- **尺寸**：1024×1024（或同比例，≥ 512 即可）
- **格式**：jpg / png / webp
- **大小**：单张 ≤ 300 KB（12 张总量 < 4 MB）
- **命名**：用 `<id>.<ext>`，扩展名要跟 `templates.json` 里 `imageUrl` 一致

## 访问
启动后端后，图片会通过 FastAPI 静态服务挂载在 `http://127.0.0.1:8030/templates/<id>.jpg`。

## 缺图怎么办？
如果某个 id 的图没放，浏览器会 404。`TemplateShowcase` 组件目前**不会**自动降级到占位图——这种情况建议保留 placehold.co 的 URL 在 `templates.json` 里，**或者**放一张小灰图作为缺省。
