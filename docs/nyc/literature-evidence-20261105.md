# Foodprint 文献证据矩阵

核查日期：2026-11-05。用途：NYC修改计划的阅读与证据底稿，不是学生论文正文。来源为本轮研究笔记，书目通过出版商、期刊、作者／机构库核查；“核心”是本项目建议阅读顺序，不等于已经由学生读完或必须全部进入提交稿。

v2.1按公告调整为当前优先6篇、补充／扩展9篇，15篇全部保留；只改变优先级，没有新增本轮检索或阅读。本轮有9篇可获取全文并查阅相关章节，1篇核读出版商索引正文节选，1篇阅读开放作者报告对应章节，4篇仅获摘要／预览／方法片段和书目记录。**可获取全文、查阅相关章节不等于逐字通读；工具核查不等于团队阅读完成。**

书目可用 [BibTeX](literature-20261105.bib)，本次执行对应见[方法依据与验收说明](method-evidence-20261106.md)。原计划 v2.1 保留在工作区 outputs 中。每条“采用”均为本项目提案，未经本项目实施，不是原作者已经验证Foodprint的结论。

## 阅读优先级与来源变化

| ID | 论文 | 优先级／相对旧资料 | 主要决定 |
|---|---|---|---|
| R01 | Xu等2026，Applied Geography | 补充／扩展；保留v1，仍待全文 | 界定最近多模式食品研究，限制新颖性 |
| R02 | Farber等2014 | 补充／扩展；保留v1并重查 | 时刻表、最近与机会、无车背景 |
| R03 | Deng等2025，TraDyssey | 补充／扩展；新增 | 比较系统、同OD差异与路线解释 |
| R04 | Andrienko等2020 | 补充／扩展；保留v1并重查 | 任务、联动与情景解释 |
| R05 | Stewart与Zegras2022 | 当前优先；保留v1并重查 | 机会可达性与固定行程的表示／评价 |
| R06 | Apparicio等2017 | 当前优先；队友已有，重查 | 人口表示、聚合误差与敏感性 |
| R07 | Apparicio等2007 | 当前优先；队友已有，重查 | 食品最近与多店机会、人口加权 |
| R08 | Lotspeich等2025 | 当前优先；新增 | 距离测量差异的研究动机与边界 |
| R09 | Miotti与Hellweg2026 | 当前优先；队友已有，重查 | 门到门时间、经验验证层次 |
| R10 | Brehmer与Munzner2013 | 当前优先；新增 | 任务目的、操作、输入输出 |
| R11 | Conway等2018 | 补充P1；新增 | 公交出发时间变异的条件性不确定性 |
| R12 | Xu等2026，Cities | 补充P1；新增，未全文 | 家庭位置与tract尺度对照 |
| R13 | Graser2016 | 补充P1；队友已有，限制范围 | 开放空间图与端点检查的区别 |
| R14 | Apparicio等2008 | 补充P2；新增 | R06的历史方法补充，避免重复负担 |
| R15 | Yassine等2025，BlueLA | 补充P2；从v1主阅读降级 | 车辆获得与实际使用动机，非NYC参数 |

## 当前优先6篇

### R05 Stewart与Zegras2022：比较表示须按任务评价

Anson Stewart, P. Christopher Zegras. **Interactive mapping for public transit planning: Comparing accessibility and travel-time framings**. Journal of Transport and Land Use 15(1), 635–650 (2022). DOI [10.5198/jtlu.2022.1760](https://doi.org/10.5198/jtlu.2022.1760)。[期刊页](https://jtlu.org/index.php/jtlu/article/view/1760)、[开放全文](https://jtlu.org/index.php/jtlu/article/view/1760/1661)。

实际查阅：§§2.2–2.3/Fig.4、§4开头及摘要，正文pp.638–641、645。采用：把机会覆盖与固定OD组成分开，再以任务、观察和记录评价。边界：作者讨论没有真正控制组、参与者来自同一组织；不把结果概括成某一表示普遍更快、更准确。

### R06 Apparicio等2017：人口表示与局部聚合误差

Philippe Apparicio, Jérémy Gelb, Anne-Sophie Dubé, Simon Kingham, Lise Gauvin, Éric Robitaille. **The approaches to measuring the potential spatial access to urban health services revisited: distance types and aggregation-error issues**. International Journal of Health Geographics 16, article32 (2017). DOI [10.1186/s12942-017-0105-9](https://doi.org/10.1186/s12942-017-0105-9)。[出版商全文](https://link.springer.com/article/10.1186/s12942-017-0105-9)。

实际查阅：Methods的空间表示及式(2)/(3)、Fig.2，Results的Aggregation errors／Sensitivity analysis，Tables6–7、Fig.10及Discussion。采用：固定条件比较人口表示，先细算后加权，同时报告全局排名和局部误差。边界：医疗案例不提供NYC食品模型误差；本项目1／5／10点、位移分组和阈值是实验提案，不是作者证明的安全配置。

### R07 Apparicio等2007：最近一家与替代选择是不同指标

Philippe Apparicio, Marie-Soleil Cloutier, Richard Shearmur. **The case of Montréal's missing food deserts: Evaluation of accessibility to food supermarkets**. International Journal of Health Geographics 6, article4 (2007). DOI [10.1186/1476-072X-6-4](https://doi.org/10.1186/1476-072X-6-4)。[出版商全文](https://link.springer.com/article/10.1186/1476-072X-6-4)。

实际查阅：Data、Measuring accessibility to supermarkets、式(1)至(3)和Discussion。采用：保留最近与多店机会，起点先计算再人口加权。边界：论文的城市、零售定义和阈值不直接决定NYC；SNAP店型不能证明营养、价格或购买行为。

### R08 Lotspeich等2025：食品距离的测量差异

Sarah C. Lotspeich, Ashley E. Mullan, Lucy D'Agostino McGowan, Staci A. Hepler. **Combining Straight-Line and Map-Based Distances to Investigate the Connection Between Proximity to Healthy Foods and Disease**. Statistics in Medicine 44(7), e70054 (2025). DOI [10.1002/sim.70054](https://doi.org/10.1002/sim.70054)。[开放全文](https://onlinelibrary.wiley.com/doi/10.1002/sim.70054)。

实际查阅：§1.2、§§2.1–2.3、§4.4；书目另核对Crossref。采用：支持研究测量选择是否影响解释。边界：其North Carolina案例是最快驾车距离、健康计数回归及部分map-based距离插补；不是NYC步行／入口有效性验证，不建议为复杂度套用其回归或插补。“模型参照”不能泛称现场真值。

### R09 Miotti与Hellweg2026：门到门估计需要经验验证

Marco Miotti, Stefanie Hellweg. **Efficient and representative door-to-door travel time estimation for planning and policy**. Transportation，2026-04-04在线发表，核查页未给卷页。DOI [10.1007/s11116-025-10705-7](https://doi.org/10.1007/s11116-025-10705-7)。[开放全文](https://link.springer.com/article/10.1007/s11116-025-10705-7)。

实际查阅：摘要、Methods的Sourcing travel survey data、验证流程／Fig.1、Results模式时间开销。采用：分开导航估计、报告／记录行程与端点额外成本，规划真实验证。边界：瑞士调查、拟合系数、准确率不转为NYC；共享OSM引擎吻合不等同经验校准。

### R10 Brehmer与Munzner2013：任务提取框架

Matthew Brehmer, Tamara Munzner. **A Multi-Level Typology of Abstract Visualization Tasks**. IEEE Transactions on Visualization and Computer Graphics 19(12), 2376–2385 (2013). DOI [10.1109/TVCG.2013.124](https://doi.org/10.1109/TVCG.2013.124)。[作者项目页](https://www.cs.ubc.ca/labs/imager/tr/2013/MultiLevelTaskTypology/)、[校正作者稿](https://www.cs.ubc.ca/labs/imager/tr/2013/MultiLevelTaskTypology/brehmer_infovis13-corrections.pdf)。

实际查阅：§3/Fig.1与§6.3，正文pp.2–5、8–9。采用：逐项写明任务目的、操作、数据与读者输出。边界：该分类不包含实验所有低层规格，不替代评分、招募和对照设计。

## 补充与扩展9篇

### R01 Xu等2026：最近的多模式家庭食品研究

Mengya Xu, Michelle Sarah Livings, Kayla de la Haye, John P. Wilson. **Extending the space–time prism for multimodal, household-level accessibility modeling: A GIS-based framework applied to food access in Los Angeles, CA**. Applied Geography 192, 104054 (2026). DOI [10.1016/j.apgeog.2026.104054](https://doi.org/10.1016/j.apgeog.2026.104054)。[出版商预览](https://www.sciencedirect.com/science/article/abs/pii/S0143622826001645)、[机构元数据](https://www.researchwithrutgers.org/en/publications/extending-the-spacetime-prism-for-multimodal-household-level-acce/)、[作者出版列表](https://dornsife.usc.edu/spatial/profile/mengya-xu/)。

实际查阅：出版商索引highlights、机构引文和作者列表，未取得全文。证据范围限于研究对象、家庭尺度、多模式、GTFS与行程链方向。采用：界定与原LA计划最接近的已有工作；若恢复多模式主题，再优先取得全文比较。边界：不能据摘要判断没有交互系统，不能把LA结果转成NYC或声称首次多模式食品分析。

### R02 Farber等2014：时间条件与食品机会

Steven Farber, Melinda Z. Morang, Michael J. Widener. **Temporal variability in transit-based accessibility to supermarkets**. Applied Geography 53, 149–159 (2014). DOI [10.1016/j.apgeog.2014.06.012](https://doi.org/10.1016/j.apgeog.2014.06.012)。[期刊入口](https://www.sciencedirect.com/science/article/pii/S0143622814001283)、[开放作者报告第3章](https://rosap.ntl.bts.gov/view/dot/35644/dot_35644_DS1.pdf)。

实际查阅：作者报告§§3.4.2–3.4.4、部分结果／结论；印刷pp.40–42、49–53，约对应PDF第51–53、60–64页。期刊与报告章节编号不同。采用：分别定义最近店与预算机会，核查首末步行、等待、乘车和出发时刻，并保留无车家庭背景。边界：Cincinnati假设、阈值、最近10家候选不保证NYC校准或候选完整性。

### R03 Deng等2025：已有多模式比较系统TraDyssey

Zikun Deng, Haoming Chen, Qing-Long Lu, Zicheng Su, Tobias Schreck, Jie Bao, Yi Cai. **Visual comparative analytics of multimodal transportation**. Visual Informatics 9(1), 18–30 (2025). DOI [10.1016/j.visinf.2025.01.001](https://doi.org/10.1016/j.visinf.2025.01.001)。

实际查阅：出版商索引正文§§3–7，重点§5.4/Fig.3、§6.3、§7.1/7.3/7.4；直接出版商访问曾403、作者旧PDF404，不称逐页通读PDF。采用：已有同OD差异查询→地图→路线及快照，可借鉴简化任务链。边界：使用导航API预测，评价为4名专家案例／访谈，不是本项目实测或控制实验；其hex不能替代课程tract，未核验可复用公开源码。

### R04 Andrienko等2020：可达性任务与解释技术

Natalia Andrienko, Gennady Andrienko, Fabian Patterson, Hendrik Stange. **Visual Analysis of Place Connectedness by Public Transport**. IEEE Transactions on Intelligent Transportation Systems 21(8), 3196–3208 (2020；2019在线). DOI [10.1109/TITS.2019.2924796](https://doi.org/10.1109/TITS.2019.2924796)。[开放作者稿](https://openaccess.city.ac.uk/id/eprint/22511/1/tits19.pdf)、[作者列表](https://geoanalytics.net/and/journalPapers.html)。

实际查阅：作者稿§4、§5.2/Fig.2、§5.5/Figs.8–9、§5.6/Fig.10及结论；正文pp.7、10–11，仓储封面不计正文页码。采用：组织概览、子集、条件比较与路径解释。边界：§5是通用技术集合，不能误述成单一完整系统；不证明small multiples普遍优于切换，也不证明Foodprint已有用户验证。

### R11 Conway等2018：公交时间变异不是全部不确定性

Matthew Wigginton Conway, Andrew Byrd, Michael van Eggermond. **Accounting for uncertainty and variation in accessibility metrics for public transport sketch planning**. Journal of Transport and Land Use 11(1), 541–558 (2018). DOI [10.5198/jtlu.2018.1074](https://doi.org/10.5198/jtlu.2018.1074)。[期刊页](https://jtlu.org/index.php/jtlu/article/view/1074)、[全文](https://jtlu.org/index.php/jtlu/article/view/1074/1063)。

实际查阅：§§6.1–6.2，正文pp.548–549。采用：明确区间反映随机出发／时刻表条件的哪类变化。边界：不是个人全部体验范围，不能把其bootstrap区间套到入口、人口位移或OSM完整性上。

### R12 Xu等2026：家庭位置与tract的尺度对照

Mengya Xu, Kayla de la Haye, Beau MacDonald, John P. Wilson. **Rethinking food access at the household level under the 15-min city framework**. Cities 170, 106657 (2026). DOI [10.1016/j.cities.2025.106657](https://doi.org/10.1016/j.cities.2025.106657)。[出版商](https://www.sciencedirect.com/science/article/pii/S0264275125009606)、[作者机构列表](https://dornsife.usc.edu/spatial/profile/mengya-xu/)。

实际查阅：出版商索引研究范围、Aim1／讨论片段和机构元数据，未取得全文。采用：作为家庭位置与传统tract测量的尺度对照。边界：最多5个人口聚类点不等于家庭真实位置；15分钟不是全球统一食品充分可达标准。DOI含2025但卷期年为2026。

### R13 Graser2016：开放空间图不等于端点障碍检查

Anita Graser. **Integrating Open Spaces into OpenStreetMap Routing Graphs for Realistic Crossing Behaviour in Pedestrian Navigation**. GI_Forum 4(1), 217–230 (2016). DOI [10.1553/giscience2016_01_s217](https://doi.org/10.1553/giscience2016_01_s217)。[作者机构记录](https://publications.ait.ac.at/en/publications/integrating-open-spaces-into-openstreetmap-routing-graphs-for-rea/)。

实际查阅：出版商摘要和机构书目，直接PDF失败，本轮未读到全文。采用：指出开放空间的图表示是相关方向。边界：不能称当前Foodprint已经实现visibility-graph开放空间路由，也不能据引用证明推测店门可通行。

### R14 Apparicio等2008：聚合误差的补充比较

Philippe Apparicio, Mohamed Abdelmajid, Mylène Riva, Richard Shearmur. **Comparing alternative approaches to measuring the geographical accessibility of urban health services: Distance types and aggregation-error issues**. International Journal of Health Geographics 7, article7 (2008). DOI [10.1186/1476-072X-7-7](https://doi.org/10.1186/1476-072X-7-7)。[全文](https://link.springer.com/article/10.1186/1476-072X-7-7)。

实际查阅：摘要、比较设计、Results的Global／Local correlations与Aggregation errors，Tables3–5、Fig.4。采用：补充R06的全局／局部比较依据。边界：城市总体相关不代表每个局部都接近；医疗案例不是NYC误差值。阅读负担大时先读R06，不必重复堆引用。

### R15 Yassine等2025：车辆获得与实际使用的动机

Ziad Yassine, Elizabeth Deakin, Elliot W. Martin, Susan A. Shaheen. **Driving Equity: Can Electric Vehicle Carsharing Improve Grocery Access in Underserved Communities? A Case Study of BlueLA**. Smart Cities 8(4), 104 (2025). DOI [10.3390/smartcities8040104](https://doi.org/10.3390/smartcities8040104)。[出版商](https://doi.org/10.3390/smartcities8040104)、[Berkeley机构记录](https://its.berkeley.edu/publications/driving-equity-can-electric-vehicle-carsharing-improve-grocery-access-underserved-0)。

实际查阅：出版商引文及索引§3.1方法片段、机构摘要，未取得完整正文。采用：区分交通机会、实际使用和感知证据，提供原车辆约束动机。边界：BlueLA用户不是NYC全部无车家庭，加驾车图不能证明健康或公平改善；因城市已变，降为动机补充。

## 从文献到执行验收

| 决定 | 证据 | 本项目需实际完成的工作 |
|---|---|---|
| 跨模式与窗口（扩展） | R01、R02、R03 | 仅以后启用时再核查NYC服务和同预算口径 |
| 人口表示／接入分别试验 | R06、R07、R09、R12 | 固定一因素，比较局部误差、阈值、排名、未知权重 |
| 同店解释与最近机会分开 | R02、R05、R07、R08 | 两套OD定义，图例／tooltip／CSV一致 |
| 有依据的比较任务与评价 | R03、R04、R05、R10 | 同数据、预设答案、真实任务记录 |
| 不确定性分类 | R09、R11、R13 | 区分模型对照、实际观察、接入不明与无缓存 |

未加入精选书目的候选：Schoedon等2016的Web可达性工程背景，本轮全文／性能表未完整核读，当前任务不需要为数量加入。原v1的O’Sullivan2000、队友既有Virkler1998／Anciaes2016仍可作为后读候选，本轮没有重新核验其全文，不能标为新增精读证据。

## 团队本人阅读记录

| 文献ID | 阅读者／日期 | 实际章节 | 采用或舍弃的决定 | 输出文件／证据 |
|---|---|---|---|---|
| 待填 | ____／____ | ____ | ____ | ____ |

正式写作仅引用本人确已阅读并用于论证的条目。全文未取得的扩展资料R01及尺度对照R12保留为明确缺口，不用摘要补造其系统、方法细节或结论。
