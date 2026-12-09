# MTzx

美团店铺商品销量数据分析与区域排名模型。

## 当前版本：V1.3（高德地址解析 + 10公里排名）

输入地址后使用高德地图 Web 服务地理编码 API 转换为 GCJ-02 坐标，以该坐标为圆心搜索 10 公里内已导入的店铺，按月售降序取前 50 名。

## 商户类别过滤规则

筛选规则配置文件：`config/merchant_filter_rules.json`

- 地区：湖北省恩施州建始县；以输入地址为中心，半径 10 公里。
- 平台：美团。
- 仅保留：综合超市、社区超市、生活超市、便利店、连锁便利店、24小时便利店。
- 排除：餐饮、奶茶、咖啡、水果店、蔬菜店、药店、烟酒专卖店、生鲜专卖店（非综合超市）及其他非超市/便利店商户。
- 去重：优先使用平台店铺 ID；缺少平台 ID 时，以规范化店名和地址辅助识别重复店铺。
- 排名：按真实月售从高到低，输出前 50 名。
- 数据必须保留来源、采集时间和核验状态；没有真实月售或来源凭证的记录不得参与销量排名。

**实施状态说明：** 本次提交已将类别筛选政策写入配置文件和 README。现有 CSV 导入及排名代码尚未读取该配置，也尚未增加商户类别字段，因此规则目前是已存档、待代码接入状态，不能宣称已自动过滤。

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
python -m src.mtzx.service search --address "某某路100号" --city "城市名" --radius-km 10 --limit 50
```

## 手机端使用

GitHub Actions 已配置手机端查询流程：在仓库 Actions 页面选择 “MTzx address search” 并运行。运行前在仓库 Settings → Secrets and variables → Actions 添加名为 AMAP_WEB_KEY 的 Secret。店铺数据 CSV 需先上传为 data/stores.csv。报告会作为 workflow artifact 生成。

## 当前限制

高德只负责地址转坐标，不提供美团店铺月售数据。真实店铺及月售仍需来自获许可的数据文件或正式授权数据源；目前未连接美团实时数据。
