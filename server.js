// server.js — Express server for the configurator UI
// Launches on first run or --edit. Serves configurator.html and saves config.json.

const express = require('express');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const { listThemes } = require('./themes');

const PORT = process.env.PORT || 3456;
const CONFIG_PATH = path.resolve(process.argv[2] || path.join(process.cwd(), 'config.json'));

const app = express();
app.use(express.json({ limit: '1mb' }));

// Serve configurator.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'configurator.html'));
});

// List available registry themes for the picker
app.get('/themes', (req, res) => {
  const all = listThemes();
  res.json(Object.values(all).map(t => ({ slug: t.slug, name: t.name, tagline: t.tagline || '' })));
});

// Save config and exit
app.post('/save-config', (req, res) => {
  const config = req.body;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
  console.log(`Config saved to ${CONFIG_PATH}`);
  res.json({ ok: true, path: CONFIG_PATH });
  // Give the response time to reach the browser, then exit
  setTimeout(() => {
    console.log('Server shutting down.');
    process.exit(0);
  }, 500);
});

// Get current config (if exists) so the UI can pre-fill
app.get('/current-config', (req, res) => {
  if (fs.existsSync(CONFIG_PATH)) {
    res.json(JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')));
  } else {
    res.json({});
  }
});

const server = app.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Configurator running at ${url}`);

  // Open browser
  const platform = process.platform;
  const cmd = platform === 'win32'
    ? `start "" "${url}"`
    : platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(cmd, (err) => {
    if (err) console.log(`Could not open browser automatically. Open ${url} manually.`);
  });
});

// Auto-shutdown after 10 minutes if user never saves
setTimeout(() => {
  console.log('Configurator timed out after 10 minutes.');
  process.exit(0);
}, 10 * 60 * 1000);
