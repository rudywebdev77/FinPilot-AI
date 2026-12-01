const { execSync } = require("child_process");
const net = require("net");

const port = Number(process.argv[2] || 3000);

function getListeningPidsWindows(targetPort) {
  try {
    const output = execSync("netstat -ano", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const pids = new Set();
    for (const line of output.split(/\r?\n/)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 5) continue;
      const [proto, localAddr, , state, pidStr] = parts;
      if (proto !== "TCP") continue;
      if (state !== "LISTENING") continue;
      if (!localAddr.endsWith(`:${targetPort}`)) continue;
      const pid = Number(pidStr);
      if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && pid !== process.ppid) {
        pids.add(pid);
      }
    }
    return [...pids];
  } catch {
    return [];
  }
}

function getListeningPidsUnix(targetPort) {
  try {
    const output = execSync(`lsof -ti tcp:${targetPort} -sTCP:LISTEN`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return output
      .split(/\r?\n/)
      .map((s) => Number(s.trim()))
      .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid && pid !== process.ppid);
  } catch {
    return [];
  }
}

function killPid(pid) {
  try {
    if (process.platform === "win32") {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" });
    } else {
      process.kill(pid, "SIGKILL");
    }
    return true;
  } catch {
    return false;
  }
}

function isPortFree(targetPort) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once("error", () => resolve(false))
      .once("listening", () => {
        tester.close(() => resolve(true));
      })
      .listen(targetPort);
  });
}

async function main() {
  const pids =
    process.platform === "win32"
      ? getListeningPidsWindows(port)
      : getListeningPidsUnix(port);

  if (pids.length > 0) {
    console.log(`Freeing port ${port} (stopping PID: ${pids.join(", ")})...`);
    for (const pid of pids) {
      killPid(pid);
    }
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      if (await isPortFree(port)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
  }
}

main().catch(() => process.exit(0));
