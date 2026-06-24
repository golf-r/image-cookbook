> **English** · [中文](README.zh-CN.md)

<div align="center">

# gpt-image cookbook

**50 production-grade prompts + a Svelte 5 reference UI for the OpenAI Image API.**

<img src="docs/assets/hero-matrix.png" alt="Sample portraits generated with the cookbook" width="720"/>
<img src="docs/assets/hero-cli-batch.gif" alt="CLI batch generation demo" width="720"/>

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![Live demo](https://img.shields.io/badge/demo-vercel-black.svg?style=flat-square)](#-live-demo)
[![Stars](https://img.shields.io/github/stars/golf-r/image-cookbook?style=social)](https://github.com/golf-r/image-cookbook)

</div>

---

## Why this exists

Most OpenAI image API tutorials stop at "hello world." Production-grade
photo-realistic portraits need identity locking, scene packs, and
explicit lighting physics. This repo ships the methodology, 50 real
prompts you can copy verbatim, and a reference UI that streams progress
over WebSocket — so you can build, not start from scratch.

## ⚡ Quickstart (60 seconds)

```bash
git clone https://github.com/golf-r/image-cookbook && cd image-cookbook
pip install -r requirements.txt
export OPENAI_API_KEY=sk-...

python generate_images.py \
  --prompts artifacts/prompts/prompts.shots.generated.gpt-img2.woman-portrait.v2.json \
  --out out/ \
  --workers 3
```

→ 50 portraits in ~12 minutes. Resumes if interrupted.

## 🌐 Live demo

Try the prompts in your browser — bring your own OpenAI API key, nothing
is stored server-side.

**[→ cookbook.imgtest.dev](https://cookbook.imgtest.dev)** (placeholder URL, replaced after Vercel deploy)

> The demo is rate-limited (10 generations per IP per hour). For
> unrestricted use, clone and run locally.

## 📚 The 50-prompt cookbook

<details>
<summary><b>Click to expand the 50-prompt cookbook table</b></summary>

| # | preview | scene | lighting | prompt summary |
|---|---|---|---|---|
| 001 | ![001](docs/assets/cookbook/thumb-001.jpg) | morning bedroom window | window light | 清晨卧室窗边整理白色窗帘，正面站立，单手轻扶窗帘，眼睛看向镜头，表情刚睡醒般松弛。 床品自然褶皱、木质床头柜和半杯水在背… |
| 002 | ![002](docs/assets/cookbook/thumb-002.jpg) | kitchen sink tap | window light | 厨房水槽边接温水，身体近正面，一手拿玻璃杯，一手扶台面，嘴角浅笑但不摆拍。 台面有豆浆杯、水煮蛋、餐具和微乱厨具。 浅灰… |
| 003 | ![003](docs/assets/cookbook/thumb-003.jpg) | dining breakfast | — | 居家餐桌前吃早餐，端坐抬头看向镜头，手里拿勺子，神情平静满足。 桌面有吐司、豆浆、纸巾和普通餐边柜。 奶油色圆领毛衣，黑… |
| 004 | ![004](docs/assets/cookbook/thumb-004.jpg) | balcony watering plants | window light | 阳台绿植旁浇水，微微前倾后抬头，手持小喷壶，五官完整清晰。 绿植叶片、晾衣架和收纳篮形成生活层次。 浅绿色棉麻衬衫配米色… |
| 005 | ![005](docs/assets/cookbook/thumb-005.jpg) | building entrance keys | — | 小区楼栋入口等人，自然站立，重心偏向一侧，双手拿钥匙和手机，正视镜头。 住宅楼入口、公告栏和门禁机在身后。 黑色基础长袖… |
| 006 | ![006](docs/assets/cookbook/thumb-006.jpg) | locker pickup package | overcast | 社区快递柜前取包裹，身体微侧抱着小纸箱，头部转向镜头，表情安静。 快递柜金属表面轻微反光，旁边停放电动车。 藏青色长风衣… |
| 007 | ![007](docs/assets/cookbook/thumb-007.jpg) | bus stop route | overcast | 公交站牌旁查看路线，靠近站牌站立，手机握在手中，脸部转回镜头。 路边树影、站牌文字虚化、远处行人模糊。 深灰连帽卫衣配黑… |
| 008 | ![008](docs/assets/cookbook/thumb-008.jpg) | subway platform seat | fluorescent | 地铁站台长椅候车，坐姿放松，被呼唤后抬头正视镜头，一手搭在膝盖。 站台金属墙面、轨道方向和冷白顶灯。 白色宽松衬衫配米色… |
| 009 | ![009](docs/assets/cookbook/thumb-009.jpg) | subway car handrail | fluorescent | 地铁车厢靠门站立，一手扶扶手，另一手拿手机，身体微侧但脸部清晰看向镜头。 车门玻璃轻微反射，背景乘客虚化。 浅驼针织背心… |
| 010 | ![010](docs/assets/cookbook/thumb-010.jpg) | crosswalk traffic light | overcast | 城市斑马线前等红灯，身体微侧，正面看向镜头，像等红灯时被朋友拍到。 道路、建筑透视和红绿灯散焦在背景。 藏蓝薄外套内搭灰… |
| 011 | ![011](docs/assets/cookbook/thumb-011.jpg) | rainy alley umbrella | — | 雨后老街巷短暂停步，单手扶透明伞柄但不遮脸，眼神平和看向镜头。 潮湿地面反光，身后小卖部和居民楼虚化。 浅粉棉质上衣配浅… |
| 012 | ![012](docs/assets/cookbook/thumb-012.jpg) | convenience store door | night | 便利店门口拿热饮，靠近玻璃门站立，一手持热饮，一手整理购物袋，脸部朝向镜头。 门内货架灯光和玻璃反射带夜晚生活感。 米色… |
| 013 | ![013](docs/assets/cookbook/thumb-013.jpg) | supermarket fruit aisle | fluorescent | 超市水果货架前挑选，一手拿水果，一手扶购物篮，抬头看镜头，专注又松弛。 水果货架色彩丰富但不过艳，顶部顶灯均匀。 浅灰宽… |
| 014 | ![014](docs/assets/cookbook/thumb-014.jpg) | market greens stall | overcast | 菜市场摊位前买青菜，手中拿着青菜，脸部转向镜头，神情认真自然。 塑料筐、价格牌和街边摊位形成市井背景。 深绿色薄针织衫配… |
| 015 | ![015](docs/assets/cookbook/thumb-015.jpg) | cafe window seat | window light | 咖啡馆临窗座位独坐，抬头回应镜头，手中持手机但未查看，神态松弛。 桌面半杯咖啡、纸巾和随身包，背景客人虚化。 黑色轻薄羽… |
| 016 | ![016](docs/assets/cookbook/thumb-016.jpg) | diner meal wait | — | 小餐馆内等餐，手肘轻搭桌面，正视镜头，体态不僵硬。 桌面菜单、餐具、水杯，窗外冷光与室内暖光混合。 奶油色羊毛开衫配浅咖… |
| 017 | ![017](docs/assets/cookbook/thumb-017.jpg) | bookstore shelf | — | 书店书架前翻书，双手捧书，翻页后抬头看镜头，眼神清亮。 书架纹理清晰，背景安静有纵深。 白色基础T恤配浅卡其工装裤，做旧… |
| 018 | ![018](docs/assets/cookbook/thumb-018.jpg) | library desk window | window light | 图书馆靠窗整理笔记，身体微微前倾整理本子和水杯，浅笑克制看向镜头。 窗边桌面文具、书本和柔和光斑。 浅蓝牛仔外套内搭白色… |
| 019 | ![019](docs/assets/cookbook/thumb-019.jpg) | office pantry water | — | 办公室茶水间接水，一手持马克杯，正面站立，工作间隙短暂看向镜头。 饮水机、微波炉、便利贴和普通办公顶灯。 黑色针织上衣配… |
| 020 | ![020](docs/assets/cookbook/thumb-020.jpg) | office desk laptop bag | — | 办公桌旁整理电脑包，双手整理包带，行走中驻足正视镜头。 桌面笔记本电脑、便签和屏幕反光。 米色防晒衬衫配浅色休闲短裤，白… |
| 021 | ![021](docs/assets/cookbook/thumb-021.jpg) | elevator lobby | — | 楼宇电梯间等电梯，倚靠墙面，双手自然垂放，手机握于手中，目光平稳，脸部完整清晰，肤质真实。 电梯金属门形成模糊反光，空间… |
| 022 | ![022](docs/assets/cookbook/thumb-022.jpg) | laundry room | — | 居家洗衣房取衣物，双手捧取洗净衣物，抬头看镜头，专注家务的松弛感。 洗衣液、收纳篮和紧凑室内空间。 灰蓝薄款冲锋衣配黑色… |
| 023 | ![023](docs/assets/cookbook/thumb-023.jpg) | living room coffee table | — | 客厅沙发旁盘腿整理书，盘腿坐在茶几边，双手整理遥控器和书，抬头看镜头。 茶几水杯、纸巾和轻微家居杂物。 白色短袖衬衫配藏… |
| 024 | ![024](docs/assets/cookbook/thumb-024.jpg) | bedroom bed making | window light | 卧室窗边整理床单，双手拉平床单，正面看向镜头，体态轻松。 床品褶皱、窗帘和普通卧室背景。 浅灰西装外套内搭白色T恤，直筒… |
| 025 | ![025](docs/assets/cookbook/thumb-025.jpg) | park bench golden hour | golden hour | 傍晚公园长椅休息，坐在长椅上轻柔看向镜头，手边放水瓶和帆布袋。 树影落在人物与长椅上，背景绿地虚化。 黑色棉质连衣裙外搭… |
| 026 | ![026](docs/assets/cookbook/thumb-026.jpg) | riverside walk | — | 河边步道慢行，手扶护栏回头看向镜头，散步途中自然驻足。 远处居民楼、树木和水面低位柔光。 米白高领毛衣配深咖色阔腿裤，短… |
| 027 | ![027](docs/assets/cookbook/thumb-027.jpg) | autumn forest path | golden hour | 秋日林间小路行走，正视镜头，面部被柔光均匀照亮，步伐轻松。 脚下落叶、背景树木柔和虚化。 浅黄色薄针织衫配白色直筒裤，棕… |
| 028 | ![028](docs/assets/cookbook/thumb-028.jpg) | winter courtyard rideshare | overcast | 冬日小区门口等网约车，双手捧热饮，正面站立看向镜头，安静耐心。 户外空气偏冷，背景车辆与门卫室虚化。 深蓝棉麻衬衫外搭短… |
| 029 | ![029](docs/assets/cookbook/thumb-029.jpg) | summer iced drink window | golden hour | 夏日饮品店窗口买冰饮，身体朝向窗口，拿到冷饮后转头看镜头，满足但克制。 店内暖光和室外夕光混合，透明杯有反光。 黑色防水… |
| 030 | ![030](docs/assets/cookbook/thumb-030.jpg) | spring flowerbed | overcast | 春日小区花坛旁赏花，双手轻触花叶，脸部转向镜头，体态放松。 绿植、花卉和居民区背景生活化。 白色居家T恤配灰色棉质长裤，… |
| 031 | ![031](docs/assets/cookbook/thumb-031.jpg) | night street walk | night | 夜间城市街道路灯下行走，手持手机导航，脸部转向镜头，夜间步行的安静感。 背景店铺灯箱虚化，路面有轻微反光。 浅紫色宽松卫… |
| 032 | ![032](docs/assets/cookbook/thumb-032.jpg) | taxi backseat window | night | 出租车后排靠窗就坐，靠窗坐着，单手整理发丝，脸部朝向镜头。 车窗有城市灯光反射，车内偏暗窗外明亮。 浅绿色棉质衬衫配牛仔… |
| 033 | ![033](docs/assets/cookbook/thumb-033.jpg) | train station waiting | — | 火车站候车厅落座，查看票据后抬头，头部微转正视镜头，神态安静微倦。 行李箱靠在腿边，远处人群虚化。 黑色短款棉服配灰色毛… |
| 034 | ![034](docs/assets/cookbook/thumb-034.jpg) | hotel room packing | window light | 普通酒店客房整理行李，身体微侧，双手整理折叠衣物，脸部转向拍摄者。 床铺摆放衣物和充电器，窗光加床头灯混合。 米色衬衫裙… |
| 035 | ![035](docs/assets/cookbook/thumb-035.jpg) | vending machine night | fluorescent | 街角自动售货机前扫码，身体朝向机器，手部操作屏幕，抬头正视镜头。 设备冷光照亮手部与侧脸，周边街道偏暗。 灰色运动拉链外… |
| 036 | ![036](docs/assets/cookbook/thumb-036.jpg) | pharmacy shelf | — | 药店货架前查看药品，身体侧向货架，双手查看药盒标签，脸部转回镜头。 顶部顶灯照明，货架作为背景。 浅驼色羊毛大衣内搭黑色… |
| 037 | ![037](docs/assets/cookbook/thumb-037.jpg) | hair salon mirror | — | 理发店镜前整理发丝，身体微侧，双手整理吹干后的头发，镜面有轻微反射。 店内暖光照明，背景座椅和镜框虚化。 白色长袖T恤配… |
| 038 | ![038](docs/assets/cookbook/thumb-038.jpg) | entryway shoes | — | 居家门口换鞋，一手扶墙，脸部转回镜头方向，表情平静。 门口地垫、钥匙盘和狭小玄关空间。 深红棕针织衫配黑色半裙，短靴，衣… |
| 039 | ![039](docs/assets/cookbook/thumb-039.jpg) | stairwell walkup | — | 居民楼梯间上楼途中，一手搭扶手，回身正视镜头，带着上楼途中的片刻出神。 墙面有生活痕迹，楼梯形成空间纵深。 浅灰薄西裤配… |
| 040 | ![040](docs/assets/cookbook/thumb-040.jpg) | mall escalator receipt | — | 商场扶梯旁整理购物小票，双手整理小票，低头后抬头，视线接近镜头。 扶梯玻璃和金属轻微反光，商场灯光均匀。 浅卡其短外套内… |
| 041 | ![041](docs/assets/cookbook/thumb-041.jpg) | gym locker shoelace | — | 健身房休息区系鞋带，坐姿弯腰系鞋带，脸部完整露出，视线偏向镜头侧方。 身侧摆放水壶和毛巾，顶部顶灯照明。 米白短袖针织衫… |
| 042 | ![042](docs/assets/cookbook/thumb-042.jpg) | bike share bag | overcast | 公共自行车旁调整包带，身体近正面，双手调整包带，视线望向画面外侧。 路边树影形成前景，自行车排列在身后。 深灰羊毛衫配浅… |
| 043 | ![043](docs/assets/cookbook/thumb-043.jpg) | clinic waiting corridor | — | 社区医院走廊等候，手持挂号单坐着望向身侧，脸部角度不超过三分之二侧脸。 塑料座椅、冷白顶光和走廊透视。 白色防晒衣配浅色… |
| 044 | ![044](docs/assets/cookbook/thumb-044.jpg) | breakfast shop queue | natural | 早餐店门口排队购餐，站立望向路边远处，脸部大部分保持正面，手持手机准备付款。 店内暖光蒸汽混合街面晨光。 浅蓝居家开衫内… |
| 045 | ![045](docs/assets/cookbook/thumb-045.jpg) | basketball court dusk | golden hour | 傍晚社区篮球场边驻足，双手系外套拉链，轻微回头望向身旁之人，脸部完整可见。 球场灯光加夕光照明，远处人影虚化。 黑色基础… |
| 046 | ![046](docs/assets/cookbook/thumb-046.jpg) | street stall receipt | overcast | 街边便民小摊旁等候，低头看手中小票后浅抬眼，五官清晰，耐心等待。 路边阴影、人行道和小摊形成市井氛围。 蓝白细条纹衬衫配… |
| 047 | ![047](docs/assets/cookbook/thumb-047.jpg) | gallery white wall | — | 展览馆白墙前看画，身体微侧，单手拿展览册，脸部转向镜头，神情安静。 白墙、画框和木地板构成干净背景。 黑色针织短袖配米色… |
| 048 | ![048](docs/assets/cookbook/thumb-048.jpg) | seawalk railing | — | 海边栈道栏杆旁站立，一手扶栏杆，发丝被风轻微吹乱，正视镜头。 远处海面和天空低饱和虚化，栏杆有空间线条。 白色棉麻衬衫配… |
| 049 | ![049](docs/assets/cookbook/thumb-049.jpg) | old alley wall | overcast | 老式居民区墙边拍照，靠近斑驳墙面自然站立，一手整理袖口，眼睛看向镜头。 墙面纹理、树影和窄巷形成生活化背景。 咖色针织开… |
| 050 | ![050](docs/assets/cookbook/thumb-050.jpg) | bedside lamp night | — | 夜间居家书桌前关台灯，手靠近台灯开关，查看手机后瞬间抬头，脸部完整露出。 桌面摆放书籍、耳机和水杯，室内偏暗。 灰色厚卫… |

</details>

Each prompt is structured JSON, not poetry — diffable, reviewable,
auditable. See [`artifacts/prompts/`](artifacts/prompts/) for the raw files.

## 🧪 The method (anatomy of a prompt)

<img src="docs/assets/method-anatomy.svg" alt="Anatomy of a structured prompt" width="560"/>

Every prompt passes 5 self-checks:

1. Does `identity_lock` set `input_fidelity`?
2. Are hands given both action and anatomy fallbacks?
3. Do scene / lighting / wardrobe all come from the same scene pack?
4. Is background text/logo/label rendered unreadable on purpose?
5. Have duplicate fields and negative-prompt repeats been collapsed?

> Realism ≈ identity-lock × physics × micro-detail × constraint ÷ noise

## 🏗 Architecture

CLI (`generate_images.py`) and the FastAPI + Svelte 5 PWA (`api.py` +
`frontend/`) share one batch-generation kernel. The kernel reads
structured prompt JSON, calls the OpenAI image endpoint (configurable),
retries with backoff, writes results to `results.jsonl`, and (for the
PWA path) streams progress over `ws://host/ws/tasks/<id>`. No queue, no
database — just files on disk and one stateless process.

<img src="docs/assets/architecture.svg" alt="Architecture overview" width="640"/>

Full architecture details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## What this is NOT

- ❌ A self-hosted Stable Diffusion WebUI — use [ComfyUI](https://github.com/comfyanonymous/ComfyUI) or [AUTOMATIC1111](https://github.com/AUTOMATIC1111/stable-diffusion-webui)
- ❌ A no-censorship local-model alternative — use [Fooocus](https://github.com/lllyasviel/Fooocus)
- ❌ A SaaS product — bring your own OpenAI key, run on your own hardware

## 🧪 Testing

```bash
# Backend
python -m unittest discover tests

# Frontend
cd frontend
npm test
npm run check
```

## 🤝 Contributing

PRs welcome — new scene packs, new prompts, bug fixes. See
[`CONTRIBUTING.md`](CONTRIBUTING.md). Showcase your best generations
in [Discussions → Show & Tell](../../discussions).

## 📄 License

[MIT](LICENSE).
