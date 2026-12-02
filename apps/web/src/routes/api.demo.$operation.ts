import { createFileRoute } from '@tanstack/react-router';
import { handleDemoRequest } from '../../../../integration/demo-api.ts';

export const Route = createFileRoute('/api/demo/$operation')({
  server: {
    handlers: {
      GET: ({ request }) => handleDemoRequest(request),
      POST: ({ request }) => handleDemoRequest(request),
    },
  },
});
