module.exports = {
  apps: [{
    name: 'feast-api',
    cwd: __dirname,
    script: 'index.js',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    time: true,
    env: { NODE_ENV: 'production' }
  }]
}
