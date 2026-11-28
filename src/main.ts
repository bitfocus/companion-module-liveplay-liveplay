import { InstanceBase, InstanceStatus, type SomeCompanionConfigField } from '@companion-module/base'
import WebSocket from 'ws'
import { GetConfigFields, type ModuleConfig, type ModuleSecrets } from './config.js'
import { UpdateVariableDefinitions, CollectVariableValues, type VariablesSchema } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { UpdateActions, type ActionsSchema } from './actions.js'
import { CART_GAUGE_FEEDBACKS, CUE_GAUGE_FEEDBACKS, UpdateFeedbacks, type FeedbacksSchema } from './feedbacks.js'
import { UpdatePresets } from './presets.js'
import { LivePlayState } from './state.js'
import {
	collectProjectItems,
	MIN_SERVER_VERSION,
	Transport,
	versionAtLeast,
	type AuthStatus,
	type CartPageDef,
	type PlaylistTabDef,
	type ProjectDoc,
	type StateSummary,
	type SummaryBus,
	type WsCueStateMsg,
	type WsDocPatchMsg,
	type WsMessage,
	type WsMetersMsg,
	type WsPlaybackSnapshotMsg,
} from './liveplay.js'
import { warnLevel, warnPeriodMs, type WarnLevel } from './colors.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: ModuleSecrets
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: VariablesSchema
}

export { UpgradeScripts }

const RECONNECT_MIN_MS = 1000
const RECONNECT_MAX_MS = 5000
/**
 * Retry interval when the server is reachable but refuses us — a missing or
 * revoked token, or a LivePlay too old for this module. Nothing changes
 * until someone fixes the config or the server, so don't hammer it.
 */
const REFUSED_RETRY_MS = 30000
/**
 * Companion-facing update rate for meter-driven variables (elapsed/remaining/
 * LUFS/progress) and for the end-of-cue flash. 250 ms is fast enough to render
 * the 0.5 s red blink as a clean on/off rather than a stutter.
 */
const TICK_MS = 250
/**
 * Meter delivery rate requested from the server. The server measures at its
 * own rate (30 Hz by default) and thins per connection; nothing here is shown
 * faster than TICK_MS, so a few frames per tick is plenty.
 */
const METER_HZ = 10
/** Debounce for summary re-fetches triggered by doc_patch bursts. */
const SUMMARY_DEBOUNCE_MS = 250
/** WebSocket close code LivePlay uses when a credential expires or is revoked mid-session. */
const WS_CLOSE_POLICY = 1008
/** Every feedback that reads bus state. */
const BUS_FEEDBACKS = ['bus_muted', 'bus_pfl'] as const

/** Retry interval after the project document could not be fetched (timeout, network or server error). */
const CATALOG_RETRY_MS = 5000

/** Result of a quiet GET: the HTTP status (0 when unreachable) and parsed body. */
interface ProbeResult {
	status: number
	body: unknown
}

/**
 * Tidy config as it arrives: a pasted host often carries a stray space, which
 * makes every URL invalid. The saved config is passed through as stored, so a
 * missing host is tolerated here and reported by startConnection() as unset.
 */
function normalizeConfig(config: ModuleConfig): ModuleConfig {
	return { ...config, host: String(config.host ?? '').trim() }
}

export default class ModuleInstance extends InstanceBase<ModuleSchema> {
	config!: ModuleConfig // Setup in init()
	secrets: ModuleSecrets = { apiToken: '' }
	state = new LivePlayState()
	connected = false

	private ws: WebSocket | null = null
	/** Incremented on every (re)connect; async callbacks from stale connections bail out. */
	private connectSeq = 0
	private reconnectDelay = RECONNECT_MIN_MS
	private reconnectTimer: NodeJS.Timeout | null = null
	private tickTimer: NodeJS.Timeout | null = null
	private summaryTimer: NodeJS.Timeout | null = null
	private catalogRetryTimer: NodeJS.Timeout | null = null
	/**
	 * Set when the project document may have changed (project_changed and the
	 * item_* patches). The summary refresh re-reads the document only then, so
	 * a cue starting, Up Next or a cart binding changing fetches just the summary.
	 */
	private catalogDirty = false
	private lastVarValues: Partial<VariablesSchema> = {}
	private lastLimiterEngaged = false
	/** Whether anything was on air at the last tick; one more progress repaint follows it going quiet. */
	private lastTickOnAir = false
	/** Locale the presets were last published in; a change re-publishes them. */
	private lastPresetLocale = ''
	/** HTTP status of a refused WebSocket upgrade, picked up by the close handler. */
	private wsRefusedStatus = 0

	constructor(internal: unknown) {
		super(internal)
	}

	async init(config: ModuleConfig, _isFirstInit: boolean, secrets: ModuleSecrets | undefined): Promise<void> {
		this.config = normalizeConfig(config)
		this.secrets = { apiToken: secrets?.apiToken ?? '' }

		this.updateActions()
		this.updateFeedbacks()
		this.updatePresets()
		this.updateVariableDefinitions()

		this.tickTimer = setInterval(() => this.tick(), TICK_MS)
		this.startConnection()
	}

	async destroy(): Promise<void> {
		this.connectSeq++
		if (this.tickTimer) clearInterval(this.tickTimer)
		this.tickTimer = null
		this.teardownConnection()
	}

	async configUpdated(config: ModuleConfig, secrets: ModuleSecrets | undefined): Promise<void> {
		this.config = normalizeConfig(config)
		this.secrets = { apiToken: secrets?.apiToken ?? '' }
		// The per-cue name variables can be switched on or off here
		this.lastVarValues = {}
		this.updateVariableDefinitions()
		this.startConnection()
	}

	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	updateActions(): void {
		UpdateActions(this)
	}

	updateFeedbacks(): void {
		UpdateFeedbacks(this)
	}

	updatePresets(): void {
		this.lastPresetLocale = this.state.locale
		UpdatePresets(this)
	}

	updateVariableDefinitions(): void {
		UpdateVariableDefinitions(this)
	}

	// ---------------------------------------------------------------- REST

	private get baseUrl(): string {
		return `http://${this.config.host}:${this.config.port}`
	}

	private get token(): string {
		return this.secrets.apiToken.trim()
	}

	/** Bearer header when a token is configured. Harmless on a server with login disabled. */
	private authHeaders(): Record<string, string> {
		return this.token ? { Authorization: `Bearer ${this.token}` } : {}
	}

	/**
	 * Perform a REST request against the LivePlay server. Returns the parsed
	 * JSON body, or null on any failure (which is logged, not thrown).
	 * `notFoundIsInfo` is for routes whose 404 is an answer rather than a fault
	 * ("nothing is playing", "cart slot is empty"): it is logged at info.
	 */
	async apiRequest(
		method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
		path: string,
		body?: unknown,
		signal?: AbortSignal,
		opts?: { notFoundIsInfo?: boolean },
	): Promise<unknown | null> {
		const timeout = AbortSignal.timeout(5000)
		try {
			const res = await fetch(`${this.baseUrl}${path}`, {
				method,
				headers: {
					...this.authHeaders(),
					...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
				},
				body: body !== undefined ? JSON.stringify(body) : undefined,
				signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
			})
			const json: unknown = await res.json().catch(() => null)
			if (!res.ok) {
				const message = json && typeof json === 'object' && 'error' in json ? String(json.error) : res.statusText
				if (res.status === 401) {
					this.log('error', `${method} ${path} refused: the API token is missing or no longer valid`)
				} else if (res.status === 403) {
					this.log('warn', `${method} ${path} is not permitted for an API token: ${message}`)
				} else if (res.status === 404 && opts?.notFoundIsInfo) {
					this.log('info', `${method} ${path}: ${message}`)
				} else {
					this.log('warn', `${method} ${path} failed (${res.status}): ${message}`)
				}
				return null
			}
			return json
		} catch (e) {
			// Aborted from Companion (the button's actions were cancelled): stop
			// and throw, which Companion ignores, rather than logging a failure.
			if (signal?.aborted) throw e
			this.log('error', `${method} ${path} failed: ${e instanceof Error ? e.message : String(e)}`)
			return null
		}
	}

	/** POST a command. Pass the action's `context.signal` so aborting the button cancels the request. */
	async apiPost(
		path: string,
		body?: unknown,
		signal?: AbortSignal,
		opts?: { notFoundIsInfo?: boolean },
	): Promise<unknown | null> {
		return this.apiRequest('POST', path, body ?? {}, signal, opts)
	}

	/** Send a JSON command over the WebSocket. Returns false (and logs) when not connected. */
	wsSend(message: Record<string, unknown>): boolean {
		if (this.ws && this.ws.readyState === WebSocket.OPEN) {
			this.ws.send(JSON.stringify(message))
			return true
		}
		this.log('warn', `Cannot send ${String(message.type)}: not connected to LivePlay`)
		return false
	}

	// ------------------------------------------------- connection lifecycle

	private startConnection(): void {
		this.teardownConnection()
		this.reconnectDelay = RECONNECT_MIN_MS

		if (!this.config.host) {
			this.updateStatus(InstanceStatus.BadConfig, 'Server host is not set')
			return
		}

		this.updateStatus(InstanceStatus.Connecting)
		const seq = this.connectSeq
		void this.connect(seq)
	}

	private teardownConnection(): void {
		this.connectSeq++
		if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
		this.reconnectTimer = null
		if (this.summaryTimer) clearTimeout(this.summaryTimer)
		this.summaryTimer = null
		if (this.catalogRetryTimer) clearTimeout(this.catalogRetryTimer)
		this.catalogRetryTimer = null
		// connect() always re-reads the document
		this.catalogDirty = false
		if (this.ws) {
			this.ws.removeAllListeners()
			// A socket still handshaking has nothing to close gracefully, and
			// close() on it throws asynchronously; drop it outright instead.
			this.ws.on('error', () => undefined)
			this.ws.terminate()
			this.ws = null
		}
		this.setConnected(false)
	}

	/** Retry later. `delayMs` overrides the backoff for failures that won't fix themselves quickly. */
	private scheduleReconnect(seq: number, delayMs?: number): void {
		if (seq !== this.connectSeq) return
		this.setConnected(false)
		if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
		this.reconnectTimer = setTimeout(() => {
			if (seq !== this.connectSeq) return
			void this.connect(seq)
		}, delayMs ?? this.reconnectDelay)
		if (delayMs === undefined) this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_MS)
	}

	/** The server is up but refuses this client; report it and retry slowly. */
	private refuse(seq: number, message: string): void {
		this.updateStatus(InstanceStatus.BadConfig, message)
		this.scheduleReconnect(seq, REFUSED_RETRY_MS)
	}

	private get tokenRefusedMessage(): string {
		return this.token
			? 'LivePlay rejected the API token (revoked, or from a different server)'
			: 'LivePlay requires a login: set an API token in the connection config'
	}

	private async connect(seq: number): Promise<void> {
		if (seq !== this.connectSeq) return

		// 1. Health probe (public)
		const health = await this.probe('/api/health')
		if (seq !== this.connectSeq) return
		if (!(health.body as { ok?: boolean } | null)?.ok) {
			this.updateStatus(InstanceStatus.ConnectionFailure, `No LivePlay server at ${this.baseUrl}`)
			this.scheduleReconnect(seq)
			return
		}

		// 2. Authentication posture (public). With login on, nothing else
		// answers without a credential, so say so plainly rather than as a 401.
		const auth = (await this.probe('/api/auth/status')).body as AuthStatus | null
		if (seq !== this.connectSeq) return
		if (auth?.authRequired && !this.token) {
			this.refuse(seq, this.tokenRefusedMessage)
			return
		}

		// 3. Seed state from the summary; this also carries the server version
		const summaryRes = await this.probe('/api/state/summary')
		if (seq !== this.connectSeq) return
		if (summaryRes.status === 401) {
			this.refuse(seq, this.tokenRefusedMessage)
			return
		}
		const summary = summaryRes.body as StateSummary | null
		if (!summary) {
			this.updateStatus(InstanceStatus.ConnectionFailure, 'Failed to fetch state summary')
			this.scheduleReconnect(seq)
			return
		}
		const version = summary.server?.version ?? ''
		if (!versionAtLeast(version, MIN_SERVER_VERSION)) {
			this.refuse(
				seq,
				`LivePlay ${MIN_SERVER_VERSION} or later is required (server reports ${version || 'an unknown version'})`,
			)
			return
		}
		this.applySummary(summary)
		await this.refreshCatalog()
		if (seq !== this.connectSeq) return

		// 4. Open the push stream (the server sends a playback_snapshot on open).
		// The handshake does not read the Bearer header: the token goes in the query.
		const url = new URL('/ws', `ws://${this.config.host}:${this.config.port}`)
		if (this.token) url.searchParams.set('access_token', this.token)
		const ws = new WebSocket(url)
		this.ws = ws
		this.wsRefusedStatus = 0

		ws.on('open', () => {
			if (seq !== this.connectSeq) return
			this.reconnectDelay = RECONNECT_MIN_MS
			this.updateStatus(InstanceStatus.Ok)
			this.setConnected(true)
			this.wsSend({ type: 'set_meter_hz', hz: METER_HZ })
			this.refreshAll()
		})
		ws.on('message', (data) => {
			if (seq !== this.connectSeq) return
			this.handleWsData(data)
		})
		ws.on('error', (err) => {
			if (seq !== this.connectSeq) return
			// `ws` reports a refused upgrade as "Unexpected server response: 401"
			const refused = /Unexpected server response: (\d+)/.exec(err.message)
			if (refused) this.wsRefusedStatus = Number(refused[1])
			this.log('debug', `WebSocket error: ${err.message}`)
		})
		ws.on('close', (code) => {
			if (seq !== this.connectSeq) return
			this.ws = null
			this.state.clearPlayback()
			this.refreshAll()
			if (this.wsRefusedStatus === 401 || code === WS_CLOSE_POLICY) {
				// 1008: the credential was revoked or expired while connected
				this.refuse(seq, this.tokenRefusedMessage)
			} else if (this.wsRefusedStatus === 403) {
				this.refuse(seq, 'LivePlay refused the WebSocket origin (check the server’s corsOrigin setting)')
			} else {
				this.updateStatus(InstanceStatus.Disconnected, 'Connection to LivePlay lost')
				this.scheduleReconnect(seq)
			}
		})
	}

	/** GET that never throws. Quieter than apiRequest (used while probing). */
	private async probe(path: string): Promise<ProbeResult> {
		try {
			const res = await fetch(`${this.baseUrl}${path}`, {
				headers: this.authHeaders(),
				signal: AbortSignal.timeout(3000),
			})
			if (!res.ok) return { status: res.status, body: null }
			return { status: res.status, body: await res.json() }
		} catch {
			return { status: 0, body: null }
		}
	}

	private setConnected(connected: boolean): void {
		if (this.connected === connected) return
		this.connected = connected
		this.checkFeedbacks('connected')
	}

	// ------------------------------------------------------ WS push stream

	private handleWsData(data: WebSocket.RawData): void {
		let msg: WsMessage
		try {
			// eslint-disable-next-line @typescript-eslint/no-base-to-string
			msg = JSON.parse(data.toString()) as WsMessage
		} catch {
			return
		}

		switch (msg.type) {
			case 'meters':
				this.handleMeters(msg as WsMetersMsg)
				break
			case 'cue_state':
				this.handleCueState(msg as WsCueStateMsg)
				break
			case 'playback_snapshot':
				this.handleSnapshot(msg as WsPlaybackSnapshotMsg)
				break
			case 'doc_patch':
				this.handleDocPatch(msg as WsDocPatchMsg)
				break
			case 'error': {
				const message = (msg as { message?: unknown }).message
				this.log('warn', `LivePlay: ${typeof message === 'string' ? message : 'command error'}`)
				break
			}
			default:
				// Unknown message types must be ignored silently
				break
		}
	}

	/**
	 * Meter stream (thinned to METER_HZ). Only updates the cached state here —
	 * nothing is pushed into Companion until the next tick(), and values are
	 * diffed there.
	 */
	private handleMeters(msg: WsMetersMsg): void {
		for (const item of msg.items ?? []) {
			const uuid = this.state.cueToItem.get(item.cue_id)
			if (!uuid) continue
			const playing = this.state.playing.get(uuid)
			if (!playing || playing.cueId !== item.cue_id) continue
			playing.elapsedSec = item.playhead_seconds - playing.playheadOffsetSec
		}

		const master = msg.master_channels ?? []
		const ch0 = master.find((c) => c.index === 0)
		this.state.lufsM = ch0?.kw_ms ?? null
		this.state.lufsS = ch0?.kw_ms_s ?? null
		this.state.limiterEngaged = master.some((c) => (c.gain_reduction_db ?? 0) < -0.1)
	}

	/** Edge event on every transport transition — primary driver for play/pause feedbacks. */
	private handleCueState(msg: WsCueStateMsg): void {
		const uuid = msg.item_uuid ?? this.state.cueToItem.get(msg.cue_id)
		if (!uuid) return // orphan cue, not part of the project

		if (msg.transport === Transport.Stopped) {
			// A stopped engine cue is finished with; a re-trigger gets a new id.
			this.state.cueToItem.delete(msg.cue_id)
			const existing = this.state.playing.get(uuid)
			if (existing && existing.cueId === msg.cue_id) this.state.playing.delete(uuid)
		} else {
			this.state.cueToItem.set(msg.cue_id, uuid)
			// Whatever the sequencer was waiting on has started.
			if (this.state.advance && this.state.advance.fromUuid !== uuid) this.state.advance = null
			const existing = this.state.playing.get(uuid)
			if (existing) {
				// A cue restarting on a new engine cue id is a fresh trigger, so
				// it takes the top of the firing order; a pause/resume or fade
				// edge on the same cue keeps the order it already had.
				if (existing.cueId !== msg.cue_id) existing.triggerSeq = this.state.nextTriggerSeq()
				existing.cueId = msg.cue_id
				existing.transport = msg.transport
				existing.elapsedSec = msg.playhead_seconds - existing.playheadOffsetSec
			} else {
				// New cue we have no metadata for yet — insert a placeholder and
				// pull names/durations/colors from a fresh summary.
				this.state.playing.set(uuid, {
					itemUuid: uuid,
					cueId: msg.cue_id,
					name: this.state.itemName(uuid),
					color: this.state.itemColor(uuid),
					transport: msg.transport,
					elapsedSec: msg.playhead_seconds,
					durationSec: null,
					playheadOffsetSec: 0,
					triggerSeq: this.state.nextTriggerSeq(),
				})
				this.scheduleSummaryRefresh()
			}
		}

		this.checkFeedbacks(
			'item_playing',
			'item_paused',
			'anything_playing',
			'cart_active',
			...CUE_GAUGE_FEEDBACKS,
			...CART_GAUGE_FEEDBACKS,
		)
		this.pushVariables()
	}

	/**
	 * Refresh the item catalog from the full project document. Only called on
	 * connect and after document mutations (project_changed / item_* patches) —
	 * never polled, per the LivePlay API guidance.
	 */
	private async refreshCatalog(): Promise<void> {
		let doc: ProjectDoc = {}
		if (this.state.hasOpenProject) {
			const res = await this.probe('/api/project')
			if (res.body === null) {
				// A failed fetch is not an empty project: keep the cue names,
				// presets and index lookups we already have rather than blanking
				// them. Timeouts and server errors are worth another try.
				const transient = res.status === 0 || res.status >= 500
				this.log(
					'warn',
					`Could not fetch the open project (${res.status ? `HTTP ${res.status}` : 'no response'}); keeping the previous cue list` +
						(transient ? ', retrying' : ''),
				)
				if (transient) this.scheduleCatalogRetry()
				return
			}
			doc = res.body as ProjectDoc
		}
		if (this.catalogRetryTimer) clearTimeout(this.catalogRetryTimer)
		this.catalogRetryTimer = null
		// No lists in the document (a 2.5 show, or no show) is one implicit page and no tabs
		const tabsChanged = this.state.applyTabs(doc.playlistTabs ?? [], doc.cartPages ?? [])
		const itemsChanged = this.state.applyCatalog(collectProjectItems(doc))
		if (itemsChanged) {
			// Item set changed: re-publish variable definitions and force a full value push
			this.lastVarValues = {}
			this.updateVariableDefinitions()
		}
		if (tabsChanged) {
			this.onTabsChanged()
		} else if (itemsChanged) {
			// The Trigger Cue presets are generated from the catalog
			this.updatePresets()
		}
	}

	private scheduleCatalogRetry(): void {
		if (this.catalogRetryTimer) return
		const seq = this.connectSeq
		this.catalogRetryTimer = setTimeout(() => {
			this.catalogRetryTimer = null
			if (seq !== this.connectSeq) return
			void (async () => {
				await this.refreshCatalog()
				if (seq !== this.connectSeq) return
				this.refreshAll()
			})()
		}, CATALOG_RETRY_MS)
	}

	/**
	 * Apply a summary, re-publishing anything whose shape hangs off the bus
	 * list or the server version. A reconnect can land on a different LivePlay,
	 * and the cart page and tab choices exist only on 2.6.
	 */
	private applySummary(summary: StateSummary): void {
		const wasV26 = this.state.v26
		if (this.state.applySummary(summary)) this.onBusSetChanged()
		else if (this.state.v26 !== wasV26) this.onTabsChanged()
	}

	/**
	 * The cart page and playlist tab dropdowns and the per-page cart presets
	 * are generated from the show's pages and tabs, so a change to either (or
	 * to the server version) re-publishes them.
	 */
	private onTabsChanged(): void {
		this.updateActions()
		this.updateFeedbacks()
		this.updatePresets()
	}

	/**
	 * Bus dropdowns, bus variables and bus presets are all generated from the
	 * live bus list, so adding, removing or renaming a bus re-publishes them.
	 */
	private onBusSetChanged(): void {
		this.updateActions()
		this.updateFeedbacks()
		this.lastVarValues = {}
		this.updateVariableDefinitions()
		this.updatePresets()
	}

	/** Pushed by the server once after every WS (re)connect. */
	private handleSnapshot(msg: WsPlaybackSnapshotMsg): void {
		const seen = new Set<string>()
		for (const cue of msg.cues ?? []) {
			if (!cue.item_uuid || cue.transport === Transport.Stopped) continue
			seen.add(cue.item_uuid)
			this.state.cueToItem.set(cue.cue_id, cue.item_uuid)
			const existing = this.state.playing.get(cue.item_uuid)
			if (existing) {
				existing.cueId = cue.cue_id
				existing.transport = cue.transport
				existing.elapsedSec = cue.playhead_seconds - existing.playheadOffsetSec
			} else {
				// The snapshot carries no firing order; the summary refresh that
				// follows restores the server's authoritative triggerSeq. Until
				// then, snapshot order is the best guess available.
				this.state.playing.set(cue.item_uuid, {
					itemUuid: cue.item_uuid,
					cueId: cue.cue_id,
					name: this.state.itemName(cue.item_uuid),
					color: this.state.itemColor(cue.item_uuid),
					transport: cue.transport,
					elapsedSec: cue.playhead_seconds,
					durationSec: null,
					playheadOffsetSec: 0,
					triggerSeq: this.state.nextTriggerSeq(),
				})
				this.scheduleSummaryRefresh()
			}
		}
		for (const uuid of [...this.state.playing.keys()]) {
			if (!seen.has(uuid)) this.state.playing.delete(uuid)
		}

		if (msg.master_gain_db !== undefined) this.state.masterGainDb = msg.master_gain_db
		if (msg.preview) {
			this.state.previewItemUuid = msg.preview.item_uuid ?? ''
			this.state.previewActive = this.state.previewItemUuid !== ''
		}
		if (msg.selected_item_uuid !== undefined) this.state.selection = this.state.refFor(msg.selected_item_uuid)
		if (typeof msg.show_mode === 'boolean') this.state.showMode = msg.show_mode
		if (msg.locale) this.state.locale = msg.locale

		this.refreshAll()
	}

	/** Document mutation fan-out. */
	private handleDocPatch(msg: WsDocPatchMsg): void {
		switch (msg.op) {
			case 'master_gain_changed':
				if (typeof msg.db === 'number') this.state.masterGainDb = msg.db
				this.pushVariables()
				break
			case 'limiter_changed':
				if (typeof msg.enabled === 'boolean') this.state.limiterEnabled = msg.enabled
				this.checkFeedbacks('limiter_enabled')
				this.pushVariables()
				break
			case 'preview_started':
				this.state.previewActive = true
				this.state.previewItemUuid = typeof msg.itemUuid === 'string' ? msg.itemUuid : ''
				this.checkFeedbacks('preview_active')
				break
			case 'preview_stopped':
				this.state.previewActive = false
				this.state.previewItemUuid = ''
				this.checkFeedbacks('preview_active')
				break
			case 'monitor_mono_changed':
				if (typeof msg.mono === 'boolean') this.state.previewMono = msg.mono
				this.checkFeedbacks('preview_mono')
				this.pushVariables()
				break
			case 'selection_changed':
				// Resolve straight from the catalog rather than waiting on a
				// summary round-trip — arrow-key stepping has to feel immediate.
				this.state.selection = this.state.refFor(typeof msg.itemUuid === 'string' ? msg.itemUuid : '')
				this.checkFeedbacks('item_selected')
				this.pushVariables()
				break
			case 'show_mode_changed':
				if (typeof msg.enabled === 'boolean') this.state.showMode = msg.enabled
				this.checkFeedbacks('show_mode')
				this.pushVariables()
				break
			case 'locale_changed':
				if (typeof msg.locale === 'string' && msg.locale) {
					this.state.locale = msg.locale
					// Preset button text is baked in at publish time, so the
					// operator changing LivePlay's language has to re-issue them.
					this.updatePresets()
					this.pushVariables()
				}
				break
			case 'buses_patched':
				// Stored definitions only: gain, mute, names, roles. Live PFL
				// state is kept from what we already hold.
				if (Array.isArray(msg.buses)) {
					if (this.state.applyBuses(msg.buses as SummaryBus[], false)) this.onBusSetChanged()
					this.checkFeedbacks(...BUS_FEEDBACKS)
					this.pushVariables()
				}
				break
			case 'bus_pfl_changed': {
				const bus = typeof msg.id === 'string' ? this.state.buses.get(msg.id) : undefined
				if (bus && typeof msg.pfl === 'boolean') bus.pfl = msg.pfl
				this.checkFeedbacks('bus_pfl')
				this.pushVariables()
				break
			}
			case 'bus_pfl_cleared':
				for (const bus of this.state.buses.values()) bus.pfl = false
				this.checkFeedbacks('bus_pfl')
				this.pushVariables()
				break
			case 'advance_pending':
				// The sequencer is holding before the next cue. Only the start is
				// announced — no countdown or cancel — so this just runs down.
				if (typeof msg.dueInMs === 'number') {
					this.state.advance = {
						fromUuid: typeof msg.fromUuid === 'string' ? msg.fromUuid : '',
						dueAt: Date.now() + msg.dueInMs,
					}
					this.pushVariables()
				}
				break
			case 'tabs_changed':
				// LivePlay 2.6: playlist tabs or cart pages were added, removed,
				// renamed, resized or reordered. A page made smaller sends only
				// this, so the summary refresh is what takes the carts it now
				// hides off the surface. Tabs decide which cues a tab cart owns,
				// so the document is re-read as well.
				if (
					this.state.applyTabs(
						Array.isArray(msg.playlistTabs) ? (msg.playlistTabs as PlaylistTabDef[]) : undefined,
						Array.isArray(msg.cartPages) ? (msg.cartPages as CartPageDef[]) : undefined,
					)
				)
					this.onTabsChanged()
				this.catalogDirty = true
				this.scheduleSummaryRefresh()
				break
			case 'next_item_set':
			case 'cart_slot_set':
			case 'cart_slot_cleared':
				// Up Next and cart bindings travel in the summary. A cart slot binds
				// an existing item; a new cart-only item arrives as item_added.
				this.scheduleSummaryRefresh()
				break
			case 'project_changed':
			case 'item_added':
			case 'item_updated':
			case 'item_removed':
			case 'items_reordered':
				// Names / indices / the item set may have changed — re-read the document too
				this.catalogDirty = true
				this.scheduleSummaryRefresh()
				break
			default:
				// Unknown ops must be ignored silently — the set grows over time
				break
		}
	}

	// ------------------------------------------------------- state fan-out

	private scheduleSummaryRefresh(): void {
		if (this.summaryTimer) return
		const seq = this.connectSeq
		this.summaryTimer = setTimeout(() => {
			this.summaryTimer = null
			void (async () => {
				const summary = (await this.probe('/api/state/summary')).body as StateSummary | null
				if (seq !== this.connectSeq || !summary) return
				const project = this.state.projectSignature()
				this.applySummary(summary)
				// Belt and braces: a different project (or item count) than we
				// last saw means the document changed, patch or no patch.
				if (this.state.projectSignature() !== project) this.catalogDirty = true
				if (this.catalogDirty) {
					this.catalogDirty = false
					await this.refreshCatalog()
					if (seq !== this.connectSeq) return
				}
				this.refreshAll()
			})()
		}, SUMMARY_DEBOUNCE_MS)
	}

	/** Re-evaluate all feedbacks and variables after a bulk state change. */
	private refreshAll(): void {
		this.checkFeedbacks(
			'connected',
			'project_loaded',
			'item_playing',
			'item_paused',
			'anything_playing',
			'cart_active',
			'limiter_enabled',
			'limiter_engaged',
			'preview_active',
			'preview_mono',
			'show_mode',
			'item_selected',
			'item_is_next',
			...BUS_FEEDBACKS,
			...CUE_GAUGE_FEEDBACKS,
			...CART_GAUGE_FEEDBACKS,
		)
		// The locale travels with the summary as well as by doc_patch, so a
		// server that changed language while we were disconnected still relabels.
		if (this.state.locale !== this.lastPresetLocale) this.updatePresets()
		this.pushVariables()
	}

	/** Diff variable values against the last push so Companion only sees real changes. */
	private pushVariables(): void {
		const values = CollectVariableValues(this)
		const changed: Partial<VariablesSchema> = {}
		let any = false
		for (const key of Object.keys(values)) {
			if (values[key] !== this.lastVarValues[key]) {
				changed[key] = values[key]
				any = true
			}
		}
		if (any) {
			this.lastVarValues = values
			this.setVariableValues(changed)
		}
	}

	/**
	 * Phase of the end-of-cue flash, 0..1, for the given warning level.
	 *
	 * Driven off the wall clock rather than a counter so every button — and
	 * every Companion surface — pulses in step, and so the phase survives a
	 * feedback being re-evaluated out of band. The triangle wave reproduces
	 * the client's `warning-border-flash` keyframes (opacity 0 -> 1 -> 0) over
	 * the same period as the CSS animation for that level.
	 */
	flashPhase(level: WarnLevel): number {
		const period = warnPeriodMs(level)
		const position = (Date.now() % period) / period
		return position < 0.5 ? position * 2 : (1 - position) * 2
	}

	/** Public wrapper so variables.ts can report the same warning level the flash uses. */
	warnLevelOf(remainingSec: number | null): WarnLevel {
		return warnLevel(remainingSec)
	}

	/**
	 * Low-rate tick: forwards meter-driven values (time, progress, LUFS, limiter
	 * GR) into Companion. The end-of-cue flash rides along in current_flash_rgb.
	 */
	private tick(): void {
		this.pushVariables()
		if (this.state.limiterEngaged !== this.lastLimiterEngaged) {
			this.lastLimiterEngaged = this.state.limiterEngaged
			this.checkFeedbacks('limiter_engaged')
		}

		// Cue and cart gauges read progress through a value feedback rather
		// than a variable, so it has to be re-checked while cues move. Only the
		// progress value changes between transport edges; colors, text and
		// names are re-checked on the edges themselves. A paused cue's progress
		// doesn't move, so with everything on air paused there is nothing to do.
		const onAir = this.state.anythingAudible()
		if (onAir || this.lastTickOnAir) this.checkFeedbacks('cue_progress', 'cart_progress')
		this.lastTickOnAir = onAir
	}
}
