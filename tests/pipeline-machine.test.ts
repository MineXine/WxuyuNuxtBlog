/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
	buildPipelineRenderList,
	formatPipelineText,
	getPipelineNextLabel,
	normalizePipelineConfig,
} from '../app/utils/pipelineMachine.ts'

const SAMPLE = {
	title: '测试流水线',
	initialCase: 9,
	cases: [
		{
			num: '',
			label: '严格只追加',
			badge: '97.4%',
			gaugeMain: '97.4%',
			intakeCounter: { label: 'DIFF COUNTER', filled: 2, total: 4, tone: 'op' },
			intakeLeft: [{ k: 'MODEL', v: '‹deepseek-flash›' }],
			items: [
				{ type: 'phase', symbol: '↓', title: 'SYNC', note: '同步召回' },
				{ type: 'station', name: 'system prompt', metric: '2,100 tok', weight: 75, state: 'ok', status: '命中' },
				{ type: 'station', name: 'tools 定义', metric: '2,800 tok', weight: 0, state: 'weird', status: '跳过' },
				{ type: 'gate', text: '缓存截断', tag: 'CACHE END', tone: 'err' },
				{ type: 'station', name: '历史', metric: '970 tok', weight: 35, status: '命中' },
			],
		},
		{ label: '第二案例' },
	],
}

test('normalizePipelineConfig parses object / JSON string and applies defaults', () => {
	const fromObject = normalizePipelineConfig(SAMPLE)
	assert.ok(fromObject)
	assert.equal(fromObject.eyebrow, 'PIPELINE')
	assert.equal(fromObject.replayLabel, '↻ 重跑扫描')
	assert.equal(fromObject.nextLabel, '下一案例')
	assert.equal(fromObject.footerLeft, '')
	assert.equal(fromObject.initialCase, 1)

	const fromString = normalizePipelineConfig(JSON.stringify({ title: '标题', cases: [{ label: '唯一' }] }))
	assert.ok(fromString)
	assert.equal(fromString.title, '标题')
	assert.equal(fromString.footerLeft, '')
	assert.equal(fromString.cases[0]?.num, '01')
	assert.equal(fromString.cases[0]?.tone, 'ok')
})

test('normalizePipelineConfig returns null for invalid payloads', () => {
	assert.equal(normalizePipelineConfig(null), null)
	assert.equal(normalizePipelineConfig('not-json'), null)
	assert.equal(normalizePipelineConfig({ cases: [{ label: '缺标题' }] }), null)
	assert.equal(normalizePipelineConfig({ title: '缺案例', cases: [] }), null)
	assert.equal(normalizePipelineConfig({ title: '错误类型', cases: 'nope' }), null)
})

test('normalizePipelineConfig normalizes cases, stations, phases, gates and counter', () => {
	const config = normalizePipelineConfig(SAMPLE)
	assert.ok(config)
	const first = config.cases[0]!
	assert.equal(first.num, '01')
	assert.equal(first.label, '严格只追加')
	assert.equal(first.tone, 'ok')
	assert.deepEqual(first.intakeCounter, { label: 'DIFF COUNTER', text: '', filled: 2, total: 4, tone: 'op' })
	assert.deepEqual(first.intakeLeft, [{ k: 'MODEL', v: '‹deepseek-flash›', tone: undefined }])

	const [phase, station, zeroWeight, gate, lastStation] = first.items
	assert.equal(phase?.type, 'phase')
	assert.equal(station?.type, 'station')
	assert.equal(station?.type === 'station' ? station.weight : undefined, 75)
	assert.equal(zeroWeight?.type === 'station' ? zeroWeight.weight : undefined, undefined)
	assert.equal(zeroWeight?.type === 'station' ? zeroWeight.state : undefined, 'ok')
	assert.equal(gate?.type, 'gate')
	assert.equal(lastStation?.type === 'station' ? lastStation.meta : 'missing', undefined)
	assert.equal(lastStation?.type === 'station' ? lastStation.state : 'missing', 'ok')
})

test('buildPipelineRenderList numbers stations and resolves gate reveal timing', () => {
	const config = normalizePipelineConfig(SAMPLE)!
	const entries = buildPipelineRenderList(config.cases[0]!)
	const stations = entries.filter(entry => entry.kind === 'station')
	assert.deepEqual(stations.map(entry => entry.stationIndex), [0, 1, 2])
	const gate = entries.find(entry => entry.kind === 'gate')
	assert.equal(gate?.revealAt, 1)
})

test('getPipelineNextLabel and formatPipelineText follow original behavior', () => {
	const config = normalizePipelineConfig({
		title: '标题',
		nextLabel: '下一案例',
		cases: [{ label: 'A' }, { label: 'B' }],
	})!
	assert.equal(getPipelineNextLabel(config, 0), '下一案例 (2/2) →')
	assert.equal(getPipelineNextLabel(config, 1), '回到第 1 项 ↺')
	assert.equal(formatPipelineText('‹user_context› / ›'), '<user_context> / >')
})
