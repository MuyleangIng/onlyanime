const fs = require('fs');
const path = require('path');
const express = require('express');
const apiApp = require('./app');

const app = express();
const publicDir = path.join(__dirname, 'public');
const distDir = path.join(__dirname, 'dist');
const staticDir = fs.existsSync(distDir) ? distDir : publicDir;

app.use(express.static(staticDir));
app.use(apiApp);

app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`\nOnlyAnime running at http://localhost:${PORT}\n`));
