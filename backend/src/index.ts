import 'dotenv/config';
import app from './app';
import { migrate } from './migrate';

const PORT = process.env.PORT ?? 3000;

// Node runs as PID 1 in the container, where SIGTERM is ignored unless handled
process.on('SIGTERM', () => process.exit(0));

migrate()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Backend listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Migration failed', err);
    process.exit(1);
  });
