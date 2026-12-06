import { Hono } from 'hono';
import { devvitPlatform, type ServerPlatform } from './platform';
import { createApiRouter } from './routes/api';
import { createCronRouter } from './routes/cron';
import { createFormsRouter } from './routes/forms';
import { createMenuRouter } from './routes/menu';
import { createTriggersRouter } from './routes/triggers';

export const createApp = (platform: ServerPlatform = devvitPlatform): Hono => {
  const app = new Hono();
  const internal = new Hono();

  internal.route('/menu', createMenuRouter(platform));
  internal.route('/form', createFormsRouter(platform));
  internal.route('/triggers', createTriggersRouter(platform));
  internal.route('/cron', createCronRouter(platform));

  app.route('/api', createApiRouter(platform));
  app.route('/internal', internal);

  return app;
};
