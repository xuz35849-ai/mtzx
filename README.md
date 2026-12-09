# MTzx

美团店铺商品销量数据分析与区域排名模型。

## 当前版本：V1.2（10公里半径排名）

核心规则：以输入地址对应的中心坐标为圆心，筛选 10 公里内店铺，按月售数量降序取前 10 名。

## 数据合规边界

- 仅使用允许访问和再利用的公开数据，或明确授权的数据导出。
- 不绕过登录、验证码、访问控制、签名校验或反爬机制。
- 不保存账号密码、Cookie、访问令牌。
- 不伪造月售数量；缺失、估算或未核验的数据必须如实标记。
- 报告保留来源、采集时间和核验状态。

## 数据导入模板

CSV：data/stores_template.csv

字段：store_id, store_name, address, monthly_sales, source, collected_at, verified, latitude, longitude

latitude/longitude 使用 WGS84 经纬度，必须成对填写。没有坐标的店铺不会进入 10 公里半径搜索。

## 命令行运行（Python 3.10+）

导入授权数据：

```bash
python -m src.mtzx.service import --input data/stores.csv --db data/mtzx.sqlite3
```

半径搜索（默认 10 公里）：

```bash
python -m src.mtzx.service search --lat 25.033 --lon 121.565 --radius-km 10 --limit 10
```

运行自动化测试：

```bash
python -m unittest discover -s tests -v
```

## 当前限制

半径计算和排序已实现；地址转经纬度（地理编码）尚未接入，需要选择获许可的地图服务。当前不自动连接美团，不声称取得实时美团月售数据。
