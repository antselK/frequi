import { ofetch } from 'ofetch';

import type {
  AuditLogEntry,
  PairlistBlacklistState,
  PairlistBuild,
  PairlistConfig,
  PairlistConfigList,
  PairlistHealth,
  PairlistMetric,
  PairlistOverrideKind,
  PairlistOverrides,
  PairlistPreview,
  PairlistSpec,
  PairlistWhitelist,
  ContainerPairlists,
  ContainerSetPairlistResult,
  ContainerSetStrategyResult,
  ContainerStrategies,
  DwhAlertConfig,
  DwhAlertStatus,
  DwhAuditMessageList,
  DwhAuditMode,
  DwhAuditSummary,
  DwhLogCauseSummary,
  DwhLogCumulativePoint,
  DwhAnomaly,
  DwhAnomalySample,
  DwhMissedTradeList,
  DwhAnomalyTrendPoint,
  DwhIngestionAsyncStart,
  DwhIngestionRun,
  DwhIngestionRunResult,
  DwhIngestionConfig,
  DwhIngestionUnstickResult,
  DwhRunAnomaly,
  DwhTradeList,
  DwhTradeQuery,
  DwhTradeTimeline,
  DwhIngestionStatus,
  DwhRetentionConfig,
  DwhRetentionRunResult,
  DwhBotPurgeResult,
  DwhPurgeExcludedResult,
  DwhRollupCompactionConfig,
  DwhRollupCompactionRunResult,
  DwhLogCaptureRule,
  DwhMissedSignalList,
  DwhMissedSignalOutcomeFetchResult,
  DwhMissedSignalParseStatus,
  DwhEntryTagPerformanceList,
  DwhDcaAnalysisList,
  DwhSignalIndicatorAnalysis,
  DwhConfluenceAnalysis,
  DwhConfluenceModel,
  DwhBotPerfRead,
  DwhBotPerfHistoryRead,
  DwhBotPerfRollingScoreRead,
  DwhTodDurationRead,
  DwhOrder,
  DwhSummary,
  ReportLayoutSettings,
  VpsActionResult,
  VpsContainer,
  VpsContainerAuthHint,
  VpsCreatePayload,
  BotSummary,
  VpsUpdatePayload,
  VpsDiscoverResult,
  VpsDockerCheckResult,
  VpsLogsResult,
  VpsOpenTradesSummary,
  VpsServer,
  DwhPairlistComparison,
} from '@/types/vps';

function resolveControlPlaneBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }

  return 'http://127.0.0.1:3000';
}

const controlPlaneBaseUrl = resolveControlPlaneBaseUrl();
const ACTOR_STORAGE_KEY = 'vps_control_plane_actor';
const actorOptions = ['admin', 'operator', 'readonly'] as const;
type ControlPlaneActor = (typeof actorOptions)[number];
const actorPermissionLabels: Record<ControlPlaneActor, string[]> = {
  admin: ['vps:manage', 'bot:manage', 'logs:read', 'system:admin'],
  operator: ['vps:read', 'bot:manage', 'logs:read'],
  readonly: ['vps:read', 'bot:read', 'logs:read'],
};

function normalizeActor(value: string): ControlPlaneActor {
  const candidate = value.trim().toLowerCase();
  if (candidate === 'operator' || candidate === 'readonly') {
    return candidate;
  }
  return 'admin';
}

function readStoredActor(): ControlPlaneActor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const stored = window.localStorage.getItem(ACTOR_STORAGE_KEY);
  if (!stored) {
    return null;
  }
  return normalizeActor(stored);
}

let controlPlaneActor: ControlPlaneActor = normalizeActor(
  import.meta.env.VITE_CONTROL_PLANE_ACTOR || 'admin',
);
const storedActor = readStoredActor();
if (storedActor) {
  controlPlaneActor = storedActor;
}

export function getControlPlaneBaseUrl() {
  return controlPlaneBaseUrl;
}

export function getControlPlaneActor() {
  return controlPlaneActor;
}

export function getControlPlaneActorOptions(): ControlPlaneActor[] {
  return [...actorOptions];
}

export function getControlPlaneActorPermissions(actor: string = getControlPlaneActor()): string[] {
  return [...actorPermissionLabels[normalizeActor(actor)]];
}

export function setControlPlaneActor(actor: string) {
  controlPlaneActor = normalizeActor(actor);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(ACTOR_STORAGE_KEY, controlPlaneActor);
  }
}

export function getVpsStatusStreamUrl() {
  const actor = encodeURIComponent(getControlPlaneActor());
  return `${controlPlaneBaseUrl}/api/v1/stream/status?actor=${actor}`;
}

const vpsApiClient = ofetch.create({
  baseURL: `${controlPlaneBaseUrl}/api/v1`,
  timeout: 30000,
  // ofetch retries a failed GET once by default; a slow report must not be requested twice.
  retry: 0,
  onRequest({ options }) {
    options.headers.set('X-Actor', getControlPlaneActor());
    // ofetch sends a null query value as an empty `?key`, which FastAPI rejects (422)
    // for optional numbers. Drop null/undefined, as axios did.
    if (options.query) {
      options.query = Object.fromEntries(
        Object.entries(options.query).filter(([, value]) => value != null),
      );
    }
  },
  onResponseError({ request, response }) {
    const status = response.status;
    if (status === 401 || status === 403) {
      console.error(`[vpsApi] Auth error ${status}: ${request}`);
    } else if (status >= 500) {
      console.error(`[vpsApi] Server error ${status}: ${request}`);
    }
  },
});

export const vpsApi = {
  async listVps(): Promise<VpsServer[]> {
    const data = await vpsApiClient<VpsServer[]>('/vps');
    return data;
  },
  async createVps(payload: VpsCreatePayload): Promise<VpsServer> {
    const data = await vpsApiClient<VpsServer>('/vps', { method: 'POST', body: payload });
    return data;
  },
  async deleteVps(vpsId: number): Promise<void> {
    await vpsApiClient(`/vps/${vpsId}`, { method: 'DELETE' });
  },
  async reorderVps(orderedIds: number[]): Promise<void> {
    await vpsApiClient('/vps/reorder', { method: 'POST', body: { ordered_ids: orderedIds } });
  },
  async updateVps(vpsId: number, payload: VpsUpdatePayload): Promise<VpsServer> {
    const data = await vpsApiClient<VpsServer>(`/vps/${vpsId}`, { method: 'PATCH', body: payload });
    return data;
  },
  async testVps(vpsId: number): Promise<VpsActionResult> {
    const data = await vpsApiClient<VpsActionResult>(`/vps/${vpsId}/test`, { method: 'POST' });
    return data;
  },
  async checkDocker(vpsId: number): Promise<VpsDockerCheckResult> {
    const data = await vpsApiClient<VpsDockerCheckResult>(`/vps/${vpsId}/check-docker`, {
      method: 'POST',
    });
    return data;
  },
  async discover(vpsId: number): Promise<VpsDiscoverResult> {
    const data = await vpsApiClient<VpsDiscoverResult>(`/vps/${vpsId}/discover`, {
      method: 'POST',
    });
    return data;
  },
  async allBots(): Promise<BotSummary[]> {
    const data = await vpsApiClient<BotSummary[]>('/vps/bots');
    return data;
  },
  async containers(vpsId: number): Promise<VpsContainer[]> {
    const data = await vpsApiClient<VpsContainer[]>(`/vps/${vpsId}/containers`);
    return data;
  },
  async openTradesSummary(vpsId: number): Promise<VpsOpenTradesSummary> {
    const data = await vpsApiClient<VpsOpenTradesSummary>(`/vps/${vpsId}/open-trades`);
    return data;
  },
  async startContainer(vpsId: number, containerName: string): Promise<VpsActionResult> {
    const data = await vpsApiClient<VpsActionResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/start`,
      { method: 'POST', timeout: 90_000 },
    );
    return data;
  },
  async restartContainer(vpsId: number, containerName: string): Promise<VpsActionResult> {
    const data = await vpsApiClient<VpsActionResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/restart`,
      { method: 'POST', timeout: 90_000 },
    );
    return data;
  },
  async stopContainer(vpsId: number, containerName: string): Promise<VpsActionResult> {
    const data = await vpsApiClient<VpsActionResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/stop`,
      { method: 'POST', timeout: 90_000 },
    );
    return data;
  },
  async rebootVps(vpsId: number): Promise<VpsActionResult> {
    const data = await vpsApiClient<VpsActionResult>(`/vps/${vpsId}/reboot`, {
      method: 'POST',
      timeout: 15_000,
    });
    return data;
  },
  async containerLogs(vpsId: number, containerName: string, tail = 200): Promise<VpsLogsResult> {
    const data = await vpsApiClient<VpsLogsResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/logs`,
      { query: { tail } },
    );
    return data;
  },
  async containerAuthHint(vpsId: number, containerName: string): Promise<VpsContainerAuthHint> {
    const data = await vpsApiClient<VpsContainerAuthHint>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/auth-hint`,
    );
    return data;
  },
  async purgeContainerDwhData(vpsId: number, containerName: string): Promise<DwhBotPurgeResult> {
    const data = await vpsApiClient<DwhBotPurgeResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/dwh-data`,
      { method: 'DELETE' },
    );
    return data;
  },
  async setContainerEnabled(
    vpsId: number,
    containerName: string,
    enabled: boolean,
  ): Promise<VpsContainer> {
    const data = await vpsApiClient<VpsContainer>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/enabled`,
      { method: 'PATCH', body: { enabled } },
    );
    return data;
  },
  async containerStrategies(vpsId: number, containerName: string): Promise<ContainerStrategies> {
    const data = await vpsApiClient<ContainerStrategies>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/strategies`,
    );
    return data;
  },
  async setContainerStrategy(
    vpsId: number,
    containerName: string,
    strategy: string,
    restart: boolean,
  ): Promise<ContainerSetStrategyResult> {
    const data = await vpsApiClient<ContainerSetStrategyResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/strategy`,
      { method: 'PATCH', body: { strategy, restart }, timeout: 90_000 },
    );
    return data;
  },
  async containerPairlists(vpsId: number, containerName: string): Promise<ContainerPairlists> {
    const data = await vpsApiClient<ContainerPairlists>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/pairlists`,
    );
    return data;
  },
  async setContainerPairlist(
    vpsId: number,
    containerName: string,
    selection: { fragment?: string; configId?: string },
    restart: boolean,
    force = false,
  ): Promise<ContainerSetPairlistResult> {
    const data = await vpsApiClient<ContainerSetPairlistResult>(
      `/vps/${vpsId}/containers/${encodeURIComponent(containerName)}/pairlist`,
      {
        method: 'PATCH',
        body: { fragment: selection.fragment, config_id: selection.configId, restart, force },
        timeout: 90_000,
      },
    );
    return data;
  },
  async audit(limit = 100): Promise<AuditLogEntry[]> {
    const data = await vpsApiClient<AuditLogEntry[]>('/audit', { query: { limit } });
    return data;
  },
  async dwhSummary(): Promise<DwhSummary> {
    const data = await vpsApiClient<DwhSummary>('/dwh/summary');
    return data;
  },
  async dwhAuditMode(): Promise<DwhAuditMode> {
    const data = await vpsApiClient<DwhAuditMode>('/dwh/audit-mode');
    return data;
  },
  async setDwhAuditMode(enabled: boolean): Promise<DwhAuditMode> {
    const data = await vpsApiClient<DwhAuditMode>('/dwh/audit-mode', {
      method: 'POST',
      query: { enabled },
    });
    return data;
  },
  async dwhAuditSummary(hours = 24, limit = 200, botId?: number): Promise<DwhAuditSummary> {
    const data = await vpsApiClient<DwhAuditSummary>('/dwh/audit/summary', {
      query: {
        hours,
        limit,
        bot_id: botId,
      },
    });
    return data;
  },
  async dwhAuditMessages(
    params: {
      hours?: number;
      bot_id?: number;
      logger?: string;
      level?: string;
      q?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<DwhAuditMessageList> {
    const data = await vpsApiClient<DwhAuditMessageList>('/dwh/audit/messages', { query: params });
    return data;
  },
  async dwhLogsCumulative(
    params: {
      hours?: number;
      bot_id?: number;
      logger?: string;
      level?: string;
    } = {},
  ): Promise<DwhLogCumulativePoint[]> {
    const data = await vpsApiClient<DwhLogCumulativePoint[]>('/dwh/reports/logs-cumulative', {
      query: params,
    });
    return data;
  },
  async dwhLogCauseSummary(
    params: {
      from_ts?: string;
      to_ts?: string;
      hours?: number;
      bot_id?: number;
      logger?: string;
      levels?: string;
      limit?: number;
    } = {},
  ): Promise<DwhLogCauseSummary> {
    const data = await vpsApiClient<DwhLogCauseSummary>('/dwh/reports/log-causes', {
      query: params,
    });
    return data;
  },
  async dwhAuditRules(): Promise<DwhLogCaptureRule[]> {
    const data = await vpsApiClient<DwhLogCaptureRule[]>('/dwh/audit/rules');
    return data;
  },
  async upsertDwhAuditRule(payload: {
    logger_name?: string;
    level?: string;
    rule_type?: 'include' | 'exclude';
    enabled?: boolean;
  }): Promise<DwhLogCaptureRule> {
    const data = await vpsApiClient<DwhLogCaptureRule>('/dwh/audit/rules', {
      method: 'POST',
      body: payload,
    });
    return data;
  },
  async deleteDwhAuditRule(ruleId: number): Promise<void> {
    await vpsApiClient(`/dwh/audit/rules/${ruleId}`, { method: 'DELETE' });
  },
  async runDwhIngestion(): Promise<DwhIngestionRunResult> {
    const data = await vpsApiClient<DwhIngestionRunResult>('/dwh/ingestion/run', {
      method: 'POST',
      // A full blocking Phase-A run (SSH log reads across all bots) routinely
      // takes ~10 min; 180s guaranteed a client timeout that reported failure
      // while the backend run completed. 20 min covers the worst case and
      // matches the 15-min status-poll safety cap used in async mode.
      timeout: 1200000,
    });
    return data;
  },
  async runDwhIngestionAsync(): Promise<DwhIngestionAsyncStart> {
    const data = await vpsApiClient<DwhIngestionAsyncStart>('/dwh/ingestion/run-async', {
      method: 'POST',
    });
    return data;
  },
  async unstickDwhIngestion(staleMinutes = 15, force = false): Promise<DwhIngestionUnstickResult> {
    const data = await vpsApiClient<DwhIngestionUnstickResult>('/dwh/ingestion/unstick', {
      method: 'POST',
      query: { stale_minutes: staleMinutes, force },
    });
    return data;
  },
  async dwhIngestionConfig(): Promise<DwhIngestionConfig> {
    const data = await vpsApiClient<DwhIngestionConfig>('/dwh/ingestion/config');
    return data;
  },
  async updateDwhIngestionConfig(payload: {
    log_fetch_timeout_seconds: number;
  }): Promise<DwhIngestionConfig> {
    const data = await vpsApiClient<DwhIngestionConfig>('/dwh/ingestion/config', {
      method: 'POST',
      body: payload,
    });
    return data;
  },
  async dwhIngestionStatus(): Promise<DwhIngestionStatus> {
    const data = await vpsApiClient<DwhIngestionStatus>('/dwh/ingestion/status');
    return data;
  },
  async dwhIngestionRuns(limit = 20, days = 0): Promise<DwhIngestionRun[]> {
    const data = await vpsApiClient<DwhIngestionRun[]>('/dwh/ingestion/runs', {
      query: { limit, days },
    });
    return data;
  },
  async flushDwhIngestionRuns(): Promise<{ ok: boolean; deleted_runs: number }> {
    const data = await vpsApiClient<{ ok: boolean; deleted_runs: number }>('/dwh/ingestion/runs', {
      method: 'DELETE',
    });
    return data;
  },
  async dwhRunAnomalies(runId: number, limit = 20): Promise<DwhRunAnomaly[]> {
    const data = await vpsApiClient<DwhRunAnomaly[]>(`/dwh/ingestion/runs/${runId}/anomalies`, {
      query: { limit },
    });
    return data;
  },
  async runDwhRetention(days = 180): Promise<DwhRetentionRunResult> {
    const data = await vpsApiClient<DwhRetentionRunResult>('/dwh/retention/run', {
      method: 'POST',
      query: { days },
      timeout: 120000,
    });
    return data;
  },
  async purgeExcludedDwhLogs(): Promise<DwhPurgeExcludedResult> {
    const data = await vpsApiClient<DwhPurgeExcludedResult>('/dwh/ingestion/purge-excluded', {
      method: 'POST',
      timeout: 120000,
    });
    return data;
  },
  async dwhRetentionConfig(): Promise<DwhRetentionConfig> {
    const data = await vpsApiClient<DwhRetentionConfig>('/dwh/retention/config');
    return data;
  },
  async dwhTrades(params: DwhTradeQuery = {}): Promise<DwhTradeList> {
    const data = await vpsApiClient<DwhTradeList>('/dwh/trades', { query: params });
    return data;
  },
  async dwhTradeTimeline(tradeId: number, limit = 200): Promise<DwhTradeTimeline> {
    const data = await vpsApiClient<DwhTradeTimeline>(`/dwh/trades/${tradeId}/timeline`, {
      query: { limit },
    });
    return data;
  },
  async dwhTradeOrders(tradeId: number): Promise<DwhOrder[]> {
    const data = await vpsApiClient<DwhOrder[]>(`/dwh/trades/${tradeId}/orders`);
    return data;
  },
  async dwhAnomalies(days = 30, limit = 50, botId?: number): Promise<DwhAnomaly[]> {
    const data = await vpsApiClient<DwhAnomaly[]>('/dwh/anomalies', {
      query: {
        days,
        limit,
        bot_id: botId,
      },
    });
    return data;
  },
  async dwhAnomalyTrend(signatureHash: string, days = 7): Promise<DwhAnomalyTrendPoint[]> {
    const data = await vpsApiClient<DwhAnomalyTrendPoint[]>(
      `/dwh/anomalies/${signatureHash}/trend`,
      { query: { days } },
    );
    return data;
  },
  async dwhAnomalySamples(signatureHash: string, limit = 20): Promise<DwhAnomalySample[]> {
    const data = await vpsApiClient<DwhAnomalySample[]>(`/dwh/anomalies/${signatureHash}/samples`, {
      query: { limit },
    });
    return data;
  },
  async dwhMissedTrades(
    dateFrom: string,
    dateTo: string,
    limit = 500,
    offset = 0,
    botId?: number,
  ): Promise<DwhMissedTradeList> {
    const data = await vpsApiClient<DwhMissedTradeList>('/dwh/missed-trades', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
        limit,
        offset,
        bot_id: botId,
      },
    });
    return data;
  },
  async runDwhRollupCompaction(
    rollupDays = 30,
    compactLogDays = 14,
    messageMaxLen = 240,
  ): Promise<DwhRollupCompactionRunResult> {
    const data = await vpsApiClient<DwhRollupCompactionRunResult>('/dwh/rollup-compaction/run', {
      method: 'POST',
      query: {
        rollup_days: rollupDays,
        compact_log_days: compactLogDays,
        message_max_len: messageMaxLen,
      },
      timeout: 180000,
    });
    return data;
  },
  async dwhRollupCompactionConfig(): Promise<DwhRollupCompactionConfig> {
    const data = await vpsApiClient<DwhRollupCompactionConfig>('/dwh/rollup-compaction/config');
    return data;
  },
  async dwhAlertStatus(): Promise<DwhAlertStatus> {
    const data = await vpsApiClient<DwhAlertStatus>('/dwh/alerts/status');
    return data;
  },
  async dwhAlertConfig(): Promise<DwhAlertConfig> {
    const data = await vpsApiClient<DwhAlertConfig>('/dwh/alerts/config');
    return data;
  },
  async dwhMissedSignals(
    dateFrom?: string,
    dateTo?: string,
    botId?: number,
    pair?: string,
    blockReason?: string,
    strategy?: string,
    outcomeReady?: boolean,
    limit = 500,
    offset = 0,
  ): Promise<DwhMissedSignalList> {
    const data = await vpsApiClient<DwhMissedSignalList>('/dwh/missed-signals', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
        bot_id: botId,
        pair,
        block_reason: blockReason,
        strategy,
        outcome_ready: outcomeReady,
        limit,
        offset,
      },
    });
    return data;
  },
  async parseMissedSignals(
    fullRescan = false,
    gapFill = false,
  ): Promise<{ accepted: boolean; running: boolean }> {
    const params: Record<string, boolean> = {};
    if (fullRescan) params.full_rescan = true;
    if (gapFill) params.gap_fill = true;
    const data = await vpsApiClient<{ accepted: boolean; running: boolean }>(
      '/dwh/missed-signals/parse',
      { method: 'POST', body: null, query: params },
    );
    return data;
  },
  async getMissedSignalsParseStatus(): Promise<DwhMissedSignalParseStatus> {
    const data = await vpsApiClient<DwhMissedSignalParseStatus>('/dwh/missed-signals/parse-status');
    return data;
  },
  async fetchMissedSignalOutcomes(): Promise<DwhMissedSignalOutcomeFetchResult> {
    const data = await vpsApiClient<DwhMissedSignalOutcomeFetchResult>(
      '/dwh/missed-signals/fetch-outcomes',
      { method: 'POST' },
    );
    return data;
  },
  async dwhEntryTagPerformance(
    dateFrom?: string,
    dateTo?: string,
    botId?: number,
    minTrades = 1,
  ): Promise<DwhEntryTagPerformanceList> {
    const data = await vpsApiClient<DwhEntryTagPerformanceList>(
      '/dwh/reports/entry-tag-performance',
      {
        query: {
          date_from: dateFrom,
          date_to: dateTo,
          bot_id: botId,
          min_trades: minTrades,
        },
      },
    );
    return data;
  },

  async dwhDcaAnalysis(
    dateFrom?: string,
    dateTo?: string,
    botId?: number,
  ): Promise<DwhDcaAnalysisList> {
    const data = await vpsApiClient<DwhDcaAnalysisList>('/dwh/reports/dca-analysis', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
        bot_id: botId,
      },
    });
    return data;
  },

  async dwhSignalIndicatorAnalysis(
    dateFrom?: string,
    dateTo?: string,
    botId?: number,
    pair?: string,
    enterTag?: string,
  ): Promise<DwhSignalIndicatorAnalysis> {
    const data = await vpsApiClient<DwhSignalIndicatorAnalysis>(
      '/dwh/reports/signal-indicator-analysis',
      {
        query: {
          date_from: dateFrom,
          date_to: dateTo,
          bot_id: botId,
          pair: pair,
          enter_tag: enterTag,
        },
      },
    );
    return data;
  },

  async dwhConfluenceAnalysis(
    dateFrom?: string,
    dateTo?: string,
    botId?: number,
    enterTag?: string,
  ): Promise<DwhConfluenceAnalysis> {
    const data = await vpsApiClient<DwhConfluenceAnalysis>('/dwh/reports/confluence-analysis', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
        bot_id: botId,
        enter_tag: enterTag,
      },
    });
    return data;
  },

  async dwhRecalibrateConfluence(dateFrom?: string, dateTo?: string): Promise<DwhConfluenceModel> {
    const data = await vpsApiClient<DwhConfluenceModel>('/dwh/reports/confluence-recalibrate', {
      method: 'POST',
      body: null,
      query: {
        date_from: dateFrom,
        date_to: dateTo,
      },
    });
    return data;
  },

  async dwhBotPerformance(dateFrom?: string, dateTo?: string): Promise<DwhBotPerfRead> {
    const data = await vpsApiClient<DwhBotPerfRead>('/dwh/reports/bot-performance', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
      },
    });
    return data;
  },

  async dwhBotPerfHistory(dateFrom?: string, dateTo?: string): Promise<DwhBotPerfHistoryRead> {
    const data = await vpsApiClient<DwhBotPerfHistoryRead>('/dwh/reports/bot-performance-history', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
      },
    });
    return data;
  },

  async dwhBotPerfRollingScore(
    dateFrom?: string,
    dateTo?: string,
  ): Promise<DwhBotPerfRollingScoreRead> {
    const data = await vpsApiClient<DwhBotPerfRollingScoreRead>(
      '/dwh/reports/bot-performance-rolling-score',
      {
        query: {
          date_from: dateFrom,
          date_to: dateTo,
        },
      },
    );
    return data;
  },

  async dwhTodDuration(
    dateFrom?: string,
    dateTo?: string,
    enterTag?: string,
    direction?: string,
  ): Promise<DwhTodDurationRead> {
    const data = await vpsApiClient<DwhTodDurationRead>('/dwh/reports/tod-duration', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
        enter_tag: enterTag || undefined,
        direction: direction && direction !== 'all' ? direction : undefined,
      },
    });
    return data;
  },

  async dwhPairlistComparison(
    dateFrom?: string,
    dateTo?: string,
    exchange?: string,
    botId?: number | null,
    maxSnapshotAgeDays?: number,
  ): Promise<DwhPairlistComparison> {
    const data = await vpsApiClient<DwhPairlistComparison>('/dwh/reports/pairlist-comparison', {
      query: {
        date_from: dateFrom,
        date_to: dateTo,
        exchange: exchange && exchange !== 'all' ? exchange : undefined,
        bot_id: botId ?? undefined,
        max_snapshot_age_days: maxSnapshotAgeDays,
      },
    });
    return data;
  },

  async getReportLayout(): Promise<ReportLayoutSettings | null> {
    const data = await vpsApiClient<{ key: string; value: ReportLayoutSettings | null }>(
      '/settings/report-layout',
    );
    return data.value;
  },

  async saveReportLayout(layout: ReportLayoutSettings): Promise<void> {
    await vpsApiClient('/settings/report-layout', { method: 'PUT', body: { value: layout } });
  },
  // --- freq-pairlist service (via the control-plane proxy) -------------------

  async pairlistHealth(): Promise<PairlistHealth> {
    const data = await vpsApiClient<PairlistHealth>('/pairlist/health');
    return data;
  },

  async pairlistConfigs(): Promise<PairlistConfigList> {
    const data = await vpsApiClient<PairlistConfigList>('/pairlist/configs');
    return data;
  },

  async pairlistConfig(id: string): Promise<PairlistConfig> {
    const data = await vpsApiClient<PairlistConfig>(`/pairlist/configs/${id}`);
    return data;
  },

  async pairlistSaveConfig(
    id: string,
    name: string,
    spec: PairlistSpec,
    cadenceMin: number,
    enabled: boolean,
  ): Promise<PairlistConfig> {
    const data = await vpsApiClient<PairlistConfig>(`/pairlist/configs/${id}`, {
      method: 'PUT',
      body: {
        name,
        spec,
        cadence_min: cadenceMin,
        enabled,
      },
    });
    return data;
  },

  async pairlistDeleteConfig(id: string): Promise<void> {
    await vpsApiClient(`/pairlist/configs/${id}`, { method: 'DELETE' });
  },

  async pairlistBuilds(id: string, limit = 20): Promise<{ builds: PairlistBuild[] }> {
    const data = await vpsApiClient<{ builds: PairlistBuild[] }>(`/pairlist/configs/${id}/builds`, {
      query: { limit },
    });
    return data;
  },

  async pairlistTriggerBuild(id: string): Promise<void> {
    await vpsApiClient(`/pairlist/configs/${id}/build`, { method: 'POST' });
  },

  /**
   * Run a spec without saving it. Slow on Hyperliquid — the venue is 1 req/s.
   *
   * `configId` is optional and read-only: the cooling-off rule is per-config state, so
   * without it the preview cannot evaluate that filter. It never writes to the ledger.
   */
  async pairlistPreview(spec: PairlistSpec, configId?: string): Promise<PairlistPreview> {
    const data = await vpsApiClient<PairlistPreview>('/pairlist/preview', {
      method: 'POST',
      body: { spec, config_id: configId },
      timeout: 300_000,
    });
    return data;
  },

  async pairlistMetrics(): Promise<{ metrics: PairlistMetric[] }> {
    const data = await vpsApiClient<{ metrics: PairlistMetric[] }>('/pairlist/metrics');
    return data;
  },

  async pairlistBlacklist(): Promise<PairlistBlacklistState> {
    const data = await vpsApiClient<PairlistBlacklistState>('/pairlist/blacklist');
    return data;
  },

  async pairlistOverrides(limit = 200): Promise<PairlistOverrides> {
    const data = await vpsApiClient<PairlistOverrides>('/pairlist/overrides', { query: { limit } });
    return data;
  },

  async pairlistAddOverride(
    kind: PairlistOverrideKind,
    value: string,
    reason: string,
  ): Promise<void> {
    await vpsApiClient('/pairlist/overrides', { method: 'POST', body: { kind, value, reason } });
  },

  async pairlistRemoveOverride(
    kind: PairlistOverrideKind,
    value: string,
    reason: string,
  ): Promise<void> {
    await vpsApiClient('/pairlist/overrides', { method: 'DELETE', query: { kind, value, reason } });
  },

  async pairlistWhitelist(id: string, limit = 200): Promise<PairlistWhitelist> {
    const data = await vpsApiClient<PairlistWhitelist>(`/pairlist/configs/${id}/whitelist`, {
      query: { limit },
    });
    return data;
  },

  /** Resolves `rebuild: true` when the service started a build of the config. */
  async pairlistAddWhitelist(
    id: string,
    symbol: string,
    reason: string,
  ): Promise<{ symbol: string; rebuild: boolean }> {
    const data = await vpsApiClient<{ symbol: string; rebuild: boolean }>(
      `/pairlist/configs/${id}/whitelist`,
      { method: 'POST', body: { symbol, reason } },
    );
    return data;
  },

  async pairlistRemoveWhitelist(
    id: string,
    symbol: string,
    reason: string,
  ): Promise<{ symbol: string; rebuild: boolean }> {
    const data = await vpsApiClient<{ symbol: string; rebuild: boolean }>(
      `/pairlist/configs/${id}/whitelist`,
      { method: 'DELETE', query: { symbol, reason } },
    );
    return data;
  },
};
