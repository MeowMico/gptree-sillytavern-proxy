export type GptreeProviderProfileId = number | string;

export interface GptreeModel {
  id: string;
  upstreamModel: string;
  providerProfileId: GptreeProviderProfileId;
  provider: string;
  displayName?: string;
}

export interface GptreeModelFallback {
  modelId: string;
  providerProfileId: GptreeProviderProfileId;
}

interface ParsedProfile {
  upstreamModel: string;
  providerProfileId: GptreeProviderProfileId;
  provider: string;
  displayName?: string;
}

export function parseGptreeModels(
  payload: unknown,
  fallback: GptreeModelFallback,
): GptreeModel[] {
  const profiles = extractProfiles(payload)
    .map(parseProfile)
    .filter((profile): profile is ParsedProfile => profile !== undefined);

  if (
    !profiles.some(
      (profile) =>
        String(profile.providerProfileId) ===
        String(fallback.providerProfileId),
    )
  ) {
    profiles.push({
      upstreamModel: fallback.modelId,
      providerProfileId: fallback.providerProfileId,
      provider: "gptree",
    });
  }

  const deduplicated = Array.from(
    new Map(
      profiles.map((profile) => [
        String(profile.providerProfileId),
        profile,
      ]),
    ).values(),
  );
  const modelCounts = countBy(deduplicated, (profile) => profile.upstreamModel);
  const providerModelCounts = countBy(
    deduplicated,
    (profile) => profile.provider + "/" + profile.upstreamModel,
  );

  return deduplicated
    .map((profile) => ({
      id: makePublicModelId(profile, modelCounts, providerModelCounts),
      ...profile,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function fallbackGptreeModel(
  fallback: GptreeModelFallback,
): GptreeModel {
  return {
    id: fallback.modelId,
    upstreamModel: fallback.modelId,
    providerProfileId: fallback.providerProfileId,
    provider: "gptree",
  };
}

export function findGptreeModel(
  models: GptreeModel[],
  requestedModel: string,
): GptreeModel | undefined {
  const requested = requestedModel.trim();
  if (!requested) return undefined;

  const byPublicId = models.find((model) => model.id === requested);
  if (byPublicId) return byPublicId;

  const byProfileId = models.find(
    (model) => String(model.providerProfileId) === requested,
  );
  if (byProfileId) return byProfileId;

  const byUpstreamModel = models.filter(
    (model) => model.upstreamModel === requested,
  );
  if (byUpstreamModel.length === 1) return byUpstreamModel[0];

  const requestedLower = requested.toLowerCase();
  const caseInsensitive = models.filter(
    (model) =>
      model.id.toLowerCase() === requestedLower ||
      model.upstreamModel.toLowerCase() === requestedLower,
  );
  return caseInsensitive.length === 1 ? caseInsensitive[0] : undefined;
}

function extractProfiles(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const root = asRecord(payload);
  if (!root) return [];
  if (Array.isArray(root.profiles)) return root.profiles;
  if (Array.isArray(root.data)) return root.data;

  const data = asRecord(root.data);
  if (Array.isArray(data?.profiles)) return data.profiles;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function parseProfile(value: unknown): ParsedProfile | undefined {
  const profile = asRecord(value);
  if (!profile) return undefined;

  const providerProfileId = normalizeProfileId(
    profile.id ?? profile.provider_profile_id ?? profile.profile_id,
  );
  const modelRecord = asRecord(profile.model);
  const upstreamModel = firstString(
    scalarString(profile.model),
    scalarString(profile.model_id),
    scalarString(profile.model_name),
    scalarString(modelRecord?.id),
    scalarString(modelRecord?.slug),
    scalarString(modelRecord?.name),
  );
  if (providerProfileId === undefined || !upstreamModel) return undefined;

  const providerRecord = asRecord(profile.provider);
  const provider =
    firstString(
      scalarString(profile.provider_name),
      scalarString(profile.provider_slug),
      scalarString(profile.provider),
      scalarString(providerRecord?.slug),
      scalarString(providerRecord?.name),
      scalarString(providerRecord?.id),
    ) ?? "gptree";
  const displayName = firstString(
    scalarString(profile.display_name),
    scalarString(profile.label),
    scalarString(profile.name),
    scalarString(profile.title),
  );

  return {
    upstreamModel,
    providerProfileId,
    provider,
    ...(displayName ? { displayName } : {}),
  };
}

function makePublicModelId(
  profile: ParsedProfile,
  modelCounts: Map<string, number>,
  providerModelCounts: Map<string, number>,
): string {
  if ((modelCounts.get(profile.upstreamModel) ?? 0) === 1) {
    return profile.upstreamModel;
  }

  const providerModel = profile.provider + "/" + profile.upstreamModel;
  if ((providerModelCounts.get(providerModel) ?? 0) === 1) {
    return providerModel;
  }
  return providerModel + "@" + String(profile.providerProfileId);
}

function countBy<T>(values: T[], keyOf: (value: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = keyOf(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function normalizeProfileId(
  value: unknown,
): GptreeProviderProfileId | undefined {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^[1-9]\d*$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function firstString(
  ...values: Array<string | undefined>
): string | undefined {
  return values.find((value) => value !== undefined);
}

function scalarString(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") {
    return undefined;
  }
  const normalized = String(value).trim();
  return normalized || undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
