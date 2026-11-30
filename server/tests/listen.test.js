const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

// Starts src/index.js as a real process on a free port and resolves when it prints the
// address it listens on
function startServer(extraEnv = {}) {
  const proc = spawn(process.execPath, [path.join(__dirname, '../src/index.js')], {
    env: { PATH: process.env.PATH, NODE_ENV: 'test', DB_PATH: ':memory:', JWT_SECRET: 'x', PORT: '0', ...extraEnv },
  });
  const output = { stdout: '', stderr: '' };
  proc.stdout.on('data', (chunk) => (output.stdout += chunk));
  proc.stderr.on('data', (chunk) => (output.stderr += chunk));

  const started = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no start message:\n${output.stdout}${output.stderr}`)), 10_000);
    proc.stdout.on('data', () => {
      const match = output.stdout.match(/Server running on http:\/\/(\S+):(\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve({ host: match[1], port: Number(match[2]) });
      }
    });
    proc.on('exit', (code) => reject(new Error(`exited with ${code}:\n${output.stderr}`)));
  });
  return { proc, output, started };
}

// Waits until the process has written the text (stdout and stderr arrive separately)
async function waitForOutput(output, stream, text) {
  for (let i = 0; i < 50 && !output[stream].includes(text); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return output[stream];
}

// Resolves true if a TCP connection to address:port opens, false if it is refused
function canConnect(address, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: address, port, timeout: 2000 });
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const interfaces = Object.values(os.networkInterfaces()).flat();
// An IPv4 address of this machine on a real network, if there is one (CI and laptops have one)
const networkAddress = interfaces.find((i) => i.family === 'IPv4' && !i.internal)?.address;
const hasIpv6Loopback = interfaces.some((i) => i.address === '::1');

// Tests that need a network address or IPv6 are reported as skipped on a machine without
// them, instead of passing without checking anything
const describeIf = (condition) => (condition ? describe : describe.skip);

let running;

afterEach(() => {
  running?.proc.kill();
  running = null;
});

test('by default the API listens on 127.0.0.1 only (F-07)', async () => {
  running = startServer();
  const { host, port } = await running.started;

  expect(host).toBe('127.0.0.1');
  const res = await fetch(`http://127.0.0.1:${port}/api/health`);
  expect(res.status).toBe(200);
  expect(running.output.stderr).not.toContain('other devices on the network');
});


test('HOST=0.0.0.0 opens the API to the network on purpose, with a warning', async () => {
  running = startServer({ HOST: '0.0.0.0' });
  const { host, port } = await running.started;

  expect(host).toBe('0.0.0.0');
  expect(await canConnect('127.0.0.1', port)).toBe(true);
  expect(await waitForOutput(running.output, 'stderr', 'HOST is 0.0.0.0')).toContain(
    'HOST is 0.0.0.0: other devices on the network can reach the API.'
  );
});

describeIf(networkAddress)('from another device (needs a network address)', () => {
  test('by default other devices cannot connect', async () => {
    running = startServer();
    const { port } = await running.started;

    expect(await canConnect('127.0.0.1', port)).toBe(true);
    expect(await canConnect(networkAddress, port)).toBe(false);
  });

  test('with HOST=0.0.0.0 other devices can connect', async () => {
    running = startServer({ HOST: '0.0.0.0' });
    const { port } = await running.started;

    expect(await canConnect(networkAddress, port)).toBe(true);
  });
});

describeIf(hasIpv6Loopback)('IPv6 (needs the ::1 loopback)', () => {
  test('an IPv6 address is shown in brackets and counts as this computer only', async () => {
    running = startServer({ HOST: '::1' });
    const { host, port } = await running.started;

    expect(host).toBe('[::1]');
    expect(await canConnect('::1', port)).toBe(true);
    expect(running.output.stderr).not.toContain('other devices on the network');
  });
});
