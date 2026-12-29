/* eslint-disable test/no-import-node-test -- Use Node's built-in runner without adding a test framework. */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
	formatTokenCount,
	normalizeTokenPayload,
	rankTokenModels,
	summarizeTokenUsages,
} from '../app/utils/tokenCharts.ts'

test('normalizeTokenPayload reads WorkBuddy rawUsage records without double counting', () => {
	const payload = [
		{
			providerData: {
				model: 'claude-opus-4-5',
				rawUsage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 800, total_tokens: 1500 },
			},
		},
		{
			providerData: {
				model: 'claude-opus-4-5',
				rawUsage: { input_tokens: 400, output_tokens: 100, total_tokens: 500 },
			},
		},
	]
	const rows = normalizeTokenPayload(payload, 'workbuddy', 'WorkBuddy 用量')
	assert.equal(rows.length, 1)
	assert.equal(rows[0]!.model, 'claude-opus-4-5')
	assert.equal(rows[0]!.total, 2000)
	assert.equal(rows[0]!.input, 1600)
	assert.equal(rows[0]!.output, 400)
	assert.equal(rows[0]!.cacheRead, 800)
})

test('normalizeTokenPayload reads Trae usage objects and ignores pagination total', () => {
	const payload = {
		total: 999,
		data: [
			{ model: 'kimi-k2', usage: { prompt_tokens: 900, completion_tokens: 100, total_tokens: 1000 } },
			{ model: 'deepseek-v3', usage: { prompt_tokens: 500, completion_tokens: 200 } },
		],
	}
	const rows = normalizeTokenPayload(payload, 'trae', 'Trae 用量')
	assert.equal(rows.length, 2)
	assert.equal(rows.find(r => r.model === 'kimi-k2')?.total, 1000)
	assert.equal(rows.find(r => r.model === 'deepseek-v3')?.total, 700)
})

test('summarizeTokenUsages merges same model across sources and rankTokenModels limits to 5', () => {
	const rows = [
		...normalizeTokenPayload([{ model: 'A', total_tokens: 100 }], 'workbuddy', '源 1'),
		...normalizeTokenPayload([{ model: 'A', total_tokens: 50 }], 'workbuddy', '源 2'),
		...normalizeTokenPayload([{ model: 'B', total_tokens: 200 }], 'trae', '源 3'),
		...normalizeTokenPayload([{ model: 'C', total_tokens: 300 }], 'trae', '源 3'),
		...normalizeTokenPayload([{ model: 'D', total_tokens: 400 }], 'custom', '源 4'),
		...normalizeTokenPayload([{ model: 'E', total_tokens: 500 }], 'custom', '源 4'),
		...normalizeTokenPayload([{ model: 'F', total_tokens: 600 }], 'custom', '源 4'),
	]
	const summary = summarizeTokenUsages(rows)
	assert.equal(summary.total, 2150)
	assert.equal(summary.models.find(m => m.model === 'A')?.total, 150)
	assert.equal(summary.models.length, 6)
	assert.deepEqual(rankTokenModels(summary.models, 'most').map(m => m.model), ['F', 'E', 'D', 'C', 'B'])
	assert.deepEqual(rankTokenModels(summary.models, 'least').map(m => m.model), ['A', 'B', 'C', 'D', 'E'])
	assert.equal(formatTokenCount(1_250_000), '1.25M')
})
