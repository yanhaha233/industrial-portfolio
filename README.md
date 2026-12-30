# 存档点 · 严浩的书房

AGV 到了取货点，调度系统没有报错，车却迟迟不动。该查任务、查库存，还是请仓管到现场看一眼？

这是一个可以动手操作的制造业学习项目。点开桌上的仓库沙盘，下发一张出库单，跟着搬运机器人「阿七」的车号 AGV-07 找线索。去电脑上运行 SQL，可以看到每一步如何改变库存记录。

![存档点首页，左侧是打开的笔记本，中间是电脑和窗台上的猫，右侧是仓库沙盘](docs/study.png)

## 本机运行

在项目根目录用 Python 3 启动静态服务，无需安装前端依赖。

~~~sh
python -m http.server 8316 --bind 127.0.0.1
~~~

打开 [书房](http://127.0.0.1:8316/)。使用 HTTP 地址访问，浏览器才能正确加载模块、Worker 和 SQLite。按 Ctrl + C 可以停止服务。

| 入口 | 可以试试 |
| --- | --- |
| [仓库沙盘](http://127.0.0.1:8316/#wms/offset) | 对比正常出库、取货停滞和人工货占位三种情形 |
| [电脑](http://127.0.0.1:8316/#sql) | 运行只读 SQL，查询任务、托盘归属和库位锁定状态 |
| [笔记本](http://127.0.0.1:8316/#notes) | 阅读出库复盘和 MES 产线补料笔记 |
| 窗台、台灯和手柄 | 摸摸猫、切换光线，或挑战货位记忆 |

## 可选的本机微信读书书架

使用 Python 3 在项目目录运行 `python study.py`，保持终端开启。打开[我的书架](http://127.0.0.1:8317/#reading)，也可以从书房左侧的木书架进入。已有的 8316 静态书房能连接同一服务，继续使用那个地址可以保留原来的浏览器练习进度。

首次连接时在[微信读书官方页面](https://weread.qq.com/r/weread-skills)获取密钥，在 Windows 上点「连接微信读书」，在本机弹窗中保存。也可以运行 `python weread_key.py`。密钥保存在当前用户的 Windows 凭据管理器，条目名为 `SavePoint/WeRead`。「管理连接」可以替换或移除本机凭据。移除本机凭据不会撤销腾讯端的密钥。其他系统从服务进程的 `WEREAD_API_KEY` 环境变量读取。

点书封可以查看划线原文、个人想法和书评。书架仅展示当前非私密图书，支持按「已读完」「有划线」「想法与书摘」筛选。「想法与书摘」包含个人点评和没有附言的书摘。封面来自微信读书的图片服务，书名和笔记正文不会写入书房存档。

「起点至今」从北京时间 2026 年 12 月 30 日零点起计算，包含听书。起始年的逐日明细与总量核对后再累计，后续年份使用微信读书的年度统计。当天满一分钟算一个阅读日。历史读完本数来自账号的读完书目，排除有声专辑，可能包含已移出书架或私密的图书。重新打开书架或点「重新同步」即可更新，无需在网页上计时。

服务只监听 127.0.0.1，允许来自本机 8316 和 8317 书房的请求。能使用这台电脑的人可能看到书架，请勿转发端口或将个人服务部署到公网。公开展示仅使用静态文件。测试使用虚构数据，运行 `python -m unittest discover -s tests` 即可，无需密钥。

## 一次可以自己验证的异常

在「人工货占位」中下发出库单，核实现场，再人工结束任务。下面这条查询可以在转库前、转入人工库后、重新入库后三次运行。

~~~sql
SELECT pallet_id, area, bin, reserved_by
FROM inventory
WHERE pallet_id IN ('TP-203', 'TP-901')
ORDER BY pallet_id;
~~~

原任务的 TP-203 从 B03 经人工库转入 A03。占位的 TP-901 始终属于人工库。再查询 `locations`，可以看到 B03 上的托盘记录已经清空，库位依然锁定。

案例采用虚构单号、库位和库存，锁位时点等细节是演练约定。页面不连接生产系统。每次查询都使用当前步骤的内存快照，演练进度与查询草稿保存在当前浏览器。

## 代码和测试

| 文件 | 职责 |
| --- | --- |
| [index.html](index.html)、[style.css](style.css) | 导航、书房布局和响应式样式 |
| [app.js](app.js)、[room-motion.js](room-motion.js) | 页面交互、本地存档与像素动画 |
| [cases.js](cases.js)、[notes.js](notes.js) | 演练步骤、库存变化和学习笔记 |
| [sql-worker.js](sql-worker.js) | 在独立 Worker 中加载 SQLite 并执行查询 |

使用 Node.js 22.7 以上版本，在根目录执行 `node --test tests/cases.test.mjs` 检查演练数据。浏览器运行书房无需 Node.js。

## 第三方资源

- [sql.js](https://github.com/sql-js/sql.js) · [随附许可](vendor/LICENSE)
- [方舟像素字体](https://github.com/TakWolf/ark-pixel-font) · [随附许可](assets/fonts/ArkPixel-LICENSE.txt)
- [得意黑](https://github.com/atelier-anchor/smiley-sans) · [随附许可](assets/fonts/SmileySans-LICENSE.txt)
