import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router';
import '../styles.css';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#101411' },
      { title: 'PROMPTLOCK · Recovery console' },
      { name: 'description', content: 'An incident recovery console with exact-action approval.' },
    ],
  }),
  component: Root,
});

function Root() {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
