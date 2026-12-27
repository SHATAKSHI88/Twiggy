import { createApp } from './app.js';
import { PORT } from './config.js';
import { connectDb } from './db.js';

await connectDb();
createApp().listen(PORT, () => console.log(`Listening on :${PORT}`));
