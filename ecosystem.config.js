const fs = require('fs');
const path = require('path');

// Determine base application directory.
// In production, bind PM2 to /var/www/salesmanpro/current so workers never retain a retired release path.
const PROD_CURRENT = '/var/www/salesmanpro/current';
const defaultAppDir = fs.existsSync(path.join(__dirname, 'server.js'))
  ? path.resolve(__dirname)
  : (fs.existsSync(path.join(__dirname, '..', 'server.js')) ? path.resolve(__dirname, '..') : path.resolve(__dirname));

const APP_DIR = (fs.existsSync(PROD_CURRENT) && fs.existsSync(path.join(PROD_CURRENT, 'server.js')))
  ? PROD_CURRENT
  : defaultAppDir;

const isStandalone = fs.existsSync(path.join(APP_DIR, 'server.js'));
const aliasScript = path.join(APP_DIR, 'dist-worker', 'workers', 'resolve-alias.js');

/**
 * Robust zero-dependency .env parser.
 * Reads environment variables from shared and local .env files and ensures
 * they are available to PM2 cluster instances and background worker processes.
 */
function loadDotEnv(envPath) {
  const env = {};
  if (fs.existsSync(envPath)) {
    try {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const idx = trimmed.indexOf('=');
        if (idx > 0) {
          const key = trimmed.slice(0, idx).trim();
          let val = trimmed.slice(idx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          env[key] = val;
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    } catch (err) {
      console.warn('[ecosystem] Warning reading .env from', envPath, err.message);
    }
  }
  return env;
}

const sharedEnv = loadDotEnv('/var/www/salesmanpro/shared/.env');
const localEnv = loadDotEnv(path.join(APP_DIR, '.env'));
const baseEnv = {
  ...sharedEnv,
  ...localEnv,
  NODE_ENV: 'production',
};

module.exports = {
  apps: [
    {
      name: 'salesmanpro',
      cwd: APP_DIR,
      script: isStandalone ? path.join(APP_DIR, 'server.js') : 'node_modules/.bin/next',
      args: isStandalone ? '' : 'start -p 3000',
      node_args: '--max-old-space-size=2560',
      instances: isStandalone ? 2 : 1,
      exec_mode: isStandalone ? 'cluster' : 'fork',
      env: {
        ...baseEnv,
        PORT: 3000,
      },
      min_uptime: '10s',
      max_memory_restart: '2800M',
      restart_delay: 2000,
      exp_backoff_restart_delay: 500,
      max_restarts: 20,
      autorestart: true,
      kill_timeout: 8000,
      listen_timeout: 15000,
      watch: false,
    },
    {
      name: 'ssl-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'domain-ssl-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=200`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      max_memory_restart: '300M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'whatsapp-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'whatsapp-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=512`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '700M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'ai-job-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'ai-job-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=512`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '700M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'backup-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'backup-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=768`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '1000M',
      autorestart: true,
      kill_timeout: 10000,
      watch: false,
    },
    {
      name: 'ai-workforce-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'ai-workforce-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=768`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '1000M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'mascot-task-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'mascot-task-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=768`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '1000M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'observability-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'observability-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=384`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '500M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'video-transcode-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'video-transcode-runner.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=2048`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
        MEDIA_TRANSCODE_CONCURRENCY: process.env.MEDIA_TRANSCODE_CONCURRENCY || '1',
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '2200M',
      autorestart: true,
      kill_timeout: 60000,
      watch: false,
    },
    {
      name: 'notification-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'notification-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=384`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '500M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'email-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'email-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=384`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '500M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'outreach-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'outreach-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=384`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '500M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'cron-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'cron-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=192`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '256M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
    {
      name: 'analytics-worker',
      cwd: APP_DIR,
      script: path.join(APP_DIR, 'dist-worker', 'workers', 'analytics-worker.js'),
      node_args: `--require ${aliasScript} --max-old-space-size=384`,
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork',
      env: {
        ...baseEnv,
      },
      min_uptime: '15s',
      restart_delay: 5000,
      exp_backoff_restart_delay: 1000,
      max_restarts: 30,
      max_memory_restart: '500M',
      autorestart: true,
      kill_timeout: 5000,
      watch: false,
    },
  ],
};