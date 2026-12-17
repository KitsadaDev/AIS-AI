import { createApp } from './app.js';
import { loadConfig } from './lib/config.js';

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, () => {
  console.log(`InnoHome AIS Voice Bot backend listening on http://localhost:${config.port}`);
});
