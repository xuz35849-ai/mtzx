# MTzx 数据字典

| 字段 | 类型 | 必填 | 说明 |
|---|---|---:|---|
| store_id | string | 是 | 稳定店铺标识，用于去重 |
| store_name | string | 是 | 店铺名称 |
| address | string | 是 | 店铺地址/所属区域 |
| monthly_sales | integer | 是 | 统计口径明确的月售数量，非负整数 |
| source | string | 是 | 数据来源或授权数据集标识 |
| collected_at | string | 是 | 数据采集时间，建议 ISO 8601 |
| verified | boolean | 是 | 是否已由人工或可信来源核验 |

不得把估算值标记为已核验；不同统计周期的数据不可直接混排。
