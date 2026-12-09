# MTzx

美团店铺商品销量数据分析与区域排名模型。

## 目标

输入一个地址或区域，基于公开可访问页面及用户明确授权的数据，整理店铺月售数据，按销量筛选区域前 10 名，并生成可核验报告。

## 数据边界

- 仅采集无需绕过登录、验证码、访问控制或技术限制的公开数据。
- 授权数据必须由数据所有者合法提供，并遵守平台条款及适用法律。
- 不保存账号密码、Cookie、访问令牌等登录凭据。
- 对缺失、估算、无法核验的数据明确标记，不伪造销量。
- 记录数据来源、采集时间、统计周期和核验状态。

## 当前版本

项目初始化阶段。先实现 CSV 导入、字段校验、去重、销量排序、前 10 名报告和自动化测试；接入网页采集前，先确认可用的数据来源及其许可。

## 目录规划

```
mtzx/
├── README.md
├── requirements.txt
├── .gitignore
├── data/sample_stores.csv
├── src/mtzx/__init__.py
├── src/mtzx/pipeline.py
├── src/mtzx/report.py
├── tests/test_pipeline.py
└── docs/data_dictionary.md
```

## 数据字段

| 字段 | 含义 |
|---|---|
| store_id | 店铺唯一标识 |
| store_name | 店铺名称 |
| address | 店铺地址 |
| monthly_sales | 月售数量（整数） |
| source | 数据来源 |
| collected_at | 采集时间 |
| verified | 是否已核验 |

## 本地运行

需要 Python 3.10 或更高版本。

```bash
python -m pip install -r requirements.txt
python -m src.mtzx.pipeline --input data/sample_stores.csv --output reports
```

## 验收标准

1. 无效销量、缺失必填字段会被拒绝或单独记录。
2. 重复店铺按稳定标识去重。
3. 按月售数量降序排列，最多输出 10 家。
4. 报告保留来源和核验状态。
5. 自动化测试覆盖空数据、重复数据、无效数据和并列销量。
