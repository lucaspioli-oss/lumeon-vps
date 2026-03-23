/**
 * Character-in-Room Render Pipeline
 *
 * Orchestrates RunPod GPU rendering of a character inside a room template.
 * Flow: try pods in order → start pod → setup → SCP files → Blender Cycles GPU → FFmpeg → SCP back → update DB
 *
 * Supports multiple pods — tries each one before retrying.
 * Renders are cached globally per (templateId, characterId) combo.
 * Progress is tracked via PROGRESS: lines in Blender stdout.
 */

import { prisma } from "@/lib/db";
import { runpodGraphQL, getPodInfo } from "@/lib/runpod";

// ─── Pod pool (add new pod IDs here) ─────────────────────

const POD_IDS: string[] = [
  process.env.RUNPOD_POD_ID || "cife6jcbjjamcs",
  "82m8r3pqzgcput",
];

const SSH_KEY = "/home/ubuntu/.ssh/id_ed25519";
const BLENDER_LIB = "/workspace/blender-5.0.1-linux-x64/lib";
const BLENDER_BIN = "/workspace/blender-5.0.1-linux-x64/blender";
const BLENDER_CMD = `LD_LIBRARY_PATH=${BLENDER_LIB} ${BLENDER_BIN}`;
const ASSETS_DIR = "/home/ubuntu/lumeon/assets";
const RENDERS_DIR = "/home/ubuntu/lumeon/assets/rooms/renders";
const SPOT_BID = 0.40;

// ─── Cycles render config ────────────────────────────────
const TARGET_FPS = 12;
const CYCLES_SAMPLES = 64;
const RESOLUTION = 1024;
const SECS_PER_FRAME = 6; // Median from Cycles 64smp tests

function log(step: string, msg: string) {
  console.log(`[RenderPipeline][${step}] ${msg}`);
}

function logError(step: string, msg: string) {
  console.error(`[RenderPipeline][${step}] ✗ ${msg}`);
}

// ─── SSH helpers ──────────────────────────────────────────

interface PodConnection {
  podId: string;
  ip: string;
  port: number;
}

async function getPodSSH(podId: string): Promise<PodConnection | null> {
  const result = await runpodGraphQL(`
    query {
      pod(input: { podId: "${podId}" }) {
        id
        desiredStatus
        runtime {
          uptimeInSeconds
          ports { ip isIpPublic privatePort publicPort type }
        }
      }
    }
  `);

  const pod = result?.data?.pod;
  if (!pod?.runtime) return null;

  const sshPort = pod.runtime.ports?.find(
    (p: { privatePort: number; isIpPublic: boolean }) => p.privatePort === 22 && p.isIpPublic
  );
  if (!sshPort) return null;

  return { podId, ip: sshPort.ip, port: sshPort.publicPort };
}

function sshCmd(conn: PodConnection, cmd: string): string {
  return `ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 -i ${SSH_KEY} -p ${conn.port} root@${conn.ip} '${cmd.replace(/'/g, "'\\''")}'`;
}

function scpTo(conn: PodConnection, local: string, remote: string): string {
  return `scp -o StrictHostKeyChecking=no -i ${SSH_KEY} -P ${conn.port} "${local}" root@${conn.ip}:${remote}`;
}

function scpFrom(conn: PodConnection, remote: string, local: string): string {
  return `scp -o StrictHostKeyChecking=no -i ${SSH_KEY} -P ${conn.port} root@${conn.ip}:${remote} "${local}"`;
}

// ─── Pod busy check ──────────────────────────────────────

async function isPodBusy(conn: PodConnection): Promise<boolean> {
  try {
    const result = await exec(sshCmd(conn, "pgrep -x blender > /dev/null 2>&1 && echo BUSY || echo FREE"));
    const isBusy = result.stdout.includes("BUSY");
    if (isBusy) {
      log("Pod", `Pod ${conn.podId} has Blender already running — BUSY`);
    }
    return isBusy;
  } catch {
    // If we can't check, assume it's free (better to try than skip)
    return false;
  }
}

// ─── Pod lifecycle ────────────────────────────────────────

async function tryStartPod(podId: string): Promise<boolean> {
  log("Pod", `Checking pod ${podId}...`);
  const pod = await getPodInfo(podId);

  if (!pod) {
    logError("Pod", `Pod ${podId} not found — skipping`);
    return false;
  }

  log("Pod", `Pod ${podId}: desiredStatus=${pod.desiredStatus}, runtime=${pod.runtime ? "UP" : "DOWN"}, name=${pod.name}`);

  if (pod.desiredStatus === "RUNNING" && pod.runtime) {
    log("Pod", `Pod ${podId} already running — reusing ✓`);
    return true;
  }

  if (pod.desiredStatus === "RUNNING" && !pod.runtime) {
    log("Pod", `Pod ${podId} is starting up, waiting...`);
  } else {
    log("Pod", `Pod ${podId} is ${pod.desiredStatus} — starting with spot bid $${SPOT_BID}/hr...`);
    const startResult = await runpodGraphQL(`
      mutation {
        podBidResume(input: { podId: "${podId}", gpuCount: 1, bidPerGpu: ${SPOT_BID} }) {
          id desiredStatus
        }
      }
    `);
    const resumeData = startResult?.data?.podBidResume;
    if (!resumeData) {
      logError("Pod", `Pod ${podId} spot bid failed (no GPU available at $${SPOT_BID}/hr) — response: ${JSON.stringify(startResult?.data)}`);
      return false;
    }
    log("Pod", `Pod ${podId} spot bid accepted — desiredStatus: ${resumeData.desiredStatus}`);
  }

  // Wait for pod to be ready (max 3 min per pod)
  const maxWait = 36; // 36 × 5s = 3 min
  for (let i = 0; i < maxWait; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const info = await getPodInfo(podId);
    if (info?.runtime) {
      log("Pod", `Pod ${podId} ready after ${(i + 1) * 5}s ✓`);
      return true;
    }
    if (i % 6 === 5) {
      log("Pod", `Pod ${podId} still starting... (${(i + 1) * 5}s elapsed)`);
    }
  }

  logError("Pod", `Pod ${podId} failed to start within 3 minutes — giving up on this pod`);
  return false;
}

async function createDynamicPod(): Promise<PodConnection | null> {
  log("DynamicPod", "All fixed pods failed — creating a new spot pod on-the-fly...");
  try {
    const result = await runpodGraphQL(`
      mutation {
        podRentInterruptable(input: {
          bidPerGpu: ${SPOT_BID}
          cloudType: SECURE
          gpuCount: 1
          volumeInGb: 5
          containerDiskInGb: 20
          minVcpuCount: 2
          minMemoryInGb: 15
          gpuTypeId: "NVIDIA GeForce RTX 4090"
          name: "lumeon-render-dynamic"
          imageName: "runpod/pytorch:2.1.0-py3.10-cuda11.8.0-devel-ubuntu22.04"
          startSsh: true
          ports: "22/tcp"
          volumeMountPath: "/workspace"
          supportPublicIp: true
        }) { id desiredStatus }
      }
    `);

    const pod = result?.data?.podRentInterruptable;
    if (!pod?.id) {
      logError("DynamicPod", `Failed to create pod — response: ${JSON.stringify(result?.data)}`);
      return null;
    }

    log("DynamicPod", `Created dynamic pod ${pod.id} ✓ — waiting for SSH...`);

    // Wait for pod to be ready (max 3 min)
    const maxWait = 36;
    for (let i = 0; i < maxWait; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const conn = await getPodSSH(pod.id);
      if (conn) {
        log("DynamicPod", `Dynamic pod ${pod.id} SSH ready ✓ (${conn.ip}:${conn.port})`);
        return conn;
      }
      if (i % 6 === 5) {
        log("DynamicPod", `Dynamic pod ${pod.id} still starting... (${(i + 1) * 5}s elapsed)`);
      }
    }

    logError("DynamicPod", `Dynamic pod ${pod.id} SSH never became available — terminating`);
    await terminatePod(pod.id);
    return null;
  } catch (err) {
    logError("DynamicPod", `Failed to create dynamic pod: ${err}`);
    return null;
  }
}

async function ensureAnyPodRunning(): Promise<PodConnection | null> {
  log("Pool", `Trying ${POD_IDS.length} pods: [${POD_IDS.join(", ")}]`);

  for (let i = 0; i < POD_IDS.length; i++) {
    const podId = POD_IDS[i];
    log("Pool", `── Trying pod ${i + 1}/${POD_IDS.length}: ${podId}`);

    const started = await tryStartPod(podId);
    if (!started) {
      log("Pool", `── Pod ${podId} unavailable, trying next...`);
      continue;
    }

    const conn = await getPodSSH(podId);
    if (!conn) {
      logError("Pool", `── Pod ${podId} started but SSH not available — trying next...`);
      continue;
    }

    // Check if this pod is already running a Blender render
    const busy = await isPodBusy(conn);
    if (busy) {
      log("Pool", `── Pod ${podId} is busy with another render — trying next...`);
      continue;
    }

    log("Pool", `── Pod ${podId} connected & free ✓ (${conn.ip}:${conn.port})`);
    return conn;
  }

  // Fallback: create a new pod dynamically
  log("Pool", `All ${POD_IDS.length} fixed pods failed or busy — trying dynamic pod creation...`);
  return createDynamicPod();
}

async function stopPod(podId: string): Promise<void> {
  log("Pod", `Stopping pod ${podId}...`);
  try {
    const result = await runpodGraphQL(`
      mutation {
        podStop(input: { podId: "${podId}" }) {
          id desiredStatus
        }
      }
    `);
    const stopped = result?.data?.podStop;
    if (stopped) {
      log("Pod", `Pod ${podId} stopped ✓ (desiredStatus: ${stopped.desiredStatus})`);
    } else {
      logError("Pod", `Pod ${podId} stop response unexpected: ${JSON.stringify(result?.data)}`);
    }
  } catch (err) {
    logError("Pod", `Failed to stop pod ${podId}: ${err}`);
  }
}

async function terminatePod(podId: string): Promise<void> {
  log("Pod", `Terminating pod ${podId} (dynamic cleanup)...`);
  try {
    await runpodGraphQL(`
      mutation {
        podTerminate(input: { podId: "${podId}" })
      }
    `);
    log("Pod", `Pod ${podId} terminated ✓`);
  } catch (err) {
    logError("Pod", `Failed to terminate pod ${podId}: ${err}`);
  }
}

// ─── Shell exec helper ────────────────────────────────────

async function exec(cmd: string): Promise<{ stdout: string; stderr: string; code: number }> {
  const { exec: nodeExec } = await import("child_process");
  const { promisify } = await import("util");
  const execAsync = promisify(nodeExec);

  try {
    const { stdout, stderr } = await execAsync(cmd, {
      timeout: 1_200_000, // 20 min
      maxBuffer: 10 * 1024 * 1024,
    });
    return { stdout: stdout || "", stderr: stderr || "", code: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number };
    return {
      stdout: e.stdout || "",
      stderr: e.stderr || "",
      code: e.code || 1,
    };
  }
}

// ─── Retry config ─────────────────────────────────────────

const MAX_RETRIES = 3;
const RETRY_DELAYS = [15_000, 30_000, 60_000]; // 15s, 30s, 1min

// ─── Single render attempt ────────────────────────────────

async function executeRender(
  templateId: string,
  characterId: string,
  renderCacheId: string,
  usedPodIds?: Set<string>,
): Promise<{ success: true; outputUrl: string; durationSec: number } | { success: false; error: string }> {
  const startTime = Date.now();
  const elapsed = () => `${Math.round((Date.now() - startTime) / 1000)}s`;

  // Step 1: Fetch template + character data
  log("DB", "Fetching template and character from database...");
  const [template, character] = await Promise.all([
    prisma.roomTemplate.findUnique({ where: { id: templateId } }),
    prisma.characterTemplate.findUnique({ where: { id: characterId } }),
  ]);

  if (!template || !character) {
    throw new Error("Template or character not found");
  }

  if (!template.blendFile || !character.blendFile) {
    throw new Error(`Missing blendFile — template: ${template.blendFile || "NULL"}, character: ${character.blendFile || "NULL"}`);
  }

  const templateBlend = `${ASSETS_DIR}/blender/templates/${template.blendFile}`;
  const characterBlend = `${ASSETS_DIR}/blender/library/${character.blendFile}`;
  const scriptPath = `${ASSETS_DIR}/blender/scripts/render_character_in_room.py`;
  const outputFilename = `${character.slug}_${template.slug || template.id}.mp4`;
  const outputLocal = `${RENDERS_DIR}/${outputFilename}`;
  const outputUrl = `/rooms/renders/${outputFilename}`;

  // Calculate time-remapped frame count
  const remapFrames = TARGET_FPS < character.fps
    ? Math.ceil(character.frames * TARGET_FPS / character.fps)
    : character.frames;

  log("Init", `Character: ${character.slug} (${character.name}) | Template: ${template.slug || template.name}`);
  log("Init", `Blend files: template=${template.blendFile}, character=${character.blendFile}`);
  log("Init", `Frames: ${character.frames} @ ${character.fps}fps → ${remapFrames} frames @ ${TARGET_FPS}fps`);
  log("Init", `SpawnZ: ${character.spawnZ}, SpawnRotZ: ${character.spawnRotZ}, Samples: ${CYCLES_SAMPLES}`);

  // Helper to update stage in DB
  const setStage = (stage: string) =>
    prisma.roomCharacterRender.update({
      where: { id: renderCacheId },
      data: { stage },
    }).catch(() => {});

  // Step 2: Get a running pod
  await setStage("gpu_starting");
  log("Pod", `[${elapsed()}] Finding available pod...`);
  const conn = await ensureAnyPodRunning();
  if (!conn) {
    throw new Error("Nenhum pod disponível — todos os pods falharam ao iniciar");
  }
  usedPodIds?.add(conn.podId);
  log("Pod", `[${elapsed()}] Using pod ${conn.podId} at ${conn.ip}:${conn.port}`);

  // Step 3: Setup pod (install libs + ensure Blender exists)
  await setStage("installing_deps");
  log("Setup", `[${elapsed()}] Installing Blender dependencies on pod...`);
  const REQUIRED_LIBS = "libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libgomp1 libxkbcommon0 libsm6 libice6 libegl1 libgles2 libwayland-client0 libwayland-egl1 libwayland-cursor0 libdecor-0-0 libepoxy0 ffmpeg wget";
  const setupResult = await exec(sshCmd(conn, `apt-get update -qq && apt-get install -y -qq ${REQUIRED_LIBS}`));
  if (setupResult.code !== 0) {
    log("Setup", `[${elapsed()}] Setup warnings: ${setupResult.stderr.slice(-200)}`);
  } else {
    log("Setup", `[${elapsed()}] Dependencies installed ✓`);
  }

  // Step 3b: Ensure Blender is installed on the pod
  const blenderCheck = await exec(sshCmd(conn, `test -f ${BLENDER_BIN} && echo EXISTS || echo MISSING`));
  if (blenderCheck.stdout.includes("MISSING")) {
    log("Setup", `[${elapsed()}] Blender not found on pod — downloading and installing...`);
    const BLENDER_URL = "https://mirror.clarkson.edu/blender/release/Blender5.0/blender-5.0.1-linux-x64.tar.xz";
    const installResult = await exec(sshCmd(conn, `cd /workspace && wget -q ${BLENDER_URL} && tar xf blender-5.0.1-linux-x64.tar.xz && rm blender-5.0.1-linux-x64.tar.xz && echo BLENDER_OK`));
    if (!installResult.stdout.includes("BLENDER_OK")) {
      throw new Error(`Falha ao instalar Blender no pod: ${installResult.stderr.slice(-300)}`);
    }
    log("Setup", `[${elapsed()}] Blender 5.0.1 installed on pod ✓`);
  } else {
    log("Setup", `[${elapsed()}] Blender already installed ✓`);
  }

  // Step 4: Create workspace directories (clean render_output to avoid leftover frames from previous renders)
  log("Setup", `[${elapsed()}] Creating workspace directories (clearing previous render frames)...`);
  await exec(sshCmd(conn, "mkdir -p /workspace/templates /workspace/library /workspace/scripts && rm -rf /workspace/render_output && mkdir -p /workspace/render_output"));

  // Step 5: SCP files to pod
  await setStage("uploading");
  log("Upload", `[${elapsed()}] Uploading 3 files to pod...`);
  const uploads = await Promise.all([
    exec(scpTo(conn, templateBlend, "/workspace/templates/")),
    exec(scpTo(conn, characterBlend, "/workspace/library/")),
    exec(scpTo(conn, scriptPath, "/workspace/scripts/")),
  ]);

  const uploadNames = ["template.blend", "character.blend", "render_script.py"];
  for (let i = 0; i < uploads.length; i++) {
    if (uploads[i].code !== 0) {
      throw new Error(`Upload ${uploadNames[i]} falhou: ${uploads[i].stderr.slice(-200)}`);
    }
    log("Upload", `[${elapsed()}] ${uploadNames[i]} ✓`);
  }

  // Step 6: Run Blender Cycles render in background with progress tracking
  await setStage("rendering");
  log("Blender", `[${elapsed()}] Starting Blender Cycles GPU render (${remapFrames} frames, ${CYCLES_SAMPLES} samples)...`);

  // Update DB with total frames before starting
  await prisma.roomCharacterRender.update({
    where: { id: renderCacheId },
    data: {
      stage: "rendering",
      totalFrames: remapFrames,
      estimatedDurationSec: remapFrames * SECS_PER_FRAME,
      currentFrame: 0,
    },
  }).catch(() => {});

  const collectionHint = (character.collectionHint || "").replace(/"/g, '\\"');
  const blenderArgs = [
    `--character=/workspace/library/${character.blendFile}`,
    `--output=/workspace/render_output`,
    `--frames=${character.frames}`,
    `--fps=${character.fps}`,
    `--spawn-z=${character.spawnZ}`,
    `--spawn-rot-z=${character.spawnRotZ}`,
    `--collection-hint="${collectionHint}"`,
    `--resolution=${RESOLUTION}`,
    `--samples=${CYCLES_SAMPLES}`,
    `--target-fps=${TARGET_FPS}`,
  ].join(" ");

  // Launch Blender fully detached from SSH session.
  // Key: setsid creates new session, < /dev/null closes stdin, > /dev/null detaches stdout/stderr
  // so SSH can return immediately without waiting for Blender to finish.
  const launchCmd = `export LD_LIBRARY_PATH=${BLENDER_LIB} && setsid ${BLENDER_BIN} -b /workspace/templates/${template.blendFile} -P /workspace/scripts/render_character_in_room.py -- ${blenderArgs} > /workspace/blender.log 2>&1 < /dev/null & echo $! > /workspace/blender.pid && echo PID_WRITTEN`;
  const launchResult = await exec(sshCmd(conn, launchCmd));
  if (!launchResult.stdout.includes("PID_WRITTEN")) {
    log("Blender", `[${elapsed()}] Launch output: ${launchResult.stdout.slice(-200)}`);
    log("Blender", `[${elapsed()}] Launch stderr: ${launchResult.stderr.slice(-200)}`);
  }

  // Read PID from file (retry a few times in case of race)
  let blenderPid = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    const pidResult = await exec(sshCmd(conn, "cat /workspace/blender.pid 2>/dev/null"));
    const pid = pidResult.stdout.trim();
    if (pid && /^\d+$/.test(pid)) {
      blenderPid = pid;
      break;
    }
    if (attempt >= 3) {
      log("Blender", `[${elapsed()}] PID not found yet (attempt ${attempt + 1}/8)...`);
    }
  }
  if (!blenderPid) {
    throw new Error("Blender não iniciou — PID não encontrado em /workspace/blender.pid após 12s");
  }
  log("Blender", `[${elapsed()}] Blender started with PID ${blenderPid}`);

  // Poll for progress until Blender finishes (max 20 min)
  const maxPollIterations = 240; // 240 × 5s = 20 min
  let blenderFinished = false;
  let lastFrame = 0;

  for (let i = 0; i < maxPollIterations; i++) {
    await new Promise((r) => setTimeout(r, 5000));

    // Check if blender is still running (pgrep is more reliable than kill -0 with setsid)
    const checkResult = await exec(sshCmd(conn, `pgrep -x blender > /dev/null 2>&1 && echo RUNNING || echo DONE`));
    const isRunning = checkResult.stdout.includes("RUNNING");

    // Get current frame — count rendered PNG files (most reliable)
    const progressResult = await exec(sshCmd(conn, `ls /workspace/render_output/frame_*.png 2>/dev/null | wc -l`));
    const currentFrame = parseInt(progressResult.stdout.trim()) || 0;

    if (currentFrame > lastFrame) {
      lastFrame = currentFrame;
      log("Blender", `[${elapsed()}] Progress: ${currentFrame}/${remapFrames} frames`);

      // Update DB with progress
      await prisma.roomCharacterRender.update({
        where: { id: renderCacheId },
        data: { currentFrame },
      }).catch(() => {});
    }

    if (!isRunning) {
      blenderFinished = true;
      log("Blender", `[${elapsed()}] Blender process finished`);
      break;
    }
  }

  if (!blenderFinished) {
    // Kill any stuck blender process
    await exec(sshCmd(conn, `pkill -9 -x blender 2>/dev/null`));
    throw new Error(`Blender timeout após 20 minutos (frame ${lastFrame}/${remapFrames})`);
  }

  // Check exit status from log
  const tailResult = await exec(sshCmd(conn, "tail -20 /workspace/blender.log"));
  const logTail = tailResult.stdout;

  // Save full Blender log locally for debugging
  const blenderLogLocal = `${ASSETS_DIR}/blender/logs/${outputFilename.replace(".mp4", "")}_blender.log`;
  try {
    await exec(`mkdir -p ${ASSETS_DIR}/blender/logs`);
    await exec(scpFrom(conn, "/workspace/blender.log", blenderLogLocal));
    log("Blender", `[${elapsed()}] Blender log saved to ${blenderLogLocal}`);
  } catch {
    log("Blender", `[${elapsed()}] Warning: could not save blender log locally`);
  }

  if (!logTail.includes("CYCLES RENDER COMPLETE")) {
    logError("Blender", `[${elapsed()}] Blender may have failed — last output:\n${logTail.slice(-500)}`);
    throw new Error(`Blender falhou: ${logTail.slice(-300)}`);
  }

  log("Blender", `[${elapsed()}] Blender Cycles render complete ✓ (${lastFrame} frames)`);

  // Step 7: FFmpeg — combine frames into MP4 (output redirected to avoid OOM)
  await setStage("encoding");
  log("FFmpeg", `[${elapsed()}] Encoding frames to MP4 (framerate: ${TARGET_FPS})...`);
  const ffmpegCmd = [
    "ffmpeg -y",
    `-framerate ${TARGET_FPS}`,
    `-start_number 1`,
    `-i /workspace/render_output/frame_%04d.png`,
    `-c:v libx264 -crf 18 -pix_fmt yuv420p`,
    `/workspace/render_output/output.mp4`,
    `> /workspace/ffmpeg.log 2>&1; echo EXIT_CODE:$?`,
  ].join(" ");

  const ffmpegResult = await exec(sshCmd(conn, ffmpegCmd));
  const ffmpegExitCode = ffmpegResult.stdout.includes("EXIT_CODE:0") ? 0 : 1;

  if (ffmpegExitCode !== 0) {
    const tailResult = await exec(sshCmd(conn, "tail -20 /workspace/ffmpeg.log"));
    const logTail = tailResult.stdout.slice(-500);
    logError("FFmpeg", `[${elapsed()}] FFmpeg failed — last 500 chars:\n${logTail}`);
    throw new Error(`FFmpeg falhou: ${logTail.slice(-300)}`);
  }

  log("FFmpeg", `[${elapsed()}] MP4 encoded ✓`);

  // Step 8: Download MP4
  await setStage("downloading");
  log("Download", `[${elapsed()}] Downloading output.mp4 to ${outputLocal}...`);
  const downloadResult = await exec(scpFrom(conn, "/workspace/render_output/output.mp4", outputLocal));
  if (downloadResult.code !== 0) {
    throw new Error(`Download falhou: ${downloadResult.stderr.slice(-200)}`);
  }
  log("Download", `[${elapsed()}] Download complete ✓`);

  // Step 9: Clean up remote
  log("Cleanup", `[${elapsed()}] Cleaning remote render_output...`);
  await exec(sshCmd(conn, "rm -rf /workspace/render_output/*"));

  const durationSec = Math.round((Date.now() - startTime) / 1000);

  // Step 10: Update render cache
  log("DB", `[${elapsed()}] Updating render cache → completed`);
  await prisma.roomCharacterRender.update({
    where: { id: renderCacheId },
    data: {
      status: "completed",
      outputUrl,
      errorMessage: null,
    },
  });

  // Step 11: Update RenderJob with duration/cost
  const costCents = Math.round((durationSec / 3600) * 40);
  await prisma.renderJob.updateMany({
    where: {
      templateFile: template.blendFile || template.slug || template.name,
      status: "pending",
    },
    data: {
      status: "completed",
      durationSec,
      costCents,
      outputUrl,
      gpuType: "RTX 4090",
      podId: conn.podId,
      startedAt: new Date(startTime),
      completedAt: new Date(),
    },
  });

  log("Done", `✓ Render completo! ${outputUrl} | ${durationSec}s | $${(costCents / 100).toFixed(2)} | Pod: ${conn.podId}`);
  return { success: true, outputUrl, durationSec };
}

// ─── Main render function (with retry) ───────────────────

export async function triggerCharacterRender(
  templateId: string,
  characterId: string,
  renderCacheId: string,
) {
  log("Start", `════════════════════════════════════════`);
  log("Start", `Render triggered: templateId=${templateId}, characterId=${characterId}, cacheId=${renderCacheId}`);
  log("Start", `Pod pool: ${POD_IDS.length} pods available`);
  log("Start", `════════════════════════════════════════`);

  // Atomic claim — only one concurrent caller can set status to "rendering"
  const claimed = await prisma.roomCharacterRender.updateMany({
    where: { id: renderCacheId, status: { not: "rendering" } },
    data: { status: "rendering", errorMessage: null },
  }).catch(() => ({ count: 0 }));

  if (!claimed || claimed.count === 0) {
    log("Start", "Render already in progress for this combo — skipping duplicate");
    return;
  }

  // Track which pod was used so we can stop it in finally
  const usedPodIds = new Set<string>();

  try {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      log("Retry", `─── Attempt ${attempt}/${MAX_RETRIES} ───`);
      const result = await executeRender(templateId, characterId, renderCacheId, usedPodIds);
      return result;
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logError("Retry", `Attempt ${attempt}/${MAX_RETRIES} failed: ${errMsg}`);

      if (attempt < MAX_RETRIES) {
        const delay = RETRY_DELAYS[attempt - 1] || 60_000;
        log("Retry", `Waiting ${delay / 1000}s before next attempt...`);

        await prisma.roomCharacterRender.update({
          where: { id: renderCacheId },
          data: {
            status: "rendering",
            errorMessage: `Tentativa ${attempt}/${MAX_RETRIES} falhou: ${errMsg.slice(0, 300)}. Tentando novamente...`,
          },
        }).catch(() => {});

        await new Promise((r) => setTimeout(r, delay));
      } else {
        logError("Retry", `═══ All ${MAX_RETRIES} attempts failed ═══`);

        await prisma.roomCharacterRender.update({
          where: { id: renderCacheId },
          data: {
            status: "failed",
            errorMessage: `Falhou após ${MAX_RETRIES} tentativas: ${errMsg.slice(0, 400)}`,
          },
        }).catch(() => {});

        await prisma.renderJob.updateMany({
          where: { status: "pending" },
          data: {
            status: "failed",
            errorMessage: errMsg.slice(0, 500),
            completedAt: new Date(),
          },
        }).catch(() => {});

        return { success: false, error: errMsg };
      }
    }
  }
  } finally {
    // Always stop/terminate all pods that were used
    if (usedPodIds.size > 0) {
      log("Shutdown", `Cleaning up ${usedPodIds.size} pod(s) used during render...`);
      for (const podId of usedPodIds) {
        if (POD_IDS.includes(podId)) {
          // Fixed pod — just stop (keep for reuse)
          await stopPod(podId);
        } else {
          // Dynamic pod — terminate (delete entirely)
          await terminatePod(podId);
        }
      }
      log("Shutdown", `All pods cleaned up ✓`);
    }
  }
}
