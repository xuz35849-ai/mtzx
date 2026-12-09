# MTzx

美团店铺商品销量数据分析与区域排名模型。

## 当前版本：V1.3（高德地址解析 + 10公里排名）

输入地址后使用高德地图 Web 服务地理编码 API 转换为 GCJ-02 坐标，以该坐标为圆心搜索 10 公里内已导入的店铺，按月售降序取前 10 名。

## 安全与数据边界

- 高德 Web 服务 Key 通过环境变量 AMAP_WEB_KEY 提供，禁止提交到代码、CSV 或聊天记录。
- 只导入允许访问和再利用的公开数据，或明确授权的数据导出。
- 不绕过美团登录、验证码、访问控制或反爬机制。
- 不伪造月售数量；报告保留来源、采集时间和核验状态。
- 店铺坐标必须与高德地理编码输出使用相同 GCJ-02 坐标系。

## 数据格式

CSV：data/stores.csv（数据文件需由你自行上传；模板为 data/stores_template.csv）

字段：store_id, store_name, address, monthly_sales, source, collected_at, verified, latitude, longitude

latitude/longitude 必须成对填写，且采用 GCJ-02。没有坐标的店铺不会进入半径排名。

## 地址查询示例

先设置环境变量 AMAP_WEB_KEY，再运行：

```bash
python -m src.mtzx.service search --address "某某路100号" --city "城市名" --radius-km 10 --limit 10
```

## 手机端使用

GitHub Actions 已配置手机端查询流程：在仓库 Actions 页面选择 “MTzx address search” 并运行。运行前在仓库 Settings → Secrets and variables → Actions 添加名为 AMAP_WEB_KEY 的 Secret。店铺数据 CSV 需先上传为 data/stores.csv。报告会作为 workflow artifact 生成。

## 当前限制

高德只负责地址转坐标，不提供美团店铺月售数据。真实店铺及月售仍需来自获许可的数据文件或正式授权数据源；目前未连接美团实时数据。
