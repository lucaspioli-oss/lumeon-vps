import fs from "fs";
import path from "path";

/**
 * Single-instance leader lock for the WhatsApp connection.
 *
 * WHY THIS EXISTS — root cause of the recurring "respostas duplicadas":
 * The app runs blue/green (dirs lumeon-a:3000 / lumeon-b:3001) for zero-downtime
 * deploys. Each dir keeps its OWN whatsapp-session (it is excluded from the
 * deploy rsync), and each is a valid linked device on the SAME WhatsApp account.
 * Without coordination, the freshly-started instance connects Baileys WHILE the
 * old one is still connected (deploy overlap), or an orphaned / manually-started
 * process lingers — and BOTH receive every inbound message and reply, so the
 * user gets the same answer twice. The per-process in-memory dedup
 * (`processedMessageIds`) cannot see across processes, so it never helped.
 *
 * This lock guarantees AT MOST ONE process connects WhatsApp at a time across
 * the whole host. Effects:
 *  - Deploy overlap: the NEW instance becomes a follower and does NOT connect
 *    while the old leader is alive → no duplicates during the handoff window.
 *  - Orphaned / manually-started extra instance: it stays a follower → harmless.
 *  - Leader dies (deploy kills it, crash): the lock becomes stale and a
 *    follower takes over and connects.
 *
 * The lock file lives in the PARENT of the working dir (shared by lumeon-a and
 * lumeon-b, and by an emergency start from /home/ubuntu/lumeon) so every app
 * process contends on the SAME file. It is crash-safe: a stale lock (holder
 * process dead, or PID reused) is detected and stolen.
 */

const LOCK_PATH = path.join(path.dirname(process.cwd()), ".lumeon-whatsapp-leader.lock");
const HEARTBEAT_MS = 30_000; // refresh the lock's mtime while we hold it
const STALE_AFTER_MS = 90_000; // a lock not refreshed in 90s is treated as dead (PID-reuse safety net)

interface LockInfo {
  pid: number;
  startedAt: number;
  dir: string;
}

let holdsLock = false;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

function readLock(): LockInfo | null {
  try {
    return JSON.parse(fs.readFileSync(LOCK_PATH, "utf-8")) as LockInfo;
  } catch {
    return null;
  }
}

/** True if a process with this PID is currently alive. */
function pidAlive(pid: number): boolean {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // ESRCH = no such process (dead). EPERM = exists but we can't signal it (alive).
    return (err as NodeJS.ErrnoException)?.code === "EPERM";
  }
}

function writeOurLock(): void {
  const info: LockInfo = { pid: process.pid, startedAt: Date.now(), dir: process.cwd() };
  fs.writeFileSync(LOCK_PATH, JSON.stringify(info));
}

function startHeartbeat(): void {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (!holdsLock) return;
    try {
      const cur = readLock();
      // Someone stole the lock from under us — step down.
      if (cur && cur.pid !== process.pid) {
        holdsLock = false;
        stopHeartbeat();
        return;
      }
      writeOurLock(); // refresh mtime + content
    } catch {
      /* best effort */
    }
  }, HEARTBEAT_MS);
  if (typeof heartbeatTimer.unref === "function") heartbeatTimer.unref();
}

function stopHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

/**
 * Try to become the WhatsApp leader. Returns true if THIS process now holds
 * the lock. Safe to call repeatedly (followers poll this to take over).
 */
export function tryAcquireLeadership(): boolean {
  if (holdsLock) return true;
  try {
    // Atomic create — succeeds only if no lock file exists yet.
    const fd = fs.openSync(LOCK_PATH, "wx");
    fs.writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: Date.now(), dir: process.cwd() }));
    fs.closeSync(fd);
    holdsLock = true;
    startHeartbeat();
    return true;
  } catch {
    // Lock file already exists — decide whether the current holder is alive.
    const cur = readLock();
    if (!cur) {
      // Corrupt / unreadable lock — steal it.
      return steal();
    }
    if (cur.pid === process.pid) {
      holdsLock = true;
      startHeartbeat();
      return true;
    }
    let stale = !pidAlive(cur.pid);
    if (!stale) {
      // Secondary net for PID reuse: if the holder hasn't refreshed in a while,
      // the live PID is almost certainly a different, unrelated process.
      try {
        const mtimeMs = fs.statSync(LOCK_PATH).mtimeMs;
        if (Date.now() - mtimeMs > STALE_AFTER_MS) stale = true;
      } catch {
        /* ignore */
      }
    }
    return stale ? steal() : false;
  }
}

function steal(): boolean {
  try {
    writeOurLock();
    holdsLock = true;
    startHeartbeat();
    return true;
  } catch {
    return false;
  }
}

export function isWhatsAppLeader(): boolean {
  return holdsLock;
}

/** Release the lock (best effort). Call on graceful shutdown so a redeploy can take over instantly. */
export function releaseLeadership(): void {
  stopHeartbeat();
  if (!holdsLock) return;
  holdsLock = false;
  try {
    const cur = readLock();
    if (cur && cur.pid === process.pid) fs.unlinkSync(LOCK_PATH);
  } catch {
    /* best effort */
  }
}
