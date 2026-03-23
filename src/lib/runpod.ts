const RUNPOD_API_KEY = process.env.RUNPOD_API_KEY || "";

// ─── GraphQL Wrapper ────────────────────────────────────────

export async function runpodGraphQL(query: string) {
  const res = await fetch("https://api.runpod.io/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RUNPOD_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
    next: { revalidate: 0 },
  });
  return res.json();
}

// ─── REST Wrapper ───────────────────────────────────────────

export async function runpodREST(path: string, params?: Record<string, string>) {
  const url = new URL(`https://rest.runpod.io/v1${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${RUNPOD_API_KEY}` },
    next: { revalidate: 0 },
  });
  return res.json();
}

// ─── Account Billing ────────────────────────────────────────

export interface RunpodDailyCharge {
  amount: number;
  updatedAt: string;
  podCharges: number;
  diskCharges: number;
  type: string;
}

export interface RunpodSpendDetails {
  gpuComputePerHour: number;
  localStoragePerHour: number;
  networkStoragePerHour: number;
}

export interface RunpodAccountBilling {
  clientBalance: number;
  currentSpendPerHr: number;
  clientLifetimeSpend: number;
  underBalance: boolean;
  creditAlertThreshold: number;
  dailyCharges: RunpodDailyCharge[];
  spendDetails: RunpodSpendDetails;
}

export async function getAccountBilling(): Promise<RunpodAccountBilling | null> {
  if (!RUNPOD_API_KEY) return null;

  try {
    const result = await runpodGraphQL(`
      query {
        myself {
          clientBalance
          currentSpendPerHr
          clientLifetimeSpend
          underBalance
          creditAlertThreshold
          dailyCharges {
            amount
            updatedAt
            podCharges
            diskCharges
            type
          }
          spendDetails {
            gpuComputePerHour
            localStoragePerHour
            networkStoragePerHour
          }
        }
      }
    `);
    return result?.data?.myself ?? null;
  } catch (e) {
    console.error("[RunPod] getAccountBilling error:", e);
    return null;
  }
}

// ─── Pod Billing History (REST) ─────────────────────────────

export interface RunpodPodBillingEntry {
  date: string;
  amount: number;
  timeBilledMs: number;
}

export async function getPodBillingHistory(
  podId: string,
  startTime: string,
  endTime: string,
  bucketSize = "day"
): Promise<RunpodPodBillingEntry[]> {
  if (!RUNPOD_API_KEY) return [];

  try {
    const result = await runpodREST("/billing/pods", {
      podId,
      startTime,
      endTime,
      bucketSize,
    });
    return result?.billingItems ?? result?.data ?? [];
  } catch (e) {
    console.error("[RunPod] getPodBillingHistory error:", e);
    return [];
  }
}

// ─── Pod Info ───────────────────────────────────────────────

export interface RunpodPodInfo {
  id: string;
  name: string;
  desiredStatus: string;
  costPerHr: number;
  adjustedCostPerHr: number;
  runtime: {
    uptimeInSeconds: number;
    gpus: { id: string; gpuUtilPercent: number; memoryUtilPercent: number }[];
  } | null;
}

export async function getPodInfo(podId: string): Promise<RunpodPodInfo | null> {
  if (!RUNPOD_API_KEY) return null;

  try {
    const result = await runpodGraphQL(`
      query {
        pod(input: { podId: "${podId}" }) {
          id
          name
          desiredStatus
          costPerHr
          adjustedCostPerHr
          runtime {
            uptimeInSeconds
            gpus {
              id
              gpuUtilPercent
              memoryUtilPercent
            }
          }
        }
      }
    `);
    return result?.data?.pod ?? null;
  } catch (e) {
    console.error("[RunPod] getPodInfo error:", e);
    return null;
  }
}

// ─── Pods List (for renders page) ───────────────────────────

export async function getPodsStatus() {
  if (!RUNPOD_API_KEY) return null;

  try {
    return await runpodGraphQL(`
      query {
        myself {
          pods {
            id
            name
            desiredStatus
            costPerHr
            adjustedCostPerHr
            runtime {
              uptimeInSeconds
              gpus {
                id
                gpuUtilPercent
                memoryUtilPercent
              }
            }
          }
        }
      }
    `);
  } catch {
    return null;
  }
}
