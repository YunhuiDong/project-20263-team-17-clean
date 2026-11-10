# NYC 方法依据与验收说明

本文件用于团队核查、复现和撰写准备。它不替代学生自行阅读文献、解释结果和撰写论文。当前范围是 NYC 五区、步行、一种基准时间条件；direct/network 是同一目的地的测量比较，可以保留。

## 数据和时间口径

- 人口：2020 Census 的块级人口先分配到 tract 内代表起点，保留全部 8,804,190 人的权重。2,327 个 tract、10,995 个起点和 4,704 家纳入类别的商店是本轮核查基准。
- 路网：使用冻结的 New York 和 New Jersey OSM 提取；两州共同覆盖 NYC 与边界缓冲区。大文件来自 GitHub Release `nyc-data-2026-11-05`，不重新下载最新路网替换快照。
- 建筑：使用快照中 NYC 官方建筑/车库记录，代码 2100/5110；城市外保留 OSM 建筑。轮廓只能用于所建模型中的障碍检查，不能证明实际入口、开放时段或无障碍通行。
- 基准步速 80 m/min。时间为保留图上的最短距离与所接受接近段之和除以步速。0/15/30 秒信号等待加到该距离最短路径上，没有重新寻找等待时间最短路径。
- 代理起点可能从原代表位置移开。计时从代理位置开始，原位置到代理位置的位移没有计入时间。原位置、位移及权重仍保留；不能称为逐户门到门实测。
- 30 分钟是稀疏 OD 的计算上限。精确基准最近店另行搜索。未知、断连、超过上限分别处理；未知权重仍在覆盖率分母中。

## 文献对应的决定和证据边界

| 方法决定 | 文献依据 | 能支持的范围 | 本项目还需验证 |
|---|---|---|---|
| 先在细粒度起点计算，再按人口聚合；检查位置表示 | [Apparicio 等，2017](https://doi.org/10.1186/s12942-017-0105-9) | 距离类型和聚合表示可影响可达性估计，局部误差值得单独检查 | 当前最多五个代表点的误差；不同起点方案需真正重算，不能用本轮分组描述代替 |
| 同时报告最近店和预算内机会数 | [Apparicio 等，2007](https://doi.org/10.1186/1476-072X-6-4) | 最近距离与替代选择回答不同问题；食品可达性可采用多个指标 | NYC 的店型定义、排除类别和预算阈值合理性；SNAP 授权不等于食品健康或可负担 |
| 比较同一商店的直接距离与路网时间 | [Lotspeich 等，2025](https://doi.org/10.1002/sim.70054) | 食品距离的测量选择会影响分析与解释 | 该文涉及驾车和健康回归，不能为 NYC 步行误差、入口算法或速度参数背书 |
| 区分内部检查、导航参照和观察行程 | [Miotti 与 Hellweg，2026](https://doi.org/10.1007/s11116-025-10705-7) | 门到门估计的组成、经验验证层次 | 瑞士系数不移植到 NYC；另一 OSM 引擎与本模型相符仍不是现场验证 |
| 用任务评价覆盖图与固定路线比较 | [Stewart 与 Zegras，2022](https://doi.org/10.5198/jtlu.2022.1760) | 不同表示服务不同规划问题，评价须对应任务 | Foodprint 尚不能宣称某种表示更快或更准确，需要真实参与者与任务记录 |
| 明确用户为什么看图、如何操作、输入输出 | [Brehmer 与 Munzner，2013](https://doi.org/10.1109/TVCG.2013.124) | 将“比较/定位/解释”等目的组织为可检验任务 | 任务框架不是本系统的用户研究结果 |

完整书目和实际查阅范围见[文献证据矩阵](literature-evidence-20261105.md)与 [BibTeX](literature-20261105.bib)。以上引用不能用来声称 15 分钟或 80 m/min 已对 NYC 人群校准。

## 新增诊断：代理起点位移分组

运行 `python scripts/audit_method_sensitivity.py`，生成 `docs/nyc/validation/method-sensitivity.json`。四个位移组 × 两种商店组 × 六个预算，共 48 条记录。基准等待为零；分母保留该组全部权重。

下表是原冻结 atlas 的 5 分钟结果，两个覆盖率均为模型值：

| 位移组 | 起点数 | 人口权重 | 超市/大型商店覆盖率 | 便利店覆盖率 |
|---|---:|---:|---:|---:|
| 未移动 | 3,384 | 2,705,089 | 39.66% | 55.30% |
| 0–50 m，排除 0 | 3,786 | 2,978,294 | 58.24% | 70.03% |
| 50–100 m，排除 50 | 3,012 | 2,431,343 | 58.58% | 76.22% |
| 超过 100 m | 813 | 689,464 | 63.98% | 75.89% |

各组处于不同地理环境、拥有不同商店和人口分布。这张表不能估计“移动起点让覆盖率提高多少”。要回答位置误差，应固定网络和目的地，分别从原位置与可行替代位置重算，并记录无法连接的权重。本轮没有完成该反事实实验。

诊断还记录：对网络选定的同一家最近店，直接距离在预算内、网络时间在预算外的人口权重。它不是“分别寻找几何最近店与网络最近店”的比较，也不能单凭该差值把原因归结为建筑、围栏或入口。

## 路线显示缓存的修复原则

覆盖率来自完整的预算内 OD，不来自最多 20 条用于显示的路径。旧抽样只按地理顺序取代表，可能没有抽到短路径，导致 5 分钟时有可达权重却无流线。

修复保留 0/15/30 秒三种设置各自的最低情景成本路径，再补充其余代表。任意预算存在可达起点时，该最低成本路径也在预算内。其余路线仍用于地理展示，最多 20 条；这不是人口概率样本，不能用流线数计算覆盖率。

完整重建使用冻结路网和建筑输入。`scripts/audit_route_coverage.py` 逐店核查全部 18 个预算/等待组合；`scripts/validate_nyc_exports.py` 独立检查每条缓存路径的 OD 数值、端点、单位和几何资产。验收以生成的 JSON 为准。

## 复现顺序

```powershell
# 安装依赖并获取 Git 外的冻结输入。
python -m venv .venv-data
.venv-data/Scripts/python.exe -m pip install -r scripts/requirements-data.txt
.venv-data/Scripts/python.exe scripts/fetch_nyc_raw.py
.venv-data/Scripts/python.exe scripts/build_nyc_data.py
.venv-data/Scripts/python.exe scripts/fetch_nyc_buildings.py
.venv-data/Scripts/python.exe scripts/nyc_routing.py
.venv-data/Scripts/python.exe scripts/audit_route_coverage.py
.venv-data/Scripts/python.exe scripts/validate_nyc_exports.py --report docs/nyc/validation/export-validation.json
.venv-data/Scripts/python.exe scripts/audit_method_sensitivity.py
node scripts/export_nyc_web.mjs
npm ci
npm test
npm run build
npm run dev
```

原始快照 ZIP 的 SHA-256 为 `44b45ec666f600465e533f69848997f337ca658cb814257c1c13804c01d99f0e`。解压后应得到 `data/raw/nyc`，而不是在该目录下再套一层同名路径。首次路网/建筑处理需要数分钟及较多内存；开发页面使用已导出的静态数据，无需每次重算。

## 交付前仍需团队完成

以上为方法与研究证据记录。当前论文和提交链接以根目录 `paper.pdf` 与 `SUBMISSION.md` 为准。真实任务评价和现场实测仍未提供，不应把计算验证表述为用户研究或观测准确率。
