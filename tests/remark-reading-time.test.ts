/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMarkdown } from '@nuxtjs/mdc/runtime'
import getReadingTime from 'reading-time'
import remarkReadingTime from 'remark-reading-time'
import remarkBlobReadingTime from '../remark-plugins/remark-blob-reading-time.ts'
import remarkDemo from '../remark-plugins/remark-demo.ts'

const SAMPLE = `# 标题

正文一句话。

::branch-tree
---
title: 分支标题
description: 分支简介
blob:
  label: 根节点
  children:
    - label: 子节点一
      desc: 子节点说明
      tone: blue
---
::

::mind-map
---
title: 导图标题
group: 阶段
detailLabel: 详情
flowDown: 向下
flowUp: 向上
blob:
  nodes:
    - label: 前端
      note: 使用原生 SCSS
---
::
`

function countWords(plugin: unknown, markdown = SAMPLE) {
	const key = plugin === remarkReadingTime ? 'remark-reading-time' : 'remark-blob-reading-time'
	return parseMarkdown(markdown, {
		remark: {
			plugins: {
				'remark-demo': { instance: remarkDemo },
				[key]: { instance: plugin as never },
			},
		},
	}).then(result => result.data.readingTime?.words ?? 0)
}

test('remarkBlobReadingTime counts visible text of branch-tree and mind-map', async () => {
	const baseline = await countWords(remarkReadingTime)
	const enhanced = await countWords(remarkBlobReadingTime)
	// 分支标题(4)+分支简介(4)+根节点(3)+子节点一(4)+子节点说明(5)=20
	// 导图标题(4)+阶段(2)+详情(2)+向下(2)+向上(2)+前端(2)+使用原生SCSS(5)=19
	assert.equal(enhanced - baseline, 39)
})

test('remarkBlobReadingTime counts pipeline-machine visible text only', async () => {
	const markdown = `::pipeline-machine
---
title: 流水线标题
eyebrow: PIPE
footerLeft: 左页脚
footerRight: 右页脚
replayLabel: 重跑
nextLabel: 下一案例
initialCase: 0
blockId: ABC123
cases:
  - num: "01"
    label: 案例一
    badge: OK
    tone: ok
    gaugeMain: 97.4%
    gaugeSub: 6,528 tok
    summary: 摘要文字
    intakeRight: 右侧值
    intakeLeft:
      - k: MODEL
        v: deepseek
    intakeCounter:
      label: DIFF
      text: 1 / 4
      filled: 1
      total: 4
      tone: op
    items:
      - type: phase
        symbol: ↓
        title: 阶段标题
        note: 阶段备注
      - type: station
        num: "02"
        name: 站点名称
        meta: 元信息
        detail: 详细说明
        metric: 240 ms
        strikeMetric: 旧指标
        status: 命中
        state: ok
        weight: 75
      - type: gate
        symbol: ×
        text: 闸门文字
        tag: CACHE END
        tone: err
        revealAfterStation: 0
---
::
`
	const baseline = await countWords(remarkReadingTime, markdown)
	const enhanced = await countWords(remarkBlobReadingTime, markdown)
	const visible = [
		'流水线标题',
		'PIPE',
		'左页脚',
		'右页脚',
		'重跑',
		'下一案例',
		'01',
		'案例一',
		'OK',
		'97.4%',
		'6,528 tok',
		'摘要文字',
		'右侧值',
		'MODEL',
		'deepseek',
		'DIFF',
		'1 / 4',
		'阶段标题',
		'阶段备注',
		'02',
		'站点名称',
		'元信息',
		'详细说明',
		'240 ms',
		'旧指标',
		'命中',
		'闸门文字',
		'CACHE END',
	].join(' ')
	assert.equal(enhanced - baseline, getReadingTime(visible).words)
})

test('remarkBlobReadingTime keeps normal markdown and demo fences in sync', async () => {
	const plain = '# 标题\n\n正文内容。\n'
	assert.equal(await countWords(remarkBlobReadingTime, plain), await countWords(remarkReadingTime, plain))
})
