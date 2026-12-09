# MTzx

美团店铺商品销量数据分析与区域排名模型。

## 当前版本：V1.1

输入地址或区域关键词，从已导入的合法公开/授权数据中筛选店铺，按月售数量排序，输出前 10 名 JSON 报告。

## 数据合规边界

- 仅使用允许访问和再利用的公开数据，或明确授权的数据导出。
- 不绕过登录、验证码、访问控制、签名校验或反爬机制。
- 不保存账号密码、Cookie、访问令牌。
- 不伪造月售数量；缺失、估算或未核验的数据必须如实标记。
- 报告保留来源、采集时间和核验状态。

## 手机端如何使用

无需在手机上安装 Python。可先通过 GitHub 网页上传 CSV 数据文件到仓库，或在本地电脑/服务器运行程序。

CSV 模板：data/stores_template.csv

必需字段：
store_id, store_name, address, monthly_sales, source, collected_at, verified

## 命令行运行（Python 3.10+）

导入授权数据：

```bash
python -m src.mtzx.service import --input data/stores.csv --db data/mtzx.sqlite3
```

按地址/区域查询前 10 名：

```bash
python -m src.mtzx.service search --area "台北市中山区" --limit 10 --db data/mtzx.sqlite3 --output reports/area_top10.json
```

运行自动化测试：

```bash
python -m unittest discover -s tests -v
```

## 核心模块

- src/mtzx/pipeline.py：CSV 字段校验、去重和基础排名。
- src/mtzx/storage.py：SQLite 数据库和数据导入。
- src/mtzx/service.py：区域查询和 JSON 报告。
- tests/：自动化测试。
- docs/data_sources.md：数据源合规与接入要求。

## 当前限制

地址查询目前使用地址文本包含匹配，不是地图半径搜索或地理编码。程序不会自动连接美团，也不会声称获取实时美团销量。下一步需先确认合法、稳定且允许自动化使用的数据源。
