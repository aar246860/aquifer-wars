# 「好玩」實驗分支的真實文獻查證紀錄

分支：`exp/make-it-fun`。查證日期：2026-12-26。

## 怎麼查的，證據到哪裡

每一篇都實際連線查過，沒有任何一筆憑記憶填寫。出版社網頁（Elsevier、Wiley、SSRN）拒絕程式自動讀取，
所以查證走的是出版社自己登錄的 DOI 資料與公開索引，並逐筆標示證據等級：

| 等級 | 意思 |
|---|---|
| **A** | 作者、年份、篇名、期刊、DOI 由 Crossref（出版社登錄）核對，**而且讀過摘要或預印本**（Crossref、OpenAlex 或 arXiv） |
| **B** | 作者、年份、篇名、期刊、DOI 由 Crossref 核對，摘要讀不到；概念取自作者本人的研究網站或篇名，**遊戲文案只寫到這個程度** |

遊戲裡的「研究彩蛋」只使用下面第一節的文獻。機制是把概念玩具化，不是論文的數值重現。

## 一、已轉成遊戲機制的文獻

### 1. 理論解析解派

**Lin, Y.-F.（林穎凡）、Kurylyk, B. L. (2026).** Lagging theory for periodic hydraulic head signals in aquifers. *Journal of Hydrology*, 667, 134913.
- DOI：<https://doi.org/10.1016/j.jhydrol.2026.134913>　等級 **B**（概念取自作者研究網站 <https://aar246860.github.io/yflin_web/>）
- 一句話：水流和水力梯度的反應快慢不同，週期性的水頭訊號因此會變弱、會慢半拍。
- 玩具：**水頭延遲機**。先漲潮把敵人推開，慢半拍再退潮，把他們全部拉回同一點。

**Lin, Y.-F.（林穎凡）、Kurylyk, B. L.、Werner, A. D.、Liu, C.-Y.、Solórzano-Rivas, S. C.、Lin, J.-H. (2025).** Image-well solution for island aquifers with pumping, recharge, and complex coastlines. *Advances in Water Resources*, 201, 104977.
- DOI：<https://doi.org/10.1016/j.advwatres.2025.104977>　等級 **A**
- 一句話：在海岸線另一側擺上看不見的「鏡像井」，再曲折的島也能用公式算地下水。
- 玩具：**鏡像反射**。打在邊界力場牆上的砲火會照出一道鏡像，彈回開火的人身上。

### 2. 數值解派

**Gochenour, J. A.、Rinehart, A. J.、Luhmann, A. J.、Grapenthin, R.、Bilek, S. L. (2024).** Poroelastic Response to Karst Conduit Pressurization: A Finite Element Modeling Exercise Toward the Use of Tiltmeters in Karst Aquifer Monitoring Applications. *Water Resources Research*, 60, e2022WR034293.
- DOI：<https://doi.org/10.1029/2022WR034293>　等級 **A**
- 一句話：洪水灌進地下伏流管道時，上方的地面真的會被頂起來、微微傾斜。
- 玩具：**湧水鑽機**。裂縫沿地面竄到目標腳下，湧泉噴發，把上面的部隊掀到半空。

### 3. AI／SciML 派

**Pang, M.、Du, E.、Zheng, C. (2024).** Contaminant Transport Modeling and Source Attribution With Attention-Based Graph Neural Network. *Water Resources Research*, 60, e2023WR035278.
- DOI：<https://doi.org/10.1029/2023WR035278>　等級 **A**
- 一句話：把監測點連成一張圖，讓神經網路預測汙染怎麼擴散，還能算出每個源頭各占多少。
- 玩具：**圖神經節點**。電弧沿著站得近的敵人一個接一個跳；被標記的敵人倒下時，責任「歸因」到旁邊的人。

### 4. 序率隨機派

**Dagan, G.、Edery, Y. (2024).** Bifurcating paths: The relation between preferential pathways, channel splitting, under sampled regions, and tortuosity on the Darcy scale. *Advances in Water Resources*, 184, 104622.
- DOI：<https://doi.org/10.1016/j.advwatres.2024.104622>　預印本：<https://arxiv.org/abs/2210.06102>　等級 **A**（讀過預印本）
- 一句話：地下的優先流會一直分岔，走出彎彎曲曲的路，也留下水從沒到過的空白。
- 玩具：**分水體**。一道水流一分二、二分四，每一次的路線都不同，運氣好還會再多分一次。

### 5. 戰場事件（四派共用）

**Nardean, S.、Ferronato, M.、Zhang, Y.、Ye, S.、Gong, X.、Teatini, P. (2021).** Understanding Ground Rupture Due to Groundwater Overpumping by a Large Lab Experiment and Advanced Numerical Modeling. *Water Resources Research*, 57, e2020WR027553.
- DOI：<https://doi.org/10.1029/2020WR027553>　等級 **A**
- 一句話：超抽地下水後，地裂縫會先從埋在地下的岩脊上方裂開。
- 玩具：**裂縫預警與塌陷**。主井抽過頭，基地門口的黏土就出現龜裂紋；大軍擠在上面，地面先裂開 3 秒，再塌成坑。時間夠自己人離開，也夠把敵人留在上面。
- 與論文的差別：論文的裂縫位置由地下岩脊決定；遊戲改成「誰踩誰塌」，人越多的地方越先裂，方便玩家預測與利用。

**Klammler, H.、Jawitz, J. W.、Cohen, M. J. (2024).** A Simple Model of Flow Reversals in Florida's Karst Springs. *Water Resources Research*, 60, e2023WR035987.
- DOI：<https://doi.org/10.1029/2023WR035987>　等級 **A**
- 一句話：河水暴漲時泉水會倒流，把河水灌進含水層；水退之後，泉水反而流得更多。
- 玩具：**河川倒灌**。洪峰通過時，河邊的井水位快速回升，橋面與岸邊的部隊被捲上岸。
- 與論文的差別：論文談的是喀斯特泉的倒流與回補；浪頭把部隊沖開是遊戲效果。

## 二、查過、這次沒有做成玩具的文獻

| 派別 | 文獻 | 等級 | DOI |
|---|---|---|---|
| 解析 | Lin, Y.-F., Tseng, H.-T., Lee, S.-Y., Yu, H.-L. (2024). Analysis of Groundwater Time Series With Limited Pumping Information in Unconfined Aquifer: Response Function Based on Lagging Theory. *WRR* 60 | A | <https://doi.org/10.1029/2023WR036747> |
| 解析 | Lin, Y.-F., Chang, T.-H. (2025). Rethinking aquifer characterization: Insights from lagging models. *J. Hydrol.* 659, 133151 | B | <https://doi.org/10.1016/j.jhydrol.2025.133151> |
| 解析 | Lin, Y.-F., Malama, B., Lin, M.-Y. (2025). Integrating stream storage and lagging effects in analytical models for stream depletion prediction. *J. Hydrol.* 663, 134040 | B | <https://doi.org/10.1016/j.jhydrol.2025.134040> |
| 解析 | Lin, J.-H., Lin, Y.-F. (2025). Faulty assumptions: Groundwater modeling through anisotropic fault zones. *J. Hydrol.* 653, 132720 | B | <https://doi.org/10.1016/j.jhydrol.2025.132720> |
| 解析 | Chi, W.-C. 等 (2024). Transient ground bulge derived from a dense broadband seismic array during an aquifer step-drawdown pumping test. *J. Hydrol.* 628, 130595 | A | <https://doi.org/10.1016/j.jhydrol.2023.130595> |
| 數值 | Li, H. 等 (2025). Modeling Land Subsidence Under Future Water Stress. *WRR* 61 | A | <https://doi.org/10.1029/2025WR041105> |
| 數值 | Zhu, L. 等 (2024). Simulating earth deformation evolution caused by groundwater pumping through ordinary state-based Peridynamics method. *J. Hydrol.* 634, 131133 | B | <https://doi.org/10.1016/j.jhydrol.2024.131133> |
| 數值 | Reimann, T. 等 (2023). CFPy—A Python Package for Pre- and Postprocessing of the Conduit Flow Process of MODFLOW. *Groundwater* 61, 887–894 | B | <https://doi.org/10.1111/gwat.13331> |
| 數值 | Yang, P. 等 (2024). Calculation of fracture-conduit karst groundwater pressures and flows using a pipe network method. *Hydrogeol. J.* 32, 999–1015 | B | <https://doi.org/10.1007/s10040-024-02786-y> |
| AI | Walter, L. 等 (2026). WellPINN: Accurate Well Representation for Transient Fluid Pressure Diffusion… *WRR* 62 | A | <https://doi.org/10.1029/2025WR041404> |
| AI | Liu, Y. 等 (2026). Operator Inference for Physical and Generalized Surrogate Groundwater Modeling. *WRR* 62 | A | <https://doi.org/10.1029/2025WR039961> |
| AI | Foroumandi, E., Moradkhani, H. (2025). Harnessing Generative Deep Learning for Enhanced Ensemble Data Assimilation. *WRR* 61 | A | <https://doi.org/10.1029/2025WR040078> |
| 序率 | Cao, C. 等 (2026). Improving Heterogeneous Aquifer Characterization Using a Deep Learning-Based Ensemble Smoother With a Hybrid Prior Strategy. *WRR* 62 | A | <https://doi.org/10.1029/2025WR040819> |
| 序率 | Pirot, G. 等 (2026). Stochastic Facies Modeling of the Lower-Burdekin Delta Aquifer Based on Lithological Interpretation From Legacy Boreholes. *WRR* 62 | B | <https://doi.org/10.1029/2025WR040346> |
| 事件 | Zhang, Y. 等 (2022). Laboratory experimental study on pumping-induced earth fissures. *Hydrogeol. J.* 30, 849–864 | B | <https://doi.org/10.1007/s10040-022-02473-w> |

作者姓名：Ye-Chen Lin 是林穎凡（Ying-Fan Lin）的舊名，兩者是同一人。延遲理論的起點是 2017 年這一篇，文獻引用維持論文上印的姓名：
**Lin, Y.-C.（林穎凡）、Yeh, H.-D. (2017).** A Lagging Model for Describing Drawdown Induced by a Constant-Rate Pumping in a Leaky Confined Aquifer. *Water Resources Research*, 53, 8500–8511. DOI：<https://doi.org/10.1002/2017WR021115>　等級 **B**。年份早於本次「近年」範圍，列為上面 2026 年那篇的理論源頭。

## 三、玩具清單

| 輪次 | 派別 | 玩具 | 看一眼就懂 | 連招與反制 |
|---|---|---|---|---|
| 1 | 數值 | **湧水鑽機**：湧水衝擊 | 地面裂縫衝過來 → 噴泉 → 人飛起來 | 掀飛後接攻城車砲擊，凌空多受傷害；看到裂縫就散開 |
| 2 | AI | **圖神經節點**：連鎖電弧、連鎖標記 | 綠色電弧在敵人之間跳 | 先標記再集火，倒下時連鎖；對手拉開距離就跳不過去 |
| 2 | 解析 | **鏡像反射** | 砲火撞牆彈回去 | 等對方開砲才立牆；對手繞開牆或停火 |
| 3 | 解析 | **水頭延遲機**：漲退潮 | 圓圈先推開、再吸回來 | 把前排吸進自己的火網；趁漲潮的空檔衝出圈外 |
| 3 | 序率 | **分水體**：分岔水流 | 一道水變兩道、四道 | 打密集陣形最賺；對手站進分岔之間的空白就沒事 |
| 4 | 共用 | **裂縫預警與塌陷** | 地面裂開、黃圈倒數、塌成坑 | 退後一步，讓追兵擠在門口；定住或吸住裂圈裡的敵人；看到裂縫就離開 |
| 4 | 共用 | **河川倒灌** | 河面發亮、箭頭指向、洪峰掃過 | 算準時間讓敵軍卡在橋上；被捲上岸的敵人正好進火網；河邊的井因此回補 |
