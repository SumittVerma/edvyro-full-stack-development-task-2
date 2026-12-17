'use strict';
// npm start   (PORT defaults to 4000)
const { createApp } = require('./app');
const { openDb } = require('./db');

const port = Number(process.env.PORT) || 4000;
const app = createApp(openDb());
app.listen(port, () => console.log(`API on http://localhost:${port}/api/internships`));
