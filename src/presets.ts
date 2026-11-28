import type { ModuleSchema } from './main.js'
import type ModuleInstance from './main.js'
import {
	combineRgb,
	type CompanionPresetDefinitions,
	type CompanionPresetGroup,
	type CompanionPresetLocalVariable,
	type CompanionPresetSection,
} from '@companion-module/base'
import { NEUTRAL_BG, WHITE } from './colors.js'
import { strings } from './locale.js'
import { busVariableKey, CART_SLOTS } from './variables.js'
import { CuePresets } from './presets-cues.js'
import { CUE_LOCAL_SOURCES, expr, gaugePreset, localVar, moduleGaugeSources, moduleVar } from './presets-gauge.js'

/** Cart slots offered as ready-made presets: the original cart page of 16. */
const CART_PRESETS = CART_SLOTS

/**
 * Local variables that point a pad at one cart of a page through the cart
 * value feedbacks. The cart's position is the `cart` local variable, which a
 * template group fills in, so a page of 64 carts is one preset and a list of
 * numbers rather than 64 presets.
 */
function cartPadLocals(pageId: string): CompanionPresetLocalVariable<ModuleSchema['feedbacks']>[] {
	const options = { page: pageId, slot: expr(localVar('cart')) }
	return [
		{
			variableName: 'cart',
			variableType: 'simple',
			headline: 'Cart position on the page, 1-based',
			startupValue: 1,
		},
		{ variableName: 'progress', variableType: 'feedback', feedbackId: 'cart_progress', options },
		{ variableName: 'fill', variableType: 'feedback', feedbackId: 'cart_color_rgb', options },
		{ variableName: 'text', variableType: 'feedback', feedbackId: 'cart_text_rgb', options },
		{ variableName: 'name', variableType: 'feedback', feedbackId: 'cart_name', options },
	]
}

export function UpdatePresets(self: ModuleInstance): void {
	// Button text is written in the language LivePlay is currently displaying,
	// so the rack reads like the screen next to it. The server pushes locale
	// changes as a doc_patch and main.ts re-publishes these presets on receipt.
	const t = strings(self.state.locale)

	const presets: CompanionPresetDefinitions<ModuleSchema> = {}

	// Every button that fires or shows a cue is drawn the same way: a
	// progress gauge in that cue's own color, dimmed while it waits and
	// filling as it plays, with the label over it.

	// GO carries the Up Next item's own color, so the operator can see what
	// they're about to fire without reading the name — the same color-first
	// read the playlist gives on screen.
	presets['go'] = gaugePreset({
		name: `GO (${t.upNext} name + color + progress)`,
		keywords: ['go', 'next', 'progress', 'gauge'],
		label: `${t.go}\\n${moduleVar('next_name')}`,
		sources: moduleGaugeSources('next'),
		steps: [{ down: [{ actionId: 'go', options: {} }], up: [] }],
	})

	presets['next_display'] = gaugePreset({
		name: `${t.upNext} display`,
		keywords: ['next', 'display', 'progress', 'gauge'],
		label: `${t.upNext}\\n${moduleVar('next_name')}`,
		sources: moduleGaugeSources('next'),
		steps: [],
	})

	// The now-playing button shows the last-triggered cue in its own color,
	// counting down, and flashes yellow/orange/red at 30/10/5 s exactly as the
	// on-screen cue card does — the flash is blended into the gauge color.
	const nowPlaying = {
		label: `${moduleVar('current_item')}\\n-${moduleVar('remaining')}`,
		sources: {
			progress: moduleVar('current_progress'),
			fill: moduleVar('current_flash_rgb'),
			text: moduleVar('current_flash_text_rgb'),
		},
		keywords: ['now playing', 'current', 'progress', 'gauge'],
	}
	presets['now_playing'] = gaugePreset({
		...nowPlaying,
		name: 'Now playing (color + countdown + progress + end flash)',
		steps: [],
	})
	presets['now_playing_pause'] = gaugePreset({
		...nowPlaying,
		name: `Now playing / ${t.pause}`,
		steps: [{ down: [{ actionId: 'pause_toggle', options: {} }], up: [] }],
	})

	presets['stop_all'] = {
		type: 'simple',
		name: t.stopAll,
		style: {
			text: t.stopAll.toUpperCase(),
			size: 'auto',
			color: WHITE,
			bgcolor: combineRgb(102, 0, 0),
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'stop_all', options: { fade: '' } }], up: [] }],
		feedbacks: [],
	}

	presets['stop_current'] = {
		type: 'simple',
		name: `${t.stopCurrent} (LivePlay 2.6+)`,
		style: {
			text: t.stopCurrent.toUpperCase(),
			size: 'auto',
			color: WHITE,
			bgcolor: combineRgb(102, 0, 0),
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'stop_current', options: { fade: '' } }], up: [] }],
		feedbacks: [],
	}

	presets['panic'] = {
		type: 'simple',
		name: `${t.panic} (instant stop all)`,
		style: {
			text: t.panic,
			size: 'auto',
			color: WHITE,
			bgcolor: combineRgb(204, 0, 0),
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'panic', options: {} }], up: [] }],
		feedbacks: [],
	}

	presets['pause_toggle'] = {
		type: 'simple',
		name: `${t.pause} / ${t.resume}`,
		style: {
			text: `${t.pause}\\n${t.resume}`,
			size: 'auto',
			color: WHITE,
			bgcolor: combineRgb(153, 92, 0),
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'pause_toggle', options: {} }], up: [] }],
		feedbacks: [],
	}

	// ---- Selection ---------------------------------------------------------
	// The arrow glyph leads so the button reads at a glance on a 72 px key; the
	// translated label sits underneath for anyone who needs it.
	presets['select_prev'] = {
		type: 'simple',
		name: t.selectUp,
		style: {
			text: `▲\\n${t.selectUp}`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'select_step', options: { delta: -1 } }], up: [] }],
		feedbacks: [],
	}

	presets['select_next'] = {
		type: 'simple',
		name: t.selectDown,
		style: {
			text: `▼\\n${t.selectDown}`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'select_step', options: { delta: 1 } }], up: [] }],
		feedbacks: [],
	}

	// Arming shows a preview of what will be armed — name and color — so the
	// press is confirmable before it happens.
	presets['arm_selected'] = gaugePreset({
		name: `${t.setAsNext} (selected item preview)`,
		keywords: ['arm', 'next', 'selected', 'progress', 'gauge'],
		label: `${t.setAsNext}\\n${moduleVar('selected_name')}`,
		sources: moduleGaugeSources('selected'),
		steps: [{ down: [{ actionId: 'arm_selected', options: {} }], up: [] }],
	})

	presets['selected_display'] = gaugePreset({
		name: 'Selected item display',
		keywords: ['selected', 'display', 'progress', 'gauge'],
		label: moduleVar('selected_name'),
		sources: moduleGaugeSources('selected'),
		steps: [],
	})

	presets['play_selected'] = gaugePreset({
		name: t.playSelected,
		keywords: ['play', 'selected', 'progress', 'gauge'],
		label: `${t.playSelected}\\n${moduleVar('selected_name')}`,
		sources: moduleGaugeSources('selected'),
		steps: [{ down: [{ actionId: 'play_selected', options: {} }], up: [] }],
	})

	presets['preview_selected'] = {
		type: 'simple',
		name: `${t.preview} (selected item)`,
		style: {
			text: `${t.preview}\\n$(liveplay:selected_name)`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'preview_selected', options: {} }], up: [] }],
		feedbacks: [
			{
				feedbackId: 'preview_active',
				options: {},
				style: { bgcolor: combineRgb(153, 51, 204), color: WHITE },
			},
		],
	}

	presets['show_mode'] = {
		type: 'simple',
		name: `${t.showMode} toggle`,
		style: {
			text: `${t.showMode}\\n$(liveplay:show_mode)`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'show_mode', options: { mode: 'toggle' } }], up: [] }],
		feedbacks: [
			{
				feedbackId: 'show_mode',
				options: {},
				style: { bgcolor: combineRgb(153, 51, 204), color: WHITE },
			},
		],
	}

	// ---- Cart --------------------------------------------------------------
	// Each pad shows the cue loaded into the slot, in its own color, as a
	// progress bar: dimmed while it waits, filling left to right in full color
	// as it plays. Empty slots fall back to the slot number so an unbuilt cart
	// wall still reads as a cart wall.
	const cartPresetIds: string[] = []
	for (let slot = 1; slot <= CART_PRESETS; slot++) {
		const id = `cart_${slot}`
		cartPresetIds.push(id)
		presets[id] = gaugePreset({
			name: `${t.slot} ${slot}`,
			keywords: ['cart', 'progress', 'gauge'],
			label: moduleVar(`cart_${slot}_name`),
			sources: moduleGaugeSources(`cart_${slot}`),
			steps: [{ down: [{ actionId: 'cart_play', options: { slot } }], up: [] }],
		})
	}

	// LivePlay 2.6 cart pages: a play group and a stop group per page, each a
	// template over one pad, addressed by page id so the pads follow the page
	// wherever the operator moves it. Re-published when pages change.
	const cartPageGroups: CompanionPresetGroup<ModuleSchema>[] = []
	if (self.state.v26) {
		const usedKeys = new Set<string>()
		for (const page of self.state.cartPages.values()) {
			let key = busVariableKey(page.id)
			while (usedKeys.has(key)) key += '_'
			usedKeys.add(key)
			const pageName = self.state.cartPageName(page)
			const cart = expr(localVar('cart'))
			const pads = Array.from({ length: page.size }, (_, i) => ({ name: `${t.slot} ${i + 1}`, value: i + 1 }))

			presets[`cart_page_${key}_play`] = gaugePreset({
				name: `${pageName}: ${t.slot}`,
				keywords: ['cart', 'page', 'progress', 'gauge'],
				label: localVar('name'),
				sources: CUE_LOCAL_SOURCES,
				localVariables: cartPadLocals(page.id),
				steps: [{ down: [{ actionId: 'cart_play', options: { page: page.id, slot: cart } }], up: [] }],
			})
			presets[`cart_page_${key}_stop`] = gaugePreset({
				name: `${pageName}: stop ${t.slot}`,
				keywords: ['cart', 'page', 'stop', 'progress', 'gauge'],
				label: `STOP\\n${localVar('name')}`,
				sources: CUE_LOCAL_SOURCES,
				localVariables: cartPadLocals(page.id),
				steps: [{ down: [{ actionId: 'cart_stop', options: { page: page.id, slot: cart } }], up: [] }],
			})
			cartPageGroups.push(
				{
					id: `cart_page_${key}`,
					name: `Cart page: ${pageName}`,
					description: `Fire the ${page.size} carts of this page, each showing its cue’s name and color with a progress bar while it plays`,
					type: 'template',
					presetId: `cart_page_${key}_play`,
					templateVariableName: 'cart',
					templateValues: pads,
				},
				{
					id: `cart_page_${key}_stop`,
					name: `Cart page: ${pageName} (stop)`,
					description:
						'Stop what each cart of this page is playing; a cart bound to a playlist tab stops its whole run',
					type: 'template',
					presetId: `cart_page_${key}_stop`,
					templateVariableName: 'cart',
					templateValues: pads,
				},
			)
		}
	}

	// ---- Mixer -------------------------------------------------------------
	// A mute and a PFL key for every bus in the open show, re-published when
	// buses are added, removed or renamed.
	const busPresetIds: string[] = []
	for (const bus of self.state.buses.values()) {
		const key = busVariableKey(bus.id)
		busPresetIds.push(`bus_mute_${key}`)
		presets[`bus_mute_${key}`] = {
			type: 'simple',
			name: `${bus.name} mute`,
			keywords: ['bus', 'mixer', 'mute'],
			style: {
				text: `${bus.name}\\n$(liveplay:bus_${key}_gain) dB`,
				size: 'auto',
				color: WHITE,
				bgcolor: NEUTRAL_BG,
				show_topbar: false,
			},
			steps: [{ down: [{ actionId: 'bus_mute', options: { bus: bus.id, mode: 'toggle' } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'bus_muted',
					options: { bus: bus.id },
					style: { bgcolor: combineRgb(204, 0, 0), color: WHITE },
				},
			],
		}
		if (bus.preview) continue // Preview cannot be PFL'd
		busPresetIds.push(`bus_pfl_${key}`)
		presets[`bus_pfl_${key}`] = {
			type: 'simple',
			name: `${bus.name} PFL`,
			keywords: ['bus', 'mixer', 'pfl', 'listen'],
			style: {
				text: `PFL\\n${bus.name}`,
				size: 'auto',
				color: WHITE,
				bgcolor: NEUTRAL_BG,
				show_topbar: false,
			},
			steps: [{ down: [{ actionId: 'bus_pfl', options: { bus: bus.id, mode: 'toggle' } }], up: [] }],
			feedbacks: [
				{
					feedbackId: 'bus_pfl',
					options: { bus: bus.id },
					style: { bgcolor: combineRgb(255, 193, 7), color: combineRgb(0, 0, 0) },
				},
			],
		}
	}

	presets['pfl_clear'] = {
		type: 'simple',
		name: 'Clear all PFL',
		style: {
			text: 'PFL\\nCLEAR',
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'bus_pfl_clear', options: {} }], up: [] }],
		feedbacks: [],
	}

	presets['preview_mono'] = {
		type: 'simple',
		name: 'Preview mono audition',
		style: {
			text: `${t.preview}\\nMONO`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'preview_mono', options: { mode: 'toggle' } }], up: [] }],
		feedbacks: [
			{
				feedbackId: 'preview_mono',
				options: {},
				style: { bgcolor: combineRgb(255, 193, 7), color: combineRgb(0, 0, 0) },
			},
		],
	}

	presets['master_gain_up'] = {
		type: 'simple',
		name: 'Master gain +1 dB',
		style: {
			text: `${t.master}\\n+1 dB`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'master_gain_step', options: { delta: 1 } }], up: [] }],
		feedbacks: [],
	}

	presets['master_gain_down'] = {
		type: 'simple',
		name: 'Master gain -1 dB',
		style: {
			text: `${t.master}\\n-1 dB`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'master_gain_step', options: { delta: -1 } }], up: [] }],
		feedbacks: [],
	}

	presets['master_gain_display'] = {
		type: 'simple',
		name: 'Master gain display',
		style: {
			text: `${t.master}\\n$(liveplay:master_gain) dB`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [],
		feedbacks: [],
	}

	presets['limiter'] = {
		type: 'simple',
		name: 'Limiter toggle',
		style: {
			text: `${t.limiter}\\n$(liveplay:limiter)`,
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [{ down: [{ actionId: 'limiter', options: { mode: 'toggle' } }], up: [] }],
		feedbacks: [
			{
				feedbackId: 'limiter_enabled',
				options: {},
				style: { bgcolor: combineRgb(0, 102, 153), color: WHITE },
			},
			{
				feedbackId: 'limiter_engaged',
				options: {},
				style: { bgcolor: combineRgb(204, 0, 0), color: WHITE },
			},
		],
	}

	presets['loudness'] = {
		type: 'simple',
		name: 'Loudness (LUFS short-term)',
		style: {
			text: 'LUFS-S\\n$(liveplay:lufs_s)',
			size: 'auto',
			color: WHITE,
			bgcolor: NEUTRAL_BG,
			show_topbar: false,
		},
		steps: [],
		feedbacks: [
			{
				feedbackId: 'limiter_engaged',
				options: {},
				style: { bgcolor: combineRgb(204, 0, 0), color: WHITE },
			},
		],
	}

	presets['connection'] = {
		type: 'simple',
		name: 'Connection status',
		style: {
			text: 'LivePlay\\n$(liveplay:project_name)',
			size: 'auto',
			color: WHITE,
			bgcolor: combineRgb(102, 0, 0),
			show_topbar: false,
		},
		steps: [],
		feedbacks: [
			{
				feedbackId: 'connected',
				options: {},
				style: { bgcolor: combineRgb(0, 102, 0), color: WHITE },
			},
		],
	}

	const cues = CuePresets(self)
	Object.assign(presets, cues.presets)

	const structure: CompanionPresetSection[] = [
		{
			id: 'transport',
			name: 'Transport',
			definitions: [
				{
					id: 'transport_main',
					name: 'Transport',
					description:
						'GO, pause/resume, stop and the now-playing display. A second Stop All while one is still fading, from any LivePlay client, is a panic.',
					type: 'simple',
					presets: ['go', 'now_playing', 'now_playing_pause', 'pause_toggle', 'stop_all', 'stop_current', 'panic'],
				},
				{
					id: 'transport_next',
					name: 'Up Next',
					description: 'What GO will fire, in the item’s own color',
					type: 'simple',
					presets: ['next_display'],
				},
			],
		},
		cues.section,
		{
			id: 'selection',
			name: 'Selection & Show Mode',
			definitions: [
				{
					id: 'selection_main',
					name: 'Selection',
					description: 'Step the LivePlay playlist selection, then arm, play or pre-listen it',
					type: 'simple',
					presets: [
						'select_prev',
						'select_next',
						'selected_display',
						'arm_selected',
						'play_selected',
						'preview_selected',
					],
				},
				{
					id: 'show_mode_main',
					name: 'Show Mode',
					description: 'Switch every LivePlay client between the edit and playback views',
					type: 'simple',
					presets: ['show_mode'],
				},
			],
		},
		{
			id: 'cart',
			name: 'Cart',
			definitions: [
				{
					id: 'cart_slots',
					name: 'Cart slots',
					description: `Trigger cart slots 1-${CART_PRESETS}, showing each slot’s loaded cue name and color, with a progress bar while it plays`,
					type: 'simple',
					presets: cartPresetIds,
				},
				...cartPageGroups,
			],
		},
		{
			id: 'mixer',
			name: 'Mixer',
			definitions: [
				// Buses only exist once a show is open, so the group appears then.
				...(busPresetIds.length > 0
					? [
							{
								id: 'mixer_buses',
								name: 'Buses',
								description: 'Mute and pre-fade listen for each bus in the open show',
								type: 'simple' as const,
								presets: busPresetIds,
							},
						]
					: []),
				{
					id: 'mixer_preview',
					name: 'Preview',
					description: 'Clear every PFL, and sum the Preview bus to mono',
					type: 'simple',
					presets: ['pfl_clear', 'preview_mono'],
				},
			],
		},
		{
			id: 'master',
			name: 'Master section',
			definitions: [
				{
					id: 'master_main',
					name: 'Master gain & limiter',
					description: 'Master gain control, limiter toggle and loudness readout',
					type: 'simple',
					presets: ['master_gain_down', 'master_gain_display', 'master_gain_up', 'limiter', 'loudness'],
				},
			],
		},
		{
			id: 'status',
			name: 'Status',
			definitions: [
				{
					id: 'status_main',
					name: 'Status',
					description: 'Connection and project status',
					type: 'simple',
					presets: ['connection'],
				},
			],
		},
	]

	self.setPresetDefinitions(structure, presets)
}
